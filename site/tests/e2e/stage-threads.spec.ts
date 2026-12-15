import { readdirSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { inScope } from "./scope";

// Every published page, stepped to its end. modeling-method has its own owner and tests.
const routes = ["concepts", "questions"].flatMap((track) =>
  readdirSync(`src/app/${track}`, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== "modeling-method")
    .map((entry) => `/${track}/${entry.name}/`),
).filter(inScope);

// Rows move between boxes on these stages; they draw no connector or other open stroked path.
// idempotency-keys draws one level 16 px stub, under the 24 px floor below which a path is not measured.
const unwired = ["/concepts/catalogs/","/questions/exactly-once-kafka-to-warehouse/","/concepts/streaming-into-iceberg/","/concepts/flink-state-checkpoints/","/concepts/windows-and-stream-joins/","/concepts/event-time-watermarks/","/concepts/spark-structured-streaming/","/concepts/kafka-delivery-guarantees/","/questions/two-year-backfill/","/questions/late-clickstream-events/","/questions/duplicates-in-gold-table/","/concepts/spark-batch-shuffle/","/concepts/transformation-layers/","/concepts/airflow-dag-run/","/concepts/table-formats-compared/","/concepts/postgres-mvcc/","/concepts/hudi-timeline-and-file-groups/","/concepts/ingestion-patterns/","/concepts/sql-execution-performance/","/concepts/warehouse-storage-pruning/","/concepts/small-files-and-compaction/","/concepts/object-block-local-storage/","/concepts/storage-choices/","/concepts/distributed-systems/","/questions/customer-360/","/questions/iot-telemetry/","/questions/ecommerce-activity/","/concepts/clarifying-questions-and-pushback/","/concepts/back-of-envelope-sizing/","/concepts/kafka-partition-sizing/","/concepts/spark-joins-and-aqe/","/concepts/row-vs-columnar-formats/","/concepts/data-profiling-observers/","/concepts/skew-and-late-data-detection/","/concepts/constraint-enforcement/","/concepts/materialized-datasets/","/concepts/sorting-and-metadata-pruning/","/concepts/partitioning-and-bucketing/","/concepts/row-and-column-access/","/concepts/secrets-and-keyless-connections/","/concepts/anonymize-or-pseudonymize/","/concepts/concurrency-limits/","/concepts/encryption-and-envelope-keys/","/concepts/fan-in/","/concepts/job-sequencing-and-isolation/","/concepts/sessionization/","/concepts/envelopes-and-metadata-columns/", "/concepts/local-and-distributed-aggregation/","/concepts/enrichment-joins/","/concepts/transactional-writes/", "/concepts/idempotency-keys/","/concepts/replication-with-transformation/", "/concepts/readiness-markers-and-triggers/","/concepts/circuit-breaker/","/concepts/full-and-incremental-loads/","/concepts/events-and-semi-structured-data/", "/concepts/metrics-on-a-model/","/concepts/physical-layout-for-models/","/concepts/models-per-layer/", "/concepts/stalled-flow-sla-and-lag/", "/concepts/quality-dimension-checks/", "/concepts/iceberg-partition-evolution/","/concepts/late-data-into-closed-partitions/", "/concepts/windowed-deduplication/", "/concepts/ordered-delivery/", "/concepts/star-snowflake-obt-vault/", "/concepts/parquet-inside/", "/concepts/data-contracts/", "/concepts/pipeline-tests-write-audit-publish/", "/concepts/pipeline-observability-lineage/", "/concepts/freshness-volume-anomaly-checks/", "/concepts/streaming-monitoring/", "/concepts/reliability-and-recovery/", "/concepts/data-platform-layers/", "/concepts/query-engines-over-the-lake/","/concepts/governance-access-retention/", "/concepts/orchestration-at-platform-scale/", "/concepts/batch-stream-or-replay/", "/concepts/medallion-lakehouse/", "/concepts/cdc-to-lakehouse/","/concepts/realtime-analytics-serving/","/concepts/batch-elt-warehouse/","/questions/upstream-schema-change/","/questions/slow-pipeline-incident/","/questions/warehouse-bill-doubled/","/questions/revenue-table-quality-gate/","/questions/pipeline-observability-at-500/","/questions/delete-a-user-everywhere/","/questions/replicate-oltp-to-lake/","/questions/payment-fraud-signals/","/questions/food-delivery-metrics/","/questions/data-platform-for-new-company/","/questions/ad-click-aggregation/","/questions/dedup-a-million-events-per-second/","/questions/log-analytics-platform/","/questions/warehouse-migration-cutover/", "/concepts/hyperloglog-distinct-counts/", "/concepts/feature-stores-point-in-time/", "/concepts/heavy-hitters-and-quantiles/", "/concepts/olap-engines-clickhouse-druid-pinot/","/concepts/log-based-cdc/", "/questions/product-analytics-model/"];

/** Open stroked paths in a drawing that are ruled: an H, V or L run, or a curve that never leaves its chord. */
function ruled(page: Page) {
  return page.locator("main svg path").evaluateAll((paths) => {
    let measured = 0;
    const found = (paths as SVGPathElement[]).flatMap((path) => {
      const style = getComputedStyle(path);
      const d = path.getAttribute("d") ?? "";
      // Closed shapes and fills are not connectors, nor are icons and 24px label ticks.
      if (!path.getClientRects().length || style.visibility === "hidden" || style.stroke === "none" || style.fill !== "none") return [];
      if (/z/i.test(d) || path.getTotalLength() <= 24 || path.closest("button, .lucide")) return [];
      measured++;
      if (/[HVL]/i.test(d)) return [d];
      const length = path.getTotalLength();
      const a = path.getPointAtLength(0);
      const b = path.getPointAtLength(length);
      const chord = Math.hypot(b.x - a.x, b.y - a.y);
      let off = 0;
      for (let at = 0; at <= length; at += 4) {
        const p = path.getPointAtLength(at);
        off = Math.max(off, Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / chord);
      }
      return off < 1 ? [d] : [];
    });
    return { measured, found };
  });
}

for (const width of [1440, 390]) {
  for (const route of routes) {
    test(`stage on ${route} draws no ruled connector at ${width}`, async ({ page }) => {
      test.setTimeout(90_000); // the longest walkthrough has about 20 steps on a dev server
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      const next = page.getByRole("button", { name: /^next/i }).first();
      await page.goto(`${route}?view=interactive`, { waitUntil: "networkidle" });
      await expect(next).toBeVisible();
      const bad = new Set<string>();
      let measured = 0;
      const look = async () => {
        const seen = await ruled(page);
        measured += seen.measured;
        seen.found.forEach((d) => bad.add(d));
      };
      await look();
      for (let step = 0; step < 30 && (await next.isVisible()) && (await next.isEnabled()); step++) {
        await next.click();
        // Reduced motion is on, so only short transitions can still be running.
        await page.waitForFunction(() => !document.getAnimations().some((a) => a.playState === "running" && a.effect!.getComputedTiming().iterations !== Infinity));
        await look();
      }
      expect([...bad]).toEqual([]);
      expect(measured > 0, "stroked paths measured").toBe(!unwired.includes(route));
    });
  }
}
