const test = require("node:test");
const assert = require("node:assert/strict");
const {
  RecommendationHistoryRepository,
  RecommendationHistoryUnavailableError,
} = require("../dist/repositories/recommendationHistoryRepository");

const request = {
  prompt: "Ưu tiên quinoa và cá hồi",
  maxBudgetVnd: 160000,
  protein: "salmon",
  avoidSpicy: true,
};
const recommendation = {
  engine: "bedrock-nova-lite",
  choice: { selection: { base: "quinoa", protein: "salmon" }, totalAmountVnd: 159000 },
  explanation: "Phù hợp ngân sách và sở thích",
  usage: null,
};

test("saves recommendation under the verified user partition in DynamoDB", async () => {
  const commands = [];
  const repository = new RecommendationHistoryRepository({
    send: async command => {
      commands.push(command);
      return {};
    },
  }, "recommendation-history-test");

  const saved = await repository.save("cognito-sub-123", "+84901234567", request, recommendation);
  const command = commands[0];
  assert.equal(command.constructor.name, "PutCommand");
  assert.equal(command.input.TableName, "recommendation-history-test");
  assert.equal(command.input.Item.userId, "cognito-sub-123");
  assert.equal(command.input.Item.customerPhone, "+84901234567");
  assert.equal(command.input.Item.prompt, request.prompt);
  assert.equal(command.input.Item.createdAtId, `${saved.createdAt}#${saved.id}`);
  assert.equal(saved.engine, "bedrock-nova-lite");
});

test("lists only the requested user's newest ten records and omits storage keys", async () => {
  let command;
  const row = {
    ...{
      id: "history-id",
      createdAt: "2026-12-20T00:00:00.000Z",
      prompt: request.prompt,
      maxBudgetVnd: request.maxBudgetVnd,
      customerPhone: "+84901234567",
      protein: request.protein,
      avoidSpicy: request.avoidSpicy,
      engine: "bedrock-nova-lite",
      explanation: recommendation.explanation,
      choice: recommendation.choice,
      usage: null,
    },
    userId: "cognito-sub-123",
    createdAtId: "2026-12-20T00:00:00.000Z#history-id",
  };
  const repository = new RecommendationHistoryRepository({
    send: async value => {
      command = value;
      return { Items: [row] };
    },
  }, "recommendation-history-test");

  const items = await repository.list("cognito-sub-123");
  assert.equal(command.constructor.name, "QueryCommand");
  assert.equal(command.input.ExpressionAttributeValues[":userId"], "cognito-sub-123");
  assert.equal(command.input.Limit, 10);
  assert.equal(command.input.ScanIndexForward, false);
  assert.equal(command.input.ConsistentRead, true);
  assert.equal(items.length, 1);
  assert.equal(items[0].id, "history-id");
  assert.equal(items[0].customerPhone, "+84901234567");
  assert.equal(items[0].userId, undefined);
  assert.equal(items[0].createdAtId, undefined);
});

test("reports missing DynamoDB configuration instead of using local storage", async () => {
  const repository = new RecommendationHistoryRepository({ send: async () => assert.fail() }, "");
  await assert.rejects(
    repository.list("cognito-sub-123"),
    RecommendationHistoryUnavailableError,
  );
});
