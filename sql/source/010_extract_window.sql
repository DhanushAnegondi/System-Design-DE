-- The load extract: rows updated in [sdde.window_from, sdde.window_to)
-- (cards PG-02, PG-05).
copy (
    select
        order_id,
        customer_id,
        sku,
        quantity,
        unit_price,
        amount,
        currency,
        status,
        placed_at,
        updated_at
    from public.orders
    where
        updated_at >= current_setting('sdde.window_from')::timestamptz
        and updated_at < current_setting('sdde.window_to')::timestamptz
    order by updated_at, order_id
) to stdout with (format csv, header true);
