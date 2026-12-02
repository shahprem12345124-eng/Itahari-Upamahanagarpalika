const express = require("express");
const AdminCredential = require("../models/AdminCredential");
const WardAdminCredential = require("../models/WardAdminCredential");
const { requireAdmin, requireSuperAdmin } = require("../middleware/requireAdmin");
const {
  createAdminToken,
  createWardAdminToken,
  getAdminTokenSecret,
  hashAdminPassword,
  verifyAdminPassword,
  verifyWardAdminPassword,
} = require("../utils/adminCredentials");

const router = express.Router();

router.post("/verify", async (request, response) => {
  const provided = request.body?.password;

  if (!await getAdminTokenSecret()) {
    return response.status(503).json({ message: "ADMIN_PASSWORD सेट गरिएको छैन। server/.env मा पासफ्रेज राख्नुहोस्।" });
  }
  if (typeof provided !== "string") {
    return response.status(400).json({ message: "पासफ्रेज प्रविष्ट गर्नुहोस्।" });
  }

  const signingSecret = await verifyAdminPassword(provided);
  if (!signingSecret) return response.status(401).json({ message: "पासफ्रेज मिलेन। पुनः प्रयास गर्नुहोस्।" });
  response.json({ ok: true, role: "super_admin", token: createAdminToken(signingSecret) });
});

router.post("/ward-login", async (request, response) => {
  const wardNumber = Number(request.body?.wardNumber);
  const password = request.body?.password;
  if (!Number.isInteger(wardNumber) || wardNumber < 1 || wardNumber > 20) {
    return response.status(400).json({ message: "वडा नम्बर १ देखि २० सम्म छान्नुहोस्।" });
  }
  if (typeof password !== "string" || !password || password.length > 256) {
    return response.status(400).json({ message: "वडा नम्बर र पासफ्रेज प्रविष्ट गर्नुहोस्।" });
  }

  const signingSecret = await verifyWardAdminPassword(password, wardNumber);
  if (!signingSecret) {
    return response.status(401).json({ message: "वडा नम्बर वा पासफ्रेज मिलेन।" });
  }
  response.json({
    ok: true,
    role: "ward_admin",
    wardNumber,
    token: createWardAdminToken(signingSecret, wardNumber),
  });
});

router.get("/ward-admins", requireAdmin, requireSuperAdmin, async (_request, response) => {
  const credentials = await WardAdminCredential.find()
    .select("wardNumber createdAt updatedAt")
    .lean();
  const byWard = new Map(credentials.map((credential) => [credential.wardNumber, credential]));
  response.json({
    data: Array.from({ length: 20 }, (_, index) => {
      const wardNumber = index + 1;
      const credential = byWard.get(wardNumber);
      return {
        wardNumber,
        configured: Boolean(credential),
        updatedAt: credential?.updatedAt || null,
      };
    }),
  });
});

router.put("/ward-admins/:wardNumber/password", requireAdmin, requireSuperAdmin, async (request, response) => {
  const wardNumber = Number(request.params.wardNumber);
  const { password } = request.body || {};
  if (!Number.isInteger(wardNumber) || wardNumber < 1 || wardNumber > 20) {
    return response.status(400).json({ message: "वडा नम्बर १ देखि २० सम्म छान्नुहोस्।" });
  }
  if (typeof password !== "string" || password.length < 12 || password.length > 256) {
    return response.status(400).json({ message: "नयाँ पासफ्रेज १२ देखि २५६ वर्णको हुनुपर्छ।" });
  }

  const passwordHash = await hashAdminPassword(password);
  await WardAdminCredential.findOneAndUpdate(
    { wardNumber },
    { $set: { passwordHash }, $setOnInsert: { wardNumber } },
    { new: true, upsert: true, runValidators: true },
  );
  response.json({ data: { wardNumber, configured: true } });
});

router.put("/change-password", requireAdmin, requireSuperAdmin, async (request, response) => {
  const { currentPassword, newPassword } = request.body || {};
  if (
    typeof currentPassword !== "string"
    || typeof newPassword !== "string"
  ) {
    return response.status(400).json({ message: "हालको र नयाँ पासफ्रेज प्रविष्ट गर्नुहोस्।" });
  }

  if (!await verifyAdminPassword(currentPassword)) {
    return response.status(401).json({ message: "हालको पासफ्रेज मिलेन।" });
  }
  if (newPassword.length < 12 || newPassword.length > 256) {
    return response.status(400).json({ message: "नयाँ पासफ्रेज १२ देखि २५६ वर्णको हुनुपर्छ।" });
  }
  if (newPassword === currentPassword) {
    return response.status(400).json({ message: "नयाँ पासफ्रेज हालको पासफ्रेजभन्दा फरक हुनुपर्छ।" });
  }

  const passwordHash = await hashAdminPassword(newPassword);
  await AdminCredential.findOneAndUpdate(
    { key: "main" },
    { $set: { passwordHash }, $setOnInsert: { key: "main" } },
    { new: true, upsert: true, runValidators: true },
  );
  response.json({ message: "पासफ्रेज परिवर्तन भयो। नयाँ पासफ्रेजले पुनः प्रवेश गर्नुहोस्।" });
});

module.exports = router;
