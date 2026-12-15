-- step: top_k
SELECT
    approx_top_k(tag, 20) AS estimated_top_k,
    (SELECT list(tag ORDER BY n DESC, tag DESC)
     FROM (SELECT tag, count(*) AS n FROM events GROUP BY tag ORDER BY n DESC, tag DESC LIMIT 20))
        AS exact_top_k
FROM events;

-- step: quantiles
SELECT
    quantile_cont(latency_ms, 0.99) AS exact_p99,
    approx_quantile(latency_ms, 0.99) AS estimated_p99
FROM events;
