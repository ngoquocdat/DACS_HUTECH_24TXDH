# AI route throttling — low-traffic thesis UAT

AWS SAM `OrdersApi` config limits overall HTTP API requests to a steady 3 requests/s and burst 8.
Individual POST routes `/recommendations/ai`, `/manager/copilot` and `/knowledge/ask`
override the default with steady **0.1 request/s** and burst **2** each.

See AWS SAM HttpApi `DefaultRouteSettings` and event-level `RouteSettings`:
https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-resource-httpapi.html
https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-property-function-httpapi.html

## Why
- Model inference costs money; authenticated accounts alone do not constrain requests.
- Rate limiting is useful as a shared request-pressure guard, alongside bounded 10-second AI timeout and 350 generated tokens.
- 429 Too Many Requests responses must be handled by frontend UX when load exceeds thresholds.

## Limits of this approach
- API Gateway throttles are best-effort targets, NOT a hard monthly cost cap or per-user quota.
- Three AI endpoints share a backend but have distinct route settings; an attacker can use all three.
- CloudWatch alarms and AWS Budgets alerts still need to be configured after live UAT deployment.
- For production, add per-identity quota and conditional DynamoDB counters, anti-abuse measures for Cognito signup, and cost dashboards.
- Test route precedence, JWT authorizer and 429 behavior in live UAT. SAM lint alone does not prove throttling works.

## Safe release gate
Do not approve unrestricted public rollout merely because this commit is merged. Verify previously exposed AWS keys are revoked and AWS Stack/IAM permissions have been reviewed.
