-- The same rows into each layout, in start-time order.
INSERT INTO plain.fct_ride SELECT * FROM layout.ride ORDER BY started_at;
INSERT INTO monthly.fct_ride SELECT * FROM layout.ride ORDER BY started_at;
INSERT INTO monthly_indexed.fct_ride SELECT * FROM layout.ride ORDER BY started_at;
ANALYZE;
