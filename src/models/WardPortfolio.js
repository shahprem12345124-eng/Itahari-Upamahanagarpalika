const mongoose = require("mongoose");

const wardPortfolioSchema = new mongoose.Schema(
  {
    wardNumber: {
      type: Number,
      required: true,
      unique: true,
      min: 1,
      max: 20,
    },
    image: { type: String, default: "" },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    title: { type: String, trim: true, maxlength: 200, default: "" },
    bio: { type: String, trim: true, maxlength: 2000, default: "" },
    contact: { type: String, trim: true, maxlength: 200, default: "" },
    nameEn: { type: String, trim: true, maxlength: 200, default: "" },
    titleEn: { type: String, trim: true, maxlength: 200, default: "" },
    bioEn: { type: String, trim: true, maxlength: 2000, default: "" },
    contactEn: { type: String, trim: true, maxlength: 200, default: "" },
  },
  { timestamps: true },
);

module.exports = mongoose.model("WardPortfolio", wardPortfolioSchema);
