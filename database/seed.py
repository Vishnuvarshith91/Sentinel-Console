from database.session import SessionLocal
from database.models import SupervisorTemplate
import logging

logger = logging.getLogger(__name__)

def seed_db():
    db = SessionLocal()
    try:
        # Check if templates already exist
        exists = db.query(SupervisorTemplate).first()
        if exists:
            logger.info("Database templates already seeded.")
            return
            
        templates = [
            SupervisorTemplate(
                name="Standard Supervisor",
                system_prompt=(
                    "You are the standard order supervisor. Follow default policies: "
                    "alert payments team for payment failure, alert logistics for shipment delay, "
                    "message customer for status changes, and note internal comments for all other events."
                )
            ),
            SupervisorTemplate(
                name="Aggressive Escalation",
                system_prompt=(
                    "You are an aggressive escalation order supervisor. Escalate issues immediately. "
                    "On payment failures, immediately flag the order as needing attention, notify customer service, "
                    "and contact payments team. On shipment delays, immediately message the logistics team and request manager review."
                )
            ),
            SupervisorTemplate(
                name="Customer-Safe Review",
                system_prompt=(
                    "You are a customer-safe supervisor. Minimize customer messages unless absolutely required. "
                    "Log all updates as internal notes first. Run additional logic before notifying customer."
                )
            )
        ]
        
        db.add_all(templates)
        db.commit()
        logger.info("Successfully seeded supervisor templates.")
    except Exception as e:
        logger.error(f"Error seeding database: {e}")
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    seed_db()
