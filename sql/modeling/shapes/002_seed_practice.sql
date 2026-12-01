-- The practice rows of content/claims/m5.md.
INSERT INTO shapes.src_country (country, region)
VALUES ('DE', 'EMEA'), ('FR', 'EMEA'), ('US', 'AMER');

INSERT INTO shapes.src_plan (plan, billing_period)
VALUES ('team', 'monthly'), ('annual', 'annual');

INSERT INTO shapes.src_account (account_key, account_id, country, seats, is_current)
VALUES
    (1, 'A1', 'DE', 10, true),
    (2, 'A2', 'FR', 5, true),
    (3, 'A3', 'US', 2, true),
    (4, 'A4', 'DE', 1, true);

INSERT INTO shapes.src_invoice (invoice_id, account_key, plan, euros)
VALUES
    ('i1', 1, 'team', 100),
    ('i2', 1, 'team', 50),
    ('i3', 2, 'annual', 1200),
    ('i4', 3, 'team', 70),
    ('i5', 3, 'annual', 600),
    ('i6', 1, 'annual', 300),
    ('i7', 4, 'team', 80);
