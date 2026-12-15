# Sourced by the postgres image's entrypoint at initdb: allow replication connections from the host.
echo "host replication all all trust" >> "$PGDATA/pg_hba.conf"
