const crypto = require("node:crypto");

const TOKEN_LIFETIME_SECONDS = 8 * 60 * 60;

function createAdminToken(signingSecret) {
  const issuedAt = Math.floor(Date.now() / 1000).toString();
  const signature = crypto.createHmac("sha256", signingSecret).update(issuedAt).digest("hex");
  return `${issuedAt}.${signature}`;
}

function createWardAdminToken(signingSecret, wardNumber) {
  const issuedAt = Math.floor(Date.now() / 1000).toString();
  const payload = `${issuedAt}.ward_admin.${wardNumber}`;
  const signature = crypto.createHmac("sha256", signingSecret).update(payload).digest("hex");
  return `${payload}.${signature}`;
}

function parseAdminToken(token) {
  const parts = typeof token === "string" ? token.split(".") : [];
  if (parts.length === 2) {
    const [issuedAt, signature] = parts;
    if (/^\d+$/.test(issuedAt) && /^[a-f0-9]{64}$/.test(signature)) {
      return { issuedAt, role: "super_admin", wardNumber: null, signature, payload: issuedAt };
    }
    return null;
  }

  if (parts.length !== 4) return null;
  const [issuedAt, role, wardValue, signature] = parts;
  const wardNumber = Number(wardValue);
  if (
    !/^\d+$/.test(issuedAt)
    || role !== "ward_admin"
    || !/^[1-9]\d*$/.test(wardValue)
    || !Number.isInteger(wardNumber)
    || wardNumber > 20
    || !/^[a-f0-9]{64}$/.test(signature)
  ) {
    return null;
  }
  return {
    issuedAt,
    role,
    wardNumber,
    signature,
    payload: `${issuedAt}.${role}.${wardNumber}`,
  };
}

function verifyAdminToken(token, signingSecret, now = Math.floor(Date.now() / 1000)) {
  const parsed = parseAdminToken(token);
  if (!parsed || !signingSecret) return null;

  const timestamp = Number(parsed.issuedAt);
  if (
    !Number.isSafeInteger(timestamp)
    || timestamp > now + 60
    || now - timestamp > TOKEN_LIFETIME_SECONDS
  ) {
    return null;
  }

  const expected = crypto.createHmac("sha256", signingSecret).update(parsed.payload).digest();
  const provided = Buffer.from(parsed.signature, "hex");
  if (!crypto.timingSafeEqual(expected, provided)) return null;
  return { role: parsed.role, wardNumber: parsed.wardNumber };
}

module.exports = {
  createAdminToken,
  createWardAdminToken,
  parseAdminToken,
  verifyAdminToken,
};
