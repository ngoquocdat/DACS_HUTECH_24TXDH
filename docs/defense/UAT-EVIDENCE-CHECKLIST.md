# UAT evidence checklist for thesis defense

**Status:** This checklist is not evidence of a successful UAT deployment.

## Required security bootstrap (human review / AWS)

- [ ] Revoke/rotate AWS keys exposed in prior git history; review IAM and CloudTrail. Never publish key names/values.
- [ ] Restrict GitHub Environment `uat` to `main`, protect via reviewer gate if supported.
- [ ] Update AWS role trust to environment `uat`; run `Verify Thesis UAT OIDC (no deployment)` successfully.
- [ ] IAM policy review for CloudFormation, S3, CloudFront, Cognito, Lambda and optional Bedrock InvokeModel.
- [ ] Create `thesis-pokesaigon-uat-bootstrap` stack and record public outputs.
- [ ] Run manually approved deployment, verify `thesis-pokesaigon-uat` stack CREATE_COMPLETE/UPDATE_COMPLETE.
- [ ] Run `Thesis UAT Smoke (read-only)` workflow and save Actions URL with green status.

## Required authenticated manual / Playwright integration scenarios

| Test | Acting role | Expected |
| --- | --- | --- |
| Login and access `/order` | Customer | Cognito PKCE sign-in accepted |
| `GET /orders` | No token | HTTP 401 |
| `GET /orders` | Customer | HTTP 403 |
| Create order | Customer | HTTP 201; valid orderId, PENDING |
| `GET /orders/{other-owner}` | Customer | HTTP 404 |
| Update `PENDING -> PREPARING -> READY` | Kitchen | HTTP 200 for each |
| Confirm payment before READY | Cashier | HTTP 409; no modification |
| Confirm payment after READY | Cashier | HTTP 200; status PAID |
| Update kitchen status | Cashier | HTTP 403 |
| View Manager analytics | Manager | Paid-only totals; no customer phone numbers |
| View Manager analytics | Kitchen | HTTP 403 |
| AI budget recommendation | Customer | Valid ID, price ≤ budget; model engine explicitly indicated |
| Manager Copilot | Manager | Only allowlisted analytics read tools |
| Manager Copilot | Customer | HTTP 403 |
| Ask allergen without documentation | Customer | Abstain; don't invent allergy facts |
| Knowledge retrieval with menu evidence | Customer | Source IDs and snippets returned |
| Disable Bedrock / provider error | Customer | Explicit deterministic fallback, no 500 |
| Concurrent duplicate payment | Cashier | One success; others conflict, no double payment |

For each scenario save: request method/path/status, time, sanitized expected/actual results and an Actions or recording reference. Do not store tokens, passwords, customer phone numbers or private IDs.

## AI cost guard

AWS Bedrock Nova Lite requests incur usage charges. Use 3–5 example prompts per feature, keep bounded generation maxTokens, inspect CloudWatch invocation counts/tokens, and stop testing if usage exceeds the agreed daily budget. AWS Budgets alert is not an enforced spending cap.

## Demo run order

1. Customer sign-in → menu and AI recommendation → create an order.
2. Kitchen updates status.
3. Cashier rejects premature payment then confirms READY payment.
4. Manager shows dashboard and asks revenue/top-products through read-only Copilot.
5. Knowledge assistant shows sourced menu answer and allergen abstention.
6. GitHub CI, UAT smoke, AWS architecture and estimated costs.

## Open work that cannot be claimed without external AWS evidence

- No verified CloudFormation stack output or public UAT URL has been supplied.
- No live Bedrock invocation / billing metrics have been retrieved.
- Full authenticated browser E2E still needs Cognito test accounts and an accessible UAT.
- Production stack, backups, recovery rehearsal and release rollback require owner approval.
