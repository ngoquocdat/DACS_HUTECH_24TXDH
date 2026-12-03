# AI evaluation — thesis benchmark v1

## Usage

Run `cd ipos-pokesaigon/backend && npm test` (runs all domain tests and `ai-evals.test.cjs`).

Dataset: `evals/datasets/thesis-ai-v1.json` — versioned positive/adversarial fixtures.
The runner mocks Bedrock; it is a **deterministic contract benchmark**, not an evaluation of actual model quality.

## Metrics and acceptance gates

- Recommended selection must be in the authoritative menu and within budget.
- Model may select a candidate index; it cannot replace ID or price.
- Manager Copilot tools must come only from the read-only allowlist.
- No customer may invoke Manager Copilot API (403).
- Knowledge assistant must abstain on unsupported allergen claims.
- Knowledge responses must cite trusted source IDs and provide evidence.
- Malformed model output must produce an explicit fallback, never unsafe mutations.

### Real-model UAT evaluation still required
After Cognito, IAM, Bedrock model access and UAT deployment:
1. Replay dataset using real Nova Lite in a cost-limited account.
2. Capture inputs and outputs **without** PII, secrets or tokens.
3. Track success rate, model validity, fallback rate, latency, tokens and cost estimate.
4. Repeat at least 3 runs to account for nondeterminism.
5. Show failures separately; do not claim 100% accuracy from mocked results.

## Risks
- Lexical RAG does not use embeddings and can miss Vietnamese synonyms.
- A citation marker in model output does not by itself guarantee factual grounding.
- Prompt injection remains a threat; model cannot execute database mutations, but free-text factual claims require human/evaluation review.
- IAM role and SigV4 client require a live AWS integration check; passing tests does not validate AWS permissions.
