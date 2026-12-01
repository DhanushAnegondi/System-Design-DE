SELECT (SELECT revision FROM publications WHERE day = $day) AS published_revision,
       currency, r.total_minor AS published, s.total_minor AS candidate
FROM (SELECT currency, total_minor FROM revenue_daily WHERE day = $day) r
FULL OUTER JOIN (SELECT currency, sum(amount_minor) AS total_minor FROM staged_lines
                 WHERE attempt_id = $attempt GROUP BY currency) s USING (currency)
ORDER BY currency;
