# Sentinel Console: Frontend Dashboard

The `frontend/` directory contains the source code for the **Sentinel Console**, an operations dashboard built with **Next.js 15** and **React 19**. It features a dark console interface modeled after modern AI workspaces, offering real-time tracking, interaction, and analysis of order supervisor workflows.

---

## 1. Key Technology Stack & Architecture

* **Framework**: Next.js 15 (App Router structure).
* **Language**: TypeScript.
* **Styling**: Vanilla CSS combined with Tailwind CSS v3 for layouts.
* **Icons**: `lucide-react` for dashboard telemetry and control buttons.
* **HTTP Client**: Clean fetch-based wrapper in [lib/api.ts](file:///c:/Users/Murali%20Krishna/Downloads/order_supervisor_project_full/order_supervisor_project/frontend/lib/api.ts).

---

## 2. Page & Directory Layout

The application organizes routes within the `app/` folder:

```
frontend/app/
├── globals.css         # Main stylesheet with dark colors and component tokens
├── layout.tsx          # Side-navigation layout and main page container
├── page.tsx            # Main Dashboard: metrics, KPI grid, and runs quick-view
├── supervisor/
│   └── page.tsx        # Templates Config: create/inspect supervisor prompts
└── runs/
    ├── page.tsx        # Searchable and sortable list of all order supervisor runs
    └── [runId]/
        └── page.tsx    # Run Console: main workspace showing state, memory summary,
                        # live timeline tree logs, instruction input, and event injector.
```

---

## 3. UI Component Walkthrough

### Main Dashboard (`/`)
* **Telemetry Counters**: Quick cards showing total active runs, paused runs, orders needing attention, and completed runs.
* **Recent Runs Feed**: Interactive table displaying runs, active supervisor template, current state, status tag, and execution start time.

### Run Console Workspace (`/runs/[runId]`)
* **State Indicator Header**: Live state badges mapping states (e.g. `delivered`, `payment_confirmed`, `needs_attention`).
* **Control Actions Row**: Interactive buttons to trigger Pause (`/interrupt`), Resume, Terminate, or Delete actions.
* **Instruction Injector Panel**: Input area to send manual instruction prompt overrides (e.g., "escalate delays immediately").
* **Event Simulator (Right Sidebar)**: Interactive buttons allowing evaluators to inject simulated customer messages, payments, delays, and deliveries.
* **AI Memory Summary Card**: Highlights the supervisor's active rolling memory summary and next scheduled wake timer.
* **Audit Log Timeline Tree (Center Pane)**: Chronological event tree color-coded by log type:
  * 🔴 *classifier_agent* wake-up decisions and confidence score.
  * 🟣 *supervisor_agent* thinking processes, actions list, and internal notes.
  * 🔵 *workflow* system notes (timers, state persistence).
  * 🟢 *user* simulated actions and inputs.

---

## 4. API Client Wrapper (`lib/api.ts`)

The API client exposes clean asynchronous interfaces to make fetch calls to the FastAPI backend (located at `http://localhost:8000/api`):

```typescript
// Example call: Create a new run from a supervisor template
import { createRun } from '@/lib/api';

const newRun = await createRun(supervisorId, "ORD-4482", "Alice");
console.log("Started Run ID:", newRun.id);
```

---

## 5. Build & Setup Commands

### Step 1: Install Node Modules
Navigate to the directory and install package dependencies:
```bash
npm install
```

### Step 2: Run Development Mode
Start the development hot-reloaded local web server:
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your web browser.

### Step 3: Production Build
Verify code compliance, run TypeScript verification, and compile production build artifacts:
```bash
npm run build
```

---

## 6. Troubleshooting

#### Q: The console displays an empty page or lists "Failed to fetch" console errors?
* **A**: Ensure the backend FastAPI application is running locally on port `8000`. By default, the API wrapper queries `http://localhost:8000/api`. If the backend is hosted on a different address, modify the `API_BASE` variable inside [frontend/lib/api.ts](file:///c:/Users/Murali%20Krishna/Downloads/order_supervisor_project_full/order_supervisor_project/frontend/lib/api.ts).

#### Q: The screen does not reload changes or styles?
* **A**: Clear your browser cache or run `npm run dev` again to let Next.js invalidate local cached components.
