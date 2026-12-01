copy public.customers (customer_id, handle, contact_name, region, created_at)
from stdin with (format csv, header true);
