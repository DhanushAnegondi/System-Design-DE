-- question: It divides each plan's rides by the whole month, although each plan was in force for only part of it.
-- reader: Membership manager, deciding upgrade offers.
WITH changers AS (
    SELECT member_id
    FROM bikeshare.dim_member
    GROUP BY member_id
    HAVING count(*) > 1
),

observed AS (
    SELECT count(*) AS days
    FROM bikeshare.dim_date
)

SELECT
    m.member_id AS member,
    m.plan,
    o.days,
    count(r.ride_id) AS rides,
    round(count(r.ride_id)::numeric / o.days, 2) AS per_day
FROM bikeshare.dim_member AS m
INNER JOIN changers AS c ON m.member_id = c.member_id
CROSS JOIN observed AS o
LEFT JOIN bikeshare.fct_ride AS r ON m.member_key = r.member_key
GROUP BY m.member_key, o.days
ORDER BY m.member_id, m.valid_from;
