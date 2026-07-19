# Sentinel Console: REST API Specification

This directory documents the API layer design and REST contract patterns used to coordinate communication between the dashboard frontend and the FastAPI backend.

All endpoints are prefixed with `/api` and return standard JSON payloads.

---

## Endpoint Index

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| **GET** | `/api/health` | Service health status |
| **POST** | `/api/supervisors` | Create a new supervisor prompt template |
| **GET** | `/api/supervisors` | List all supervisor templates |
| **GET** | `/api/supervisors/{id}` | Retrieve a specific supervisor template details |
| **POST** | `/api/runs` | Instantiate a new order run and start Temporal workflow |
| **GET** | `/api/runs` | List all order supervisor runs (newest first) |
| **GET** | `/api/runs/{run_id}` | Fetch a run details and its post-run outputs (if complete) |
| **GET** | `/api/runs/{run_id}/activities` | Retrieve the event/reasoning timeline for a specific run |
| **POST** | `/api/runs/{run_id}/events` | Inject/simulate a new event signal into a live run |
| **POST** | `/api/runs/{run_id}/instructions` | Inject live operational instructions into a running workflow |
| **POST** | `/api/runs/{run_id}/interrupt` | Pause a running workflow |
| **POST** | `/api/runs/{run_id}/resume` | Resume a paused workflow |
| **POST** | `/api/runs/{run_id}/terminate` | Manually terminate a running workflow |
| **DELETE** | `/api/runs/{run_id}` | Delete local records and force-terminate the workflow |

---

## Detailed Endpoint Reference & Payloads

### 1. Health Check
* **GET** `/api/health`
* **Response**: `200 OK`
  ```json
  {"status": "ok"}
  ```

---

### 2. Create Supervisor Template
* **POST** `/api/supervisors`
* **Request Body**:
  ```json
  {
    "name": "Expedited Delivery Agent",
    "system_prompt": "You are a supervisor focused on speed. Flag payment delays immediately, escalate logistics queries, and prioritize customer status messages."
  }
  ```
* **Response**: `200 OK`
  ```json
  {
    "id": "e4b9bbd0-8f92-4fcf-8472-3580447385a4",
    "name": "Expedited Delivery Agent",
    "system_prompt": "You are a supervisor focused on speed...",
    "is_active": true,
    "created_at": "2026-07-19T21:20:00Z"
  }
  ```

---

### 3. List Supervisor Templates
* **GET** `/api/supervisors`
* **Response**: `200 OK` (Array of templates)
  ```json
  [
    {
      "id": "e4b9bbd0-8f92-4fcf-8472-3580447385a4",
      "name": "Expedited Delivery Agent",
      "system_prompt": "...",
      "is_active": true,
      "created_at": "2026-07-19T21:20:00Z"
    }
  ]
  ```

---

### 4. Create Order Run
Instantiates the run record, sets state variables, and triggers the corresponding Temporal workflow asynchronously.
* **POST** `/api/runs`
* **Request Body**:
  ```json
  {
    "supervisor_id": "e4b9bbd0-8f92-4fcf-8472-3580447385a4",
    "order_id": "ORD-554231",
    "customer_name": "Alice Smith"
  }
  ```
  *(Note: `order_id` and `customer_name` are optional. If omitted, they are auto-generated).*
* **Response**: `200 OK`
  ```json
  {
    "id": "76d8b9f2-2b63-47a2-bb52-6fb837a28e83",
    "order_id": "ORD-554231",
    "customer_name": "Alice Smith",
    "supervisor_id": "e4b9bbd0-8f92-4fcf-8472-3580447385a4",
    "status": "active",
    "current_state": "created",
    "sleep_state": "awake",
    "next_wake_up_at": null,
    "last_decision_summary": null,
    "memory_summary": "Order created. Awaiting payment.",
    "latest_instruction": null,
    "is_paused": false,
    "started_at": "2026-07-19T21:21:00Z",
    "completed_at": null,
    "created_at": "2026-07-19T21:21:00Z",
    "updated_at": "2026-07-19T21:21:00Z"
  }
  ```

---

