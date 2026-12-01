CREATE TABLE runs (
    run_id VARCHAR PRIMARY KEY,
    job VARCHAR NOT NULL,
    data_day DATE NOT NULL,
    attempt INTEGER NOT NULL,
    status VARCHAR NOT NULL CHECK (status IN ('running', 'success', 'failed')),
    started_at TIMESTAMP NOT NULL,
    heartbeat_at TIMESTAMP NOT NULL,
    finished_at TIMESTAMP,
    rows_in BIGINT,
    rows_out BIGINT,
    code_version VARCHAR NOT NULL,
    error VARCHAR,
    UNIQUE (job, data_day, attempt)
);

CREATE TABLE run_inputs (run_id VARCHAR NOT NULL, dataset VARCHAR NOT NULL);
CREATE TABLE run_outputs (run_id VARCHAR NOT NULL, dataset VARCHAR NOT NULL);

CREATE TABLE alerts (
    job VARCHAR,
    data_day DATE,
    kind VARCHAR,
    opened_at TIMESTAMP NOT NULL,
    notified_at TIMESTAMP,
    closed_at TIMESTAMP,
    PRIMARY KEY (job, data_day, kind)
);
