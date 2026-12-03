# Thesis — Release readiness, demonstration and defense guide

**Project:** iPOS Pokesaigon — AI-enabled Restaurant Ordering & Operations Platform  
**Owner:** Ngô Quốc Đạt · Student ID: 2410060195 · Supervisor: Trần Ngọc Kiến Phúc  
**Evidence cutoff:** 2026-12-03 (repository PR/code checks only; AWS console not directly connected)

## 1. Completion definition — don't equate PR merged with 100%

A feature is **done** only when its backend authorization, tests, user-facing behavior, live UAT verification and evidence exist where applicable.

| Domain / must-have | Current evidence | Next acceptance gate |
|---|---|---|
| Order/Kitchen/Cashier | Existing source; PR #4 transitions + unit tests merged | Live UAT customer-to-cashier E2E, concurrency/idempotency tests |
| Cognito Authentication & RBAC | PR #5 merged, backend/FE unit checks | Live login, role group provisioning, 401/403/404 integration |
| Serverless AWS baseline | PR #3 + #6 merged; SAM CI lint passed | AWS IAM key rotation + OIDC, bootstrap stack outputs and UAT URL |
| OIDC UAT preflight | PR #7 OPEN as of 2026-12-03 | Merge/run workflow and capture STS identity (no secrets) |
| Manager dashboard | PR #8 OPEN (at cutoff), CI tests passing | Review/merge, UAT correct KPI math with seeded orders |
| Menu candidate recommendation | PR #9 OPEN, CI tests passing | Review/merge, UAT budget/IDs; **not a Bedrock AI feature yet** |
| Bedrock Nova Lite AI recommendation | Design approved; Playground manually explored previously | Actual model call from backend, validated JSON, fallback, token/cost logs |
| Read-only Manager Copilot | Design only | Allowlisted analytics tools, no mutation, Bedrock orchestration, tests |
| RAG | Design only | Versioned menu/policy dataset, retrieved evidence/citations and abstention |
| AI evaluation | Design only | Datasets + repeatable runner + regression assertions |
| Frontend unit/E2E | FE/BE compile tests; Node unit tests | Playwright browser E2E, authenticated role fixtures |
| Production + monitoring | No verified production deployment | Separate prod stack, backup/rollback, alarms, load and security review |
| Thesis reports & slides | Weekly reports prepared in conversation | Consolidate real screenshots, logs, test outputs, architecture and viva slides |

**Never state “100% completed” until all Must-have rows meet the acceptance criteria.**
A project-progress percentage in weekly reports is a self-assessment, not proof of cloud deployment.

## 2. Next execution order (critical path)

1. **P0 security:** revoke/rotate any AWS keys historically exposed in git; inspect IAM/CloudTrail and billing. Do not attach static keys to CI.
2. **UAT identity:** merge PR #7 and run environment-scoped OIDC STS preflight. Restrict branch and subject to main/uat.
3. **Infrastructure:** human IAM review, bootstrap CloudFormation, UAT app deployment, record CloudFront origin and API output. Costs begin upon provisioning.
4. **Business integration:** seed non-sensitive fixture orders and run auth + create → kitchen → cashier E2E; confirm ready-only payment.
5. **Manager:** merge PR #8 and check all aggregates against independently calculated fixtures.
6. **Recommendation:** merge PR #9 and retain price/ID validation at backend. Layer Bedrock Nova Lite **only over deterministic candidates**, rejecting unrecognized IDs or prices.
7. **Copilot:** implement strictly read-only tools, manager-only API; no direct AI access to update status, price or payment.
8. **RAG:** add provenance/citation to menu/ingredient/policy answers, abstain on unknown allergen facts.
9. **AI regression:** fixed evaluation dataset for constraints, tool-safety, citation validity, prompt injection and cost/latency limits.
10. **Release evidence:** complete production separation, alarms, budget, backups, deployment and rollback rehearsal, final thesis paper and defense presentation.

## 3. Five-minute demonstration script

