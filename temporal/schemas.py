from enum import Enum

class RunStatus(str, Enum):
    ACTIVE = "active"
    SLEEPING = "sleeping"
    PAUSED = "paused"
    COMPLETED = "completed"
    TERMINATED = "terminated"
    NEEDS_ATTENTION = "needs_attention"

class SleepState(str, Enum):
    AWAKE = "awake"
    SLEEPING_UNTIL_TIME = "sleeping_until_time"
    SLEEPING_UNTIL_SIGNAL = "sleeping_until_signal"
    PAUSED = "paused"