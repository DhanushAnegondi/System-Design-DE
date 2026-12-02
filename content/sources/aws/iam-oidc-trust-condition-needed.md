---
id: aws--iam-oidc-trust-condition-needed
tool: aws
claim: "For the HCP Terraform provider, a trust policy without the subject condition lets identities outside the organization assume the role."
url: "https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_create_for-idp_oidc.html"
version: "stable"
fetched: 2026-11-28
quote: "Without this condition key, your trust policy grants access to your role and AWS resources by identities outside of your organization"
answers: [P24]
---
