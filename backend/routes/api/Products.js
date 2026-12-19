const router = require("express").Router();
const fs = require("fs");
const path = require("path");
const Produit = require("../../models/Product");
const mongoose = require("mongoose");
const Categorie = require("../../models/Categorie");
const SubCategorie = require("../../models/SubCategorie");
const multer = require("multer");
const { uploadBuffer, destroyImage } = require("../../utils/cloudinary");
const authMiddleware = require("../../middleware/authMiddleware");
const adminOnly = require("../../middleware/adminOnly");

const upload = multer({ storage: multer.memoryStorage() });
const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }
}).single("image");
const LOCAL_UPLOAD_DIR = path.join(__dirname, "../../uploads/products");
const IS_VERCEL = Boolean(process.env.VERCEL);
const DUPLICATE_PRODUCT_NAME_MESSAGE = "Un produit avec ce nom existe déjà";
const isCloudinaryReady = () =>
  Boolean(
    process.env.CLOUDINARY_URL ||
    (process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET)
  );

const normalizeProductName = (name) =>
  typeof name === "string" ? name.trim().replace(/\s+/g, " ") : "";

const parseBoolean = (value) => {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    return value === "true" || value === "1" || value === "on";
  }
  return Boolean(value);
};

const parseImageManifest = (rawManifest, fileCount) => {
  if (rawManifest === undefined) return null;

  let manifest;
  try {
    manifest = JSON.parse(rawManifest);
  } catch (error) {
    const invalidManifestError = new Error("La liste des images est invalide.");
    invalidManifestError.statusCode = 400;
    throw invalidManifestError;
  }

  if (!Array.isArray(manifest)) {
    const invalidManifestError = new Error("La liste des images est invalide.");
    invalidManifestError.statusCode = 400;
    throw invalidManifestError;
  }

  const fileIndexes = new Set();
  const isValid = manifest.every((entry) => {
    if (entry?.type === "url") {
      return typeof entry.url === "string" &&
        (/^https?:\/\/\S+$/i.test(entry.url) || entry.url.startsWith("/uploads/"));
    }
    if (entry?.type === "file" && Number.isInteger(entry.index)) {
      if (entry.index < 0 || entry.index >= fileCount || fileIndexes.has(entry.index)) {
        return false;
      }
      fileIndexes.add(entry.index);
      return true;
    }
    return false;
  });

  if (!isValid || fileIndexes.size !== fileCount) {
    const invalidManifestError = new Error("La liste des images ne correspond pas aux fichiers envoyés.");
    invalidManifestError.statusCode = 400;
    throw invalidManifestError;
  }
  return manifest;
};

const resolveImageManifest = (manifest, uploadedImages) =>
  manifest
    ? manifest.map((entry) => entry.type === "url" ? entry.url : uploadedImages[entry.index])
    : uploadedImages;

const saveLocalImage = async (file) => {
  if (!fs.existsSync(LOCAL_UPLOAD_DIR)) {
    fs.mkdirSync(LOCAL_UPLOAD_DIR, { recursive: true });
  }

  const extension = path.extname(file.originalname) || ".jpg";
  const filename = `${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`;
  const filePath = path.join(LOCAL_UPLOAD_DIR, filename);

  await fs.promises.writeFile(filePath, file.buffer);
  return `/uploads/products/${filename}`;
};

const deleteLocalImage = async (imageUrl) => {
  if (!imageUrl || !imageUrl.startsWith("/uploads/products/")) return;
  const filePath = path.join(__dirname, "../../", imageUrl);
  if (fs.existsSync(filePath)) {
    await fs.promises.unlink(filePath);
  }
};

const isValidObjectId = (id) =>
  typeof id === "string" &&
  /^[a-f\d]{24}$/i.test(id) &&
  mongoose.Types.ObjectId.isValid(id);

