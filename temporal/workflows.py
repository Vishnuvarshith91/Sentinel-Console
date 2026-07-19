from datetime import timedelta, datetime, timezone
from temporalio import workflow
from temporalio.common import RetryPolicy
import json

with workflow.unsafe.imports_passed_through():
    from temporal.activities import (
        db_log_activity,
        db_update_run,
        db_save_output,
        run_classifier,
        run_supervisor,
        execute_business_action,
    )
    from temporal.schemas import RunStatus, SleepState

@workflow.defn
class OrderSupervisorWorkflow:
    def __init__(self):
        self.run_id = ""
        self.status = "active"
        self.current_state = "created"
        self.sleep_state = "awake"
        self.next_wake_up_at = None
        self.memory_summary = "Order created. Awaiting payment."
        self.latest_instruction = None
        self.is_paused = False
        
        self._wake_requested = False
        self._terminated = False
        self._latest_event_type = "order_created"
        self._latest_event_payload = {}
        
        # Track activity history in memory for supervisor prompt context
        self._activities_history = []

    @workflow.run
    async def run(self, run_id: str) -> dict:
        self.run_id = run_id
        
        # Initial run setup
        self._activities_history.append({
            "timestamp": workflow.now().isoformat(),
            "event_type": "order_created",
            "content": "Order supervisor workflow initialized."
        })
        
        # Execute supervisor for initial step
        await self._run_supervisor_cycle()
        
        # Core Loop
        while not self._terminated and self.status not in ["completed", "cancelled", "refunded", "terminated"]:
            # Determine timeout duration
            timeout = None
            if self.sleep_state == SleepState.SLEEPING_UNTIL_TIME and self.next_wake_up_at:
                now = workflow.now()
                diff = self.next_wake_up_at - now
                timeout = diff.total_seconds()
                if timeout <= 0:
                    timeout = 1  # wake up almost immediately if timer has expired
            
            # Wait for signal wake, pause/resume, termination, or timer timeout
            self.sleep_state = (
                SleepState.PAUSED if self.is_paused 
                else (SleepState.SLEEPING_UNTIL_TIME if timeout else SleepState.SLEEPING_UNTIL_SIGNAL)
            )
            
            # Persist state before sleeping
            await workflow.execute_activity(
                db_update_run,
                args=[
                    self.run_id,
                    self.status,
                    self.current_state,
                    self.sleep_state.value,
                    self.next_wake_up_at.isoformat() if self.next_wake_up_at else None,
                    self._activities_history[-1]["content"] if self._activities_history else None,
                    self.memory_summary,
                    self.latest_instruction,
                    self.is_paused,
                    None
                ],
                start_to_close_timeout=timedelta(seconds=10),
                retry_policy=RetryPolicy(maximum_attempts=3)
            )
            
            # Put workflow to sleep/wait
            if timeout:
                await workflow.wait_condition(
                    lambda: self._wake_requested or self._terminated,
                    timeout=timeout
                )
            else:
                await workflow.wait_condition(
                    lambda: self._wake_requested or self._terminated
                )
                
            self._wake_requested = False
            
            if self._terminated:
                break
                
            if not self.is_paused:
                self.sleep_state = SleepState.AWAKE
                await self._run_supervisor_cycle()
                
        # Final output generation upon completion
        final_summary = f"Order supervisor completed successfully. Final State: {self.current_state}."
        if self._terminated:
            final_summary = f"Order supervisor terminated manually. Final State: {self.current_state}."
            
        await workflow.execute_activity(
            db_save_output,
            args=[
                self.run_id,
                final_summary,
                {"actions_executed": [h for h in self._activities_history if "action" in h]},
                "Identified order processing lifecycle milestones.",
                "Review payment and logistics delays to improve fulfillment speeds.",
                "Manual termination" if self._terminated else "Terminal event reached"
            ],
            start_to_close_timeout=timedelta(seconds=10),
            retry_policy=RetryPolicy(maximum_attempts=3)
        )
        
        # Commit final completed/terminated status to database
        await workflow.execute_activity(
            db_update_run,
            args=[
                self.run_id,
                self.status,
                self.current_state,
                self.sleep_state.value if hasattr(self.sleep_state, "value") else self.sleep_state,
                None,
                final_summary,
                self.memory_summary,
                self.latest_instruction,
                self.is_paused,
                workflow.now().isoformat()  # completed_at
            ],
            start_to_close_timeout=timedelta(seconds=10),
            retry_policy=RetryPolicy(maximum_attempts=3)
        )
        
        return {"run_id": self.run_id, "status": self.status, "final_summary": final_summary}

    async def _run_supervisor_cycle(self):
        # Gather context for supervisor agent
        context = {
            "run_id": self.run_id,
            "current_state": self.current_state,
            "memory_summary": self.memory_summary,
            "latest_instruction": self.latest_instruction,
            "latest_event_type": self._latest_event_type,
            "latest_event_payload": self._latest_event_payload,
            "activities_history": self._activities_history
        }
        
        # Invoke supervisor activity
        sup_response = await workflow.execute_activity(
            run_supervisor,
            args=[context],
            start_to_close_timeout=timedelta(seconds=30),
            retry_policy=RetryPolicy(maximum_attempts=2)
        )
        
        # Parse result defensively to handle nulls/hallucinations from local LLMs
        reasoning = sup_response.get("reasoning_summary") or "Checked order state."
        actions = sup_response.get("actions") or []
        if not isinstance(actions, list):
            actions = []
        internal_note = sup_response.get("internal_note") or ""
        self.memory_summary = sup_response.get("memory_update") or self.memory_summary
        
        raw_sleep = sup_response.get("sleep_for_minutes")
        try:
            sleep_minutes = int(raw_sleep) if raw_sleep is not None else 120
        except (ValueError, TypeError):
            sleep_minutes = 120
            
        recommended_status = sup_response.get("recommended_status") or "active"
        
        # Log reasoning to DB
        await workflow.execute_activity(
            db_log_activity,
            args=[self.run_id, "reasoning", "Supervisor Reasoning", reasoning, {}, "supervisor_agent"],
            start_to_close_timeout=timedelta(seconds=10)
        )
        self._activities_history.append({
            "timestamp": workflow.now().isoformat(),
            "type": "reasoning",
            "content": reasoning
        })
        
        # Log internal note if present
        if internal_note:
            await workflow.execute_activity(
                db_log_activity,
                args=[self.run_id, "system_note", "Internal Note", internal_note, {}, "supervisor_agent"],
                start_to_close_timeout=timedelta(seconds=10)
            )
            self._activities_history.append({
                "timestamp": workflow.now().isoformat(),
                "type": "internal_note",
                "content": internal_note
            })
            
        # Execute business actions
        for act in actions:
            action_res = await workflow.execute_activity(
                execute_business_action,
                args=[self.run_id, act, json.dumps({"reason": reasoning})],
                start_to_close_timeout=timedelta(seconds=15)
            )
            self._activities_history.append({
                "timestamp": workflow.now().isoformat(),
                "action": act,
                "content": f"Executed tool: {act}",
                "result": action_res
            })
            
        # Check completion condition (delivered, cancelled, refunded)
        is_completed = False
        if self.current_state == "delivered":
            self.status = RunStatus.COMPLETED.value
            is_completed = True
        elif self.current_state == "refund_requested":
            self.status = "refunded"
            self.current_state = "refunded"
            is_completed = True
        elif recommended_status == "completed" and self.current_state == "customer_response_pending":
            if "refund" in self.memory_summary.lower():
                self.status = "refunded"
                self.current_state = "refunded"
            else:
                self.status = "cancelled"
                self.current_state = "cancelled_by_customer"
            is_completed = True
            
        if is_completed:
            self.sleep_state = SleepState.SLEEPING_UNTIL_SIGNAL
            self.next_wake_up_at = None
        else:
            self.status = (
                RunStatus.NEEDS_ATTENTION.value 
                if recommended_status == "needs_attention" 
                else RunStatus.ACTIVE.value
            )
            if sleep_minutes <= 0:
                self.sleep_state = SleepState.SLEEPING_UNTIL_SIGNAL
                self.next_wake_up_at = None
                sleep_msg = "Supervisor sleeping indefinitely until a new event arises."
            else:
                self.next_wake_up_at = workflow.now() + timedelta(minutes=sleep_minutes)
                self.sleep_state = SleepState.SLEEPING_UNTIL_TIME
                sleep_msg = f"Supervisor sleeping for {sleep_minutes} minutes."
            
            # Log sleep decision
            await workflow.execute_activity(
                db_log_activity,
                args=[self.run_id, "sleep_decision", "Sleep Decision", sleep_msg, {"sleep_minutes": sleep_minutes}, "workflow"],
                start_to_close_timeout=timedelta(seconds=10)
            )
            
        # Update run status immediately in database
        await workflow.execute_activity(
            db_update_run,
            args=[
                self.run_id,
                self.status,
                self.current_state,
                self.sleep_state.value if hasattr(self.sleep_state, "value") else self.sleep_state,
                self.next_wake_up_at.isoformat() if self.next_wake_up_at else None,
                self._activities_history[-1]["content"] if self._activities_history else None,
                self.memory_summary,
                self.latest_instruction,
                self.is_paused,
                None
            ],
            start_to_close_timeout=timedelta(seconds=10),
            retry_policy=RetryPolicy(maximum_attempts=3)
        )

    @workflow.signal
    async def signal_event(self, event_data: dict):
        event_type = event_data.get("event_type")
        payload = event_data.get("payload", {})
        self._latest_event_type = event_type
        self._latest_event_payload = payload
        
        # Update current order progression state
        state_mapping = {
            "order_created": "created",
            "payment_confirmed": "payment_confirmed",
            "payment_failed": "payment_failed",
            "shipment_created": "shipment_created",
            "shipment_delayed": "shipment_delayed",
            "customer_message_received": "customer_response_pending",
            "refund_requested": "refund_requested",
            "delivered": "delivered"
        }
        if event_type in state_mapping:
            self.current_state = state_mapping[event_type]
            
        # Log event received
        await workflow.execute_activity(
            db_log_activity,
            args=[self.run_id, "event", f"Event: {event_type}", f"Received external order event: {event_type}", payload, "user"],
            start_to_close_timeout=timedelta(seconds=10)
        )
        self._activities_history.append({
            "timestamp": workflow.now().isoformat(),
            "event_type": event_type,
            "content": f"Received event: {event_type}",
            "payload": payload
        })
        
        if self.is_paused:
            return  # Do not run classifier or supervisor if workflow is paused
            
        # Invoke lightweight classifier
        classifier_res = await workflow.execute_activity(
            run_classifier,
            args=[event_type, payload, self.latest_instruction],
            start_to_close_timeout=timedelta(seconds=15)
        )
        
        # Enforce wake up for all core order lifecycle events
        critical_events = {
            "payment_confirmed",
            "payment_failed",
            "shipment_created",
            "shipment_delayed",
            "customer_message_received",
            "refund_requested",
            "delivered"
        }
        
        wake_now = classifier_res.get("wake_now", True)
        reason = classifier_res.get("reason", "Classifier evaluated event.")
        if event_type in critical_events:
            wake_now = True
            reason = f"Forced wake for critical event: {event_type}. " + reason
        
        # Log wake decision
        await workflow.execute_activity(
            db_log_activity,
            args=[
                self.run_id, 
                "wake_decision", 
                "Classifier Wake Decision", 
                f"Wake required: {wake_now}. Reason: {reason}", 
                classifier_res, 
                "classifier_agent"
            ],
            start_to_close_timeout=timedelta(seconds=10)
        )
        self._activities_history.append({
            "timestamp": workflow.now().isoformat(),
            "type": "wake_decision",
            "content": f"Classifier wake decision: {wake_now}. Reason: {reason}"
        })
        
        if wake_now:
            self._wake_requested = True

    @workflow.signal
    async def signal_instruction(self, instruction_text: str):
        self.latest_instruction = instruction_text
        
        # Log manual instruction
        await workflow.execute_activity(
            db_log_activity,
            args=[
                self.run_id, 
                "manual_instruction", 
                "Manual Instruction Added", 
                f"User instruction: \"{instruction_text}\"", 
                {}, 
                "user"
            ],
            start_to_close_timeout=timedelta(seconds=10)
        )
        self._activities_history.append({
            "timestamp": workflow.now().isoformat(),
            "type": "manual_instruction",
            "content": f"Manual instruction: {instruction_text}"
        })
        
        if not self.is_paused:
            self._wake_requested = True

    @workflow.signal
    async def signal_pause(self):
        self.is_paused = True
        self.status = RunStatus.PAUSED.value
        self.sleep_state = SleepState.PAUSED
        
        await workflow.execute_activity(
            db_log_activity,
            args=[self.run_id, "system_note", "Workflow Paused", "Workflow paused manually from UI.", {}, "user"],
            start_to_close_timeout=timedelta(seconds=10)
        )

    @workflow.signal
    async def signal_resume(self):
        self.is_paused = False
        self.status = RunStatus.ACTIVE.value
        self.sleep_state = SleepState.AWAKE
        
        await workflow.execute_activity(
            db_log_activity,
            args=[self.run_id, "system_note", "Workflow Resumed", "Workflow resumed manually from UI.", {}, "user"],
            start_to_close_timeout=timedelta(seconds=10)
        )
        self._wake_requested = True

    @workflow.signal
    async def signal_terminate(self):
        self._terminated = True
        self.status = RunStatus.TERMINATED.value
        self.sleep_state = SleepState.AWAKE
        
        await workflow.execute_activity(
            db_log_activity,
            args=[self.run_id, "system_note", "Workflow Terminated", "Workflow terminated manually from UI.", {}, "user"],
            start_to_close_timeout=timedelta(seconds=10)
        )