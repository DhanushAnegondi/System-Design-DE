-- question: Do members who changed plan ride more per day before or after the change?
-- reader: Membership manager, deciding upgrade offers.
WITH changers AS (
    SELECT member_id
    FROM bikeshare.dim_member
    GROUP BY member_id
    HAVING count(*) > 1
),

observed AS (
    SELECT
        min(full_date) AS first_day,
        max(full_date) + 1 AS end_day
    FROM bikeshare.dim_date
)

SELECT
    m.member_id AS member,
    m.plan,
    d.days,
    count(r.ride_id) AS rides,
    round(count(r.ride_id)::numeric / d.days, 2) AS per_day
FROM bikeshare.dim_member AS m
INNER JOIN changers AS c ON m.member_id = c.member_id
CROSS JOIN observed AS o
CROSS JOIN LATERAL (
    SELECT
        least(m.valid_to::date, o.end_day)
        - greatest(m.valid_from::date, o.first_day) AS days
) AS d
LEFT JOIN bikeshare.fct_ride AS r ON m.member_key = r.member_key
GROUP BY m.member_key, d.days
ORDER BY m.member_id, m.valid_from;
