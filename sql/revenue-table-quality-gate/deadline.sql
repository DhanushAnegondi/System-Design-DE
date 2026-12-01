SELECT $day AS day WHERE NOT EXISTS (SELECT 1 FROM publications WHERE day = $day AND revision > 0);
