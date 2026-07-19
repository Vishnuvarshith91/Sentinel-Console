from enum import Enum

class EventType(str, Enum):
    ORDER_CREATED = "order_created"
    PAYMENT_CONFIRMED = "payment_confirmed"
    PAYMENT_FAILED = "payment_failed"
    SHIPMENT_CREATED = "shipment_created"
    SHIPMENT_DELAYED = "shipment_delayed"
    CUSTOMER_MESSAGE_RECEIVED = "customer_message_received"
    REFUND_REQUESTED = "refund_requested"
    DELIVERED = "delivered"
    NO_UPDATE_FOR_N_HOURS = "no_update_for_n_hours"

class ActionType(str, Enum):
    MESSAGE_FULFILLMENT_TEAM = "message_fulfillment_team"
    MESSAGE_PAYMENTS_TEAM = "message_payments_team"
    MESSAGE_LOGISTICS_TEAM = "message_logistics_team"
    MESSAGE_CUSTOMER = "message_customer"
    CREATE_INTERNAL_NOTE = "create_internal_note"

