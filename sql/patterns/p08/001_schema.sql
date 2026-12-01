DROP SCHEMA IF EXISTS merge CASCADE;
CREATE SCHEMA merge;

CREATE TABLE merge.stock_current (
    store_id text NOT NULL,
    product text NOT NULL,
    qty integer,
    source_version integer NOT NULL,
    deleted boolean NOT NULL,
    PRIMARY KEY (store_id, product)
);

CREATE TABLE merge.merge_run (
    run_no integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    batch_id text NOT NULL,
    input_hash text NOT NULL,
    status text NOT NULL CHECK (status IN ('applied', 'undone'))
);

-- One applied run per batch ID; undone runs stay on record.
CREATE UNIQUE INDEX merge_run_one_applied ON merge.merge_run (batch_id)
WHERE status = 'applied';

CREATE TABLE merge.merge_before (
    run_no integer NOT NULL REFERENCES merge.merge_run,
    store_id text NOT NULL,
    product text NOT NULL,
    existed boolean NOT NULL,
    qty integer,
    source_version integer,
    deleted boolean,
    PRIMARY KEY (run_no, store_id, product)
);

CREATE TABLE merge.run_outcome (
    run_no integer NOT NULL REFERENCES merge.merge_run,
    input_no integer NOT NULL,
    outcome text NOT NULL,
    PRIMARY KEY (run_no, input_no)
);

CREATE TABLE merge.seed_change (
    input_no integer PRIMARY KEY,
    store_id text NOT NULL,
    product text NOT NULL,
    qty integer NOT NULL,
    source_version integer NOT NULL
);
