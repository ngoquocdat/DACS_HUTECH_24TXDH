# Mocked browser E2E

`tests/browser/test_ui_smoke.py` uses Playwright/Chromium to run against a local Vite dev server.

No AWS, DynamoDB, Bedrock or Cognito services are used. The test inserts a synthetic **unsigned** client-side JWT only to exercise the React route guard and reads the public staff client ID from `ipos-pokesaigon/frontend/.env.local`; API calls are intercepted by path even when `VITE_API_BASE_URL` points to a remote endpoint.

It checks:
- `127.0.0.1:5173` redirects to `localhost:5173` before OAuth state is created, preserving the customer-login path, query, and hash;
- Order wizard loads menu from the backend API fixture;
- Customer cannot see the Manager page;
- Kitchen and Cashier render role-specific views;
- Cashier Pay action is available only for READY;
- Manager Analytics and Copilot panels render;
- Knowledge assistant displays citations;
- Recommendation UI labels deterministic fallback.

The test does NOT prove JWT signature verification, backend database isolation, real Bedrock inference or the UAT deployment. Those require the dedicated authenticated UAT integration checklist in `docs/defense/UAT-EVIDENCE-CHECKLIST.md`.
