-- Transaction local: gone at commit.
select set_config('sdde.sim_now', $1, true);
