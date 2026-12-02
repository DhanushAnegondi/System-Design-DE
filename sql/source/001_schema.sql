-- The source database of data/orders/MODEL.md.
-- Dropped and recreated, so a rerun starts empty.
drop table if exists public.orders;
drop table if exists public.products;
drop table if exists public.customers;

create table public.customers (
    customer_id text primary key,
    handle text not null unique,
    contact_name text not null,
    region text not null check (region in ('na', 'eu', 'apac', 'latam')),
    created_at timestamptz not null
);

create table public.products (
    sku text primary key,
    name text not null, -- noqa: RF04
    category text not null check (
        category in (
            'office', 'packaging', 'electronics', 'cleaning', 'furniture'
        )
    ),
    unit_price numeric(10, 2) not null
);

create table public.orders (
    order_id text primary key,
    customer_id text not null references public.customers (customer_id),
    sku text not null references public.products (sku),
    quantity integer not null check (quantity between 1 and 6),
    unit_price numeric(10, 2) not null,
    amount numeric(10, 2) not null,
    currency char(3) not null check (currency = 'USD'),
    status text not null check (
        status in ('placed', 'paid', 'shipped', 'refunded', 'cancelled')
    ),
    placed_at timestamptz not null,
    updated_at timestamptz not null,
    check (updated_at >= placed_at)
);
