const test = require("node:test");
const assert = require("node:assert/strict");
const { handler } = require("../dist/handler");
const aiRecommendation = require("../dist/ai/aiRecommendation");
const copilotRecommendation = require("../dist/ai/copilotRecommendation");
const historyModule = require("../dist/repositories/recommendationHistoryRepository");

function event({ path, method = "GET", clientId = "staff-client", sub = "verified-sub", body, queryStringParameters, headers } = {}) {
  return {
    rawPath: path,
    body,
    headers,
    queryStringParameters,
    requestContext: {
      http: { method, path },
      authorizer: {
        jwt: {
          claims: { sub, client_id: clientId, token_use: "access" },
        },
      },
    },
  };
}

function setEnv(name, value) {
  const previous = process.env[name];
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
  return () => {
    if (previous === undefined) delete process.env[name];
    else process.env[name] = previous;
  };
}

test("history endpoint scopes the query to the verified Cognito subject", async () => {
  const restoreLambda = setEnv("AWS_LAMBDA_FUNCTION_NAME", "test-function");
  const restoreStaffClient = setEnv("COGNITO_CLIENT_ID", "staff-client");
  const restoreCustomerClient = setEnv("CUSTOMER_COGNITO_CLIENT_ID", "customer-client");
  const repository = historyModule.recommendationHistoryRepository;
  const originalList = repository.list;
  let queriedSub;
  repository.list = async sub => {
    queriedSub = sub;
    return [];
  };

  try {
    const response = await handler(event({
      path: "/customer/recommendations/history",
      clientId: "customer-client",
      sub: "customer-cognito-sub",
      queryStringParameters: { userId: "attacker-selected-user" },
    }));
    assert.equal(response.statusCode, 200);
    assert.equal(queriedSub, "customer-cognito-sub");
    assert.deepEqual(JSON.parse(response.body), { items: [] });
  } finally {
    repository.list = originalList;
    restoreLambda();
    restoreStaffClient();
    restoreCustomerClient();
  }
});

test("local Copilot returns its answer without pretending it was saved to AWS", async () => {
  const restoreLambda = setEnv("AWS_LAMBDA_FUNCTION_NAME", undefined);
  const restoreStaffClient = setEnv("COGNITO_CLIENT_ID", "staff-client");
  const restoreLocalDemo = setEnv("LOCAL_DEMO_MODE", "true");
  const restoreLocalCopilot = setEnv("LOCAL_COPILOT_RECOMMENDATIONS", "true");
  const originalCopilot = copilotRecommendation.recommendWithCopilot;
  const repository = historyModule.recommendationHistoryRepository;
  const originalSave = repository.save;
  copilotRecommendation.recommendWithCopilot = async () => ({
    engine: "github-copilot-cli",
    choice: null,
    explanation: "Local Copilot result",
    usage: null,
  });
  repository.save = async () => assert.fail("Local result must not write AWS history");

  try {
    const response = await handler(event({
      path: "/recommendations/ai",
      method: "POST",
      body: JSON.stringify({ prompt: "Ưu tiên cá hồi", maxBudgetVnd: 160000 }),
    }));
    const historyResponse = await handler(event({ path: "/recommendations/history" }));
    assert.equal(response.statusCode, 200);
    assert.equal(JSON.parse(response.body).engine, "github-copilot-cli");
    assert.equal(historyResponse.statusCode, 503);
    assert.equal(JSON.parse(historyResponse.body).error.code, "AWS_HISTORY_REQUIRED");
  } finally {
    copilotRecommendation.recommendWithCopilot = originalCopilot;
    repository.save = originalSave;
    restoreLambda();
    restoreStaffClient();
    restoreLocalDemo();
    restoreLocalCopilot();
  }
});

test("AI response is returned only after its Bedrock result is saved to AWS history", async () => {
  const restoreLambda = setEnv("AWS_LAMBDA_FUNCTION_NAME", "test-function");
  const restoreStaffClient = setEnv("COGNITO_CLIENT_ID", "staff-client");
  const restoreCustomerClient = setEnv("CUSTOMER_COGNITO_CLIENT_ID", "customer-client");
  const restoreCustomerDomain = setEnv("CUSTOMER_COGNITO_DOMAIN", "https://customer.example");
  const repository = historyModule.recommendationHistoryRepository;
  const originalSave = repository.save;
  const originalRecommend = aiRecommendation.recommendWithBedrock;
  const originalFetch = global.fetch;
  const saved = [];
  global.fetch = async (url, options) => {
    assert.equal(url.href, "https://customer.example/oauth2/userInfo");
    assert.equal(options.headers.Authorization, "Bearer verified-customer-token");
    return {
      ok: true,
      json: async () => ({ phone_number: "+84901234567", phone_number_verified: true }),
    };
  };
  const result = {
    engine: "bedrock-nova-lite",
    choice: null,
    explanation: "Phù hợp sở thích",
    usage: null,
  };
  repository.save = async (...args) => saved.push(args);
  aiRecommendation.recommendWithBedrock = async () => result;

  try {
    const response = await handler(event({
      path: "/customer/recommendations/ai",
      method: "POST",
      clientId: "customer-client",
      sub: "customer-cognito-sub",
      headers: { authorization: "Bearer verified-customer-token" },
      body: JSON.stringify({ prompt: "Ưu tiên cá hồi", maxBudgetVnd: 160000 }),
    }));
    assert.equal(response.statusCode, 200);
    assert.deepEqual(JSON.parse(response.body), result);
    assert.equal(saved.length, 1);
    assert.equal(saved[0][0], "customer-cognito-sub");
    assert.equal(saved[0][1], "+84901234567");
    assert.equal(saved[0][2].prompt, "Ưu tiên cá hồi");
    assert.equal(saved[0][3], result);
  } finally {
    repository.save = originalSave;
    aiRecommendation.recommendWithBedrock = originalRecommend;
    global.fetch = originalFetch;
    restoreLambda();
    restoreStaffClient();
    restoreCustomerClient();
    restoreCustomerDomain();
  }
});

test("AI success is not reported if AWS history storage fails", async () => {
  const restoreLambda = setEnv("AWS_LAMBDA_FUNCTION_NAME", "test-function");
  const restoreStaffClient = setEnv("COGNITO_CLIENT_ID", "staff-client");
  const repository = historyModule.recommendationHistoryRepository;
  const originalSave = repository.save;
  const originalRecommend = aiRecommendation.recommendWithBedrock;
  repository.save = async () => {
    throw new historyModule.RecommendationHistoryUnavailableError();
  };
  aiRecommendation.recommendWithBedrock = async () => ({
    engine: "bedrock-nova-lite",
    choice: null,
    explanation: "Phù hợp sở thích",
    usage: null,
  });

  try {
    const response = await handler(event({
      path: "/recommendations/ai",
      method: "POST",
      body: JSON.stringify({ prompt: "Ưu tiên cá hồi", maxBudgetVnd: 160000 }),
    }));
    assert.equal(response.statusCode, 503);
    assert.equal(JSON.parse(response.body).error.code, "RECOMMENDATION_HISTORY_UNAVAILABLE");
  } finally {
    repository.save = originalSave;
    aiRecommendation.recommendWithBedrock = originalRecommend;
    restoreLambda();
    restoreStaffClient();
  }
});
