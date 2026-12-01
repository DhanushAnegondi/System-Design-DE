-- uniqueness: ride ids stored more than once
SELECT count(*) AS failing
FROM (SELECT ride_id FROM rides WHERE day = $day AND revision = $revision
      GROUP BY ride_id HAVING count(*) > 1) d;