const parseIdArray = (value, legacyValue, label, required = false) => {
  let ids = value;
  if (typeof ids === "string") {
    try {
      ids = JSON.parse(ids);
    } catch (error) {
      const invalidIdsError = new Error(`La liste ${label} est invalide.`);
      invalidIdsError.statusCode = 400;
      throw invalidIdsError;
    }
  }

  if (ids === undefined) {
    ids = legacyValue === undefined || legacyValue === "" ? [] : [legacyValue];
  }
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== "string" || !id.trim())) {
    const invalidIdsError = new Error(`La liste ${label} est invalide.`);
    invalidIdsError.statusCode = 400;
    throw invalidIdsError;
  }

  ids = ids.map((id) => id.trim());
  if (ids.some((id) => !isValidObjectId(id))) {
    const invalidIdsError = new Error(`Un identifiant de ${label} est invalide.`);
    invalidIdsError.statusCode = 400;
    throw invalidIdsError;
  }
  if (new Set(ids.map((id) => id.toLowerCase())).size !== ids.length) {
    const invalidIdsError = new Error(`La liste ${label} contient des doublons.`);
    invalidIdsError.statusCode = 400;
    throw invalidIdsError;
  }
  if (required && ids.length === 0) {
    const invalidIdsError = new Error("Au moins une catégorie est requise.");
    invalidIdsError.statusCode = 400;
    throw invalidIdsError;
  }
  return ids;
};

const validateReferencedIds = async (Model, ids, label) => {
  if (!ids.length) return;
  const foundCount = await Model.countDocuments({ _id: { $in: ids } });
  if (foundCount !== ids.length) {
    const missingIdsError = new Error(`Une ou plusieurs ${label} sélectionnées n'existent pas.`);
    missingIdsError.statusCode = 400;
    throw missingIdsError;
  }
};

router.patch("/archive-many", authMiddleware, adminOnly, async (req, res) => {
  const { ids, isArchived } = req.body || {};
  if (
    !Array.isArray(ids) ||
    ids.length === 0 ||
    ids.some((id) => !isValidObjectId(id)) ||
    new Set(ids.map((id) => id.toLowerCase())).size !== ids.length ||
    typeof isArchived !== "boolean"
  ) {
    return res.status(400).json({
      status: "notok",
      msg: "Fournissez des identifiants de produits uniques et valides et un état d'archivage booléen."
    });
  }

  try {
    const result = await Produit.updateMany(
      { _id: { $in: ids } },
      {
        $set: {
          isArchived,
          archivedAt: isArchived ? new Date() : null
        }
      }
    );
    return res.status(200).json({
      status: "ok",
      msg: isArchived ? "Produits archivés avec succès." : "Produits désarchivés avec succès.",
      modifiedCount: result.modifiedCount
    });
  } catch (err) {
    console.error("Erreur archivage groupé des produits:", err);
    return res.status(500).json({ status: "error", msg: "Erreur lors de la mise à jour des produits." });
  }
});

router.patch("/:id/archive", authMiddleware, adminOnly, async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ status: "notok", msg: "ID de produit invalide.", data: null });
  }

  try {
    const produit = await Produit.findById(req.params.id);
    if (!produit) {
      return res.status(404).json({ status: "notok", msg: "Produit non trouvé.", data: null });
    }

    if (produit.isArchived !== true) {
      produit.isArchived = true;
      produit.archivedAt = new Date();
      await produit.save();
    }

    return res.status(200).json({
      status: "ok",
      msg: "Produit archivé avec succès.",
      data: produit
    });
  } catch (err) {
    console.error("Erreur lors de l'archivage du produit:", err);
    return res.status(500).json({ status: "error", msg: "Erreur lors de l'archivage du produit." });
  }
});

