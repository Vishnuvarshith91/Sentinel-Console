CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS supervisor_templates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(120) NOT NULL,
    system_prompt TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS runs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id VARCHAR(100) UNIQUE NOT NULL,
    customer_name VARCHAR(120) NOT NULL,
    supervisor_id UUID NOT NULL REFERENCES supervisor_templates(id),
    status VARCHAR(32) NOT NULL DEFAULT 'active',
    current_state VARCHAR(64) NOT NULL DEFAULT 'created',
    sleep_state VARCHAR(64) NOT NULL DEFAULT 'awake',
    next_wake_up_at TIMESTAMPTZ NULL,
    last_decision_summary TEXT NULL,
    memory_summary TEXT NULL,
    latest_instruction TEXT NULL,
    is_paused BOOLEAN NOT NULL DEFAULT FALSE,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    run_id UUID NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
    event_type VARCHAR(80) NOT NULL,
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS activity_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    run_id UUID NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
    activity_type VARCHAR(80) NOT NULL,
    title VARCHAR(120) NOT NULL,
    content TEXT NOT NULL,
    metadata JSONB NOT NULL,
    created_by VARCHAR(80) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS run_outputs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    run_id UUID UNIQUE NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
    final_summary TEXT NOT NULL,
    important_actions JSONB NOT NULL,
    key_learnings TEXT NOT NULL,
    feedback_recommendations TEXT NOT NULL,
    completed_reason TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);