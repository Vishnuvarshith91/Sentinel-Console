from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy.orm import Session
from database.session import SessionLocal
from database.models import SupervisorTemplate, Run, Event, ActivityLog, RunOutput, Base
from sqlalchemy import create_engine, desc
from backend.config import DATABASE_URL, TEMPORAL_ADDRESS
from temporal.workflows import OrderSupervisorWorkflow
from temporalio.client import Client
import uuid
import json
import logging

logger = logging.getLogger(__name__)

engine = create_engine(DATABASE_URL, future=True)
Base.metadata.create_all(bind=engine)

app = FastAPI(title="Offline AI Order Supervisor")

# Configure CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Startup DB seeding
@app.on_event("startup")
def startup_event():
    from database.seed import seed_db
    seed_db()

# Request schemas
class SupervisorIn(BaseModel):
    name: str
    system_prompt: str

class RunIn(BaseModel):
    supervisor_id: str
    order_id: str | None = None
    customer_name: str | None = None

class EventIn(BaseModel):
    event_type: str
    payload: dict

class InstructionIn(BaseModel):
    instruction_text: str

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

async def get_temporal_client():
    try:
        return await Client.connect(TEMPORAL_ADDRESS)
    except Exception as e:
        logger.error(f"Failed to connect to Temporal: {e}")
        return None

@app.get("/api/health")
def health():
    return {"status": "ok"}

# --- Supervisor Templates ---
@app.post("/api/supervisors")
def create_supervisor(payload: SupervisorIn, db: Session = Depends(get_db)):
    item = SupervisorTemplate(name=payload.name, system_prompt=payload.system_prompt)
    db.add(item)
    db.commit()
    db.refresh(item)
    return item

@app.get("/api/supervisors")
def list_supervisors(db: Session = Depends(get_db)):
    return db.query(SupervisorTemplate).all()