router.patch("/:id/unarchive", authMiddleware, adminOnly, async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ status: "notok", msg: "ID de produit invalide.", data: null });
  }

  try {
    const produit = await Produit.findByIdAndUpdate(
      req.params.id,
      { $set: { isArchived: false, archivedAt: null } },
      { new: true, runValidators: true }
    );
    if (!produit) {
      return res.status(404).json({ status: "notok", msg: "Produit non trouvé.", data: null });
    }

    return res.status(200).json({
      status: "ok",
      msg: "Produit désarchivé avec succès.",
      data: produit
    });
  } catch (err) {
    console.error("Erreur lors du désarchivage du produit:", err);
    return res.status(500).json({ status: "error", msg: "Erreur lors du désarchivage du produit." });
  }
});

router.patch("/:id/pin", authMiddleware, adminOnly, async (req, res) => {
  const { id } = req.params;
  const { pinned } = req.body || {};

  if (!isValidObjectId(id)) {
    return res.status(400).json({ status: "notok", msg: "ID de produit invalide.", data: null });
  }
  if (typeof pinned !== "boolean") {
    return res.status(400).json({ status: "notok", msg: "Le champ pinned doit être un booléen.", data: null });
  }

  try {
    const produit = await Produit.findOne({ _id: id, isArchived: { $ne: true } });
    if (!produit) {
      return res.status(404).json({ status: "notok", msg: "Produit non trouvé ou archivé.", data: null });
    }

    let position = 0;
    if (pinned) {
      const lastPinnedProduit = await Produit.findOne({ pinned: true, isArchived: { $ne: true } })
        .sort({ position: -1 })
        .select("position")
        .lean();
      position = (lastPinnedProduit?.position || 0) + 1;
    }

    produit.pinned = pinned;
    produit.position = position;
    await produit.save();

    return res.status(200).json({
      status: "ok",
      msg: pinned ? "Produit épinglé." : "Produit retiré de la tête de liste.",
      data: produit
    });
  } catch (err) {
    console.error("Erreur lors de l'épinglage du produit:", err);
    return res.status(500).json({ status: "error", msg: "Erreur serveur.", data: null });
  }
});

router.put("/reorder", authMiddleware, adminOnly, async (req, res) => {
  const { ids } = req.body || {};

  if (
    !Array.isArray(ids) ||
    ids.some((id) => !isValidObjectId(id)) ||
    new Set(ids.map((id) => id.toLowerCase())).size !== ids.length
  ) {
    return res.status(400).json({
      status: "notok",
      msg: "Fournissez une liste d'identifiants de produits valides et uniques.",
      data: null
    });
  }

  try {
    if (ids.length === 0) {
      return res.status(200).json({ status: "ok", msg: "Ordre mis à jour.", data: [] });
    }

    const produits = await Produit.find({
      _id: { $in: ids },
      pinned: true,
      isArchived: { $ne: true }
    }).select("_id pinned").lean();
    if (produits.length !== ids.length) {
      return res.status(404).json({
        status: "notok",
        msg: "Un ou plusieurs produits sont introuvables.",
        data: null
      });
    }
    if (produits.some((produit) => produit.pinned !== true)) {
      return res.status(400).json({
        status: "notok",
        msg: "Seuls les produits épinglés peuvent être réordonnés.",
        data: null
      });
    }

    await Produit.bulkWrite(ids.map((id, index) => ({
      updateOne: {
        filter: { _id: id, pinned: true, isArchived: { $ne: true } },
        update: { $set: { position: index + 1 } }
      }
    })));

    return res.status(200).json({
      status: "ok",
      msg: "Ordre d'affichage mis à jour.",
      data: ids.map((id, index) => ({ id, position: index + 1 }))
    });
  } catch (err) {
    console.error("Erreur lors du réordonnancement des produits:", err);
    return res.status(500).json({ status: "error", msg: "Erreur serveur.", data: null });
  }
});

