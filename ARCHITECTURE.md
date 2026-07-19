# PoC Architecture Specification: Offline AI Order Supervisor

This document details the software architecture, component roles, database schema, and operational data flows of the **Offline AI Order Supervisor** Proof of Concept.

---

## 1. System Architecture

The project is structured into distinct decoupling layers to separate concerns between user interaction, API routing, workflow orchestrations, database state, and AI inference.

```mermaid
flowchart TD
    U[User Browser] -->|HTTP Requests| FE[Next.js Frontend]
    FE -->|REST API| API[FastAPI Backend]
    API -->|SQLAlchemy| DB[(PostgreSQL Database)]
    API -->|Signal / Start WF| TEMP[Temporal Server]
    
    TEMP -->|Orchestrate Workflows| W[Temporal Python Worker]
    W -->|Runs Workflow| WF[OrderSupervisorWorkflow]
    
    WF -->|Invoke Gate Classifier| CLS_ACT[run_classifier Activity]
    CLS_ACT -->|Query TinyLlama| OLL[Local Ollama API]
    
    WF -->|Invoke Supervisor Reasoning| SUP_ACT[run_supervisor Activity]
    SUP_ACT -->|Query Qwen2.5:3b| OLL
    
    WF -->|Execute Business Action| ACT_ACT[execute_business_action Activity]
    ACT_ACT -->|Log to DB| DB
    
    WF -->|Persist State| DB_ACT[db_update_run / db_log_activity]
    DB_ACT -->|Write Logs| DB
```

---

## 2. Directory Structure & Component Roles

```
order-supervisor/
├── backend/
│   ├── app.py                  # FastAPI server routes & CORS middlewares
│   ├── config.py               # Environment configuration settings
│   └── requirements.txt        # Python backend dependencies list
├── database/
│   ├── models.py               # SQLAlchemy ORM database models definitions
│   ├── session.py              # PostgreSQL SQLAlchemy session helper
│   └── seed.py                 # Startup templates seeding script
├── temporal/
│   ├── schemas.py              # Workflow states and statuses enums
│   ├── activities.py           # DB logging, Ollama calling, and simulated actions
│   ├── workflows.py            # Long-running OrderSupervisorWorkflow core machine
│   └── worker.py               # Temporal Python worker runner script
├── agents/
│   ├── ollama_client.py        # Ollama API query helpers + rule fallback handlers
│   └── policy.py               # Fallback wake/sleep policy rules checks
├── prompts/
│   ├── classifier.txt          # Prompts template text for TinyLlama wake classifier
│   └── supervisor.txt          # Prompts template text for Qwen2.5 supervisor
├── sql/
│   └── 001_init.sql            # PostgreSQL DDL script
└── frontend/
    ├── package.json            # Node packages definitions
    ├── tailwind.config.ts      # Tailwind CSS scanner path configuration
    ├── postcss.config.js       # PostCSS compiler loader settings
    ├── lib/
    │   └── api.ts              # API fetch client wrapper functions
    └── app/
        ├── globals.css         # Baseline dark styles stylesheet imports
        ├── layout.tsx          # Navigation sidebar console shell
        ├── page.tsx            # KPI counts and order runs dashboard
        ├── supervisor/
        │   └── page.tsx        # Supervisor templates settings console
        └── runs/
            ├── page.tsx        # Searchable and sortable runs list
            └── [runId]/
                └── page.tsx    # Run Console: controls, simulator, timeline tree
```

---

## 3. Database Schema

We use **PostgreSQL** for data persistence. The database consists of 5 main tables:

1. **`supervisor_templates`**: Stores prompt instructions for the supervisor AI.
   - `id` (UUID, PK)
   - `name` (VARCHAR)
   - `system_prompt` (TEXT)
   - `is_active` (BOOLEAN)
   - `created_at` (TIMESTAMP)

2. **`runs`**: Tracks the live state and metadata of order workflows.
   - `id` (UUID, PK)
   - `order_id` (VARCHAR, UNIQUE)
   - `customer_name` (VARCHAR)
   - `supervisor_id` (UUID, FK)
   - `status` (`active`, `sleeping`, `paused`, `completed`, `terminated`, `needs_attention`)
   - `current_state` (order progression: `created`, `payment_confirmed`, `payment_failed`, etc.)
   - `sleep_state` (`awake`, `sleeping_until_time`, `sleeping_until_signal`, `paused`)
   - `next_wake_up_at` (TIMESTAMP, NULL)
   - `last_decision_summary` (TEXT, NULL)
   - `memory_summary` (TEXT, rolling memory string)
   - `latest_instruction` (TEXT, NULL)
   - `is_paused` (BOOLEAN)
   - `started_at` / `completed_at` / `created_at` / `updated_at` (TIMESTAMPS)

3. **`events`**: Log of incoming simulated external signals.
   - `id` (UUID, PK)
   - `run_id` (UUID, FK)
   - `event_type` (VARCHAR)
   - `payload` (JSONB)
   - `created_at` (TIMESTAMP)

4. **`activity_logs`**: Consolidated audit logs for all workflow actions, wake/sleep decisions, reasoning, and notes.
   - `id` (UUID, PK)
   - `run_id` (UUID, FK)
   - `activity_type` (`event`, `wake_decision`, `sleep_decision`, `agent_action`, `manual_instruction`, `reasoning`, `system_note`, `final_output`)
   - `title` (VARCHAR)
   - `content` (TEXT)
   - `metadata` (JSONB)
   - `created_by` (VARCHAR)
   - `created_at` (TIMESTAMP)

5. **`run_outputs`**: Stores terminal post-run summaries generated when a workflow completes.
   - `id` (UUID, PK)
   - `run_id` (UUID, FK, UNIQUE)
   - `final_summary` (TEXT)
   - `important_actions` (JSONB)
   - `key_learnings` (TEXT)
   - `feedback_recommendations` (TEXT)
   - `completed_reason` (TEXT)
   - `created_at` (TIMESTAMP)

---

## 4. End-to-End Signaling Flow

When a user clicks a button to simulate an event (e.g. *Payment Confirmed*):

```
User UI --> POST /api/runs/{id}/events --> Write to DB `events`
                                       --> Send Signal `signal_event` to Temporal
                                       
Temporal --> Workflow receives Signal `signal_event`
         --> Write `event` log to `activity_logs` (via Activity)
         
         --> Invoke Activity `run_classifier` (TinyLlama)
         --> Write `wake_decision` log to `activity_logs`
         
         --> IF Wake is required:
             --> Gather current run variables & history log context
             --> Invoke Activity `run_supervisor` (Qwen2.5:3b)
             --> Parse response (reasoning, chosen tools, memory, sleep duration)
             --> Log reasoning to `activity_logs`
             --> Execute business actions tools (via Activity) -> Log to `activity_logs`
             --> Update rolling memory & next sleep timer duration in database `runs`
             --> Put workflow to sleep with durable timer (`workflow.wait_condition` with timeout)
```

