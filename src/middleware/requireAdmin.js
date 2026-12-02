const WardAdminCredential = require("../models/WardAdminCredential");
const {
  getAdminTokenSecret,
  parseAdminToken,
  verifyAdminToken,
} = require("../utils/adminCredentials");

async function requireAdmin(request, response, next) {
  const authorization = request.get("authorization") || "";
  const [scheme, token, extra] = authorization.split(" ");
  const parsed = parseAdminToken(token);
  if (scheme !== "Bearer" || extra !== undefined || !parsed) {
    return response.status(401).json({ message: "Administrator sign-in is required." });
  }

  let signingSecret;
  if (parsed.role === "ward_admin") {
    const credential = await WardAdminCredential.findOne({ wardNumber: parsed.wardNumber })
      .select("passwordHash")
      .lean();
    signingSecret = credential?.passwordHash;
    if (!signingSecret) {
      return response.status(401).json({ message: "Administrator sign-in is required." });
    }
  } else {
    signingSecret = await getAdminTokenSecret();
    if (!signingSecret) {
      return response.status(503).json({ message: "Administrator sign-in is not configured." });
    }
  }
  const admin = verifyAdminToken(token, signingSecret);
  if (!admin) {
    return response.status(401).json({ message: "Administrator sign-in is required." });
  }
  request.admin = admin;
  next();
}

function requireSuperAdmin(request, response, next) {
  if (request.admin?.role !== "super_admin") {
    return response.status(403).json({ message: "Only the super administrator can perform this action." });
  }
  next();
}

module.exports = { requireAdmin, requireSuperAdmin };
