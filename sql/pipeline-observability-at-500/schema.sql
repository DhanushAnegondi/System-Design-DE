CREATE TABLE pipelines (
    pipeline_id VARCHAR PRIMARY KEY,
    team VARCHAR NOT NULL,
    tier INTEGER NOT NULL CHECK (tier IN (1, 2, 3)),
    period INTERVAL NOT NULL,
    due_after INTERVAL NOT NULL,
    active BOOLEAN NOT NULL,
    page_tier INTEGER
);

CREATE TABLE dependencies (
    upstream_id VARCHAR NOT NULL,
    downstream_id VARCHAR NOT NULL,
    PRIMARY KEY (upstream_id, downstream_id)
);

CREATE TABLE expectations (
    pipeline_id VARCHAR NOT NULL,
    period_start TIMESTAMP NOT NULL,
    period_end TIMESTAMP NOT NULL,
    due_at TIMESTAMP NOT NULL,
    delivered_at TIMESTAMP,
    waived_at TIMESTAMP,
    waived_by VARCHAR,
    waive_reason VARCHAR,
    PRIMARY KEY (pipeline_id, period_start, period_end),
    CHECK (waived_at IS NULL OR (waived_by IS NOT NULL AND waive_reason IS NOT NULL))
);

CREATE TABLE alerts (
    pipeline_id VARCHAR PRIMARY KEY,
    page_tier INTEGER NOT NULL,
    since TIMESTAMP NOT NULL,
    opened_at TIMESTAMP NOT NULL,
    notified_at TIMESTAMP,
    closed_at TIMESTAMP,
    close_reason VARCHAR
);
