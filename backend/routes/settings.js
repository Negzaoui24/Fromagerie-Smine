const router = require("express").Router();
const authMiddleware = require("../middleware/authMiddleware");
const adminOnly = require("../middleware/adminOnly");
const SiteSetting = require("../models/SiteSetting");
const Settings = require("../models/Settings");

const HERO_MEDIA_KEY = "hero-media";
const GLOBAL_SETTINGS_KEY = "global";
const SETTING_FIELDS = [
  "showPriceHome",
  "showPriceGros",
  "requireAllProductFields",
  "accountCreationMode"
];
const serializeSettings = (settings) => Object.fromEntries(
  SETTING_FIELDS.map((field) => [
    field,
    field === "accountCreationMode"
      ? settings[field] || "approval"
      : settings[field]
  ])
);

router.get("/", async (req, res) => {
  try {
    const settings = await Settings.findOneAndUpdate(
      { key: GLOBAL_SETTINGS_KEY },
      { $setOnInsert: { key: GLOBAL_SETTINGS_KEY } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    return res.status(200).json({
      status: "ok",
      data: serializeSettings(settings)
    });
  } catch (error) {
    console.error("Erreur lors de la lecture des paramètres:", error);
    return res.status(500).json({ status: "error", msg: "Impossible de récupérer les paramètres." });
  }
});

router.put("/", authMiddleware, adminOnly, async (req, res) => {
  const receivedSettings = req.body;
  if (!receivedSettings || typeof receivedSettings !== "object" || Array.isArray(receivedSettings)) {
    return res.status(400).json({ status: "error", msg: "Les paramètres reçus sont invalides." });
  }

  const fields = Object.keys(receivedSettings);
  const unknownFields = fields.filter((field) => !SETTING_FIELDS.includes(field));
  if (unknownFields.length > 0) {
    return res.status(400).json({
      status: "error",
      msg: `Champ(s) de paramètre inconnu(s): ${unknownFields.join(", ")}.`
    });
  }
  const invalidValues = fields.filter((field) => {
    if (field === "accountCreationMode") {
      return !["simple", "approval"].includes(receivedSettings[field]);
    }
    return typeof receivedSettings[field] !== "boolean";
  });
  if (fields.length === 0 || invalidValues.length > 0) {
    return res.status(400).json({
      status: "error",
      msg: invalidValues.includes("accountCreationMode")
        ? "accountCreationMode doit être 'simple' ou 'approval'."
        : "Au moins un paramètre connu avec une valeur valide est requis."
    });
  }

  try {
    const settings = await Settings.findOneAndUpdate(
      { key: GLOBAL_SETTINGS_KEY },
      { $set: receivedSettings, $setOnInsert: { key: GLOBAL_SETTINGS_KEY } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    return res.status(200).json({
      status: "ok",
      data: serializeSettings(settings)
    });
  } catch (error) {
    console.error("Erreur lors de l'enregistrement des paramètres:", error);
    return res.status(500).json({ status: "error", msg: "Impossible d'enregistrer les paramètres." });
  }
});

router.get("/hero-media", async (req, res) => {
  try {
    const setting = await SiteSetting.findOne({ key: HERO_MEDIA_KEY });
    return res.status(200).json({ status: "ok", data: setting ? setting.value : null });
  } catch (error) {
    console.error("Erreur lors de la lecture du média hero:", error);
    return res.status(500).json({ status: "error", msg: "Impossible de récupérer le visuel de la page client." });
  }
});

router.put("/hero-media", authMiddleware, adminOnly, async (req, res) => {
  const { kind, src, name } = req.body || {};
  if (!["image", "video"].includes(kind) || typeof src !== "string" || !src.startsWith("https://")) {
    return res.status(400).json({
      status: "error",
      msg: "Le type du média ou son URL est invalide."
    });
  }

  const heroMedia = {
    kind,
    src,
    name: typeof name === "string" ? name : ""
  };

  try {
    await SiteSetting.findOneAndUpdate(
      { key: HERO_MEDIA_KEY },
      { $set: { value: heroMedia } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    return res.status(200).json({ status: "ok", data: heroMedia });
  } catch (error) {
    console.error("Erreur lors de l'enregistrement du média hero:", error);
    return res.status(500).json({ status: "error", msg: "Impossible d'enregistrer le visuel de la page client." });
  }
});

router.delete("/hero-media", authMiddleware, adminOnly, async (req, res) => {
  try {
    await SiteSetting.deleteOne({ key: HERO_MEDIA_KEY });
    return res.status(200).json({ status: "ok", data: null });
  } catch (error) {
    console.error("Erreur lors de la suppression du média hero:", error);
    return res.status(500).json({ status: "error", msg: "Impossible de supprimer le visuel de la page client." });
  }
});

module.exports = router;
