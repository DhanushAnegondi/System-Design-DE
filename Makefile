# Targets: docs/plan/04-data-and-engines.md section 4. The repo path has spaces and
# parentheses, so every path built from $(CURDIR) stays quoted.
NOT_BUILT := check site-build results

.PHONY: doctor setup test run-report data capture-pg capture-iceberg capture capture-delta capture-kafka capture-cdc traces estimate buckets site-data $(NOT_BUILT)

doctor:
	uv run python "$(CURDIR)/scripts/doctor.py"

setup:
	uv sync
	cd "$(CURDIR)/site" && npm ci

test:
	uv run pytest

# RUNS=<path> picks a log; without it the script takes the newest ledger/<date>/runs.jsonl.
# ALL=1 reports every ledger run with per-model totals.
run-report:
	@uv run python "$(CURDIR)/scripts/run_report.py" $(if $(RUNS),"$(RUNS)") $(if $(ALL),--all)

# CASE=orders is required; OUT=<dir> overrides data/orders/generated.
data:
	$(if $(filter orders,$(CASE)),,$(error usage: make data CASE=orders [OUT=DIR]))
	uv run python "$(CURDIR)/scripts/generate_orders.py" $(if $(OUT),--out "$(OUT)")

# Needs Docker: starts Postgres, captures, stops it. OUT=<dir> overrides data/orders/captured.
capture-pg:
	@uv run python "$(CURDIR)/scripts/capture_pg.py" $(if $(OUT),--out "$(OUT)")

# Needs Docker (Spark checks). OUT=<dir> overrides data/orders/captured; the extracts are still read from there.
capture-iceberg:
	@uv run python "$(CURDIR)/scripts/capture_iceberg.py" $(if $(OUT),--out "$(OUT)")

# Both runs; with OUT the second one reads the extracts the first one wrote.
capture: capture-pg
	@uv run python "$(CURDIR)/scripts/capture_iceberg.py" $(if $(OUT),--captured "$(OUT)" --out "$(OUT)")

# CAPTIONS=<dir> and OUT=<dir> override data/orders/captions and data/orders/captured/traces.
traces:
	@uv run python "$(CURDIR)/scripts/build_traces.py" $(if $(CAPTIONS),--captions "$(CAPTIONS)") $(if $(OUT),--out "$(OUT)")

estimate:
	@uv run python "$(CURDIR)/scripts/estimate.py"

# The committed orders placed by PyIceberg's bucket[N] transform (partitioning page).
buckets:
	@uv run python "$(CURDIR)/scripts/bucket_orders.py"

# OUT=<dir> overrides site/src/generated; the TypeScript types are written for the default folder only.
site-data:
	@uv run python "$(CURDIR)/scripts/site_data.py" $(if $(OUT),--out "$(OUT)")
	$(if $(OUT),,npm --prefix "$(CURDIR)/site" run gen:types)

$(NOT_BUILT):
	@uv run python -c "import sys; print('$@: not built'); sys.exit(2)"

# No Docker. CAPTURED supplies extracts; OUT holds the Delta capture and warehouse.
capture-delta:
	@uv run python "$(CURDIR)/scripts/capture_delta.py" $(if $(CAPTURED),--captured "$(CAPTURED)") $(if $(OUT),--out "$(OUT)")

# Needs Docker: starts one Kafka node, captures, removes it. OUT=<dir> overrides the capture folder.
capture-kafka:
	@uv run python "$(CURDIR)/scripts/capture_kafka.py" $(if $(OUT),--out "$(OUT)")

# Needs Docker: starts Postgres, Kafka and Debezium, captures, removes them. OUT=<dir> overrides the folder.
capture-cdc:
	@uv run python "$(CURDIR)/scripts/capture_cdc.py" $(if $(OUT),--out "$(OUT)")
