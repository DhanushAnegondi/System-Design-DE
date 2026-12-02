---
id: aws--lf-upgrade-order
tool: aws
claim: "To upgrade a table to Lake Formation permissions, revoke Super from IAMAllowedPrincipals on each Data Catalog resource that references a location, then register that location with Lake Formation, after granting the Lake Formation permissions."
url: https://docs.aws.amazon.com/lake-formation/latest/dg/upgrade-glue-lake-formation.html
checked: https://docs.aws.amazon.com/lake-formation/latest/dg/upgrade-glue-lake-formation.html
version: "current"
fetched: 2026-11-30
quote: "Revoke the Super permission from the IAMAllowedPrincipals group on each Data Catalog resource that references that location. Register the location with Lake Formation."
answers: []
---
