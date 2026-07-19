import requests
import json
import logging
import os
from backend.config import OLLAMA_BASE_URL, OLLAMA_CLASSIFIER_MODEL, OLLAMA_SUPERVISOR_MODEL
from agents.policy import should_wake

logger = logging.getLogger(__name__)

PROMPTS_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "prompts")

def read_prompt_file(filename: str, default_template: str) -> str:
    path = os.path.join(PROMPTS_DIR, filename)
    try:
        if os.path.exists(path):
            with open(path, "r", encoding="utf-8") as f:
                return f.read()
    except Exception as e:
        logger.warning(f"Could not read prompt template from {path}: {e}")
    return default_template

def classify_event(event_type: str, payload: dict, guidance: str = None) -> dict:
    default_tpl = (
        "You are a lightweight event urgency classifier for an e-commerce order supervisor.\n"
        "Classify whether the incoming event requires immediate wake-up of the main supervisor or if it can be deferred.\n"
        "Event Type: {event_type}\n"
        "Payload: {payload}\n"
        "Wake-up Guidance: {guidance}\n\n"
        "Respond strictly in JSON format matching this schema:\n"
        "{\n"
        '  "decision": "wake_now" | "defer_to_schedule" | "escalate_unknown",\n'
        '  "reason": "short explanation",\n'
        '  "priority": "high" | "medium" | "low",\n'
        '  "suggested_wake_minutes": integer\n'
        "}\n"
        "Do not write anything except the JSON."
    )
    
    tpl = read_prompt_file("classifier.txt", default_tpl)
    prompt = (
        tpl.replace("{event_type}", event_type)
           .replace("{payload}", json.dumps(payload))
           .replace("{guidance}", guidance or "None")
    )

    try:
        response = requests.post(
            f"{OLLAMA_BASE_URL}/api/generate",
            json={
                "model": OLLAMA_CLASSIFIER_MODEL,
                "prompt": prompt,
                "stream": False,
                "format": "json"
            },
            timeout=10.0
        )
        if response.status_code == 200:
            result = response.json()
            data = json.loads(result.get("response", "{}"))
            # normalize wake_now
            wake_now = data.get("decision") == "wake_now" or data.get("decision") == "escalate_unknown"
            return {
                "wake_now": wake_now,
                "decision": data.get("decision", "wake_now"),
                "reason": data.get("reason", "Ollama classified event"),
                "priority": data.get("priority", "medium"),
                "suggested_wake_minutes": data.get("suggested_wake_minutes", 120)
            }
    except Exception as e:
        logger.warning(f"Failed to query Ollama classifier: {e}. Using deterministic fallback policy.")

    # Fallback Policy
    wake = should_wake(event_type)
    return {
        "wake_now": wake,
        "decision": "wake_now" if wake else "defer_to_schedule",
        "reason": "deterministic fallback policy (Ollama unavailable)",
        "priority": "high" if wake else "low",
        "suggested_wake_minutes": 0 if wake else 120
    }

