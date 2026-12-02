const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");
const test = require("node:test");
const AdminCredential = require("../models/AdminCredential");
const Complaint = require("../models/Complaint");
const complaintRoutes = require("../routes/complaints");
const { createAdminToken } = require("../utils/adminTokens");

function createComplaint(reviewMessage) {
  return new Complaint({
    fullName: "Test Resident",
    phone: "9800000000",
    ward: "वडा नं. 1",
    department: "अन्य",
    details: "This complaint has enough detail.",
    ...(reviewMessage === undefined ? {} : { reviewMessage }),
  });
}

test("complaints default the review message to empty and trim saved messages", async () => {
  const complaint = createComplaint("  कृपया थप विवरण दिनुहोस्।  ");
  await complaint.validate();
  assert.equal(complaint.reviewMessage, "कृपया थप विवरण दिनुहोस्।");

  const complaintWithoutMessage = createComplaint();
  await complaintWithoutMessage.validate();
  assert.equal(complaintWithoutMessage.reviewMessage, "");
});

test("complaints reject review messages longer than 1000 characters", async () => {
  const complaint = createComplaint("x".repeat(1001));
  await assert.rejects(complaint.validate(), { name: "ValidationError" });
});

test("admins can save a review message for the public progress checker", async () => {
  const secret = "review-test-secret";
  const originalPassword = process.env.ADMIN_PASSWORD;
  const originalAdminFindOne = AdminCredential.findOne;
  const originalComplaintFindById = Complaint.findById;
  const originalComplaintFindOneAndUpdate = Complaint.findOneAndUpdate;
  const id = new mongoose.Types.ObjectId();
  const createdAt = new Date("2026-01-01T00:00:00.000Z");
  let complaint = { _id: id, status: "pending", createdAt, reviewMessage: "" };
  let updateCalls = 0;
  let server;

  process.env.ADMIN_PASSWORD = secret;
  AdminCredential.findOne = () => ({ select: () => ({ lean: async () => null }) });
  Complaint.findById = () => ({
    select(fields) {
      assert.equal(fields, "status createdAt reviewMessage");
      return { lean: async () => ({ ...complaint, fullName: "Private resident data" }) };
    },
  });
  Complaint.findOneAndUpdate = async (_filter, update) => {
    updateCalls += 1;
    complaint = { ...complaint, ...update.$set };
    return complaint;
  };

  try {
    const app = express();
    app.use(express.json());
    app.use("/api/complaints", complaintRoutes);
    server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}/api/complaints`;
    const authorization = `Bearer ${createAdminToken(secret)}`;

    const saveResponse = await fetch(`${baseUrl}/${id}/status`, {
      method: "PATCH",
      headers: { authorization, "content-type": "application/json" },
      body: JSON.stringify({ status: "pending", reviewMessage: "  Please provide more details.  " }),
    });
    assert.equal(saveResponse.status, 200);
    assert.equal((await saveResponse.json()).data.reviewMessage, "Please provide more details.");

    const statusResponse = await fetch(`${baseUrl}/${id}/status`, {
      method: "PATCH",
      headers: { authorization, "content-type": "application/json" },
      body: JSON.stringify({ status: "completed" }),
    });
    assert.equal(statusResponse.status, 200);
    assert.equal((await statusResponse.json()).data.reviewMessage, "Please provide more details.");

    const trackResponse = await fetch(`${baseUrl}/track/${id}`);
    const tracked = await trackResponse.json();
    assert.equal(trackResponse.status, 200);
    assert.deepEqual(tracked.data, {
      id: id.toString(),
      status: "completed",
      createdAt: createdAt.toISOString(),
      reviewMessage: "Please provide more details.",
    });
    assert.equal(JSON.stringify(tracked).includes("Private resident data"), false);

    const invalidResponse = await fetch(`${baseUrl}/${id}/status`, {
      method: "PATCH",
      headers: { authorization, "content-type": "application/json" },
      body: JSON.stringify({ status: "completed", reviewMessage: "x".repeat(1001) }),
    });
    assert.equal(invalidResponse.status, 400);
    assert.equal(updateCalls, 2);
  } finally {
    if (server?.listening) {
      await new Promise((resolve) => server.close(resolve));
    }
    Complaint.findById = originalComplaintFindById;
    Complaint.findOneAndUpdate = originalComplaintFindOneAndUpdate;
    AdminCredential.findOne = originalAdminFindOne;
    if (originalPassword === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = originalPassword;
  }
});
