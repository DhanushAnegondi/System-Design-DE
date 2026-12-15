SELECT (SELECT revision FROM publications WHERE day = $day) AS published_revision,
       currency, r.total_minor AS published, c.total_minor AS candidate
FROM (SELECT currency, total_minor FROM revenue_daily WHERE day = $day) r
FULL OUTER JOIN (SELECT currency, total_minor FROM control_totals
                 WHERE day = $day AND revision = $revision) c USING (currency)
ORDER BY currency;
