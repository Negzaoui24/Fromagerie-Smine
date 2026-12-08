const router = require("express").Router();
const fs = require("fs");
const path = require("path");
const Produit = require("../../models/Product");
const mongoose = require("mongoose");
const multer = require("multer");
const { uploadBuffer, destroyImage } = require("../../utils/cloudinary");
const authMiddleware = require("../../middleware/authMiddleware");
const adminOnly = require("../../middleware/adminOnly");

const upload = multer({ storage: multer.memoryStorage() });
const LOCAL_UPLOAD_DIR = path.join(__dirname, "../../uploads/products");
const IS_VERCEL = Boolean(process.env.VERCEL);

const parseBoolean = (value) => {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    return value === "true" || value === "1" || value === "on";
  }
  return Boolean(value);
};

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
      sousCategorie
    } = req.body || {};
    const nameValue = typeof name === "string" ? name.trim() : "";
    const descriptionValue = typeof description === "string" ? description : "";
    const categorieValue = typeof categorie === "string" ? categorie.trim() : "";
    const sousCategorieValue = typeof sousCategorie === "string" && sousCategorie.trim()
      ? sousCategorie.trim()
      : null;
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

    if (!categorieValue) {
      return res.status(400).json({ status: "notok", msg: "La catégorie du produit est requise." });
    }

    if (!mongoose.Types.ObjectId.isValid(categorieValue)) {
      return res.status(400).json({ status: "notok", msg: "ID de catégorie invalide." });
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

    if (sousCategorieValue && !mongoose.Types.ObjectId.isValid(sousCategorieValue)) {
      return res.status(400).json({ status: "notok", msg: "ID de sous-famille invalide." });
    }

    const Categorie = require("../../models/Categorie");
    const categorieExists = await Categorie.findById(categorieValue);
    if (!categorieExists) {
      return res.status(400).json({ status: "notok", msg: "Catégorie sélectionnée inexistante." });
    }

    if (sousCategorieValue) {
      const SubCategorie = require("../../models/SubCategorie");
      const sousCategorieExists = await SubCategorie.findById(sousCategorieValue);
      if (!sousCategorieExists) {
        return res.status(400).json({ status: "notok", msg: "Sous-famille sélectionnée inexistante." });
      }
    }

    const cloudinaryReady =
      process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET;

    console.log("Ajout produit: body=", req.body, "files=", req.files?.length);

    if (IS_VERCEL && req.files?.length && !cloudinaryReady) {
      return res.status(500).json({
        status: "error",
        msg: "Upload d'images impossible: Cloudinary n'est pas configuré (obligatoire sur Vercel)."
      });
    }

    const images =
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
      categorie: categorieValue,
      sousCategorie: sousCategorieValue,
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
    res.status(500).json({
      status: "error",
      msg: "Erreur serveur lors de l'ajout du produit",
      error: err.message,
      details: err.stack
    });
  }
});

router.get("/", async (req, res) => {
  try {
    const produits = await Produit.find()
      .populate("categorie", "nom")
      .populate("sousCategorie", "nom");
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
    const produits = await Produit.find()
      .populate("categorie", "nom")
      .populate("sousCategorie", "nom");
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

router.put("/update/:id", authMiddleware, adminOnly, upload.array("images", 10), async (req, res) => {
  const cloudinaryReady =
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET;

  try {
    const { name, description, quantite, prixAchat, prixVente, unite, categorie, sousCategorie } = req.body;
    const venteParGros = parseBoolean(req.body.venteParGros);
    const prixVenteGros =
      req.body.prixVenteGros !== undefined && req.body.prixVenteGros !== ""
        ? Number(req.body.prixVenteGros)
        : null;
    const uniteGros =
      typeof req.body.uniteGros === "string" && req.body.uniteGros.trim()
        ? req.body.uniteGros.trim()
        : null;

    if (venteParGros && (prixVenteGros == null || Number.isNaN(prixVenteGros))) {
      return res.status(400).json({
        status: "notok",
        msg: "Lorsque la vente par gros est activée, vous devez fournir un prix de vente par groupe valide."
      });
    }

    const updateData = {
      ...(name !== undefined && { name }),
      ...(description !== undefined && { description }),
      ...(quantite !== undefined && { quantite: Number(quantite) }),
      ...(prixAchat !== undefined && { prixAchat: Number(prixAchat) }),
      ...(prixVente !== undefined && { prixVente: Number(prixVente) }),
      ...(unite !== undefined && { unite }),
      ...(uniteGros !== undefined && { uniteGros }),
      ...(categorie !== undefined && { categorie }),
      ...(sousCategorie !== undefined && { sousCategorie }),
      ...(venteParGros !== undefined && { venteParGros }),
      ...(prixVenteGros !== undefined && { prixVenteGros: venteParGros ? prixVenteGros : null })
    };

    const existingProduit = await Produit.findById(req.params.id);
    if (!existingProduit) {
      return res.status(404).json({ status: "notok", msg: "Produit non trouve" });
    }

    if (req.files && req.files.length > 0) {
      if (IS_VERCEL && !cloudinaryReady) {
        return res.status(500).json({
          status: "error",
          msg: "Upload d'images impossible: Cloudinary n'est pas configuré (obligatoire sur Vercel)."
        });
      }

      if (existingProduit.images?.length) {
        await Promise.all(
          existingProduit.images.map(async (image) => {
            if (image.startsWith("http")) {
              return destroyImage(image);
            }
            return deleteLocalImage(image);
          })
        );
      }

      updateData.images = await Promise.all(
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
    } else {
      updateData.images = existingProduit.images || [];
    }

    const updatedProduit = await Produit.findByIdAndUpdate(
      req.params.id,
      { $set: updateData },
      { new: true }
    );

    if (!updatedProduit) {
      return res.status(404).json({ status: "notok", msg: "Produit non trouve" });
    }

    res.status(200).json({
      status: "ok",
      msg: "Produit modifie avec succes",
      produit: updatedProduit
    });
  } catch (err) {
    console.error("Erreur modification produit:", err);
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
