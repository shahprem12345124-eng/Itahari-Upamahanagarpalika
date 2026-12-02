const express = require("express");
const Setting = require("../models/Setting");
const WardPortfolio = require("../models/WardPortfolio");
const { upload } = require("../middleware/upload");
const { requireAdmin, requireSuperAdmin } = require("../middleware/requireAdmin");
const { removeUploadedImage, uploadedImagePath } = require("../utils/images");

const router = express.Router();

router.get("/", async (_request, response) => {
  const data = await Setting.findOne({ key: "main" }).lean();
  response.json({ data: data || { mayorImage: "" } });
});

router.put("/mayor-profile", requireAdmin, requireSuperAdmin, async (request, response) => {
  const fields = [
    "mayorName",
    "mayorTitle",
    "mayorBio",
    "mayorContact",
    "mayorNameEn",
    "mayorTitleEn",
    "mayorBioEn",
    "mayorContactEn",
  ];
  const limits = { mayorBio: 2000, mayorBioEn: 2000, mayorContact: 200, mayorContactEn: 200 };
  const profile = {};

  for (const field of fields) {
    const value = request.body?.[field];
    if (typeof value !== "string") {
      return response.status(400).json({ message: `${field} must be a string.` });
    }
    const trimmed = value.trim();
    if (trimmed.length > (limits[field] || 200)) {
      return response.status(400).json({ message: `${field} exceeds the maximum length.` });
    }
    profile[field] = trimmed;
  }

  const setting = await Setting.findOneAndUpdate(
    { key: "main" },
    { $set: profile, $setOnInsert: { key: "main" } },
    { new: true, upsert: true, runValidators: true },
  );
  response.json({ data: setting });
});

router.put("/running-programs", requireAdmin, requireSuperAdmin, async (request, response) => {
  if (!Array.isArray(request.body?.programs)) {
    return response.status(400).json({ message: "चलिरहेको कार्यक्रमको सूची मान्य छैन।" });
  }

  const programs = request.body.programs.slice(0, 12).map((program) => ({
    title: typeof program.title === "string" ? program.title.trim() : "",
    titleEn: typeof program.titleEn === "string" ? program.titleEn.trim() : "",
    detail: typeof program.detail === "string" ? program.detail.trim() : "",
    detailEn: typeof program.detailEn === "string" ? program.detailEn.trim() : "",
  })).filter((program) => program.title);

  if (programs.some((program) =>
    program.title.length > 180 ||
    program.titleEn.length > 180 ||
    program.detail.length > 500 ||
    program.detailEn.length > 500
  )) {
    return response.status(400).json({ message: "कार्यक्रमको विवरण धेरै लामो छ।" });
  }

  const setting = await Setting.findOneAndUpdate(
    { key: "main" },
    { $set: { currentPrograms: programs }, $setOnInsert: { key: "main" } },
    { new: true, upsert: true, runValidators: true },
  );
  response.json({ data: setting });
});

router.put("/mayor-image", requireAdmin, requireSuperAdmin, upload.single("image"), async (request, response) => {
  if (!request.file) {
    return response.status(400).json({ message: "अपलोड गर्न तस्बिर छान्नुहोस्।" });
  }
  const previous = await Setting.findOne({ key: "main" }).lean();
  let setting;
  try {
    setting = await Setting.findOneAndUpdate(
      { key: "main" },
      { $set: { mayorImage: uploadedImagePath(request.file) }, $setOnInsert: { key: "main" } },
      { new: true, upsert: true, runValidators: true },
    );
  } catch (error) {
    await removeUploadedImage(uploadedImagePath(request.file));
    throw error;
  }
  if (previous?.mayorImage && previous.mayorImage !== setting.mayorImage) {
    await removeUploadedImage(previous.mayorImage);
  }
  response.json({ data: setting });
});

router.get("/ward-portfolios", requireAdmin, requireSuperAdmin, async (_request, response) => {
  const profiles = await WardPortfolio.find().sort({ wardNumber: 1 }).lean();
  const byWard = new Map(profiles.map((profile) => [profile.wardNumber, profile]));
  response.json({
    data: Array.from({ length: 20 }, (_, index) => (
      byWard.get(index + 1) || { wardNumber: index + 1 }
    )),
  });
});

router.put(
  "/ward-portfolios/:wardNumber",
  requireAdmin,
  requireSuperAdmin,
  upload.single("image"),
  async (request, response) => {
    const wardNumber = Number(request.params.wardNumber);
    if (!Number.isInteger(wardNumber) || wardNumber < 1 || wardNumber > 20) {
      await removeUploadedImage(uploadedImagePath(request.file));
      return response.status(400).json({ message: "वडा नम्बर १ देखि २० सम्म छान्नुहोस्।" });
    }

    const fields = [
      ["name", 200],
      ["title", 200],
      ["bio", 2000],
      ["contact", 200],
      ["nameEn", 200],
      ["titleEn", 200],
      ["bioEn", 2000],
      ["contactEn", 200],
    ];
    const profile = {};
    for (const [field, maxLength] of fields) {
      const value = request.body?.[field];
      if (typeof value !== "string" || value.trim().length > maxLength) {
        await removeUploadedImage(uploadedImagePath(request.file));
        return response.status(400).json({ message: `${field} is required and must be at most ${maxLength} characters.` });
      }
      profile[field] = value.trim();
    }
    if (!profile.name) {
      await removeUploadedImage(uploadedImagePath(request.file));
      return response.status(400).json({ message: "वडा अध्यक्षको नाम आवश्यक छ।" });
    }

    const image = uploadedImagePath(request.file);
    let previous;
    let data;
    try {
      previous = await WardPortfolio.findOne({ wardNumber }).select("image").lean();
      data = await WardPortfolio.findOneAndUpdate(
        { wardNumber },
        { $set: { ...profile, ...(image ? { image } : {}) }, $setOnInsert: { wardNumber } },
        { new: true, upsert: true, runValidators: true },
      );
    } catch (error) {
      await removeUploadedImage(image);
      throw error;
    }
    if (image && previous?.image && previous.image !== image) {
      await removeUploadedImage(previous.image);
    }
    response.json({ data });
  },
);

module.exports = router;
