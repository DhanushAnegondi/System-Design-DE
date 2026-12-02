-- step: counts
SELECT (SELECT count(*) FROM day_rows) AS raw,
    (SELECT count(*) FROM checked WHERE reason IS NOT NULL) AS rejected,
    (SELECT count(*) FROM checked WHERE reason IS NULL) AS passed,
    (SELECT count(*) FROM checked WHERE reason IS NULL)
        - (SELECT count(*) FROM cleaned) AS repeats,
    (SELECT count(*) FROM held_rows) AS held,
    (SELECT count(*) FROM accepted) AS accepted;

-- step: check
-- Any RAISE aborts the transaction, so nothing of this attempt is published.
DO $$
DECLARE
    raw bigint := (SELECT count(*) FROM day_rows);
    rejected bigint := (SELECT count(*) FROM checked WHERE reason IS NOT NULL);
    rows_in bigint := (SELECT count(*) FROM accepted);
    rows_out bigint := (SELECT count(*) FROM joined);
BEGIN
    IF raw = 0 THEN
        RAISE EXCEPTION 'empty day';
    END IF;
    IF rejected * 2 > raw THEN
        RAISE EXCEPTION 'too many rejects: % of %', rejected, raw;
    END IF;
    IF rows_in = 0 THEN
        RAISE EXCEPTION 'no accepted rides';
    END IF;
    IF (SELECT count(*) FROM checked) <> raw THEN
        RAISE EXCEPTION 'rows lost in validation';
    END IF;
    IF rows_out <> rows_in THEN
        RAISE EXCEPTION 'join changed the row count: % in, % out', rows_in, rows_out;
    END IF;
    IF EXISTS (SELECT 1 FROM b4.stations GROUP BY station_id HAVING count(*) > 1) THEN
        RAISE EXCEPTION 'station id appears twice';
    END IF;
    IF coalesce((SELECT sum(rides) FROM day_totals), 0) <> rows_in OR EXISTS (
        SELECT CASE WHEN station_id IN (SELECT station_id FROM b4.stations)
                   THEN station_id ELSE 'unknown' END,
            count(*)::int, sum(fare)
        FROM accepted GROUP BY 1
        EXCEPT
        SELECT station_key, rides, revenue FROM day_totals
    ) THEN
        RAISE EXCEPTION 'totals differ from the accepted rows';
    END IF;
END $$;
