const express = require("express");
const mongoose = require("mongoose");
const Complaint = require("../models/Complaint");
const { requireAdmin, requireSuperAdmin } = require("../middleware/requireAdmin");
const { upload } = require("../middleware/upload");
const { removeUploadedImage, uploadedImagePath } = require("../utils/images");
const { getComplaintScope } = require("../utils/adminScope");

const router = express.Router();

router.get("/", requireAdmin, async (request, response) => {
  const data = await Complaint.find(getComplaintScope(request.admin)).sort({ createdAt: -1 }).lean();
  response.json({ data });
});

router.get("/track/:id", async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return response.status(400).json({ message: "गुनासो सन्दर्भ नम्बर मान्य छैन।" });
  }
  const complaint = await Complaint.findById(request.params.id).select("status createdAt reviewMessage").lean();
  if (!complaint) return response.status(404).json({ message: "यस सन्दर्भ नम्बरको गुनासो भेटिएन।" });
  response.json({
    data: {
      id: complaint._id,
      status: complaint.status || "pending",
      createdAt: complaint.createdAt,
      reviewMessage: complaint.reviewMessage || "",
    },
  });
});

router.get("/:id", requireAdmin, async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return response.status(400).json({ message: "गुनासो पहिचान मान्य छैन।" });
  }
  const data = await Complaint.findOne({
    _id: request.params.id,
    ...getComplaintScope(request.admin),
  }).lean();
  if (!data) return response.status(404).json({ message: "गुनासो भेटिएन।" });
  response.json({ data });
});

router.post("/", upload.single("image"), async (request, response) => {
  const locationFields = ["latitude", "longitude", "accuracy"];
  const hasLocation = locationFields.some((field) => Object.prototype.hasOwnProperty.call(request.body, field));
  let location;
  if (hasLocation) {
    const { latitude: latitudeValue, longitude: longitudeValue, accuracy: accuracyValue } = request.body;
    const latitude = Number(latitudeValue);
    const longitude = Number(longitudeValue);
    const accuracy = accuracyValue === undefined || accuracyValue === "" ? undefined : Number(accuracyValue);
    if (
      typeof latitudeValue !== "string"
      || latitudeValue.trim() === ""
      || typeof longitudeValue !== "string"
      || longitudeValue.trim() === ""
      || !Number.isFinite(latitude)
      || latitude < -90
      || latitude > 90
      || !Number.isFinite(longitude)
      || longitude < -180
      || longitude > 180
      || (accuracy !== undefined && (!Number.isFinite(accuracy) || accuracy < 0))
    ) {
      await removeUploadedImage(uploadedImagePath(request.file));
      return response.status(400).json({ message: "स्थान विवरण मान्य छैन।" });
    }
    location = { latitude, longitude, ...(accuracy !== undefined ? { accuracy } : {}) };
  }

  const data = new Complaint({
    fullName: request.body.fullName,
    phone: request.body.phone,
    ward: request.body.ward,
    department: request.body.department,
    details: request.body.details,
    image: uploadedImagePath(request.file),
    ...(location ? { location } : {}),
  });
  try {
    await data.save();
  } catch (error) {
    await removeUploadedImage(data.image);
    throw error;
  }
  response.status(201).json({ data });
});

router.patch("/:id/status", requireAdmin, async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return response.status(400).json({ message: "गुनासो पहिचान मान्य छैन।" });
  }
  const body = request.body || {};
  const { status, reviewMessage } = body;
  if (!["pending", "completed", "cancelled"].includes(status)) {
    return response.status(400).json({ message: "गुनासोको अवस्था मान्य छैन।" });
  }
  const update = { status };
  if (Object.prototype.hasOwnProperty.call(body, "reviewMessage")) {
    if (typeof reviewMessage !== "string" || reviewMessage.length > 1000) {
      return response.status(400).json({ message: "समीक्षा सन्देश मान्य छैन।" });
    }
    update.reviewMessage = reviewMessage.trim();
  }
  const complaint = await Complaint.findOneAndUpdate(
    { _id: request.params.id, ...getComplaintScope(request.admin) },
    { $set: update },
    { new: true, runValidators: true },
  );
  if (!complaint) return response.status(404).json({ message: "गुनासो भेटिएन।" });
  response.json({ data: complaint });
});

router.delete("/:id", requireAdmin, requireSuperAdmin, async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return response.status(400).json({ message: "गुनासो पहिचान मान्य छैन।" });
  }
  const complaint = await Complaint.findByIdAndDelete(request.params.id);
  if (!complaint) return response.status(404).json({ message: "गुनासो भेटिएन।" });
  await removeUploadedImage(complaint.image);
  response.json({ message: "गुनासो हटाइयो।" });
});

module.exports = router;
