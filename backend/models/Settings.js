const mongoose = require("mongoose");

const SettingsSchema = new mongoose.Schema({
  key: { type: String, default: "global", unique: true, immutable: true },
  showPriceHome: { type: Boolean, default: true },
  showPriceGros: { type: Boolean, default: true },
  requireAllProductFields: { type: Boolean, default: true }
}, { timestamps: true, versionKey: false });

module.exports = mongoose.model("Settings", SettingsSchema);