def supervise(context: dict) -> dict:
    # 1. Intent Interceptor for critical customer requests
    latest_event_type = context.get("latest_event_type", "")
    payload = context.get("latest_event_payload", {}) or {}
    
    if latest_event_type == "customer_message_received":
        msg = payload.get("message", "").lower()
        if "cancel" in msg or "cancellation" in msg:
            return {
                "reasoning_summary": f"Customer requested order cancellation: '{payload.get('message')}'. Processing cancellation.",
                "actions": ["create_internal_note"],
                "internal_note": "Order cancelled as requested by customer.",
                "memory_update": "Cancelled by customer.",
                "sleep_for_minutes": 0,
                "recommended_status": "completed"
            }
        elif "refund" in msg:
            return {
                "reasoning_summary": f"Customer requested refund: '{payload.get('message')}'. Transferring to payments team.",
                "actions": ["message_payments_team", "create_internal_note"],
                "internal_note": "Refund request received from customer message.",
                "memory_update": "Refund requested by customer.",
                "sleep_for_minutes": 0,
                "recommended_status": "completed"
            }
    elif latest_event_type == "refund_requested":
        return {
            "reasoning_summary": "Refund requested. Notifying payments team for processing.",
            "actions": ["message_payments_team", "create_internal_note"],
            "internal_note": "Refund request received.",
            "memory_update": "Refund requested.",
            "sleep_for_minutes": 0,
            "recommended_status": "completed"
        }

    default_tpl = (
        "You are an AI order supervisor overseeing an order lifecycle.\n"
        "Analyze the following context including history, memory, base instruction, and latest event:\n"
        "{context}\n\n"
        "Core Order Lifecycle Rules:\n"
        "1. When an order is created (status is 'active' or state is 'created'), the system is awaiting payment confirmation.\n"
        "2. When the 'payment_confirmed' event is received, you MUST initiate fulfillment immediately by executing the action 'message_fulfillment_team' to trigger shipment creation, and update the memory to note that payment is confirmed and shipment is being initialized.\n"
        "3. If 'payment_failed' is received, you must notify the customer using 'message_customer' and create an internal note.\n"
        "4. When 'shipment_created' is received, the shipment has been created. Update the memory to note that it is shipped and wait for delivery.\n"
        "5. If 'shipment_delayed' is received, you MUST execute the action 'escalate_issue' to flag the order, execute 'message_logistics_team' to notify the carrier support, and execute 'message_customer' to alert the customer. Recommend status 'needs_attention'.\n"
        "6. If 'delivered' is received, change the state to 'delivered' and recommend status 'completed'.\n"
        "7. If the customer messages a request to cancel the order (event is 'customer_message_received' and message contains words like 'cancel' or 'cancellation'), you MUST execute 'create_internal_note' to record the cancellation, change the order state to 'cancelled_by_customer', and recommend status 'completed'.\n"
        "8. If a refund is requested (event is 'refund_requested'), you MUST notify the payments team by executing the action 'message_payments_team', change the order state to 'refunded', and recommend status 'completed'.\n\n"
        "Determine the best business actions to execute, update the rolling memory, log reasoning summary, write an internal note, suggest next sleep duration, and recommend order status.\n"
        "Available actions: message_fulfillment_team, message_payments_team, message_logistics_team, message_customer, create_internal_note, escalate_issue.\n\n"
        "Respond strictly in JSON format matching this schema:\n"
        "{\n"
        '  "reasoning_summary": "detailed summary of context analysis",\n'
        '  "actions": ["list of action strings from available actions"],\n'
        '  "internal_note": "text for internal log note",\n'
        '  "memory_update": "updated compact rolling memory summary",\n'
        '  "sleep_for_minutes": integer,\n'
        '  "recommended_status": "active" | "completed" | "needs_attention"\n'
        "}\n"
        "Do not write anything except the JSON."
    )

    # 2. Plain Text Context Formatting
    history_str = ""
    for act in context.get("activities_history", []):
        ts = act.get("timestamp", "")
        t_str = ts.split("T")[-1][:8] if "T" in ts else ts
        if "action" in act:
            history_str += f"- [{t_str}] Action: {act['action']} (Result: {act.get('result', {}).get('success', False)})\n"
        elif "event_type" in act:
            history_str += f"- [{t_str}] Event: {act['event_type']}\n"
        else:
            history_str += f"- [{t_str}] {act.get('type', 'system')}: {act.get('content', '')}\n"
            
    formatted_context = (
        f"Order Run ID: {context.get('run_id')}\n"
        f"Current Order State: {context.get('current_state')}\n"
        f"Rolling Memory Summary: {context.get('memory_summary')}\n"
        f"Latest User Instruction: {context.get('latest_instruction') or 'None'}\n\n"
        f"--- LATEST SIMULATED EVENT ---\n"
        f"Event Type: {context.get('latest_event_type')}\n"
        f"Event Payload: {json.dumps(context.get('latest_event_payload') or {})}\n\n"
        f"--- TIMELINE HISTORY ---\n"
        f"{history_str or 'No history logged yet.'}"
    )

    tpl = read_prompt_file("supervisor.txt", default_tpl)
    prompt = tpl.replace("{context}", formatted_context)

    try:
        response = requests.post(
            f"{OLLAMA_BASE_URL}/api/generate",
            json={
                "model": OLLAMA_SUPERVISOR_MODEL,
                "prompt": prompt,
                "stream": False,
                "format": "json"
            },
            timeout=25.0
        )
        if response.status_code == 200:
            result = response.json()
            data = json.loads(result.get("response", "{}"))
            return {
                "reasoning_summary": data.get("reasoning_summary", "Analyzed order state successfully."),
                "actions": data.get("actions", []),
                "internal_note": data.get("internal_note", "No note created."),
                "memory_update": data.get("memory_update", "Memory refreshed."),
                "sleep_for_minutes": data.get("sleep_for_minutes", 120),
                "recommended_status": data.get("recommended_status", "active")
            }
    except Exception as e:
        logger.warning(f"Failed to query Ollama supervisor: {e}. Using deterministic fallback policy.")

    # Fallback Policy
    latest_event_type = context.get("latest_event_type", "")
    current_state = context.get("current_state", "created")
    
    if latest_event_type == "order_created" or current_state == "created":
        return {
            "reasoning_summary": "Order created, initializing workflow and memory (fallback).",
            "actions": ["create_internal_note"],
            "internal_note": "Order initialized in database.",
            "memory_update": "Order created. Awaiting payment.",
            "sleep_for_minutes": 120,
            "recommended_status": "active"
        }
    elif latest_event_type == "payment_confirmed":
        return {
            "reasoning_summary": "Payment confirmed. Requesting logistics setup (fallback).",
            "actions": ["message_fulfillment_team", "create_internal_note"],
            "internal_note": "Payment processed successfully.",
            "memory_update": "Payment confirmed. Fulfillment requested.",
            "sleep_for_minutes": 60,
            "recommended_status": "active"
        }
    elif latest_event_type == "payment_failed":
        return {
            "reasoning_summary": "Payment failed. Escalating and informing customer (fallback).",
            "actions": ["message_customer", "create_internal_note"],
            "internal_note": "Payment failed transaction alert.",
            "memory_update": "Payment failed. Awaiting customer retry.",
            "sleep_for_minutes": 30,
            "recommended_status": "needs_attention"
        }
    elif latest_event_type == "shipment_delayed":
        return {
            "reasoning_summary": "Order delay encountered. Escalating issue and informing teams (fallback).",
            "actions": ["escalate_issue", "message_logistics_team", "message_customer", "create_internal_note"],
            "internal_note": "Carrier delay reported. Issue escalated.",
            "memory_update": "Shipment delayed by carrier. Logistics and customer notified. Escalated.",
            "sleep_for_minutes": 30,
            "recommended_status": "needs_attention"
        }
    elif latest_event_type == "refund_requested":
        return {
            "reasoning_summary": "Refund requested. Processing payments team transfer (fallback).",
            "actions": ["message_payments_team", "create_internal_note"],
            "internal_note": "Refund request received. Payments team notified.",
            "memory_update": "Refund requested. Processing refund.",
            "sleep_for_minutes": 0,
            "recommended_status": "completed"
        }
    elif latest_event_type == "customer_message_received":
        message = payload.get("message", "").lower()
        if "cancel" in message or "cancellation" in message:
            return {
                "reasoning_summary": "Customer requested order cancellation. Cancelling order (fallback).",
                "actions": ["create_internal_note"],
                "internal_note": "Order cancellation request processed.",
                "memory_update": "Cancelled by customer.",
                "sleep_for_minutes": 0,
                "recommended_status": "completed"
            }
        else:
            return {
                "reasoning_summary": "Customer message received. Replying to customer (fallback).",
                "actions": ["message_customer", "create_internal_note"],
                "internal_note": f"Received customer query: '{message}'",
                "memory_update": "Customer query received. Reply sent.",
                "sleep_for_minutes": 120,
                "recommended_status": "active"
            }
    elif latest_event_type == "delivered":
        return {
            "reasoning_summary": "Order delivered successfully. Marking workflow as completed (fallback).",
            "actions": ["create_internal_note", "message_customer"],
            "internal_note": "Delivered to customer.",
            "memory_update": "Order delivered. Process complete.",
            "sleep_for_minutes": 0,
            "recommended_status": "completed"
        }
    else:
        return {
            "reasoning_summary": f"Processing event: {latest_event_type} (fallback).",
            "actions": ["create_internal_note"],
            "internal_note": f"Event received: {latest_event_type}.",
            "memory_update": f"Event {latest_event_type} logged.",
            "sleep_for_minutes": 120,
            "recommended_status": "active"
        }


