const test = require("node:test");
const assert = require("node:assert/strict");
const {
  getVerifiedCustomerPhone,
  CustomerIdentityUnavailableError,
  CustomerPhoneUnavailableError,
} = require("../dist/services/customerIdentityService");

test("reads only a phone number verified by Cognito UserInfo", async () => {
  const phone = await getVerifiedCustomerPhone(
    "access-token",
    "https://customer.example",
    async (url, options) => {
      assert.equal(url.href, "https://customer.example/oauth2/userInfo");
      assert.equal(options.headers.Authorization, "Bearer access-token");
      return {
        ok: true,
        json: async () => ({
          phone_number: "+84901234567",
          phone_number_verified: true,
        }),
      };
    },
  );
  assert.equal(phone, "+84901234567");
});

test("rejects unverified or missing customer phone numbers", async () => {
  await assert.rejects(
    getVerifiedCustomerPhone("access-token", "https://customer.example", async () => ({
      ok: true,
      json: async () => ({ phone_number: "+84901234567", phone_number_verified: false }),
    })),
    CustomerPhoneUnavailableError,
  );
  await assert.rejects(
    getVerifiedCustomerPhone(null, "https://customer.example"),
    CustomerPhoneUnavailableError,
  );
});

test("reports Cognito UserInfo service failures without exposing a phone", async () => {
  await assert.rejects(
    getVerifiedCustomerPhone("access-token", "http://customer.example", async () => assert.fail()),
    CustomerIdentityUnavailableError,
  );
  await assert.rejects(
    getVerifiedCustomerPhone("access-token", "https://customer.example", async () => ({ ok: false })),
    CustomerIdentityUnavailableError,
  );
});
