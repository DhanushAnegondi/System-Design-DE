-- step: insert_charge
INSERT INTO p10.charges VALUES (%(charge_id)s, %(night)s, %(ride_id)s, %(amount_cents)s);

-- step: insert_total
INSERT INTO p10.night_total VALUES (%(night)s, %(total_cents)s, %(charges)s);

-- step: record_run
INSERT INTO p10.bill_run VALUES (%(night)s, %(input_hash)s)
ON CONFLICT DO NOTHING
RETURNING night;

-- step: stored_hash
SELECT input_hash FROM p10.bill_run WHERE night = %(night)s;

-- step: counts
SELECT (SELECT count(*) FROM p10.charges),
       (SELECT count(*) FROM p10.night_total),
       (SELECT count(*) FROM p10.bill_run);

-- step: report_charges
SELECT charge_id, amount_cents FROM p10.charges WHERE night = %(night)s ORDER BY charge_id;

-- step: report_total
SELECT total_cents, charges FROM p10.night_total WHERE night = %(night)s;

-- step: waiting
SELECT wait_event_type, wait_event FROM pg_stat_activity WHERE pid = %(pid)s;

-- step: empty
TRUNCATE p10.charges, p10.night_total, p10.bill_run;
