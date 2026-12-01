-- Source table, its publication-ready identity, and the keyed sink the consumer writes.
CREATE TABLE public.orders (
    order_id text PRIMARY KEY,
    customer_id text NOT NULL,
    amount numeric(10, 2) NOT NULL,
    currency text NOT NULL,
    status text NOT NULL
);
-- FULL: delete events carry the whole prior row, not only the key.
ALTER TABLE public.orders REPLICA IDENTITY FULL;
CREATE SCHEMA sink;
CREATE TABLE sink.orders (LIKE public.orders INCLUDING ALL);