@app.get("/api/supervisors/{id}")
def get_supervisor(id: str, db: Session = Depends(get_db)):
    try:
        uuid_val = uuid.UUID(id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid UUID format")
        
    item = db.query(SupervisorTemplate).filter(SupervisorTemplate.id == uuid_val).first()
    if not item:
        raise HTTPException(status_code=404, detail="Supervisor template not found")
    return item

# --- Order Supervisor Runs ---
@app.post("/api/runs")
async def create_run(payload: RunIn, db: Session = Depends(get_db)):
    # 1. Resolve supervisor template
    try:
        supervisor_uuid = uuid.UUID(payload.supervisor_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid supervisor_id format")
        
    supervisor = db.query(SupervisorTemplate).filter(SupervisorTemplate.id == supervisor_uuid).first()
    if not supervisor:
        raise HTTPException(status_code=404, detail="Supervisor template not found")
        
    # 2. Assign defaults
    order_id = payload.order_id or f"ORD-{uuid.uuid4().hex[:6].upper()}"
    customer_name = payload.customer_name or "Demo Customer"
    
    # 3. Create run in database
    run_item = Run(
        order_id=order_id,
        customer_name=customer_name,
        supervisor_id=supervisor_uuid,
        status="active",
        current_state="created",
        sleep_state="awake",
        memory_summary="Order created. Awaiting payment."
    )
    db.add(run_item)
    db.commit()
    db.refresh(run_item)
    
    # 4. Trigger Temporal workflow
    temporal_client = await get_temporal_client()
    if temporal_client:
        try:
            await temporal_client.start_workflow(
                OrderSupervisorWorkflow.run,
                args=[str(run_item.id)],
                id=str(run_item.id),
                task_queue="order-supervisor"
            )
            # Log successful workflow start
            log = ActivityLog(
                run_id=run_item.id,
                activity_type="system_note",
                title="Workflow Started",
                content="Temporal workflow started successfully for order.",
                metadata_val={},
                created_by="system"
            )
            db.add(log)
            db.commit()
        except Exception as e:
            logger.error(f"Failed to start Temporal workflow: {e}")
            # Update status in db if workflow start failed and we want to reflect it
            run_item.status = "needs_attention"
            run_item.last_decision_summary = f"Temporal start failure: {e}"
            db.commit()
    else:
        run_item.status = "needs_attention"
        run_item.last_decision_summary = "Temporal server unreachable."
        db.commit()
        
    return run_item

@app.get("/api/runs")
def list_runs(db: Session = Depends(get_db)):
    return db.query(Run).order_by(desc(Run.created_at)).all()

@app.get("/api/runs/{run_id}")
def get_run(run_id: str, db: Session = Depends(get_db)):
    try:
        run_uuid = uuid.UUID(run_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid run_id format")
        
    run = db.query(Run).filter(Run.id == run_uuid).first()
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")
        
    output = db.query(RunOutput).filter(RunOutput.run_id == run_uuid).first()
    
    return {
        "run": run,
        "output": output
    }

@app.get("/api/runs/{run_id}/activities")
def get_run_activities(run_id: str, db: Session = Depends(get_db)):
    try:
        run_uuid = uuid.UUID(run_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid run_id format")
        
    activities = db.query(ActivityLog).filter(ActivityLog.run_id == run_uuid).order_by(ActivityLog.created_at.desc()).all()
    return activities

@app.post("/api/runs/{run_id}/events")
async def send_run_event(run_id: str, payload: EventIn, db: Session = Depends(get_db)):
    try:
        run_uuid = uuid.UUID(run_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid run_id format")
        
    run = db.query(Run).filter(Run.id == run_uuid).first()
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")
        
    # 1. Log event in Database
    event_rec = Event(
        run_id=run_uuid,
        event_type=payload.event_type,
        payload=payload.payload
    )
    db.add(event_rec)
    db.commit()
    
    # 2. Signal Temporal workflow
    temporal_client = await get_temporal_client()
    if temporal_client:
        try:
            handle = temporal_client.get_workflow_handle(run_id)
            await handle.signal(
                OrderSupervisorWorkflow.signal_event,
                {
                    "event_type": payload.event_type,
                    "payload": payload.payload
                }
            )
            return {"status": "event signaled", "event_id": str(event_rec.id)}
        except Exception as e:
            logger.error(f"Failed to signal event to workflow {run_id}: {e}")
            raise HTTPException(status_code=500, detail=f"Failed to signal workflow: {e}")
    else:
        raise HTTPException(status_code=503, detail="Temporal server unreachable")

@app.post("/api/runs/{run_id}/instructions")
async def send_run_instruction(run_id: str, payload: InstructionIn, db: Session = Depends(get_db)):
    try:
        run_uuid = uuid.UUID(run_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid run_id format")
        
    run = db.query(Run).filter(Run.id == run_uuid).first()
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")
        
    # Update latest instruction in database
    run.latest_instruction = payload.instruction_text
    db.commit()
    
    # Signal Temporal workflow
    temporal_client = await get_temporal_client()
    if temporal_client:
        try:
            handle = temporal_client.get_workflow_handle(run_id)
            await handle.signal(
                OrderSupervisorWorkflow.signal_instruction,
                payload.instruction_text
            )
            return {"status": "instruction signaled"}
        except Exception as e:
            logger.error(f"Failed to signal instruction to workflow {run_id}: {e}")
            raise HTTPException(status_code=500, detail=f"Failed to signal workflow: {e}")
    else:
        raise HTTPException(status_code=503, detail="Temporal server unreachable")

@app.post("/api/runs/{run_id}/interrupt")
async def pause_run(run_id: str, db: Session = Depends(get_db)):
    try:
        run_uuid = uuid.UUID(run_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid run_id format")
        
    run = db.query(Run).filter(Run.id == run_uuid).first()
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")
        
    run.is_paused = True
    run.status = "paused"
    db.commit()
    
    temporal_client = await get_temporal_client()
    if temporal_client:
        try:
            handle = temporal_client.get_workflow_handle(run_id)
            await handle.signal(OrderSupervisorWorkflow.signal_pause)
            return {"status": "paused"}
        except Exception as e:
            logger.error(f"Failed to signal pause to workflow {run_id}: {e}")
            
    return {"status": "paused locally"}

@app.post("/api/runs/{run_id}/resume")
async def resume_run(run_id: str, db: Session = Depends(get_db)):
    try:
        run_uuid = uuid.UUID(run_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid run_id format")
        
    run = db.query(Run).filter(Run.id == run_uuid).first()
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")
        
    run.is_paused = False
    run.status = "active"
    db.commit()
    
    temporal_client = await get_temporal_client()
    if temporal_client:
        try:
            handle = temporal_client.get_workflow_handle(run_id)
            await handle.signal(OrderSupervisorWorkflow.signal_resume)
            return {"status": "resumed"}
        except Exception as e:
            logger.error(f"Failed to signal resume to workflow {run_id}: {e}")
            
    return {"status": "resumed locally"}

@app.post("/api/runs/{run_id}/terminate")
async def terminate_run(run_id: str, db: Session = Depends(get_db)):
    try:
        run_uuid = uuid.UUID(run_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid run_id format")
        
    run = db.query(Run).filter(Run.id == run_uuid).first()
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")
        
    run.status = "terminated"
    db.commit()
    
    temporal_client = await get_temporal_client()
    if temporal_client:
        try:
            handle = temporal_client.get_workflow_handle(run_id)
            await handle.signal(OrderSupervisorWorkflow.signal_terminate)
            return {"status": "terminated"}
        except Exception as e:
            logger.error(f"Failed to signal terminate to workflow {run_id}: {e}")
            
    return {"status": "terminated locally"}

@app.delete("/api/runs/{run_id}")
async def delete_run(run_id: str, db: Session = Depends(get_db)):
    try:
        run_uuid = uuid.UUID(run_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid run_id format")
        
    run = db.query(Run).filter(Run.id == run_uuid).first()
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")
        
    # Cascade deletes all activity_logs, events, and run_outputs due to db ForeignKey constraints
    db.delete(run)
    db.commit()
    
    # Attempt to terminate the workflow in Temporal
    temporal_client = await get_temporal_client()
    if temporal_client:
        try:
            handle = temporal_client.get_workflow_handle(run_id)
            await handle.terminate(reason="Run deleted from dashboard")
        except Exception:
            pass
            
    return {"status": "deleted"}