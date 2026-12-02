CREATE TABLE expected_loads (
    feed VARCHAR,
    data_day DATE,
    due_at TIMESTAMP NOT NULL,
    PRIMARY KEY (feed, data_day)
);

CREATE TABLE load_runs (
    feed VARCHAR,
    data_day DATE,
    attempt INTEGER,
    status VARCHAR NOT NULL CHECK (status IN ('running', 'success', 'failed')),
    finished_at TIMESTAMP,
    row_count BIGINT,
    newest_event_at TIMESTAMP,
    PRIMARY KEY (feed, data_day, attempt),
    CHECK (status <> 'success' OR (row_count IS NOT NULL AND finished_at IS NOT NULL))
);
