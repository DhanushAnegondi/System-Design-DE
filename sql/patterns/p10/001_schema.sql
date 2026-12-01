DROP SCHEMA IF EXISTS p10 CASCADE;
CREATE SCHEMA p10;

-- No unique key on ride_id or charge_id: a second run without the run record bills again.
CREATE TABLE p10.charges (
    charge_id text NOT NULL,
    night date NOT NULL,
    ride_id text NOT NULL,
    amount_cents int NOT NULL CHECK (amount_cents >= 0)
);
CREATE TABLE p10.night_total (night date NOT NULL, total_cents int NOT NULL, charges int NOT NULL);
CREATE TABLE p10.bill_run (night date PRIMARY KEY, input_hash text NOT NULL);
