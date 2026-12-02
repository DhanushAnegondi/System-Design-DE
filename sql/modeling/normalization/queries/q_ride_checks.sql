-- An open ride passes; a half-closed ride and a ride ending at its start do not.
-- step: open_ride
INSERT INTO normalization.rides VALUES
    ('R-9001', 'M-001', 'BK-001', 'ST-01', NULL, '2026-09-30 09:00', NULL, NULL);
-- step: missing_fare
INSERT INTO normalization.rides VALUES
    ('R-9001', 'M-001', 'BK-001', 'ST-01', 'ST-02', '2026-09-30 09:00', '2026-09-30 09:20', NULL);
-- step: ends_at_start
INSERT INTO normalization.rides VALUES
    ('R-9001', 'M-001', 'BK-001', 'ST-01', 'ST-02', '2026-09-30 09:00', '2026-09-30 09:00', 1.25);
