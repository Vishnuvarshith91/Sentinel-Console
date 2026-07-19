# Walkthrough Guide: Sentinel Console (Offline AI Order Supervisor)

Welcome to the **Sentinel Console** walkthrough guide. This document serves as a complete handbook for developers, architects, and evaluators to understand what this repository is, how to navigate its interface, the internal mechanics, testing workflows, maintenance guidelines, and future expansion scope.

---

## 1. What the Repository is About

The **Sentinel Console** is a Proof of Concept (PoC) for an **offline, durable, hierarchical AI agent order supervisor**. In typical e-commerce and logistics applications, order fulfillment states are fragile, require complex retry logic, and fail silently when exceptions occur (e.g. carrier delays or payment timeouts). 

This project solves this by combining **Temporal IO** (for durable, long-running process orchestration) with **Local Ollama LLMs** (for intelligent classifier and supervisor reasoning). It guarantees that:
* Every order has an active, stateful "AI Supervisor" workflow that can run for days or months.
* The system is event-driven, waking up instantly on signals or timer timeouts.
* It uses a hierarchical agent design: a fast, cheap **Classifier** (TinyLlama) handles traffic filtering, and a powerful **Supervisor** (Qwen2.5) executes reasoning cycles, updates state, and invokes mocked business actions.
* It is fully offline-capable, featuring a deterministic rule-based fallback system if local Ollama models are down or slow.

---

## 2. Interactive Screens & Features Guide

The Next.js frontend console is styled as a dark, premium Operations Dashboard. Here is what each screen does and how to use it:

### A. Main Dashboard Page (`/`)
* **KPI Telemetry Widgets**: Displays numerical cards indicating the health of the entire system:
  * **Active Runs**: Workflows currently tracking live orders.
  * **Needs Attention**: Orders flagged by the AI supervisor due to exceptions (e.g., shipment delays).
  * **Paused**: Workflows suspended by user intervention.
  * **Completed**: Successfully delivered or finalized orders.
* **Recent Runs Feed**: A live list of recent orders with progress metrics (Order ID, Customer, Status, Current Progression, and Duration). Clicking any row takes you directly to the Run Console.

### B. Template Configurator Page (`/supervisor`)
* **Purpose**: Allows users to manage the "System Prompts" that govern the AI supervisor's personality and instructions.
* **Pre-seeded Templates**:
  * **Standard Supervisor**: Balanced default actions (alerts fulfillment, updates timeline, contacts customer).
  * **Aggressive Escalation**: Instantly flags delayed orders, requests managerial reviews, and messages carriers.
  * **Customer-Safe Review**: Minimizes customer alerts, recording reasoning inside internal system notes first.
* **Creation Panel**: You can enter a new custom supervisor name and system prompt instructions here to spin up specialized supervisor agents.

### C. Order Runs Explorer Page (`/runs`)
* **Search & Filter Grid**: Allows searching by Customer Name or Order ID, filtering by run status (active, completed, needs attention, paused, terminated), and sorting by startup time.
* **Actions**: Contains quick shortcut buttons to Delete run history directly from the table.

### D. Interactive Run Console (`/runs/[runId]`)
This is the main workspace screen for monitoring a single order's lifecycle. It is split into three main visual columns:

```
┌─────────────────────────┬──────────────────────────────────┬─────────────────────────┐
│  State & Memory Panel  │      Durable Timeline Feed       │   Event Simulator Panel │
│  - Progress Tracker     │     (Chronological audit log)    │                         │
│  - AI Memory Card       │  🟢 User Events                  │   [Payment Confirmed]   │
│  - Active Timer Info    │  🔴 Classifier Wake Decisions   │   [Shipment Delayed]    │
│                         │  🟣 Supervisor reasoning logs   │   [Delivered]           │
│  Operational Override   │  🔵 Business tool results        │   [Customer Msg Input]  │
│  - Live prompt input    │  ⚫ System notes                 │                         │
└─────────────────────────┴──────────────────────────────────┴─────────────────────────┘
```

1. **State & Memory Card (Left Column)**:
   * **State Tracker**: Shows the order progression (e.g. `created`, `payment_confirmed`, `shipment_delayed`, `delivered`).
   * **Rolling Memory**: Shows the text summary that the AI supervisor rewrites at each wake-up cycle.
   * **Timer Details**: Displays if the supervisor is asleep and the exact timestamp when it will wake up automatically.
   * **Operational Override**: Allows typing custom instructions directly into the live run context (e.g. *"prioritize refund immediately"*).
2. **Durable Timeline Feed (Center Column)**:
   * Displays the comprehensive audit log of everything that happened during the lifecycle.
   * Logs are color-coded: **Events** (green), **Wake Decisions** (red), **Reasoning / Notes** (purple), **Actions** (blue), and **System Messages** (black).
3. **Event Simulator Panel (Right Column)**:
   * An interactive panel to mock real-world events. Click any button (e.g. *Payment Confirmed*, *Shipment Delayed*, *Delivered*) to send a signal into the live Temporal workflow and observe the immediate reactive reasoning loop.

---

## 3. Under-The-Hood Mechanics

Here is the sequential data flow of the system:

