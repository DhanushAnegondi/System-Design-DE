---
id: aws--rds-iam-postgres-takes-precedence
tool: aws
claim: "On RDS for PostgreSQL, a user granted rds_iam must sign in through IAM; its password no longer works."
url: https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/UsingWithRDS.IAMDBAuth.html
version: "stable"
fetched: 2026-12-14
quote: "For PostgreSQL, if the IAM role (rds_iam) is added to a user (including the RDS master user), IAM authentication takes precedence over password authentication, so the user must log in as an IAM user."
answers: [P24]
---
