-- COPY takes no bound parameters, so the window is bound here and read by 010.
select
    set_config('sdde.window_from', $1, false) as window_from,
    set_config('sdde.window_to', $2, false) as window_to;
