const router = require("express").Router();
const authMiddleware = require("../middleware/authMiddleware");
const adminOnly = require("../middleware/adminOnly");
const SiteSetting = require("../models/SiteSetting");
const Settings = require("../models/Settings");

const HERO_MEDIA_KEY = "hero-media";
const WHOLESALE_HERO_MEDIA_KEY = "hero-media-gros";
const GLOBAL_SETTINGS_KEY = "global";
const HERO_MEDIA_KEYS = {
  home: HERO_MEDIA_KEY,
  gros: WHOLESALE_HERO_MEDIA_KEY
};

const getExistingCloudinaryCredentials = (cloudName, cloudinary) => {
  const configured = cloudinary.config();
  if (process.env.CLOUDINARY_URL) {
    const url = new URL(process.env.CLOUDINARY_URL);
    if (url.hostname === cloudName) {
      return {
        cloud_name: cloudName,
        api_key: decodeURIComponent(url.username),
        api_secret: decodeURIComponent(url.password)
      };
    }
  }
  return {
    cloud_name: cloudName,
    api_key: process.env.CLOUDINARY_API_KEY || configured.api_key,
    api_secret: process.env.CLOUDINARY_API_SECRET || configured.api_secret
  };
};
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

const getHeroMedia = async (slot) => {
  const setting = await SiteSetting.findOne({ key: HERO_MEDIA_KEYS[slot] });
  return setting ? setting.value : null;
};

const isAllowedSlot = (slot) => Object.prototype.hasOwnProperty.call(HERO_MEDIA_KEYS, slot);

router.get("/hero-media/:slot", async (req, res) => {
  const { slot } = req.params;
  if (!isAllowedSlot(slot)) {
    return res.status(400).json({ status: "error", msg: "Emplacement de média invalide." });
  }

  try {
    return res.status(200).json({ status: "ok", data: await getHeroMedia(slot) });
  } catch (error) {
    console.error("Erreur lors de la lecture du média hero:", error);
    return res.status(500).json({ status: "error", msg: "Impossible de récupérer le visuel de la page client." });
  }
});

const getCloudinaryCloudName = () => {
  if (process.env.CLOUDINARY_CLOUD_NAME) {
    return process.env.CLOUDINARY_CLOUD_NAME;
  }

  if (process.env.CLOUDINARY_URL) {
    try {
      return new URL(process.env.CLOUDINARY_URL).hostname;
    } catch (error) {
      console.error("La variable CLOUDINARY_URL est invalide.");
    }
  }

  return "";
};

