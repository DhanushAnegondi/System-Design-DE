---
id: aws--secrets-pending-blocks-next-rotation
tool: aws
claim: "A pending label left on another version makes later rotation calls fail."
url: "https://docs.aws.amazon.com/secretsmanager/latest/userguide/rotate-secrets_lambda-functions.html"
version: "stable"
fetched: 2026-11-28
quote: "any later invocation of rotation assumes that a previous rotation request is still in progress and returns an error."
answers: [P24]
---
