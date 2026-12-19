const test = require("node:test");
const assert = require("node:assert/strict");
const {
  recommendWithCopilot,
} = require("../dist/ai/copilotRecommendation");
const { CopilotUnavailableError } = require("../dist/ai/copilotCli");

test("Copilot recommendation can only return a trusted in-budget candidate", async () => {
  let prompt;
  const result = await recommendWithCopilot(
    {
      prompt: "Ưu tiên quinoa và cá hồi, không cay.",
      maxBudgetVnd: 160000,
      avoidSpicy: true,
    },
    async (_system, user) => {
      prompt = JSON.parse(user);
      const quinoa = prompt.choices.findIndex(
        (choice) => choice.base === "quinoa" && choice.protein === "salmon",
      );
      return JSON.stringify({
        choiceIndex: quinoa,
        reason: "Quinoa và cá hồi phù hợp sở thích, sốt không cay.",
      });
    },
  );

  assert.equal(result.engine, "github-copilot-cli");
  assert.equal(result.choice.selection.protein, "salmon");
  assert.equal(result.choice.selection.base, "quinoa");
  assert.notEqual(result.choice.selection.sauce, "spicy_mayo");
  assert.ok(result.choice.totalAmountVnd <= 160000);
  assert.equal(prompt.preference, "Ưu tiên quinoa và cá hồi, không cay.");
});

test("Copilot recommendation reports unavailable instead of inventing an answer", async () => {
  await assert.rejects(
    recommendWithCopilot(
      { prompt: "Gợi ý món cá hồi", maxBudgetVnd: 160000 },
      async () => "not structured output",
    ),
    CopilotUnavailableError,
  );
});
