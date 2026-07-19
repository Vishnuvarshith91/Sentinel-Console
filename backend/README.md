# Sentinel Console: Backend Control Plane

The `backend/` directory contains the FastAPI control plane application. It handles REST requests from the Next.js frontend, manages local database states via SQLAlchemy, runs startup seed scripts, and interfaces with the Temporal service to trigger workflows and transmit operational signals.

---

## 1. Component Architecture & Design

The backend is constructed using a standard FastAPI structure designed to be lightweight and stateless:

```
backend/
├── app.py              # Main API server routes, CORS configuration, & event handlers
├── config.py           # Environment variables configuration loader and validator
├── main.py             # Entrypoint script (import app)
└── requirements.txt    # Python dependencies for the backend and database layers
```

### Key Architectural Behaviors:
* **Asynchronous Integration**: Uses FastAPI's `async def` and the asynchronous `temporalio.client.Client` connection to avoid blocking threads when routing events to the orchestration engine.
* **ORM Session Management**: Manages transaction scopes using SQLAlchemy's `SessionLocal` dependency injection pattern (`get_db`), ensuring connection pool stability.
* **Auto-Seeding**: During startup, the FastAPI app automatically calls `database.seed.seed_db()` to seed the default supervisor templates (`Standard Supervisor`, `Aggressive Escalation`, and `Customer-Safe Review`) if the template tables are empty.

---

## 2. Configuration Settings (`config.py`)

All configuration is loaded dynamically from the root `.env` file using `dotenv`. The table below lists all settings:

| Parameter | Environment Variable | Default Value | Description |
| :--- | :--- | :--- | :--- |
| **Database Connection** | `DATABASE_URL` | `postgresql+psycopg://postgres:postgres@localhost:5432/order_supervisor` | Connection string for PostgreSQL. Automatically mapped to use `psycopg` v3. |
| **Temporal Address** | `TEMPORAL_ADDRESS` | `localhost:7233` | Address of the target Temporal server cluster. |
| **Ollama API URL** | `OLLAMA_BASE_URL` | `http://localhost:11434` | Endpoint of the running Ollama local instance. |
| **Classifier Model** | `OLLAMA_CLASSIFIER_MODEL` | `tinyllama` | Target model name in Ollama for classifying incoming events. |
| **Supervisor Model** | `OLLAMA_SUPERVISOR_MODEL` | `qwen2.5:1.5b` | Target model name in Ollama for supervisor reasoning. |

---

## 3. Installation & Run Guidelines

### Dependencies
The backend requires the libraries listed in [requirements.txt](file:///c:/Users/Murali%20Krishna/Downloads/order_supervisor_project_full/order_supervisor_project/backend/requirements.txt):
* `fastapi` & `uvicorn` (Web Server)
* `sqlalchemy` (ORM)
* `psycopg[binary]` (PostgreSQL driver)
* `pydantic` (Data parsing and validation)
* `temporalio` (Temporal Python client connection library)
* `python-dotenv` (Local environment variables parsing)

### Setup steps:
1. Ensure the parent directory's `.env` configuration file contains a valid `DATABASE_URL` matching your running database credentials.
2. Activate your virtual environment and install the required modules:
   ```bash
   python -m venv venv
   # Windows:
   .\venv\Scripts\activate
   # macOS/Linux:
   source venv/bin/activate

   pip install -r requirements.txt
   ```
3. Run the development server with hot-reload enabled:
   ```bash
   python -m uvicorn app:app --reload --port 8000
   ```

---

## 4. Troubleshooting & FAQ

#### Q: The server starts up but immediately fails with `sqlalchemy.exc.OperationalError`?
* **A**: The PostgreSQL database server is either down or the credentials configured in `DATABASE_URL` are incorrect. Verify that PostgreSQL is running, port `5432` is open, and a database named `order_supervisor` exists.

#### Q: Runs have a status of `needs_attention` after creation?
* **A**: The FastAPI server successfully saved the run to the database, but was unable to reach the Temporal server at `TEMPORAL_ADDRESS` to initialize the workflow. Make sure `temporal server start-dev` is active and running in a background process.

#### Q: How do I access the interactive API docs?
* **A**: FastAPI automatically generates swagger documentation. Navigate to [http://localhost:8000/docs](http://localhost:8000/docs) in your browser when the server is active.
