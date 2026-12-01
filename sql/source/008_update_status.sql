update public.orders
set status = $2
where order_id = $1;
