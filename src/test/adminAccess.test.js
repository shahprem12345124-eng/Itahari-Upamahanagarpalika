const assert = require("node:assert/strict");
const test = require("node:test");
const {
  createAdminToken,
  createWardAdminToken,
  verifyAdminToken,
} = require("../utils/adminTokens");
const { getComplaintScope } = require("../utils/adminScope");

test("super-admin tokens preserve the existing token format and role", () => {
  const token = createAdminToken("super-secret");
  assert.deepEqual(verifyAdminToken(token, "super-secret"), {
    role: "super_admin",
    wardNumber: null,
  });
  assert.equal(verifyAdminToken(token, "wrong-secret"), null);
});

test("ward-admin tokens carry a signed ward scope", () => {
  const token = createWardAdminToken("ward-secret", 12);
  assert.deepEqual(verifyAdminToken(token, "ward-secret"), {
    role: "ward_admin",
    wardNumber: 12,
  });

  const tampered = token.replace(".12.", ".13.");
  assert.equal(verifyAdminToken(tampered, "ward-secret"), null);
  assert.equal(verifyAdminToken(token, "rotated-secret"), null);
  assert.equal(verifyAdminToken(`${Date.now()}.ward_admin.21.${"0".repeat(64)}`, "ward-secret"), null);
});

test("admin tokens reject invalid, expired, and future timestamps", () => {
  const expiredToken = `${Math.floor(Date.now() / 1000) - 8 * 60 * 60 - 1}.` +
    `${"0".repeat(64)}`;
  const futureToken = `${Math.floor(Date.now() / 1000) + 61}.` +
    `${"0".repeat(64)}`;
  assert.equal(verifyAdminToken("invalid", "secret"), null);
  assert.equal(verifyAdminToken(expiredToken, "secret"), null);
  assert.equal(verifyAdminToken(futureToken, "secret"), null);
});

test("ward admins are restricted to complaints from their ward", () => {
  assert.deepEqual(getComplaintScope({ role: "ward_admin", wardNumber: 12 }), {
    ward: "वडा नं. 12",
  });
  assert.deepEqual(getComplaintScope({ role: "super_admin", wardNumber: null }), {});
});