### Part A — Architecture (45 s)
Show `React + CloudFront/S3 → API Gateway JWT → Lambda → DynamoDB`, Cognito pool/group roles, OIDC deploy and backend-controlled prices. Point to real deployed resources, not screenshots alone.

### Part B — Workflow and RBAC (90 s)
Login as Customer, create order and show order ID. Log in as Kitchen and change PENDING → PREPARING → READY. Log in as Cashier and mark paid. Test Cashier cannot update kitchen status (403), Customer cannot see another user's order (404), and paying PENDING returns conflict.

### Part C — Management (45 s)
Login as Manager. Show total orders, paid revenue, average ticket, daily totals and top proteins; demonstrate that unpaid/canceled orders are excluded from revenue.

### Part D — AI (75 s; **only when integrated**)
Ask a budget-constrained question. Show backend-generated valid menu candidates, Bedrock JSON, schema validation and rejection of hallucinated IDs. Ask a Manager Copilot analytics question; show only allowlisted read tool invoked. Ask an allergen question and show evidence citation or abstention.

### Part E — Quality and operations (45 s)
Open successful CI, unit/E2E and AI eval results. Show CloudWatch metrics, AWS deployment outputs, monthly budget alerts and the rollback plan.

**Contingency:** if UAT is not live, do not claim a cloud demo. Show code, passing CI and deterministic test outputs, explain precisely which acceptance checks remain blocked.

## 4. Must-capture evidence for final report

| Evidence | Acceptable proof | Location |
|---|---|---|
| Auth + roles | Cognito app setup (non-secret), UAT response 401/403/200 | `report_screenshot/` |
| Full flow | Screen recording / screenshots with matching order ID | `docs/defense/evidence/` |
| Financial correctness | Fixture order total vs Manager KPI calculations | `docs/defense/evidence/` |
| Bedrock AI | Safe prompt/response metadata, model ID, token/latency, constraint evaluation | `docs/defense/evidence/` |
| RAG | Retrieved source text references + abstention tests | `docs/defense/evidence/` |
| CI/E2E | Successful Actions run permalink and test summary | `docs/defense/evidence/` |
| UAT stack | CloudFormation CREATE_COMPLETE and outputs (no secrets) | `docs/defense/evidence/` |
| Security | Role matrix, no leaked keys, high-level IAM review findings | `docs/security/` |

Do not commit PII, AWS key material, JWTs, access/refresh tokens or screenshots containing secrets.

## 5. Likely instructor questions

**Why use serverless?** Low traffic and episodic demo load favor pay-per-use; AWS bills are monitored and budget alerts are not hard spending caps.

**How does role security work?** Cognito JWT authorizer validates token; the Lambda checks verified claims, token type/client ID and route-specific role. Frontend gating is UX only.

**How is order payment kept consistent?** Conditional DynamoDB writes enforce state transitions and compare persisted state; conflicts return HTTP 409. Full real-concurrency/integration evidence still required.

**Why doesn't AI set prices?** Menu IDs and prices are authoritative business data. LLM output must be checked against backend candidate set and recalculated server-side.

**What prevents Copilot from changing payments?** A strict allowlist of read-only tool handlers and manager-only RBAC. No order/payment mutation tools are exposed to the model.

**How will RAG avoid hallucinated allergen information?** Source attribution, retrieval validation, and explicit “insufficient evidence” answers.

**What proves tests are meaningful?** Domain assertions on authorized transitions, revenue exclusions, budget compliance, E2E signed-in roles, and adversarial AI eval cases; passing TypeScript compilation alone is insufficient.

**What does 100% mean?** All Must-have acceptance gates and deployed evidence, not an arbitrary date- or PR-based percentage.

## 6. Source references

- `docs/superpowers/specs/2026-10-31-ai-restaurant-platform-design.md`
- `docs/architecture/ADR-001-low-traffic-full-thesis-aws.md`
- `docs/security/COGNITO-JWT-RBAC.md`
- `docs/deployment/UAT-BOOTSTRAP-AND-RELEASE.md`
- GitHub PRs #3–#9 and GitHub Actions logs
