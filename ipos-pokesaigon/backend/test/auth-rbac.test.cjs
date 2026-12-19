const test = require("node:test");
const assert = require("node:assert/strict");
const { can, principalFromVerifiedGatewayEvent } = require("../dist/auth/principal");
const { handler } = require("../dist/handler");

const previous = process.env.COGNITO_CLIENT_ID;
const previousCustomer = process.env.CUSTOMER_COGNITO_CLIENT_ID;
process.env.COGNITO_CLIENT_ID = "uat-public-client";
process.env.CUSTOMER_COGNITO_CLIENT_ID = "customer-public-client";

function event({ method = "GET", path = "/orders", groups, sub = "user-1", tokenUse = "access", clientId = "uat-public-client", body } = {}) {
  const claims = {
    sub, token_use: tokenUse, client_id: clientId,
    ...(groups === undefined ? {} : { "cognito:groups": groups }),
  };
  return {
    rawPath: path,
    body,
    requestContext: {
      http: { method, path },
      authorizer: { jwt: { claims, scopes: [] } },
    },
  };
}
test("rejects missing verified claims", async () => {
  const e = event();
  delete e.requestContext.authorizer;
  assert.equal((await handler(e)).statusCode, 401);
});
test("rejects ID tokens and mismatched client IDs", () => {
  assert.equal(principalFromVerifiedGatewayEvent(event({ tokenUse: "id" })), null);
  assert.equal(principalFromVerifiedGatewayEvent(event({ clientId: "another-app" })), null);
});
test("does not accept user-controlled Authorization or role headers", () => {
  const e = event();
  delete e.requestContext.authorizer;
  e.headers = { authorization: "Bearer fake", "x-role": "MANAGER" };
  assert.equal(principalFromVerifiedGatewayEvent(e), null);
});
test("customer receives no staff privilege", () => {
  const principal = principalFromVerifiedGatewayEvent(event());
  assert.deepEqual(principal.roles, ["CUSTOMER"]);
  assert.equal(can(principal, "order:status"), false);
  assert.equal(can(principal, "order:payment"), false);
  assert.equal(can(principal, "order:list"), false);
});
test("customer pool identities cannot inherit staff groups", () => {
  const principal = principalFromVerifiedGatewayEvent(event({
    clientId: "customer-public-client",
    groups: ["MANAGER", "KITCHEN"],
  }));
  assert.equal(principal.authProvider, "customer");
  assert.deepEqual(principal.roles, ["CUSTOMER"]);
  assert.equal(can(principal, "analytics:read"), false);
});
test("customer tokens must use the customer API route prefix", async () => {
  const customerPath = event({ clientId: "customer-public-client", path: "/customer/menu" });
  const staffPath = event({ clientId: "customer-public-client", path: "/menu" });
  const staffTokenOnCustomerPath = event({ path: "/customer/menu" });
  assert.equal((await handler(customerPath)).statusCode, 200);
  assert.equal((await handler(staffPath)).statusCode, 403);
  assert.equal((await handler(staffTokenOnCustomerPath)).statusCode, 403);
});
test("customer can create an order through the customer JWT route", async () => {
  const service = require("../dist/services/orderService").orderService;
  const original = service.createOrder;
  const oldTopicArn = process.env.SNS_NEW_ORDER_TOPIC_ARN;
  process.env.SNS_NEW_ORDER_TOPIC_ARN = "";
  let ownerSub;
  service.createOrder = async (_request, sub) => {
    ownerSub = sub;
    return { orderId: "ORD-CUSTOMER", tableNumber: "A1", totalAmount: 100, status: "PENDING" };
  };
  try {
    const result = await handler(event({
      method: "POST",
      path: "/customer/orders",
      clientId: "customer-public-client",
      body: JSON.stringify({
        tableNumber: "A1",
        customerPhone: "+84912345678",
        items: [{ base: "white_rice", protein: "salmon", sauce: "soy_sauce" }],
      }),
    }));
    assert.equal(result.statusCode, 201);
    assert.equal(ownerSub, "user-1");
  } finally {
    service.createOrder = original;
    if (oldTopicArn === undefined) delete process.env.SNS_NEW_ORDER_TOPIC_ARN;
    else process.env.SNS_NEW_ORDER_TOPIC_ARN = oldTopicArn;
  }
});
test("kitchen cannot confirm payment", async () => {
  const e = event({ method: "PATCH", path: "/orders/ORD-1/payment", groups: ["KITCHEN"] });
  assert.equal((await handler(e)).statusCode, 403);
});
test("cashier cannot update kitchen status", async () => {
  const e = event({ method: "PATCH", path: "/orders/ORD-1/status", groups: "CASHIER" });
  assert.equal((await handler(e)).statusCode, 403);
});
test("customer cannot read all orders", async () => {
  assert.equal((await handler(event())).statusCode, 403);
});
test("manager permissions are read, status and payment", () => {
  const p = principalFromVerifiedGatewayEvent(event({ groups: ["MANAGER"] }));
  assert.equal(can(p, "order:read-all"), true);
  assert.equal(can(p, "order:status"), true);
  assert.equal(can(p, "order:payment"), true);
});
test("unknown group grants no staff privileges", () => {
  const p = principalFromVerifiedGatewayEvent(event({ groups: ["ADMIN", "CUSTOMER"] }));
  assert.deepEqual(p.roles, ["CUSTOMER"]);
});
test("customer can read own order but not another user's order", async () => {
  const service = require("../dist/services/orderService").orderService;
  const original = service.getOrder;
  try {
    service.getOrder = async () => ({
      orderId: "ORD-1",
      ownerSub: "customer-owner",
      customerPhone: "0900000000",
      tableNumber: "A1",
      items: [], status: "PENDING", paymentStatus: "UNPAID", totalAmount: 0,
      createdAt: "2026-11-10T00:00:00.000Z", updatedAt: "2026-11-10T00:00:00.000Z",
    });
    const own = await handler(event({ path: "/orders/ORD-1", sub: "customer-owner" }));
    const other = await handler(event({ path: "/orders/ORD-1", sub: "customer-other" }));
    const manager = await handler(event({ path: "/orders/ORD-1", sub: "manager", groups: ["MANAGER"] }));
    assert.equal(own.statusCode, 200);
    assert.equal(other.statusCode, 404);
    assert.equal(manager.statusCode, 200);
  } finally {
    service.getOrder = original;
  }
});
test("legacy orders without ownerSub are staff only", async () => {
  const service = require("../dist/services/orderService").orderService;
  const original = service.getOrder;
  try {
    service.getOrder = async () => ({
      orderId: "ORD-LEGACY", customerPhone: "0900000000", tableNumber: "A1",
      items: [], status: "PENDING", paymentStatus: "UNPAID", totalAmount: 0,
      createdAt: "2026-11-10T00:00:00.000Z", updatedAt: "2026-11-10T00:00:00.000Z",
    });
    assert.equal((await handler(event({ path: "/orders/ORD-LEGACY" }))).statusCode, 404);
    assert.equal((await handler(event({ path: "/orders/ORD-LEGACY", groups: ["CASHIER"] }))).statusCode, 200);
  } finally {
    service.getOrder = original;
  }
});
test.after(() => {
  if (previous === undefined) delete process.env.COGNITO_CLIENT_ID;
  else process.env.COGNITO_CLIENT_ID = previous;
  if (previousCustomer === undefined) delete process.env.CUSTOMER_COGNITO_CLIENT_ID;
  else process.env.CUSTOMER_COGNITO_CLIENT_ID = previousCustomer;
});

test("supports Cognito groups serialized as JSON arrays", () => {
  const principal = principalFromVerifiedGatewayEvent(event({ groups: '["MANAGER","KITCHEN"]' }));
  assert.deepEqual(principal.roles, ["KITCHEN","MANAGER"]);
  const unknown = principalFromVerifiedGatewayEvent(event({ groups: '["UNKNOWN"]' }));
  assert.deepEqual(unknown.roles, ["CUSTOMER"]);
});