### 5. Fetch Specific Run Detail
Returns detailed status metadata along with final evaluations when completed.
* **GET** `/api/runs/{run_id}`
* **Response**: `200 OK`
  ```json
  {
    "run": {
      "id": "76d8b9f2-2b63-47a2-bb52-6fb837a28e83",
      "order_id": "ORD-554231",
      "customer_name": "Alice Smith",
      "supervisor_id": "e4b9bbd0-8f92-4fcf-8472-3580447385a4",
      "status": "active",
      "current_state": "payment_confirmed",
      "sleep_state": "sleeping_until_time",
      "next_wake_up_at": "2026-07-19T22:21:00Z",
      "last_decision_summary": "Payment confirmed. Requesting logistics setup (fallback).",
      "memory_summary": "Payment confirmed. Fulfillment requested.",
      "latest_instruction": null,
      "is_paused": false,
      "started_at": "2026-07-19T21:21:00Z",
      "completed_at": null
    },
    "output": null
  }
  ```

---

### 6. Get Timeline Log Activities
Retrieves chronological timeline activities, decisions, actions, and note logs for a run.
* **GET** `/api/runs/{run_id}/activities`
* **Response**: `200 OK` (Array of activities, newest first)
  ```json
  [
    {
      "id": "0df81e1a-8c81-424a-a92c-0e784534efee",
      "run_id": "76d8b9f2-2b63-47a2-bb52-6fb837a28e83",
      "activity_type": "reasoning",
      "title": "Supervisor Reasoning",
      "content": "Payment confirmed. Requesting logistics setup (fallback).",
      "metadata": {},
      "created_by": "supervisor_agent",
      "created_at": "2026-07-19T21:22:15Z"
    },
    {
      "id": "27bc19a3-5c8c-4a37-b91c-2df563b7842c",
      "run_id": "76d8b9f2-2b63-47a2-bb52-6fb837a28e83",
      "activity_type": "event",
      "title": "Event: payment_confirmed",
      "content": "Received external order event: payment_confirmed",
      "metadata": {"amount": 99.99},
      "created_by": "user",
      "created_at": "2026-07-19T21:22:00Z"
    }
  ]
  ```

---

### 7. Simulate/Inject Event
Injects external workflow signals.
* **POST** `/api/runs/{run_id}/events`
* **Request Body**:
  ```json
  {
    "event_type": "payment_confirmed",
    "payload": {
      "transaction_id": "TXN-884920",
      "amount": 99.99
    }
  }
  ```
* **Response**: `200 OK`
  ```json
  {
    "status": "event signaled",
    "event_id": "42bfad33-b9dc-4bfb-a94f-a49e2908f90c"
  }
  ```

---

### 8. Add Live Instruction
Injects extra prompt instruction context to guide subsequent supervisor evaluations.
* **POST** `/api/runs/{run_id}/instructions`
* **Request Body**:
  ```json
  {
    "instruction_text": "Prioritize speed over cost. Escalate issues immediately."
  }
  ```
* **Response**: `200 OK`
  ```json
  {
    "status": "instruction signaled"
  }
  ```

---

### 9. Control Signals (Pause, Resume, Terminate)
Manage workflow runs execution state directly.
* **Pause (POST `/api/runs/{run_id}/interrupt`)**: Pauses LLM cycles.
  * **Response**: `{"status": "paused"}`
* **Resume (POST `/api/runs/{run_id}/resume`)**: Wakes supervisor agent up immediately.
  * **Response**: `{"status": "resumed"}`
* **Terminate (POST `/api/runs/{run_id}/terminate`)**: Ends the supervisor run.
  * **Response**: `{"status": "terminated"}`

---

## 5. Testing with `curl`

To verify the endpoints manually, run these command examples:

```bash
# 1. Check health
curl -X GET http://localhost:8000/api/health

# 2. Get all templates
curl -X GET http://localhost:8000/api/supervisors

# 3. Create a Run (Replace template ID with one from the list)
curl -X POST http://localhost:8000/api/runs \
  -H "Content-Type: application/json" \
  -d '{"supervisor_id": "e4b9bbd0-8f92-4fcf-8472-3580447385a4"}'

# 4. Inject payment event (Replace run ID)
curl -X POST http://localhost:8000/api/runs/YOUR_RUN_ID/events \
  -H "Content-Type: application/json" \
  -d '{"event_type": "payment_confirmed", "payload": {"amount": 49.99}}'
```
