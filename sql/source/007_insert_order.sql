-- updated_at is left to the trigger.
insert into public.orders (
    order_id, customer_id, sku, quantity, unit_price, amount, currency,
    status, placed_at
)
values ($1, $2, $3, $4, $5, $6, $7, $8, $9);
