import asyncio
from temporalio.client import Client
from temporalio.worker import Worker
from temporal.workflows import OrderSupervisorWorkflow
from temporal.activities import (
    db_log_activity,
    db_update_run,
    db_save_output,
    run_classifier,
    run_supervisor,
    execute_business_action,
)

async def main():
    client = await Client.connect("localhost:7233")
    worker = Worker(
        client,
        task_queue="order-supervisor",
        workflows=[OrderSupervisorWorkflow],
        activities=[
            db_log_activity,
            db_update_run,
            db_save_output,
            run_classifier,
            run_supervisor,
            execute_business_action,
        ],
    )
    await worker.run()

if __name__ == "__main__":
    asyncio.run(main())