```
[Simulate Event] 
      │
      ▼
1. FASTAPI BACKEND (app.py)
   Writes event metadata to DB -> Calls Temporal Client to signal workflow.
      │
      ▼
2. TEMPORAL WORKFLOW (workflows.py)
   Receives signal -> Logs event -> Executes run_classifier Activity (TinyLlama).
      │
      ├─► (Classifier output: defer_to_schedule) ──► Go to sleep (Durable Timer).
      │
      └─► (Classifier output: wake_now)
            │
            ▼
3. TEMPORAL WORKFLOW RUNS SUPERVISOR CYCLE
   Collects state & memory context -> Executes run_supervisor Activity (Qwen2.5).
            │
            ▼
4. LLM SUPERVISOR REASONING & DECISION
   Qwen evaluates context and output JSON rules:
   * Updates rolling memory string.
   * Executes business actions (message logistics, payments, customer, notes).
   * Determines recommended status (active, completed, needs_attention).
   * Sets sleep timer duration (e.g., 60 minutes).
            │
            ▼
5. ACTIONS EXECUTION
   Executes actions via activities -> Writes results to database -> Enters durable sleep.
```

---

## 4. Evaluation & Testing Workflow

To evaluate the system, open the dashboard at [http://localhost:3000](http://localhost:3000) and follow this standard workflow:

1. **Create an Order**:
   * Click **Create New Order Run** on the dashboard.
   * Select a Supervisor template (e.g., *Standard Supervisor*) and input a Customer name.
   * Click **Start Workflow**. You will be redirected to the Run Console.
2. **Simulate Order Setup**:
   * Observe the timeline: The workflow initializes, runs the supervisor, logs reasoning, and puts itself to sleep waiting for payment signals.
3. **Confirm Payment**:
   * Click the **Payment Confirmed** button in the Event Simulator.
   * Watch the timeline: The workflow wakes up, evaluates the payment, runs the supervisor, and executes the **`message_fulfillment_team`** action to prepare the shipment. It then updates its memory and goes back to sleep.
4. **Simulate Carrier Delay (Escalation Flow)**:
   * Click the **Shipment Delayed** button in the Event Simulator.
   * Watch the timeline: The classifier wakes the supervisor immediately. The supervisor evaluates the delay, triggers multiple actions (**`escalate_issue`**, **`message_logistics_team`**, and **`message_customer`**), and recommends the status **`needs_attention`**.
5. **Simulate Customer Message & Instructions**:
   * Under "Operational Overrides", type: *"If customer wants refund, process it immediately."* and click **Send**.
   * In the event simulator, type: *"I want a refund please"* and click **Simulate Customer Message**.
   * Watch the supervisor read both the event and your custom instruction, transition the order to **`refunded`**, execute the **`message_payments_team`** tool, and complete the run.

---

## 5. Maintenance & Administration

### A. Editing Agent Prompts
System prompts sent to Ollama are stored as text templates in the `prompts/` directory:
* **`prompts/classifier.txt`**: Governs event classification. If you want to change what events trigger a wake-up, modify this template.
* **`prompts/supervisor.txt`**: Governs supervisor reasoning. If you want to modify available business actions or add specific reasoning constraints, adjust this file.

### B. Database Operations & Schema Modifications
Database mappings are handled by SQLAlchemy in `database/models.py`.
* To alter columns, modify `database/models.py` and run a corresponding schema alter query in PostgreSQL (or update `sql/001_init.sql` for a fresh installation).
* To add new hardcoded supervisor prompts, update `database/seed.py`.

### C. Adding New Business Tools/Actions
To introduce new actions (e.g., `send_slack_alert` or `charge_credit_card`):
1. Add the tool identifier to the system prompt guidelines in `prompts/supervisor.txt`.
2. Add the corresponding handling logic in the `execute_business_action` activity inside `temporal/activities.py`.
3. Update the frontend colors or labels in `frontend/app/runs/[runId]/page.tsx` if necessary.

---

## 6. Future Scope & Production Roadmap

For a production-ready deployment, the system can be expanded across several dimensions:

### 1. Vector Store (RAG) Integration
* Integrate a vector database (e.g. pgvector or Qdrant) to index historical order resolutions.
* When an exception occurs (like a shipment delay), query the vector database for similar past runs to provide the supervisor agent with contextual examples of successful resolutions.

### 2. Multi-Agent Collaborative Workflows
* Break down the monolithic supervisor into specialized sub-agents (e.g., a *Payments Auditor Agent*, a *Logistics Carrier Negotiator Agent*, and a *Customer Relations Agent*).
* Allow the main supervisor workflow to spawn and delegate tasks to these sub-agents using Temporal child-workflows.

### 3. Real Integration Connectors
* Swap the mocked business action activities in `temporal/activities.py` for live API integrations:
  * Stripe API (for handling payments and refunds).
  * Shippo/FedEx APIs (for live tracking and carrier scheduling).
  * Twilio/SendGrid (for real customer notifications).

### 4. Human-In-The-Loop Approval Gates
* Implement manual intercept flags. For sensitive actions (such as refunding amounts > $500), the workflow can pause and create a review ticket in the database.
* The workflow will sleep until a manager approves the ticket via the dashboard (sending a `signal_approval` signal to resume execution).
