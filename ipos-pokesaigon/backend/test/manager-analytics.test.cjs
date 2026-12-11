const test = require("node:test");
const assert = require("node:assert/strict");
const { aggregateOrders } = require("../dist/services/analyticsService");
const { can, principalFromVerifiedGatewayEvent } = require("../dist/auth/principal");
const { handler } = require("../dist/handler");
const make = (id, status, paymentStatus, totalAmount, protein = "salmon", updatedAt = "2026-12-01T09:00:00Z") => ({
  orderId: id, status, paymentStatus, totalAmount, updatedAt, createdAt: updatedAt,
  items: [{ base:"white_rice", protein, sauce:"soy_sauce", drink:"water", quantity:2, toppings:[] }],
  tableNumber: "A1", customerPhone: "0900000000",
});
test("analytics counts all status but recognizes only confirmed paid sales", () => {
  const result = aggregateOrders([
    make("a","PAID","PAID",135000), make("b","READY","UNPAID",200000),
    make("c","CANCELLED","UNPAID",500000), make("d","PAID","PAID",65000,"tuna","2026-12-02T09:00:00Z"),
  ]);
  assert.equal(result.totalOrders, 4);
  assert.equal(result.cancelledOrders, 1);
  assert.equal(result.paidOrders, 2);
  assert.equal(result.revenueVnd, 200000);
  assert.equal(result.averagePaidOrderVnd, 100000);
  assert.equal(result.statusCounts.READY, 1);
  assert.deepEqual(result.topProteins, [{id:"salmon",quantity:2},{id:"tuna",quantity:2}]);
  assert.deepEqual(result.salesByDay.map(x=>x.date), ["2026-12-01","2026-12-02"]);
});
test("analytics handles empty orders and invalid legacy amounts", () => {
  assert.equal(aggregateOrders([]).averagePaidOrderVnd, 0);
  const result = aggregateOrders([make("a","PAID","PAID",NaN)]);
  assert.equal(result.revenueVnd, 0);
  assert.equal(result.paidOrders, 0);
});
test("analytics restricted to manager only", () => {
  for(const role of ["CUSTOMER","KITCHEN","CASHIER"]) {
    assert.equal(can({sub:"u",roles:[role]},"analytics:read"),false);
  }
  assert.equal(can({sub:"manager",roles:["MANAGER"]},"analytics:read"),true);
});
test("analytics endpoint rejects missing credentials before database access", async () => {
  const event = {rawPath:"/manager/analytics",requestContext:{http:{method:"GET",path:"/manager/analytics"}}};
  const response = await handler(event);
  assert.equal(response.statusCode,401);
});
test("analytics endpoint rejects authenticated cashier before database access", async () => {
  const old = process.env.COGNITO_CLIENT_ID;
  process.env.COGNITO_CLIENT_ID = "test-client";
  try {
    const event = {rawPath:"/manager/analytics",requestContext:{
      http:{method:"GET",path:"/manager/analytics"},
      authorizer:{jwt:{claims:{sub:"u",token_use:"access",client_id:"test-client","cognito:groups":["CASHIER"]}}}
    }};
    assert.equal((await handler(event)).statusCode,403);
  } finally {
    if (old===undefined) delete process.env.COGNITO_CLIENT_ID;
    else process.env.COGNITO_CLIENT_ID = old;
  }
});

test("preparation duration and peak order hour derive from recorded workflow timestamps", () => {
  const { aggregateOrders } = require("../dist/services/analyticsService");
  const sample = (id, createdAt, preparingAt, readyAt) => ({
    orderId:id, createdAt, updatedAt:readyAt || createdAt, preparingAt, readyAt,
    status:"READY",paymentStatus:"UNPAID",totalAmount:100000,items:[],
  });
  const analytics = aggregateOrders([
    sample("A","2026-12-10T11:01:00Z","2026-12-10T11:04:00Z","2026-12-10T11:14:00Z"),
    sample("B","2026-12-10T11:20:00Z","2026-12-10T11:22:00Z","2026-12-10T11:42:00Z"),
    sample("C","2026-12-10T16:00:00Z",undefined,undefined),
  ]);
  assert.equal(analytics.preparationSampleCount,2);
  assert.equal(analytics.averagePreparationMinutes,15);
  assert.equal(analytics.peakOrderHourUtc,"11:00 UTC");
});
