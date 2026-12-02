CREATE TABLE points_no_key (
    entry_id    int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id    text NOT NULL,
    customer_id text NOT NULL,
    points      int  NOT NULL
);

CREATE TABLE points_ledger (
    idempotency_key text PRIMARY KEY,
    order_id        text NOT NULL,
    customer_id     text NOT NULL,
    points          int  NOT NULL
);