router.post(
  "/upload-image",
  authMiddleware,
  adminOnly,
  (req, res, next) => photoUpload(req, res, (error) => {
    if (error) {
      const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      return res.status(status).json({
        status: "error",
        msg: status === 413 ? "L'image dépasse la taille maximale de 10 Mo." : "Fichier image invalide."
      });
    }
    return next();
  }),
  async (req, res) => {
    if (!req.file || !req.file.mimetype.startsWith("image/")) {
      return res.status(400).json({ status: "error", msg: "Sélectionnez un fichier image valide." });
    }
    if (!isCloudinaryReady()) {
      return res.status(503).json({
        status: "error",
        msg: "Le stockage Cloudinary n'est pas configuré pour l'envoi d'images."
      });
    }

    try {
      const uploadedImage = await uploadBuffer(req.file.buffer, "fromagerie-smine/products");
      if (!uploadedImage?.secure_url) {
        throw new Error("Cloudinary n'a pas renvoyé le lien de l'image.");
      }
      return res.status(201).json({ status: "ok", url: uploadedImage.secure_url });
    } catch (error) {
      console.error("Erreur envoi de l'image produit:", error);
      return res.status(500).json({
        status: "error",
        msg: "Impossible d'envoyer l'image vers le stockage."
      });
    }
  }
);

router.post("/add", authMiddleware, adminOnly, upload.array("images", 10), async (req, res) => {
  try {
    const {
      name,
      description,
      quantite,
      prixAchat,
      prixVente,
      unite,
      categorie,
      categories: rawCategories,
      sousCategorie,
      sousCategories: rawSubCategories
    } = req.body || {};
    const nameValue = normalizeProductName(name);
    const descriptionValue = typeof description === "string" ? description : "";
    const categoryIds = parseIdArray(rawCategories, categorie, "catégories", true);
    const subCategoryIds = parseIdArray(rawSubCategories, sousCategorie, "sous-catégories");
    const uniteValue = typeof unite === "string" && unite.trim() ? unite.trim() : "piece";
    const uniteGros = typeof req.body?.uniteGros === "string" && req.body.uniteGros.trim()
      ? req.body.uniteGros.trim()
      : null;
    const venteParGros = parseBoolean(req.body?.venteParGros) || false;
    const prixVenteGros = req.body?.prixVenteGros !== undefined && req.body.prixVenteGros !== ""
      ? Number(req.body.prixVenteGros)
      : null;
    const parseOptionalNumber = (value) =>
      value === undefined || value === "" ? 0 : Number(value);
    const quantiteValue = parseOptionalNumber(quantite);
    const prixAchatValue = parseOptionalNumber(prixAchat);
    const prixVenteValue = prixVente !== undefined && prixVente !== "" ? Number(prixVente) : NaN;
    if (!nameValue) {
      return res.status(400).json({ status: "notok", msg: "Le nom du produit est requis." });
    }

    const existingName = await Produit.findOne({ name: nameValue })
      .collation({ locale: "fr", strength: 2 });
    if (existingName) {
      return res.status(409).json({ message: DUPLICATE_PRODUCT_NAME_MESSAGE });
    }

    if (!Number.isFinite(prixVenteValue) || prixVenteValue < 0) {
      return res.status(400).json({ status: "notok", msg: "Veuillez fournir un prix de vente valide." });
    }

    if (
      !Number.isFinite(quantiteValue) ||
      quantiteValue < 0 ||
      !Number.isFinite(prixAchatValue) ||
      prixAchatValue < 0
    ) {
      return res.status(400).json({ status: "notok", msg: "La quantité et le prix d'achat doivent être valides." });
    }

    if (venteParGros && (!Number.isFinite(prixVenteGros) || prixVenteGros < 0)) {
      return res.status(400).json({
        status: "notok",
        msg: "Veuillez fournir un prix de vente par gros valide lorsque la vente par gros est activée."
      });
    }

    await validateReferencedIds(Categorie, categoryIds, "catégories");
    await validateReferencedIds(SubCategorie, subCategoryIds, "sous-catégories");

    const cloudinaryReady = isCloudinaryReady();

    console.log("Ajout produit: body=", req.body, "files=", req.files?.length);

    if (IS_VERCEL && req.files?.length && !cloudinaryReady) {
      return res.status(500).json({
        status: "error",
        msg: "Upload d'images impossible: Cloudinary n'est pas configuré (obligatoire sur Vercel)."
      });
    }

    const imageManifest = parseImageManifest(req.body?.imageManifest, req.files?.length || 0);
    const uploadedImages =
      req.files && req.files.length > 0
        ? await Promise.all(
            req.files.map(async (file) => {
              if (cloudinaryReady) {
                const uploadedImage = await uploadBuffer(file.buffer, "fromagerie-smine/products");
                if (!uploadedImage || !uploadedImage.secure_url) {
                  throw new Error("Erreur Cloudinary: réponse invalide");
                }
                return uploadedImage.secure_url;
              }

              return await saveLocalImage(file);
            })
          )
        : [];
    const images = resolveImageManifest(imageManifest, uploadedImages);

    const newProduit = new Produit({
      name: nameValue,
      description: descriptionValue,
      quantite: quantiteValue,
      prixAchat: prixAchatValue,
      prixVente: prixVenteValue,
      venteParGros,
      prixVenteGros: venteParGros ? prixVenteGros : null,
      uniteGros: uniteGros || null,
      unite: uniteValue,
      categories: categoryIds,
      categorie: categoryIds[0],
      sousCategories: subCategoryIds,
      sousCategorie: subCategoryIds[0] || null,
      images
    });

    console.log("Produit object before save:", newProduit);
    console.log("Saving product to database...");
    const savedProduit = await newProduit.save();
    console.log("Produit saved successfully:", savedProduit._id);

    res.status(201).json({
      status: "ok",
      msg: "Produit ajoute avec succes",
      produit: savedProduit
    });
  } catch (err) {
    console.error("Erreur complète lors de l'ajout du produit:", err);
    if (err.statusCode) {
      return res.status(err.statusCode).json({ status: "notok", msg: err.message });
    }
    if (err.code === 11000) {
      return res.status(409).json({ message: DUPLICATE_PRODUCT_NAME_MESSAGE });
    }
    res.status(500).json({
      status: "error",
      msg: "Erreur serveur lors de l'ajout du produit",
      error: err.message,
      details: err.stack
    });
  }
});

