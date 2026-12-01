-- Fact-to-dimension foreign keys from the catalog; the role is the column's comment.
-- step: bus_matrix
SELECT f.relname AS fact_table, a.attname AS fk_column, t.relname AS target_table,
    ta.attname AS target_column,
    replace(col_description(f.oid, a.attnum), 'role: ', '') AS role
FROM pg_constraint AS c
INNER JOIN pg_class AS f ON c.conrelid = f.oid
INNER JOIN pg_class AS t ON c.confrelid = t.oid
INNER JOIN pg_attribute AS a ON a.attrelid = f.oid AND a.attnum = c.conkey[1]
INNER JOIN pg_attribute AS ta ON ta.attrelid = t.oid AND ta.attnum = c.confkey[1]
WHERE c.contype = 'f' AND f.relnamespace = 'saas'::regnamespace
    AND f.relname LIKE 'fct%' AND t.relname LIKE 'dim%'
ORDER BY 1, 2;
