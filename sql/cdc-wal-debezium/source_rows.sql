SELECT order_id AS id, customer_id AS customer, amount::text, currency, status
FROM public.orders ORDER BY order_id;
