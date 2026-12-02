-- The database, not the writer, sets updated_at on every insert and update
-- (card PG-07). Replay only: a transaction may set sdde.sim_now to the
-- history's change time; the trigger then stamps that, not current_timestamp.
-- On update the stamp also stays strictly above the row's previous one
-- (greatest, card postgres--greatest-largest-of-list): current_timestamp is the
-- transaction's start, so a change committed later by an older transaction
-- would otherwise stamp earlier than a change already loaded.
create or replace function public.set_updated_at() returns trigger
language plpgsql
as $$
begin
    new.updated_at := coalesce(
        nullif(current_setting('sdde.sim_now', true), '')::timestamptz,
        current_timestamp
    );
    if tg_op = 'UPDATE' then
        new.updated_at := greatest(new.updated_at, old.updated_at + interval '1 microsecond');
    end if;
    return new;
end;
$$;

create or replace trigger orders_set_updated_at
before insert or update on public.orders
for each row execute function public.set_updated_at();
