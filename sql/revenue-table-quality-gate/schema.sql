-- DuckDB form of the tables in content/claims/g12.md. Money is whole pence in BIGINT.
CREATE TABLE manifest_lines (
  day DATE, revision INTEGER, line_id VARCHAR, currency VARCHAR, amount_minor BIGINT,
  PRIMARY KEY (day, revision, line_id)
);
CREATE TABLE control_totals (
  day DATE, revision INTEGER, currency VARCHAR, line_count BIGINT, total_minor BIGINT,
  PRIMARY KEY (day, revision, currency)
);
CREATE TABLE staged_lines (
  attempt_id VARCHAR, day DATE, revision INTEGER, line_id VARCHAR, kind VARCHAR,
  currency VARCHAR, amount_minor BIGINT
);
CREATE TABLE gate_results (
  attempt_id VARCHAR, day DATE, revision INTEGER, check_name VARCHAR, failing BIGINT,
  PRIMARY KEY (attempt_id, check_name)
);
CREATE TABLE approvals (attempt_id VARCHAR, replaces_revision INTEGER, approver VARCHAR, reason VARCHAR);
CREATE TABLE publications (day DATE PRIMARY KEY, revision INTEGER, attempt_id VARCHAR, publish_id VARCHAR);
CREATE TABLE revenue_daily (
  day DATE, currency VARCHAR, line_count BIGINT, total_minor BIGINT,
  PRIMARY KEY (day, currency)
);
CREATE TABLE outbox (publish_id VARCHAR, day DATE, revision INTEGER, attempt_id VARCHAR, sent_at TIMESTAMP);
CREATE TABLE reviews (day DATE, revision INTEGER, reason VARCHAR, opened_at TIMESTAMP);
