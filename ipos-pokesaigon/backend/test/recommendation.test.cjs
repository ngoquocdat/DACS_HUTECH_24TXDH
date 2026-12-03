const test = require("node:test");
const assert = require("node:assert/strict");
const { generateCandidates, validateRecommendationRequest, publicMenu } = require("../dist/services/recommendationService");
const { handler } = require("../dist/handler");

test("recommendation refuses malformed and unbounded budget", () => {
  for (const req of [null, {}, [], {maxBudgetVnd:-1}, {maxBudgetVnd:100000000}, {maxBudgetVnd:150000.1}, {maxBudgetVnd:150000,protein:"invented"}, {maxBudgetVnd:150000,avoidSpicy:"true"}]) {
    assert.equal(validateRecommendationRequest(req),false);
  }
});
test("every recommendation ID exists in trusted menu and respects budget", () => {
  const req={maxBudgetVnd:160000,avoidSpicy:true};
  assert.equal(validateRecommendationRequest(req),true);
  const menu=publicMenu(), out=generateCandidates(req);
  assert.ok(out.length>0 && out.length<=5);
  for (const r of out) {
    const {base,protein,sauce,drink,toppings,quantity}=r.selection;
    assert.ok(Object.hasOwn(menu.bases,base));
    assert.ok(Object.hasOwn(menu.proteins,protein));
    assert.ok(Object.hasOwn(menu.sauces,sauce));
    assert.ok(Object.hasOwn(menu.drinks,drink));
    assert.equal(quantity,1);
    assert.deepEqual(toppings,[]);
    assert.notEqual(sauce,"spicy_mayo");
    const calc=menu.baseBowlPriceVnd+menu.bases[base].price+menu.proteins[protein].price+menu.sauces[sauce].price+menu.drinks[drink].price;
    assert.equal(r.totalAmountVnd,calc);
    assert.ok(calc<=req.maxBudgetVnd);
  }
});
test("unaffordable budget safely returns empty result", () => {
  assert.deepEqual(generateCandidates({maxBudgetVnd:99000,protein:"salmon"}),[]);
});
test("anonymous request cannot fetch menu/candidates", async () => {
  for(const [method,path] of [["GET","/menu"],["POST","/recommendations/candidates"]]) {
    const res=await handler({rawPath:path,requestContext:{http:{method,path}}});
    assert.equal(res.statusCode,401);
  }
});
