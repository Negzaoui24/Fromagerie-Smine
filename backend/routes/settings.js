const router = require("express").Router();
const authMiddleware = require("../middleware/authMiddleware");
const adminOnly = require("../middleware/adminOnly");
const SiteSetting = require("../models/SiteSetting");

const HERO_MEDIA_KEY = "hero-media";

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
