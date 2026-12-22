const router = require("express").Router();
const { v2: cloudinary } = require("cloudinary");
const authMiddleware = require("../middleware/authMiddleware");
const adminOnly = require("../middleware/adminOnly");

const MEDIA_FOLDERS = {
  home: "hero-media/home",
  gros: "hero-media/gros"
};

router.post("/video-signature", authMiddleware, adminOnly, (req, res) => {
  const { slot } = req.body || {};
  const folder = MEDIA_FOLDERS[slot];
  const { CLOUDINARY_VIDEO_CLOUD_NAME, CLOUDINARY_VIDEO_API_KEY, CLOUDINARY_VIDEO_API_SECRET, CLOUDINARY_VIDEO_UPLOAD_PRESET } = process.env;

  if (!folder) {
    return res.status(400).json({ status: "error", msg: "Emplacement de média invalide." });
  }
  if (!CLOUDINARY_VIDEO_CLOUD_NAME || !CLOUDINARY_VIDEO_API_KEY || !CLOUDINARY_VIDEO_API_SECRET || !CLOUDINARY_VIDEO_UPLOAD_PRESET) {
    console.error("Les variables Cloudinary dédiées aux vidéos ne sont pas toutes configurées.");
    return res.status(503).json({ status: "error", msg: "Le service d'envoi vidéo n'est pas configuré." });
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const signedParams = {
    timestamp,
    upload_preset: CLOUDINARY_VIDEO_UPLOAD_PRESET,
    folder
  };

  try {
    const signature = cloudinary.utils.api_sign_request(signedParams, CLOUDINARY_VIDEO_API_SECRET);
    return res.status(200).json({
      cloudName: CLOUDINARY_VIDEO_CLOUD_NAME,
      apiKey: CLOUDINARY_VIDEO_API_KEY,
      timestamp,
      signature,
      uploadPreset: CLOUDINARY_VIDEO_UPLOAD_PRESET,
      folder
    });
  } catch (error) {
    console.error("Erreur lors de la génération de la signature vidéo:", error);
    return res.status(500).json({ status: "error", msg: "Impossible de préparer l'envoi vidéo." });
  }
});

module.exports = router;
