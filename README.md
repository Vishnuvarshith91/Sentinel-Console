# Sentinel Console: Offline AI Order Supervisor PoC

A fully runnable, durable, hierarchical AI agent order supervisor built using **Next.js 15 (React 19)**, **FastAPI**, **PostgreSQL**, **Temporal IO**, and **Ollama (TinyLlama & Qwen2.5:3b)**.

This system demonstrates a durable, event-driven supervisor agent that monitors, reasons, and executes corrective/business actions over an order's lifecycle (from creation to delivery or refund). It uses a dual-agent structure (TinyLlama classifier + Qwen2.5 supervisor) with a robust rule-based fallback mechanism.

---

## 1. Technical Architecture & Component Roles

The project decouples concerns into separate layers: frontend user interaction, backend orchestrator controls, database state storage, and LLM-based autonomous reasoning.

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

### Module Breakdown:
1. **[Next.js Frontend (frontend/)](file:///c:/Users/Murali%20Krishna/Downloads/order_supervisor_project_full/order_supervisor_project/frontend/README.md)**: Clean OpenAI-style dark operations dashboard showing real-time workflow statuses, chronological timeline logs, active AI memory, per-run instructions, and an event simulator panel.
2. **[FastAPI Backend (backend/)](file:///c:/Users/Murali%20Krishna/Downloads/order_supervisor_project_full/order_supervisor_project/backend/README.md)**: Control plane exposing REST endpoints to launch runs, fetch execution states, query timelines, inject signal events, and manage supervisor templates.
3. **[API Specifications (api/)](file:///c:/Users/Murali%20Krishna/Downloads/order_supervisor_project_full/order_supervisor_project/api/README.md)**: Explains structural contracts, path mappings, payloads, and validation requirements.
4. **[Database (database/ & sql/)](file:///c:/Users/Murali%20Krishna/Downloads/order_supervisor_project_full/order_supervisor_project/database/README.md)**: Manages relational storage schema for templates, runs, events, timeline logs, and outputs.
5. **[Temporal Worker (temporal/)](file:///c:/Users/Murali%20Krishna/Downloads/order_supervisor_project_full/order_supervisor_project/temporal/README.md)**: Long-running workflow execution loop, activities definitions, and state machine transitions.
6. **[AI Agents (agents/ & prompts/)](file:///c:/Users/Murali%20Krishna/Downloads/order_supervisor_project_full/order_supervisor_project/agents)**: Houses Ollama integration clients, system prompts (classifier and supervisor templates), and deterministic fallback rules.

---

## 2. Directory Map

```
order-supervisor/
├── backend/                    # FastAPI web server and route controllers
├── database/                   # SQLAlchemy ORM models, session configs, and seeds
├── temporal/                   # Temporal python worker, activities, and workflow machine
├── agents/                     # LLM communication wrapper and fallback policy definitions
├── prompts/                    # Prompts for classifier and supervisor LLM agents
├── sql/                        # SQL script for database initialization
├── frontend/                   # Next.js frontend code
├── ARCHITECTURE.md             # PoC Architecture Specification
├── deliverables.md             # Project requirements and deliverables checklist
└── README.md                   # Project overview & running instructions (this file)
```

---

## 3. Getting Started

### Prerequisites
- Python 3.10+
- Node.js 18+ & npm
- PostgreSQL
- Temporal CLI (`temporal server start-dev`)
- Ollama (Optional, fallbacks are included)

---

### Step-by-Step Setup

#### 1. Database Setup (PostgreSQL)
1. Ensure PostgreSQL is installed and running on your system.
2. Create a database named `order_supervisor`.
3. Run the schema migrations from [sql/001_init.sql](file:///c:/Users/Murali%20Krishna/Downloads/order_supervisor_project_full/order_supervisor_project/sql/001_init.sql) in your database tool (e.g., pgAdmin, psql) to construct the tables.

#### 2. Environment Configuration
1. Copy `.env.example` in the root directory to `.env`.
2. Configure the database connection string and services endpoints if they differ from standard defaults:
   ```env
   DATABASE_URL=postgresql+psycopg://postgres:yourpassword@localhost:5432/order_supervisor
   TEMPORAL_ADDRESS=localhost:7233
   OLLAMA_BASE_URL=http://localhost:11434
   OLLAMA_CLASSIFIER_MODEL=tinyllama
   OLLAMA_SUPERVISOR_MODEL=qwen2.5:3b
   ```

#### 3. Start Backend API
In a terminal window:
1. Navigate to the `backend/` directory:
   ```bash
   cd backend
   ```
2. Create and activate a python virtual environment:
   ```bash
   python -m venv venv
   # On Windows:
   .\venv\Scripts\activate
   # On macOS/Linux:
   source venv/bin/activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Run the FastAPI application:
   ```bash
   python -m uvicorn app:app --reload --port 8000
   ```
   *Note: On startup, the database supervisor templates (Standard, Aggressive, and Customer-Safe) are automatically seeded if not already present.*

#### 4. Start Temporal Worker
In a second terminal window:
1. Ensure a local Temporal dev server is running:
   ```bash
   temporal server start-dev
   ```
2. Activate your python virtual environment and run the worker script:
   ```bash
   # From project root:
   python -m temporal.worker
   ```

#### 5. Start Ollama Models (Optional but Recommended)
In a third terminal window:
1. Ensure Ollama is running in the background.
2. Pull both required models:
   ```bash
   ollama pull tinyllama
   ollama pull qwen2.5:3b
   ```
   *Note: If Ollama is offline or unavailable, the system automatically defaults to a robust rule-based classification and reasoning fallback policy, ensuring the demo is 100% stable.*

#### 6. Run Next.js Frontend App
In a fourth terminal window:
1. Navigate to the `frontend/` directory:
   ```bash
   cd frontend
   ```
2. Install package dependencies:
   ```bash
   npm install
   ```
3. Run the next development server:
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000) in your web browser.

---

## 4. End-to-End Signaling Flow

When a user clicks a button to simulate an event (e.g. *Payment Confirmed*):
1. **User UI** triggers `POST /api/runs/{id}/events`.
2. The endpoint logs the event in the PostgreSQL `events` table and sends a `signal_event` signal to Temporal.
3. The Temporal workflow receives `signal_event` and logs it into `activity_logs`.
4. The workflow calls the `run_classifier` Activity (Ollama `tinyllama`).
5. The classifier determines whether the event is critical enough to warrant immediate supervisor wake-up. Critical lifecycle events (such as payments, delays, and message cancels) are forced to wake immediately.
6. The wake decision is saved to `activity_logs`.
7. **If wake-up is required**:
   - The workflow gathers variables, instructions, and historical timeline logs.
   - It invokes the `run_supervisor` Activity (Ollama `qwen2.5:3b`).
   - The supervisor analyzes the context and returns JSON containing reasoning, business actions, memory update, and sleep duration.
   - Reasoning is logged, business actions (e.g., notifying fulfillment, logistics, customer) are executed via activities, and the database record for the run is updated.
8. The workflow enters a sleep/wait state using Temporal's durable timer (`workflow.wait_condition`) based on the recommended sleep duration or until the next signal.

---

## 5. Offline Fallback Policy

To ensure high availability and robust performance during local evaluations, the system includes a fully deterministic fallback policy:
- **Classifier Fallback**: If Ollama is unreachable, `agents/policy.py` checks the event type. Critical lifecycle events trigger `wake_now = True`.
- **Supervisor Fallback**: If the main model fails to reply, `agents/ollama_client.py` matches the event type and current state to return deterministic mock actions, updating database logs and transition variables seamlessly.

---

## 6. Troubleshooting

- **Database Connection Failures**: Verify your PostgreSQL password and username in the `.env` file. Ensure that the database `order_supervisor` has been created.
- **Temporal Connection Issues**: Ensure the Temporal dev server is running locally on port `7233` (`temporal server start-dev`).
- **Ollama Timeout**: If local inference is slow, increase timeouts in `agents/ollama_client.py` or default to the local fallback mode by stopping/pausing Ollama.
