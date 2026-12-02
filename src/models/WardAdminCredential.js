const mongoose = require("mongoose");

const wardAdminCredentialSchema = new mongoose.Schema(
  {
    wardNumber: {
      type: Number,
      required: true,
      unique: true,
      min: 1,
      max: 20,
    },
    passwordHash: { type: String, required: true },
  },
  { timestamps: true },
);

module.exports = mongoose.model("WardAdminCredential", wardAdminCredentialSchema);
