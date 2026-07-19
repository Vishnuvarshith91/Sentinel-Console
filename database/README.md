# Sentinel Console: Database Specification

This directory manages database access, ORM schemas, and templates initialization for the PostgreSQL database server. We use SQLAlchemy as our Object-Relational Mapper (ORM) with the `psycopg` connection driver.

---

## 1. Database Setup & Initialization

### Run SQL Migrations
Before starting the backend or worker, run the migrations script located at [sql/001_init.sql](file:///c:/Users/Murali%20Krishna/Downloads/order_supervisor_project_full/order_supervisor_project/sql/001_init.sql) in your database tool (such as pgAdmin or via `psql` command):

```bash
psql -U postgres -d order_supervisor -f sql/001_init.sql
```

### Seeding Templates (`seed.py`)
On startup, the FastAPI server checks if the template table has data. If it is empty, it inserts three defaults:
1. **Standard Supervisor**: General balance. Alerts payments team on failure, logistics on delay, notifies customers of updates.
2. **Aggressive Escalation**: Escalates problems immediately. Flags orders to needs_attention, alerts customer support and management.
3. **Customer-Safe Review**: Minimizes contact. Stores log events internally and filters alerts.

---

## 2. Relational Schema & Entity-Relationship Details

All tables are connected with foreign keys and use cascade deletion to maintain referential integrity.

```mermaid
erDiagram
    SUPERVISOR_TEMPLATES ||--o{ RUNS : "defines prompts for"
    RUNS ||--o{ EVENTS : "records incoming"
    RUNS ||--o{ ACTIVITY_LOGS : "logs actions for"
    RUNS ||--|| RUN_OUTPUTS : "generates evaluation for"

    SUPERVISOR_TEMPLATES {
        uuid id PK
        varchar name
        text system_prompt
        boolean is_active
        timestamptz created_at
    }

    RUNS {
        uuid id PK
        varchar order_id UK
        varchar customer_name
        uuid supervisor_id FK
        varchar status
        varchar current_state
        varchar sleep_state
        timestamptz next_wake_up_at
        text last_decision_summary
        text memory_summary
        text latest_instruction
        boolean is_paused
        timestamptz started_at
        timestamptz completed_at
        timestamptz created_at
        timestamptz updated_at
    }

    EVENTS {
        uuid id PK
        uuid run_id FK
        varchar event_type
        jsonb payload
        timestamptz created_at
    }

    ACTIVITY_LOGS {
        uuid id PK
        uuid run_id FK
        varchar activity_type
        varchar title
        text content
        jsonb metadata
        varchar created_by
        timestamptz created_at
    }

    RUN_OUTPUTS {
        uuid id PK
        uuid run_id FK "unique"
        text final_summary
        jsonb important_actions
        text key_learnings
        text feedback_recommendations
        text completed_reason
        timestamptz created_at
    }
```

---

## 3. Table Schema Reference

### 1. `supervisor_templates`
Stores configured templates containing instructions for the supervisor AI model.
* `id` (`UUID`, PK): Auto-generated UUID.
* `name` (`VARCHAR(120)`): Human-readable name of the template.
* `system_prompt` (`TEXT`): Direct instructions sent to the Qwen2.5 supervisor agent.
* `is_active` (`BOOLEAN`): Template availability toggle.
* `created_at` (`TIMESTAMPTZ`): Server timestamp on create.

### 2. `runs`
Tracks the execution metadata and memory of a single order workflow.
* `id` (`UUID`, PK): Auto-generated UUID.
* `order_id` (`VARCHAR(100)`): Unique user-visible business tracking ID (e.g., `ORD-8B39B2`).
* `customer_name` (`VARCHAR(120)`): Target customer name.
* `supervisor_id` (`UUID`, FK): References `supervisor_templates(id)`.
* `status` (`VARCHAR(32)`): Workflow status (`active`, `paused`, `completed`, `refunded`, `cancelled`, `terminated`, `needs_attention`).
* `current_state` (`VARCHAR(64)`): Current order lifecycle state (`created`, `payment_confirmed`, `payment_failed`, `shipment_created`, `shipment_delayed`, `customer_response_pending`, `refunded`, `delivered`).
* `sleep_state` (`VARCHAR(64)`): State of the supervisor sleep lifecycle (`awake`, `sleeping_until_time`, `sleeping_until_signal`, `paused`).
* `next_wake_up_at` (`TIMESTAMPTZ`, Nullable): Scheduled wake-up timestamp.
* `last_decision_summary` (`TEXT`, Nullable): Short description of the latest evaluation run.
* `memory_summary` (`TEXT`, Nullable): Compacted summary of order state, updated incrementally by the supervisor.
* `latest_instruction` (`TEXT`, Nullable): Live instructions injected during run.
* `is_paused` (`BOOLEAN`): Pause execution flag.
* `started_at` (`TIMESTAMPTZ`): Creation time of the run.
* `completed_at` (`TIMESTAMPTZ`, Nullable): End time of the run.

### 3. `events`
Log of external signals simulated for a workflow.
* `id` (`UUID`, PK): Auto-generated UUID.
* `run_id` (`UUID`, FK): References `runs(id)` with **CASCADE DELETE**.
* `event_type` (`VARCHAR(80)`): Name of the event (`payment_confirmed`, `shipment_delayed`, etc.).
* `payload` (`JSONB`): Key-value payload payload details.

### 4. `activity_logs`
Historical timeline entries, containing event logs, wake decisions, reasoning summaries, notes, and actions.
* `id` (`UUID`, PK): Auto-generated UUID.
* `run_id` (`UUID`, FK): References `runs(id)` with **CASCADE DELETE**.
* `activity_type` (`VARCHAR(80)`): Category (`event`, `wake_decision`, `sleep_decision`, `agent_action`, `manual_instruction`, `reasoning`, `system_note`).
* `title` (`VARCHAR(120)`): Title displayable in dashboard feed.
* `content` (`TEXT`): Detailed text description or reasoning summary.
* `metadata` (`JSONB`): Payload structures or LLM parameters.
* `created_by` (`VARCHAR(80)`): Source identifying the action author (`user`, `classifier_agent`, `supervisor_agent`, `workflow`, `system`).

### 5. `run_outputs`
Final review generated by the AI supervisor upon completion of the order lifecycle.
* `id` (`UUID`, PK): Auto-generated UUID.
* `run_id` (`UUID`, FK, Unique): References `runs(id)` with **CASCADE DELETE**.
* `final_summary` (`TEXT`): Summary review of the run.
* `important_actions` (`JSONB`): List of major business tools executed during the lifecycle.
* `key_learnings` (`TEXT`): Observations gathered from workflow actions.
* `feedback_recommendations` (`TEXT`): Actionable suggestions to prevent delays.
* `completed_reason` (`TEXT`): Reason for termination or successful delivery.
