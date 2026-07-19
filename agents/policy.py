def should_wake(event_type: str) -> bool:
    # Wake main agent on important events, sleep/defer on minor ones (like shipment_created)
    wake_events = {
        "order_created",
        "payment_confirmed",
        "payment_failed",
        "shipment_delayed",
        "customer_message_received",
        "refund_requested",
        "delivered",
        "no_update_for_n_hours"
    }
    return event_type in wake_events

