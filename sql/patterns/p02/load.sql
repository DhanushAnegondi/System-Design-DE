-- The copy side. Each run replaces the tables inside one transaction.
-- step: delete_riders
DELETE FROM p02_tgt.riders_masked;
-- step: delete_tickets
DELETE FROM p02_tgt.tickets_masked;
-- step: insert_rider
INSERT INTO p02_tgt.riders_masked (rider_id, email_token, phone_last2, birth_year, home_zone)
VALUES (%s, %s, %s, %s, %s);
-- step: insert_ticket
INSERT INTO p02_tgt.tickets_masked (ticket_id, email_token, topic) VALUES (%s, %s, %s);
-- step: delete_asis
DELETE FROM p02_tgt.riders_asis;
-- No column list: a column added to the source makes this fail.
-- step: copy_asis
INSERT INTO p02_tgt.riders_asis SELECT * FROM p02_src.riders;
-- step: read_asis
SELECT * FROM p02_tgt.riders_asis ORDER BY rider_id;
-- step: read_riders
SELECT * FROM p02_tgt.riders_masked ORDER BY rider_id;
-- step: read_tickets
SELECT * FROM p02_tgt.tickets_masked ORDER BY ticket_id;
-- step: join_tokens
SELECT t.ticket_id, r.rider_id
FROM p02_tgt.tickets_masked t
JOIN p02_tgt.riders_masked r USING (email_token)
ORDER BY t.ticket_id;
-- step: as_analyst
SET ROLE p02_analyst;
-- step: reset_role
RESET ROLE;
-- step: read_view
SELECT * FROM p02_tgt.riders_view ORDER BY rider_id;
-- step: read_table
SELECT * FROM p02_tgt.riders_asis ORDER BY rider_id;
