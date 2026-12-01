-- The truth after a load: every source row as it stands.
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
    order by order_id
) to stdout with (format csv, header true);
