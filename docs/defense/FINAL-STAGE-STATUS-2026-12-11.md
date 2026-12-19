# Final-stage implementation and public-release audit — 11 December 2026

Source of scope: `docs/superpowers/specs/2026-10-31-ai-restaurant-platform-design.md`, the revised Week 9 progress report (90% self-assessment), and the current `main` branch plus outstanding final-stage PRs.

**Status notation:** `CODE` = implementation exists in repository; `PARTIAL` = scope not fully implemented; `UNVERIFIED CLOUD` = no successful live AWS evidence available. A green CI build does **not** imply a running deployment.

| Feature | Implementation status | Outstanding production implementation |
|---|---|---|
| Customer → Kitchen → Cashier | CODE | Confirm current IAM, Cognito, DynamoDB integration and public SPA |
| Cognito PKCE JWT/RBAC | CODE (Customer/Kitchen/Cashier/Manager) | ADMIN provisioning and actual user-group configuration; last-mile group normalization in final-stage PR |
| Menu authority | CODE: GET /menu, server computes price | ADMIN Menu CRUD, availability, ingredient/allergen metadata |
| Manager Analytics | CODE: paid revenue, status, top proteins | Preparation duration & peak hour in final-stage PR, time-range filters not implemented |
| Bedrock Recommendation | CODE: Converse via Lambda execution-role credentials, candidate allowlist, safe fallback and usage metadata | Verify live UAT model access/invocation and cost; natural-language extraction into constraints; selection → order handoff |
| Manager Copilot | CODE: read-only revenue/status/protein tools | Time-range + kitchen queries, multiple tool-call orchestration |
| Knowledge Assistant | PARTIAL: keyword retrieval, source IDs | Semantic RAG with ingestion/chunking/embeddings/index, grounded attribution |
| DynamoDB | CODE: conditional order updates | Efficient GSI/query access patterns; menu storage |
| Observability | PARTIAL: Lambda console events + AI usage in API response | JSON correlation IDs, CloudWatch alarms/dashboard, cost measurement |
| CI/CD | CODE: CI, SAM, OIDC/UAT deploy workflows | Actual protected environment config and approved deployed stacks |
| UAT public URL | UNVERIFIED CLOUD | Credentials rotation; GitHub environment; execute OIDC preflight; bootstrap; deploy, capture URL |
| Production/custom www | UNVERIFIED CLOUD | Separate production resource/IAM strategy; DNS domain ownership, ACM TLS certificate, CDN aliases |

## Public release gates, in order

1. Revoke/rotate any AWS credentials previously committed to repository history; verify IAM users/roles, CloudTrail and costs. Never reuse old secrets.
2. Verify that GitHub Environment `uat` is protected and includes only the intended role ARN, the required approval conditions and branch restrictions.
3. Trigger the manually defined **Verify Thesis UAT OIDC (no deployment)** workflow. Successful STS identity is prerequisite, not an app deployment.
4. Create the bootstrap CloudFormation stack from `ipos-pokesaigon/infra/bootstrap-uat.yaml` after IAM review; store outputs `FrontendOrigin`, `ArtifactBucketName`, `RuntimeRoleArn`, `CloudFormationExecutionRoleArn`.
5. Complete `UAT_DEPLOY_APPROVED=true` only after security review; trigger the existing **Deploy Thesis UAT (manual, guarded)** workflow on main.
6. Copy the actual `FrontendOrigin` and `ApiUrl` values from CloudFormation output. Verify Cognito PKCE callbacks and API CORS match `FrontendOrigin` exactly.
7. Trigger **Thesis UAT Smoke (read-only)** and authenticated role-flow/Bedrock integration. Record the real public URL and artifact links.
8. For a custom `www.example.com` name: confirm ownership of the domain, ACM certificate in us-east-1 for CloudFront, DNS/Route53 records, CloudFront aliases and Cognito callback/logout URLs. A bare `www` is not a complete hostname.

## Why no public URL is recorded here

The connected GitHub tools expose source and CI history but not CloudFormation stack state, IAM credentials or workflow_dispatch action. An existing connected Render service belongs to another repository and must not be overwritten. The repository's older ap-southeast-1 API URL is not proof that this new Cognito/Bedrock stack exists or works.

**Do not claim 100% until the implementation gaps are closed and cloud evidence exists.**
The Week 9 90% is explicitly self-assessed source-development progress.
