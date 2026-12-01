INSERT INTO public.orders (order_id, customer_id, amount, currency, status)
VALUES (%(order_id)s, %(customer_id)s, %(amount)s, %(currency)s, %(status)s);
