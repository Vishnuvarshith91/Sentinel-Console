# Sentinel Console: Temporal Orchestration

This directory houses the Temporal workflows, activity implementations, data schemas, and the worker script that together form the durable orchestrator for order supervisors.

---

## 1. Orchestration Architecture

The system coordinates business processes across long periods (days, weeks) using **Temporal**. This guarantees execution durability even if database connections drop or backend servers restart.

```mermaid
stateDiagram-v2
    [*] --> Created : Run Started
    Created --> Awake : Initial Reasoning Cycle
    
    state Awake {
        [*] --> RunClassifier : Event Arrives
        RunClassifier --> AnalyzeUrgency
        AnalyzeUrgency --> RunSupervisor : Urgent
        AnalyzeUrgency --> Sleep : Deferred
        RunSupervisor --> ExecuteTools
        ExecuteTools --> UpdateMemory
    }
    
    Awake --> SleepingUntilSignal : sleep_minutes = 0
    Awake --> SleepingUntilTime : sleep_minutes > 0
    Awake --> Paused : signal_pause
    Awake --> Terminated : signal_terminate / signal_completed
    
    SleepingUntilSignal --> Awake : signal_event / signal_instruction
    SleepingUntilTime --> Awake : Timer Expiry / signal_event
    Paused --> Awake : signal_resume
    
    Terminated --> [*]
```

### Decoupling Logic:
* **`workflows.py`**: The core orchestrator. Only handles orchestration commands, signals, timers, and execution states. To preserve determinism, it never makes network calls or performs direct database writes.
* **`activities.py`**: Non-deterministic execution block. Handles SQL operations, queries local Ollama models, and simulates API calls to fulfillment or messaging platforms.
* **`worker.py`**: Runnable listener that connects to the Temporal server and polls the task queue for work.

---

## 2. Workflows & State Machine (`workflows.py`)

### Run Lifecycle
The `OrderSupervisorWorkflow.run` entrypoint:
1. Receives a `run_id` parameter.
2. Appends an initialization event to the timeline history.
3. Invokes `_run_supervisor_cycle` for the initial reasoning step.
4. Enters a `while` loop that pauses on `workflow.wait_condition` until a signal is received or a durable timer triggers.
5. Upon loop completion, generates the final review log (`RunOutput`) and transitions the run status to `completed` or `terminated`.

---

## 3. Signal Handlers Reference

Signals allow external systems to inject data into running workflows asynchronously:

| Signal | Parameter | Behavior |
| :--- | :--- | :--- |
| **`signal_event`** | `dict` (type, payload) | Maps the event type to a system status, logs it in the database, runs the classifier, and sets `_wake_requested = True` if the event is urgent. |
| **`signal_instruction`** | `str` (text) | Injects live prompt constraints into the run context and wakes up the supervisor immediately. |
| **`signal_pause`** | None | Switches the run status to `paused` and halts LLM evaluations. |
| **`signal_resume`** | None | Sets `is_paused = False`, switches status to `active`, and wakes the supervisor. |
| **`signal_terminate`** | None | Sets `_terminated = True` and exits the workflow loop to compile final outputs. |

---

## 4. Activities Definitions (`activities.py`)

All activities are registered under the task queue `"order-supervisor"`:

1. **`db_log_activity`**: Writes an entry in `activity_logs` (e.g., event logs, reasoning summaries, notes).
2. **`db_update_run`**: Synchronizes workflow variables (rolling memory, status, timers) with the database table.
3. **`db_save_output`**: Stores final summaries, key learnings, and recommendations when the run completes.
4. **`run_classifier`**: Invokes the local classifier agent (`tinyllama`).
5. **`run_supervisor`**: Compiles runtime history and prompts the main AI model (`qwen2.5:3b`) for business recommendations.
6. **`execute_business_action`**: Executes simulated tasks. Supported actions:
   * `message_fulfillment_team`
   * `message_payments_team`
   * `message_logistics_team`
   * `message_customer`
   * `create_internal_note`
   * `escalate_issue`

---

## 5. Startup & Running Worker

Ensure the Temporal dev server is active:
```bash
temporal server start-dev
```

Open a shell window in your activated environment and run the worker script:
```bash
python -m temporal.worker
```

### Troubleshooting
* **`temporalio.exceptions.ConnectError`**: The worker cannot find the server at `localhost:7233`. Verify your Temporal server is running.
* **Non-Deterministic Error**: If you change the code in `workflows.py` while a workflow is active, Temporal may raise validation errors. For development, terminate running instances from the Temporal UI ([http://localhost:8233](http://localhost:8233)) and clear the SQL database tables before restarting.