const saveHeroMedia = async (slot, req, res) => {
  if (!isAllowedSlot(slot)) {
    return res.status(400).json({ status: "error", msg: "Emplacement de média invalide." });
  }

  const { kind, src, name } = req.body || {};
  if (!["image", "video"].includes(kind) || typeof src !== "string" || !src.startsWith("https://")) {
    return res.status(400).json({
      status: "error",
      msg: "Le type du média ou son URL est invalide."
    });
  }

  if (kind === "video") {
    const videoCloudName = process.env.CLOUDINARY_VIDEO_CLOUD_NAME;
    const expectedPrefix = videoCloudName
      ? `https://res.cloudinary.com/${videoCloudName}/`
      : "";
    let isCloudinaryVideoUrl = false;
    try {
      isCloudinaryVideoUrl = new URL(src).pathname.includes("/video/upload/");
    } catch (error) {
      isCloudinaryVideoUrl = false;
    }
    if (!expectedPrefix || !src.startsWith(expectedPrefix) || !isCloudinaryVideoUrl) {
      return res.status(400).json({
        status: "error",
        msg: "La vidéo doit provenir du compte Cloudinary dédié aux vidéos."
      });
    }
  }

  const heroMedia = {
    kind,
    src,
    name: typeof name === "string" ? name : "",
    ...(kind === "video"
      ? {
          publicId: typeof req.body.publicId === "string" && req.body.publicId
            ? req.body.publicId
            : extractCloudinaryPublicId(src),
          cloudName: process.env.CLOUDINARY_VIDEO_CLOUD_NAME,
          provider: "cloudinary-video"
        }
      : {
          ...(typeof req.body.publicId === "string" && req.body.publicId
            ? { publicId: req.body.publicId }
            : {}),
          ...(typeof req.body.cloudName === "string" && req.body.cloudName
            ? { cloudName: req.body.cloudName }
            : {}),
          ...(typeof req.body.provider === "string" && req.body.provider
            ? { provider: req.body.provider }
            : {})
        }),
    ...(Number.isFinite(req.body.bytes) && req.body.bytes >= 0
      ? { bytes: req.body.bytes }
      : {})
  };

  if (
    kind === "video" &&
    req.body.publicId &&
    req.body.publicId !== extractCloudinaryPublicId(src)
  ) {
    return res.status(400).json({
      status: "error",
      msg: "L'identifiant de la vidéo ne correspond pas à son URL."
    });
  }

  try {
    const oldMedia = await getHeroMedia(slot);
    await SiteSetting.findOneAndUpdate(
      { key: HERO_MEDIA_KEYS[slot] },
      { $set: { value: heroMedia } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    if (oldMedia?.kind === "video" && oldMedia.src !== heroMedia.src) {
      try {
        await destroyReplacedVideo(oldMedia);
      } catch (error) {
        console.warn("La nouvelle vidéo est enregistrée, mais l'ancienne vidéo n'a pas pu être supprimée:", error.message);
      }
    }

    return res.status(200).json({ status: "ok", data: heroMedia });
  } catch (error) {
    console.error("Erreur lors de l'enregistrement du média hero:", error);
    return res.status(500).json({ status: "error", msg: "Impossible d'enregistrer le visuel de la page client." });
  }
};

const extractCloudinaryPublicId = (src) => {
  try {
    const url = new URL(src);
    if (url.hostname !== "res.cloudinary.com") return null;
    const segments = url.pathname.split("/").filter(Boolean);
    const uploadIndex = segments.indexOf("upload");
    if (uploadIndex < 0 || segments[uploadIndex - 1] !== "video") return null;

    let publicIdSegments = segments.slice(uploadIndex + 1);
    const versionIndex = publicIdSegments.findIndex((segment) => /^v\d+$/.test(segment));
    if (versionIndex >= 0) {
      publicIdSegments = publicIdSegments.slice(versionIndex + 1);
    } else if (publicIdSegments[0]?.includes(",")) {
      publicIdSegments = publicIdSegments.slice(1);
    }

    if (!publicIdSegments.length) return null;
    const lastSegment = publicIdSegments.pop().replace(/\.[^.]+$/, "");
    return [...publicIdSegments, lastSegment].join("/") || null;
  } catch (error) {
    return null;
  }
};

const destroyReplacedVideo = async (oldMedia) => {
  const cloudinary = require("cloudinary").v2;
  const url = new URL(oldMedia.src);
  const cloudName = url.hostname === "res.cloudinary.com"
    ? url.pathname.split("/").filter(Boolean)[0]
    : "";
  const videoCloudName = process.env.CLOUDINARY_VIDEO_CLOUD_NAME;
  const publicId = oldMedia.publicId || extractCloudinaryPublicId(oldMedia.src);
  if (!publicId || !cloudName) return;

  let credentials;
  if (cloudName === videoCloudName) {
    credentials = {
      cloud_name: videoCloudName,
      api_key: process.env.CLOUDINARY_VIDEO_API_KEY,
      api_secret: process.env.CLOUDINARY_VIDEO_API_SECRET
    };
  } else if (cloudName === getCloudinaryCloudName()) {
    credentials = getExistingCloudinaryCredentials(cloudName, cloudinary);
  } else {
    console.warn("La vidéo précédente appartient à un compte Cloudinary non configuré; elle est conservée.");
    return;
  }

  if (!credentials.api_key || !credentials.api_secret) {
    throw new Error("Les identifiants Cloudinary de l'ancien compte ne sont pas configurés.");
  }

  await cloudinary.uploader.destroy(publicId, {
    ...credentials,
    resource_type: "video",
    invalidate: true
  });
};

router.put("/hero-media", authMiddleware, adminOnly, async (req, res) =>
  saveHeroMedia("home", req, res)
);

router.put("/hero-media/:slot", authMiddleware, adminOnly, async (req, res) =>
  saveHeroMedia(req.params.slot, req, res)
);

const deleteHeroMedia = async (slot, res) => {
  if (!isAllowedSlot(slot)) {
    return res.status(400).json({ status: "error", msg: "Emplacement de média invalide." });
  }

  try {
    await SiteSetting.deleteOne({ key: HERO_MEDIA_KEYS[slot] });
    return res.status(200).json({ status: "ok", data: null });
  } catch (error) {
    console.error("Erreur lors de la suppression du média hero:", error);
    return res.status(500).json({ status: "error", msg: "Impossible de supprimer le visuel de la page client." });
  }
};

router.delete("/hero-media", authMiddleware, adminOnly, async (req, res) =>
  deleteHeroMedia("home", res)
);

router.delete("/hero-media/:slot", authMiddleware, adminOnly, async (req, res) =>
  deleteHeroMedia(req.params.slot, res)
);

module.exports = router;
