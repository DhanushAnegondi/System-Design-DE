---
id: aws--secrets-alternating-superuser-secret
tool: aws
claim: "Alternating-user rotation needs a superuser's credentials in another secret, which the rotation function uses to clone the user."
url: https://docs.aws.amazon.com/secretsmanager/latest/userguide/rotation-strategy.html
version: "stable"
fetched: 2026-12-14
quote: "Because most users don't have permission to clone themselves, you must provide the credentials for a superuser in another secret."
answers: [P24]
---
