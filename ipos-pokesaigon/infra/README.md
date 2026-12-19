# iPOS Pokesaigon — AWS infrastructure (current deployment process)

Current serverless design: private S3 + CloudFront frontend, separate Cognito User Pools for staff email/password and customer phone/SMS OTP, API Gateway HTTP API JWT authorizers, Lambda (Node.js 24), DynamoDB on-demand, optional SNS and Bedrock Nova Lite inference.

**Do not follow older examples with static AWS keys or public unauthenticated APIs.** No AWS access keys, tokens, `aws configure` secrets or account details should be committed.

## Templates

- `bootstrap-uat.yaml` — private buckets, CloudFront OAC, UAT IAM roles, deployment permissions.
- `template.yaml` — staff Cognito groups, a passwordless customer pool, JWT-protected HTTP API, Lambda, DynamoDB, throttled AI endpoints.

## Secure UAT deployment sequence

1. Confirm all previously exposed credentials have been revoked, rotated and audited; inspect IAM, CloudTrail and billing.
2. Review `bootstrap-uat.yaml` IAM policies and require GitHub Environment `uat` to be restricted to `main` and protected with approval.
3. Set environment variable `AWS_UAT_ROLE_ARN` to an OIDC role **only after** its trust policy is reviewed. Do not create static GitHub AWS credentials.
4. On GitHub Actions, dispatch `Verify Thesis UAT OIDC (no deployment)`. Confirm expected STS account identity.
5. An AWS administrator deploys `bootstrap-uat.yaml` after reviewing resources, roles, costs and CloudFormation capabilities.
6. Record bootstrap output values. Set environment variable `UAT_DEPLOY_APPROVED=true` only after explicitly approving the intended deployment.
7. Dispatch `Deploy Thesis UAT (manual, guarded)`. This workflow builds both apps, assumes the role via OIDC, packages/deploys SAM via CloudFormation, publishes frontend to the private S3 bucket and invalidates CloudFront.
8. Read deployment outputs `FrontendOrigin`, `ApiUrl`, and both Cognito app client/domain configurations. Set the staff values as `VITE_COGNITO_CLIENT_ID` and `VITE_COGNITO_DOMAIN`, and customer values as `VITE_COGNITO_CUSTOMER_CLIENT_ID` and `VITE_COGNITO_CUSTOMER_DOMAIN`. Run `Thesis UAT Smoke (read-only)` and validate real logins and Bedrock usage before sharing the URL.

### Public URL

Bootstrap outputs `FrontendOrigin` as an HTTPS CloudFront URL; this is the public URL to report **only after** the stack exists and the website responds. A custom `www.<owned-domain>` requires domain ownership, ACM certificate, DNS/Route53 and CloudFront aliases.

### Cost controls and security notes

AWS may charge for CloudFront, Cognito, Bedrock, DynamoDB and CloudWatch usage. AI route throttling limits request pressure but does **not** enforce a hard budget cap. Review AWS Budgets alarms and IAM scope before switching on public traffic.

Customer passwordless sign-in sends SMS OTPs through Amazon SNS and can incur messaging charges. The customer pool is separate from the existing staff pool so the email-based staff accounts and groups are preserved. All order and staff API routes remain JWT-protected; customer requests use the `/customer/` route prefix and a customer-pool JWT.

Bedrock Converse uses the Lambda execution role through the AWS SDK credential chain; do not configure static AWS keys for the function. The UAT runtime role grants `bedrock:InvokeModel` for Amazon Nova Lite. Verify a live recommendation after deployment; local calls need an explicitly configured AWS identity with the same model permission.

See `docs/defense/FINAL-STAGE-STATUS-2026-12-11.md` for the exact completion criteria, `docs/deployment/UAT-BOOTSTRAP-AND-RELEASE.md` for release commands, and `docs/deployment/AI-COST-GUARDRAILS.md`.

### Local frontend/backend

`frontend/.env.example` and `backend/.env.example` provide configuration names. The Lambda handler rejects requests without verified JWT authorizer context, including bare requests to the local server; a local OpenAPI UI is **not** proof of a functioning authenticated local environment. Use a real Cognito staging setup or explicit isolated test fixtures. Never disable backend RBAC to make an unauthenticated public demo appear functional.
