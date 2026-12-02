DROP SCHEMA IF EXISTS shop CASCADE;
CREATE SCHEMA shop;
CREATE TABLE shop.orders (
    order_id int PRIMARY KEY,
    status text NOT NULL,
    amount int NOT NULL,
    source_version int NOT NULL,
    changed_at timestamp NOT NULL
);
-- the warehouse copy the watermark extract feeds
CREATE TABLE shop.orders_copy (LIKE shop.orders INCLUDING ALL);
