---
id: aws--secrets-single-user-deny-window
tool: aws
claim: "With one user there is a short window where the database can deny calls using the rotated credentials."
url: "https://docs.aws.amazon.com/secretsmanager/latest/userguide/rotation-strategy.md"
version: "stable"
fetched: 2026-11-28
quote: "there is a short period of time between when the password in the database changes and when the secret is updated."
answers: [P24]
---
