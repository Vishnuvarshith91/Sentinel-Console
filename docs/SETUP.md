# Comprehensive Setup Guide: Sentinel PoC From Scratch

This guide walks you through installing all prerequisites, configuring the database, pulling the AI models, starting the Temporal server and worker, and running the application servers.

---

## Part 1: Install Prerequisites

First, install the core runtime environments on your Windows system:

1. **Python 3.11+**:
   - Download the installer from [python.org](https://www.python.org/downloads/).
   - **CRITICAL**: Make sure to check the box **"Add Python.exe to PATH"** during installation.
2. **Node.js 20+**:
   - Download the LTS installer from [nodejs.org](https://nodejs.org/).
   - Run the installer with default options.
3. **Database (Supabase or Local PostgreSQL)**:
   - **Supabase (Recommended & Zero-Install)**: Create a free project on [supabase.com](https://supabase.com). Navigate to **Project Settings > Database > Connection string > Pooler**, select the **Session** connection pooling mode (port `6543`), and copy the connection string.
   - **Local PostgreSQL**: Download the installer from [enterprisedb.com/downloads/postgres-postgresql-downloads](https://www.enterprisedb.com/downloads/postgres-postgresql-downloads) and set up a local server.
4. **Temporal CLI**:
    - **Option A (Automated)**: Double-click **[scripts/download_temporal.bat](file:///c:/Users/Murali%20Krishna/Downloads/order_supervisor_project_full/order_supervisor_project/scripts/download_temporal.bat)**. This runs a PowerShell script to fetch version `1.8.0` directly from GitHub releases and extract it inside a local `temporal-cli` directory in the project.
    - **Option B (Manual)**: Go to the [Temporal CLI GitHub Releases page](https://github.com/temporalio/cli/releases/tag/v1.8.0), download the `temporal_cli_1.8.0_windows_amd64.zip` file, extract it, and copy `temporal.exe` into a folder named `temporal-cli` in the root of the project folder.
5. **Ollama**:
   - Download the installer from [ollama.com/download](https://ollama.com/download) and run it.

---

## Part 2: Database Initialization

> [!NOTE]
> If you are using **Supabase**, you can skip this part completely! The Python backend automatically generates and initializes the database tables schema upon startup. Proceed directly to **Part 3**.

### For Local PostgreSQL Setup:
1. Create a database named `order_supervisor` in PostgreSQL (using pgAdmin or psql):
   - **pgAdmin (Recommended)**: Open pgAdmin, right-click on **Databases** -> **Create** -> **Database...** -> set database name to `order_supervisor` -> click **Save**.
   - **Command Prompt (Absolute Path)**: If `psql` is not recognized, run it using the absolute path for PostgreSQL 18:
     ```cmd
     "C:\Program Files\PostgreSQL\18\pgAdmin 4\runtime\psql.exe" -U postgres
     ```
     Once logged in, run:
     ```sql
     CREATE DATABASE order_supervisor;
     \q
     ```
2. Apply the database tables schema:
   - **Option A (Automated)**: Double-click on **[scripts/create_db_tables.bat](file:///c:/Users/Murali%20Krishna/Downloads/order_supervisor_project_full/order_supervisor_project/scripts/create_db_tables.bat)**. Our batch script will automatically locate `psql.exe` inside your pgAdmin runtime folder.
   - **Option B (Manual)**: Run the following in Command Prompt using the absolute path:
     ```cmd
     "C:\Program Files\PostgreSQL\18\pgAdmin 4\runtime\psql.exe" -U postgres -d order_supervisor -f sql/001_init.sql
     ```

---

## Part 3: Environment Configuration

1. In the root of the project (`C:\Users\Murali Krishna\Downloads\order_supervisor_project_full\order_supervisor_project`), locate the file `.env.example`.
2. Copy the file and rename it to `.env`:
   ```cmd
   copy .env.example .env
   ```
3. Open `.env` and set your `DATABASE_URL`:
   - **If using Supabase:** Paste your Supabase Connection Pooling URI:
     ```env
     DATABASE_URL=postgresql://postgres.[your-project-ref]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres?sslmode=require
     ```
     *(Note: The backend automatically handles prefix formatting and will translate `postgresql://` or `postgres://` to use the required `postgresql+psycopg://` driver dialect).*
   - **If using Local PostgreSQL:** Replace `yourpassword` in the default string:
     ```env
     DATABASE_URL=postgresql+psycopg://postgres:yourpassword@localhost:5432/order_supervisor
     ```

---

## Part 4: Pull AI Models

Make sure Ollama is active (running in your taskbar). Open a Command Prompt and pull the models:

1. **Download wake classifier (650MB):**
   ```cmd
   ollama pull tinyllama
   ```

2. **Download supervisor orchestrator (Choose based on your system RAM):**
   - **8GB RAM or lower / Slow connection (Recommended Default - 900MB):**
     ```cmd
     ollama pull qwen2.5:1.5b
     ```
   - **16GB RAM or higher / Fast connection (1.9GB):**
     ```cmd
     ollama pull qwen2.5:3b
     ```
   - **32GB RAM / High-performance local GPU (4.7GB):**
     ```cmd
     ollama pull qwen2.5:7b
     ```

> [!TIP]
> If you choose to pull a model size other than `qwen2.5:1.5b`, remember to update `OLLAMA_SUPERVISOR_MODEL` in your [.env](file:///c:/Users/Murali%20Krishna/Downloads/order_supervisor_project_full/order_supervisor_project/.env) file to match the model tag you downloaded.

*Note: If Ollama is offline or models are missing, the system will seamlessly use a local rule-based fallback decision matrix so your demo runs stably.*

---

## Part 5: Execute Services (4 Terminals Order)

Open 4 separate command prompts to run the Sentinel PoC, or use our pre-made scripts:

### Terminal 1: Start Temporal Server
*   **Option A (Automated)**: Double-click on **[scripts/run_temporal_server.bat](file:///c:/Users/Murali%20Krishna/Downloads/order_supervisor_project_full/order_supervisor_project/scripts/run_temporal_server.bat)**. This will automatically execute the locally downloaded `temporal.exe` from `temporal-cli`.
*   **Option B (Manual)**: Run the following in Command Prompt (if globally installed):
    ```cmd
    temporal server start-dev
    ```

### Terminal 2: Run Python Backend API
*   **Option A (Automated)**: Double-click on **[scripts/run_backend.bat](file:///c:/Users/Murali%20Krishna/Downloads/order_supervisor_project_full/order_supervisor_project/scripts/run_backend.bat)**.
*   **Option B (Manual)**:
    ```cmd
    cd backend
    python -m venv venv
    .\venv\Scripts\activate
    pip install -r requirements.txt
    python -m uvicorn app:app --reload --port 8000
    ```
    *Note: On launch, the database supervisor configuration presets are automatically seeded.*

### Terminal 3: Start Temporal Worker
*   **Option A (Automated)**: Double-click on **[scripts/run_worker.bat](file:///c:/Users/Murali%20Krishna/Downloads/order_supervisor_project_full/order_supervisor_project/scripts/run_worker.bat)**.
*   **Option B (Manual)**:
    ```cmd
    .\backend\venv\Scripts\activate
    python -m temporal.worker
    ```

### Terminal 4: Run Next.js Frontend App
*   **Option A (Automated)**: Double-click on **[scripts/run_frontend.bat](file:///c:/Users/Murali%20Krishna/Downloads/order_supervisor_project_full/order_supervisor_project/scripts/run_frontend.bat)** (runs `npm install` and starts server).
*   **Option B (Manual)**:
    ```cmd
    cd frontend
    npm install
    npm run dev
    ```

---

## Part 6: Run Verification Demo

1. Open your browser and navigate to **[http://localhost:3000](http://localhost:3000)**.
2. Select a supervisor template (e.g. *Standard Supervisor* or *Aggressive Escalation*), name the run, and click **Create and Run Order**.
3. Inspect details, then click event simulator buttons (e.g. **Payment Confirmed** or **Shipment Delayed**) to watch the pipeline wake up, take mock actions, rewrite memory, log reasoning summaries, and sleep again in real-time.