router.get("/admin", authMiddleware, adminOnly, async (req, res) => {
  const archived = req.query.archived || "false";
  if (!["true", "false", "all"].includes(archived)) {
    return res.status(400).json({ status: "notok", msg: "Filtre d'archivage invalide." });
  }

  const filter = archived === "all"
    ? {}
    : archived === "true"
      ? { isArchived: true }
      : { isArchived: { $ne: true } };
  const search = String(req.query.search || "").trim();
  if (search) {
    const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.name = { $regex: escapedSearch, $options: "i" };
  }

  try {
    const produits = await Produit.find(filter)
      .populate("categorie", "nom")
      .populate("categories", "nom")
      .populate("sousCategorie", "nom")
      .populate("sousCategories", "nom")
      .sort({ isArchived: 1, name: 1 });
    return res.status(200).json({ status: "ok", produits });
  } catch (err) {
    console.error("Erreur chargement des produits admin:", err);
    return res.status(500).json({ status: "error", msg: "Erreur serveur" });
  }
});

router.get("/", async (req, res) => {
  try {
    const produits = await Produit.find({ isArchived: { $ne: true } })
      .populate("categorie", "nom")
      .populate("categories", "nom")
      .populate("sousCategorie", "nom")
      .populate("sousCategories", "nom");
    produits.sort((a, b) => {
      const pinnedDifference = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
      if (pinnedDifference !== 0) return pinnedDifference;

      const positionDifference = (a.position ?? 0) - (b.position ?? 0);
      return positionDifference;
    });
    res.status(200).json({
      status: "ok",
      produits
    });
  } catch (err) {
    res.status(500).json({ status: "error", msg: "Erreur serveur" });
  }
});

