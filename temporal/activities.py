from temporalio import activity
from database.session import SessionLocal
from database.models import Run, ActivityLog, RunOutput
import agents.ollama_client as ollama
import uuid
import datetime
import json
import logging

logger = logging.getLogger(__name__)

@activity.defn
async def db_log_activity(
    run_id_str: str,
    activity_type: str,
    title: str,
    content: str,
    metadata_val: dict,
    created_by: str
) -> bool:
    try:
        run_uuid = uuid.UUID(run_id_str)
        db = SessionLocal()
        try:
            log_entry = ActivityLog(
                run_id=run_uuid,
                activity_type=activity_type,
                title=title,
                content=content,
                metadata_val=metadata_val,
                created_by=created_by
            )
            db.add(log_entry)
            db.commit()
            return True
        finally:
            db.close()
    except Exception as e:
        logger.error(f"Error in db_log_activity: {e}")
        return False

@activity.defn
async def db_update_run(
    run_id_str: str,
    status: str,
    current_state: str,
    sleep_state: str,
    next_wake_up_at_iso: str | None,
    last_decision_summary: str | None,
    memory_summary: str | None,
    latest_instruction: str | None,
    is_paused: bool,
    completed_at_iso: str | None
) -> bool:
    try:
        run_uuid = uuid.UUID(run_id_str)
        db = SessionLocal()
        try:
            run_rec = db.query(Run).filter(Run.id == run_uuid).first()
            if run_rec:
                run_rec.status = status
                run_rec.current_state = current_state
                run_rec.sleep_state = sleep_state
                
                if next_wake_up_at_iso:
                    run_rec.next_wake_up_at = datetime.datetime.fromisoformat(next_wake_up_at_iso)
                else:
                    run_rec.next_wake_up_at = None
                    
                run_rec.last_decision_summary = last_decision_summary
                run_rec.memory_summary = memory_summary
                run_rec.latest_instruction = latest_instruction
                run_rec.is_paused = is_paused
                
                if completed_at_iso:
                    run_rec.completed_at = datetime.datetime.fromisoformat(completed_at_iso)
                else:
                    run_rec.completed_at = None
                
                run_rec.updated_at = datetime.datetime.now(datetime.timezone.utc)
                db.commit()
                return True
            return False
        finally:
            db.close()
    except Exception as e:
        logger.error(f"Error in db_update_run: {e}")
        return False

@activity.defn
async def db_save_output(
    run_id_str: str,
    final_summary: str,
    important_actions: dict,
    key_learnings: str,
    feedback_recommendations: str,
    completed_reason: str
) -> bool:
    try:
        run_uuid = uuid.UUID(run_id_str)
        db = SessionLocal()
        try:
            output_rec = RunOutput(
                run_id=run_uuid,
                final_summary=final_summary,
                important_actions=important_actions,
                key_learnings=key_learnings,
                feedback_recommendations=feedback_recommendations,
                completed_reason=completed_reason
            )
            db.add(output_rec)
            
            run_rec = db.query(Run).filter(Run.id == run_uuid).first()
            if run_rec:
                run_rec.status = "completed"
                run_rec.completed_at = datetime.datetime.now(datetime.timezone.utc)
                run_rec.updated_at = datetime.datetime.now(datetime.timezone.utc)
            
            db.commit()
            return True
        finally:
            db.close()
    except Exception as e:
        logger.error(f"Error in db_save_output: {e}")
        return False

@activity.defn
async def run_classifier(event_type: str, payload: dict, guidance: str | None) -> dict:
    return ollama.classify_event(event_type, payload, guidance)

@activity.defn
async def run_supervisor(context: dict) -> dict:
    return ollama.supervise(context)

@activity.defn
async def execute_business_action(run_id_str: str, action: str, details_str: str) -> dict:
    # Parse action details
    try:
        details = json.loads(details_str)
    except:
        details = {"details": details_str}

    # Simulate delay / action execution
    result = {
        "success": True,
        "executed_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "action": action,
        "details": details
    }
    
    # Write to activity log
    run_uuid = uuid.UUID(run_id_str)
    db = SessionLocal()
    try:
        log_entry = ActivityLog(
            run_id=run_uuid,
            activity_type="agent_action",
            title=f"Action: {action}",
            content=f"Executed tool action successfully. Parameter: {details.get('text', '') or details.get('note', '') or details}",
            metadata_val=result,
            created_by="supervisor_agent"
        )
        db.add(log_entry)
        db.commit()
    finally:
        db.close()
        
    return result