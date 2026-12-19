# iPOS Pokesaigon — AWS infrastructure (current deployment process)

Current serverless design: private S3 + CloudFront frontend, separate Cognito User Pools for staff email/password and customer phone/SMS OTP, API Gateway HTTP API JWT authorizers, Lambda (Node.js 24), DynamoDB on-demand, optional SNS and Bedrock Nova Lite inference.

Successful Bedrock recommendations are stored by Lambda in the retained
`pokesaigon-recommendation-history-${Environment}` DynamoDB table, partitioned by the verified Cognito `sub`.
For customer sessions, Lambda retrieves the verified phone attribute from Cognito UserInfo and stores it on
each history record. The authenticated `GET /recommendations/history` endpoint returns the 10 newest entries
for that account.
The browser does not persist this history. Local demo tokens and local Copilot recommendations are not accepted
for AWS history; use the deployed AWS API with a real Cognito session.

For a local Vite page backed by UAT, set `VITE_API_BASE_URL` to the deployed `ApiUrl` and configure the real
staff/customer Cognito client and domain values. Leave `VITE_LOCAL_AUTH_BYPASS` unset and do not start the
local demo backend; sign in through Cognito so history is written under the verified account.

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

The customer/staff login mock is an explicit local test fixture; it does not call Cognito or send SMS. It is enabled only by `VITE_LOCAL_AUTH_BYPASS=true` in Vite development on `localhost`. The frontend then targets `http://localhost:5681`, not the configured remote API.

Run the backend from its directory with these PowerShell environment variables:

```powershell
$env:LOCAL_DEMO_MODE = "true"
$env:LOCAL_DEMO_AUTH = "true"
$env:COGNITO_CLIENT_ID = "local-staff-client"
$env:CUSTOMER_COGNITO_CLIENT_ID = "local-customer-client"
$env:LOCAL_COPILOT_RECOMMENDATIONS = "true"
$env:CORS_ORIGIN = "http://localhost:5173"
npm run dev
```

Run the frontend from its directory with:

```powershell
$env:VITE_LOCAL_AUTH_BYPASS = "true"
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

With `LOCAL_COPILOT_RECOMMENDATIONS=true`, local food recommendations and grounded knowledge answers use the
signed-in GitHub Copilot CLI. Local recommendation results are for demonstration only; they are not saved to
AWS history. The CLI runs
from the system temp directory with custom instructions and tools disabled. Knowledge
answers are limited to retrieved restaurant evidence, retain citations, and abstain on
unsupported allergen questions. If Copilot is unavailable or not signed in, the endpoint
reports that explicitly rather than presenting a rule-based fallback as an AI response.
This integration runs only in local demo mode.

The local server binds to loopback, creates only an in-memory order store, and skips SNS; data is lost when it restarts. Fake customer/staff tokens are accepted only by this local server when both local flags are set. The Lambda handler still requires API Gateway-verified Cognito claims and continues to enforce RBAC. Never enable these flags in a deployed environment or use this fixture as production authentication.