router.get("/allProducts", async (req, res) => {
  try {
    const produits = await Produit.find({ isArchived: { $ne: true } })
      .populate("categorie", "nom")
      .populate("categories", "nom")
      .populate("sousCategorie", "nom")
      .populate("sousCategories", "nom");
    const data = produits.map((p) => ({
      libelle: p.name,
      description: p.description || "",
      quantite: p.quantite,
      unite: p.unite,
      categorie: p.categorie ? p.categorie.nom : null,
      sousCategorie: p.sousCategorie ? p.sousCategorie.nom : null
    }));
    res.status(200).json(data);
  } catch (err) {
    res.status(500).json({ status: "error", msg: "Erreur serveur" });
  }
});

router.get("/:id", async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ status: "notok", msg: "Article non disponible." });
  }

  try {
    const produit = await Produit.findOne({
      _id: req.params.id,
      isArchived: { $ne: true }
    })
      .populate("categorie", "nom")
      .populate("categories", "nom")
      .populate("sousCategorie", "nom")
      .populate("sousCategories", "nom");
    if (!produit) {
      return res.status(404).json({ status: "notok", msg: "Article non disponible." });
    }
    return res.status(200).json({ status: "ok", produit });
  } catch (err) {
    console.error("Erreur chargement du produit:", err);
    return res.status(500).json({ status: "error", msg: "Erreur serveur" });
  }
});

router.put("/update/:id", authMiddleware, adminOnly, upload.array("images", 10), async (req, res) => {
  const cloudinaryReady = isCloudinaryReady();

  try {
    const {
      name, description, quantite, prixAchat, prixVente, unite, categorie, sousCategorie,
      categories: rawCategories, sousCategories: rawSubCategories
    } = req.body;
    const normalizedName = name === undefined ? undefined : normalizeProductName(name);
    const venteParGros = parseBoolean(req.body.venteParGros);
    const prixVenteGros =
      req.body.prixVenteGros !== undefined && req.body.prixVenteGros !== ""
        ? Number(req.body.prixVenteGros)
        : null;
    const uniteGros =
      typeof req.body.uniteGros === "string" && req.body.uniteGros.trim()
        ? req.body.uniteGros.trim()
        : null;
    const categoryIds = rawCategories !== undefined || categorie !== undefined
      ? parseIdArray(rawCategories, categorie, "catégories", true)
      : undefined;
    const subCategoryIds = rawSubCategories !== undefined || sousCategorie !== undefined
      ? parseIdArray(rawSubCategories, sousCategorie, "sous-catégories")
      : undefined;

    if (categoryIds) {
      await validateReferencedIds(Categorie, categoryIds, "catégories");
    }
    if (subCategoryIds) {
      await validateReferencedIds(SubCategorie, subCategoryIds, "sous-catégories");
    }

    if (venteParGros && (prixVenteGros == null || Number.isNaN(prixVenteGros))) {
      return res.status(400).json({
        status: "notok",
        msg: "Lorsque la vente par gros est activée, vous devez fournir un prix de vente par groupe valide."
      });
    }

    const updateData = {
      ...(normalizedName !== undefined && { name: normalizedName }),
      ...(description !== undefined && { description }),
      ...(quantite !== undefined && { quantite: Number(quantite) }),
      ...(prixAchat !== undefined && { prixAchat: Number(prixAchat) }),
      ...(prixVente !== undefined && { prixVente: Number(prixVente) }),
      ...(unite !== undefined && { unite }),
      ...(uniteGros !== undefined && { uniteGros }),
      ...(categoryIds !== undefined && { categories: categoryIds, categorie: categoryIds[0] }),
      ...(subCategoryIds !== undefined && {
        sousCategories: subCategoryIds,
        sousCategorie: subCategoryIds[0] || null
      }),
      ...(venteParGros !== undefined && { venteParGros }),
      ...(prixVenteGros !== undefined && { prixVenteGros: venteParGros ? prixVenteGros : null })
    };

    const existingProduit = await Produit.findById(req.params.id);
    if (!existingProduit) {
      return res.status(404).json({ status: "notok", msg: "Produit non trouve" });
    }

    if (normalizedName !== undefined) {
      if (!normalizedName) {
        return res.status(400).json({ message: "Le nom du produit est requis." });
      }

      const existingName = await Produit.findOne({
        name: normalizedName,
        _id: { $ne: req.params.id }
      }).collation({ locale: "fr", strength: 2 });
      if (existingName) {
        return res.status(409).json({ message: DUPLICATE_PRODUCT_NAME_MESSAGE });
      }
    }

    const previousImages = existingProduit.images || [];
    const imageManifest = parseImageManifest(req.body?.imageManifest, req.files?.length || 0);
    if (req.files && req.files.length > 0) {
      if (IS_VERCEL && !cloudinaryReady) {
        return res.status(500).json({
          status: "error",
          msg: "Upload d'images impossible: Cloudinary n'est pas configuré (obligatoire sur Vercel)."
        });
      }

      const uploadedImages = await Promise.all(
        req.files.map(async (file) => {
          if (cloudinaryReady) {
            const uploadedImage = await uploadBuffer(file.buffer, "fromagerie-smine/products");
            if (!uploadedImage || !uploadedImage.secure_url) {
              throw new Error("Erreur Cloudinary: réponse invalide");
            }
            return uploadedImage.secure_url;
          }
          return await saveLocalImage(file);
        })
      );
      updateData.images = resolveImageManifest(imageManifest, uploadedImages);
    } else if (imageManifest) {
      updateData.images = resolveImageManifest(imageManifest, []);
    } else {
      updateData.images = existingProduit.images || [];
    }

    const updatedProduit = await Produit.findByIdAndUpdate(
      req.params.id,
      { $set: updateData },
      { new: true, runValidators: true }
    );

    if (!updatedProduit) {
      return res.status(404).json({ status: "notok", msg: "Produit non trouve" });
    }

    const retainedImages = new Set(updatedProduit.images || []);
    const removedImages = previousImages.filter((image) => !retainedImages.has(image));
    if (removedImages.length > 0) {
      await Promise.all(
        removedImages.map(async (image) => {
          if (image.startsWith("http")) {
            return destroyImage(image);
          }
          return deleteLocalImage(image);
        })
      );
    }

    res.status(200).json({
      status: "ok",
      msg: "Produit modifie avec succes",
      produit: updatedProduit
    });
  } catch (err) {
    console.error("Erreur modification produit:", err);
    if (err.statusCode) {
      return res.status(err.statusCode).json({ status: "notok", msg: err.message });
    }
    if (err.code === 11000) {
      return res.status(409).json({ message: DUPLICATE_PRODUCT_NAME_MESSAGE });
    }
    res.status(500).json({ status: "error", msg: "Erreur lors de la modification" });
  }
});

router.delete("/delete/:id", authMiddleware, adminOnly, async (req, res) => {
  try {
    const deletedProduit = await Produit.findByIdAndDelete(req.params.id);

    if (!deletedProduit) {
      return res.status(404).json({ status: "notok", msg: "Produit non trouve" });
    }

    if (deletedProduit.images?.length) {
      await Promise.all(
        deletedProduit.images.map((image) => {
          if (typeof image === "string" && image.startsWith("http")) {
            return destroyImage(image);
          }
          return deleteLocalImage(image);
        })
      );
    }

    res.status(200).json({
      status: "ok",
      msg: "Produit supprime avec succes"
    });
  } catch (err) {
    console.error("Erreur suppression produit:", err);
    res.status(500).json({ status: "error", msg: "Erreur lors de la suppression" });
  }
});

module.exports = router;
