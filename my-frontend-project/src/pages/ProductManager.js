import React, { useCallback, useState, useEffect, useRef } from "react";
import {
  Container,
  TextField,
  Button,
  IconButton,
  Typography,
  Box,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
  CircularProgress,
  Grid,
  Card,
  CardMedia,
  Chip,
  FormControlLabel,
  Checkbox,
  useMediaQuery
} from "@mui/material";
import {
  ArrowDownward,
  ArrowUpward,
  Edit,
  Delete,
  CloudUpload,
  Info,
  PushPin,
  PushPinOutlined
} from "@mui/icons-material";
import api, { buildApiUrl, getPublic } from "../api";
import { resolveMediaUrl } from "../config/media";
import { optimizeImage } from "../utils/cloudinary";
import useSettings from "../context/SettingsContext";
import ProductPhotoCapture from "../components/ProductPhotoCapture";
import CategoryMultiSelect from "../components/CategoryMultiSelect";
import {
  getProductCategories,
  getProductCategoryIds,
  getProductSubCategories,
  getProductSubCategoryIds
} from "../utils/productCategories";
import ProductFormScreen, { getDraftKey } from "../components/ProductFormScreen";
import "./ProductManager.css";

const API_URL = buildApiUrl("/produits");

const appendImageManifest = (formData, images) => {
  const manifest = [];
  let fileIndex = 0;

  images.forEach((image) => {
    if (typeof image === "string") {
      manifest.push({ type: "url", url: image });
      return;
    }

    formData.append("images", image);
    manifest.push({ type: "file", index: fileIndex });
    fileIndex += 1;
  });

  formData.append("imageManifest", JSON.stringify(manifest));
};

const validateProductValues = (value, requireAllProductFields) => {
  const errors = {};
  const numberValue = (raw) => Number(String(raw ?? "").replace(",", "."));
  const hasValue = (raw) => String(raw ?? "").trim() !== "";

  if (!String(value.name || "").trim()) {
    errors.name = "Saisissez le nom du produit.";
  } else if (String(value.name).trim().length < 2) {
    errors.name = "Le nom du produit doit contenir au moins deux caractères.";
  }
  if (!Array.isArray(value.categoryIds) || value.categoryIds.length === 0) {
    errors.categoryIds = "Choisissez au moins une catégorie.";
  }
  if (!hasValue(value.prixVente)) {
    errors.prixVente = "Saisissez le prix de vente.";
  } else if (!Number.isFinite(numberValue(value.prixVente)) || numberValue(value.prixVente) < 0) {
    errors.prixVente = "Saisissez un prix de vente positif ou nul.";
  }

  if (requireAllProductFields) {
    if (!String(value.description || "").trim()) {
      errors.description = "Saisissez une description.";
    }
    if (!hasValue(value.prixAchat)) {
      errors.prixAchat = "Saisissez le prix d’achat.";
    } else if (!Number.isFinite(numberValue(value.prixAchat)) || numberValue(value.prixAchat) < 0) {
      errors.prixAchat = "Saisissez un prix d’achat positif ou nul.";
    }
    if (!hasValue(value.quantite)) {
      errors.quantite = "Saisissez le stock disponible.";
    } else if (!Number.isFinite(numberValue(value.quantite)) || numberValue(value.quantite) < 0) {
      errors.quantite = "Le stock doit être un nombre positif ou nul.";
    }
    if (!value.unite) errors.unite = "Choisissez une unité.";
    if (!Array.isArray(value.subCategoryIds) || value.subCategoryIds.length === 0) {
      errors.subCategoryIds = "Choisissez au moins une sous-catégorie.";
    }
    if (value.venteParGros && !hasValue(value.prixVenteGros)) {
      errors.prixVenteGros = "Saisissez le prix de vente en gros.";
    } else if (value.venteParGros &&
      (!Number.isFinite(numberValue(value.prixVenteGros)) || numberValue(value.prixVenteGros) < 0)) {
      errors.prixVenteGros = "Saisissez un prix de vente en gros positif ou nul.";
    }
    if (value.venteParGros && !String(value.uniteGros || "").trim()) {
      errors.uniteGros = "Saisissez l’unité de vente en gros.";
    }
  } else {
    if (hasValue(value.prixAchat) && (!Number.isFinite(numberValue(value.prixAchat)) || numberValue(value.prixAchat) < 0)) {
      errors.prixAchat = "Saisissez un prix d’achat positif ou nul.";
    }
    if (hasValue(value.quantite) && (!Number.isFinite(numberValue(value.quantite)) || numberValue(value.quantite) < 0)) {
      errors.quantite = "Le stock doit être un nombre positif ou nul.";
    }
    if (value.venteParGros && !hasValue(value.prixVenteGros)) {
      errors.prixVenteGros = "Saisissez le prix de vente en gros.";
    } else if (value.venteParGros &&
      (!Number.isFinite(numberValue(value.prixVenteGros)) || numberValue(value.prixVenteGros) < 0)) {
      errors.prixVenteGros = "Saisissez un prix de vente en gros positif ou nul.";
    }
  }

  return errors;
};

const ProductManager = () => {
  const { settings } = useSettings();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [subCategories, setSubCategories] = useState([]);
  const [form, setForm] = useState({
    name: "",
    description: "",
    quantite: "0",
    prixAchat: "",
    prixVente: "",
    unite: "piece",
    categoryIds: [],
    subCategoryIds: [],
    images: [],
    venteParGros: false,
    prixVenteGros: "",
    uniteGros: ""
  });
  const [editForm, setEditForm] = useState({
    name: "",
    description: "",
    quantite: "0",
    prixAchat: "",
    prixVente: "",
    unite: "piece",
    categoryIds: [],
    subCategoryIds: [],
    images: [],
    venteParGros: false,
    prixVenteGros: "",
    uniteGros: ""
  });
  const [editingId, setEditingId] = useState(null);
  const [open, setOpen] = useState(false);
  const [expandedProductId, setExpandedProductId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ text: "", type: "" });
  const [highlightedProductId, setHighlightedProductId] = useState(null);
  const [recentlySavedProductId, setRecentlySavedProductId] = useState(null);
  const [pinningProductIds, setPinningProductIds] = useState([]);
  const [reorderingPinned, setReorderingPinned] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [archiveFilter, setArchiveFilter] = useState("false");
  const [selectedProductIds, setSelectedProductIds] = useState([]);
  const [processingArchive, setProcessingArchive] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const [dragActive, setDragActive] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [addError, setAddError] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);
  const [editError, setEditError] = useState("");
  const [duplicateArchivedProduct, setDuplicateArchivedProduct] = useState(null);
  const [addSuccess, setAddSuccess] = useState(false);
  const addSubmissionLock = useRef(false);
  const updateSubmissionLock = useRef(false);
  const productListRef = useRef(null);
  const highlightTimeoutRef = useRef(null);
  const messageTimeoutRef = useRef(null);

  const requireAllProductFields = settings.requireAllProductFields;

  const isMobile = useMediaQuery("(max-width:600px)");

  // Validation en temps réel
  const validateField = (name, value) => {
    const errors = { ...formErrors };
    switch (name) {
      case "name":
        if (!value || value.trim() === "") {
          errors.name = "Le nom du produit est obligatoire";
        } else if (value.length < 2) {
          errors.name = "Le nom doit contenir au moins 2 caractères";
        } else {
          delete errors.name;
        }
        break;
      case "quantite":
        if (!requireAllProductFields && (!value || value === "")) {
          delete errors.quantite;
        } else if (!value || value === "") {
          errors.quantite = "La quantité est obligatoire";
        } else if (Number(value) < 0) {
          errors.quantite = "La quantité doit être positive";
        } else {
          delete errors.quantite;
        }
        break;
      case "prixAchat":
        if (!requireAllProductFields && (!value || value === "")) {
          delete errors.prixAchat;
        } else if (!value || value === "") {
          errors.prixAchat = "Le prix d'achat est obligatoire";
        } else if (Number(value) < 0) {
          errors.prixAchat = "Le prix doit être positif";
        } else {
          delete errors.prixAchat;
        }
        break;
      case "prixVente":
        if (!value || value === "") {
          errors.prixVente = "Le prix de vente est obligatoire";
        } else if (Number(value) < 0) {
          errors.prixVente = "Le prix doit être positif";
        } else {
          delete errors.prixVente;
        }
        break;
      case "unite":
        if (!requireAllProductFields && (!value || value === "")) {
          delete errors.unite;
        } else if (!value || value === "") {
          errors.unite = "L'unité est obligatoire";
        } else {
          delete errors.unite;
        }
        break;
      case "categoryIds":
        if (!value || value.length === 0) {
          errors.categoryIds = "Au moins une catégorie est obligatoire";
        } else {
          delete errors.categoryIds;
        }
        break;
      case "subCategoryIds":
        if (requireAllProductFields && (!value || value.length === 0)) {
          errors.subCategoryIds = "La sous-famille est obligatoire";
        } else {
          delete errors.subCategoryIds;
        }
        break;
      default:
        break;
    }
    setFormErrors(errors);
  };

  // Calculer la marge bénéficiaire
  const calculateMargin = () => {
    const prixAchat = Number(form.prixAchat) || 0;
    const prixVente = Number(form.prixVente) || 0;
    if (prixAchat > 0) {
      return (((prixVente - prixAchat) / prixAchat) * 100).toFixed(1);
    }
    return 0;
  };

  // Compter les sections complétées
  const countCompletedSections = () => {
    let completed = 0;
    if (form.name && form.description) completed++;
    if (form.prixAchat && form.prixVente) completed++;
    if (form.quantite && form.unite && form.categoryIds.length) completed++;
    if (form.venteParGros ? form.prixVenteGros && form.uniteGros : true) completed++;
    if (form.images.length > 0) completed++;
    return { completed, total: 5 };
  };

  const progress = countCompletedSections();

  // Récupérer tous les produits (GET /products)
  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get(buildApiUrl("/produits/admin?archived=all"));
      if (data.status === "ok" && Array.isArray(data.produits)) {
        setProducts(data.produits);
        return true;
      } else {
        setProducts([]);
        setMessage({ text: data.msg || "Impossible de charger les produits.", type: "error" });
        return false;
      }
    } catch (err) {
      console.error("Erreur lors du chargement:", err);
      setMessage({ text: "Erreur de connexion au serveur", type: "error" });
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const returnToProductList = async ({ productId = null, successMessage = "" } = {}) => {
    setShowAddForm(false);
    setOpen(false);
    setEditingId(null);
    setAddSuccess(false);
    setArchiveFilter("false");
    setSearchText("");
    setSelectedProductIds([]);
    setDuplicateArchivedProduct(null);
    setFormErrors({});
    setRecentlySavedProductId(null);
    setHighlightedProductId(null);
    setMessage({ text: "", type: "" });

    if (highlightTimeoutRef.current) window.clearTimeout(highlightTimeoutRef.current);
    if (messageTimeoutRef.current) window.clearTimeout(messageTimeoutRef.current);

    const refreshed = await fetchProducts();
    if (refreshed && productId) {
      setHighlightedProductId(productId);
      highlightTimeoutRef.current = window.setTimeout(
        () => setHighlightedProductId(null),
        2000
      );
    }

    if (refreshed && successMessage) {
      setMessage({ text: successMessage, type: "success" });
      messageTimeoutRef.current = window.setTimeout(() => {
        setMessage((current) =>
          current.text === successMessage ? { text: "", type: "" } : current
        );
      }, 4000);
    }

    window.requestAnimationFrame(() => {
      productListRef.current?.scrollIntoView({ block: "start", behavior: "auto" });
    });
  };

  useEffect(() => () => {
    if (highlightTimeoutRef.current) window.clearTimeout(highlightTimeoutRef.current);
    if (messageTimeoutRef.current) window.clearTimeout(messageTimeoutRef.current);
  }, []);

  const fetchCategories = async (signal) => {
    try {
      const { data } = await getPublic(buildApiUrl("/categories"), { signal });
      if (data.status === "ok" && data.categories) {
        setCategories(data.categories);
      } else {
        setCategories([]);
      }
    } catch (err) {
      if (!signal?.aborted) {
        console.error("Erreur chargement catégories:", err);
        setCategories([]);
      }
    }
  };

  const fetchSubCategories = async (signal) => {
    try {
      const { data } = await getPublic(buildApiUrl("/subcategories"), { signal });
      if (data.status === "ok" && data.subcategories) {
        setSubCategories(data.subcategories);
      } else {
        setSubCategories([]);
      }
    } catch (err) {
      if (!signal?.aborted) {
        console.error("Erreur chargement sous-familles:", err);
        setSubCategories([]);
      }
    }
  };

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  useEffect(() => {
    setSelectedProductIds([]);
  }, [archiveFilter]);

  useEffect(() => {
    const controller = new AbortController();
    fetchCategories(controller.signal);
    fetchSubCategories(controller.signal);
    return () => controller.abort();
  }, []);

  const activeProducts = products.filter((product) => product.isArchived !== true);
  const archivedProducts = products.filter((product) => product.isArchived === true);
  const pinnedProducts = activeProducts
    .filter((product) => product.pinned)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const viewProducts = archiveFilter === "true"
    ? archivedProducts
    : archiveFilter === "pinned"
      ? pinnedProducts
      : archiveFilter === "all"
        ? products
        : activeProducts;
  const displayedProducts = viewProducts.filter((product) => {
    const search = searchText.trim().toLowerCase();
    if (!search) return true;

    return (
      product.name?.toLowerCase().includes(search) ||
      product.description?.toLowerCase().includes(search) ||
      getProductCategories(product).some((category) => category.nom?.toLowerCase().includes(search)) ||
      getProductSubCategories(product).some((subCategory) =>
        subCategory?.nom?.toLowerCase().includes(search)
      ) ||
      product.unite?.toLowerCase().includes(search) ||
      product.uniteGros?.toLowerCase().includes(search) ||
      String(product.quantite).includes(search)
    );
  });

  const handleTogglePin = async (product) => {
    const pinned = !product.pinned;
    const token = localStorage.getItem("token") || "";
    setPinningProductIds((current) => [...current, product._id]);

    try {
      const { data } = await api.patch(
        buildApiUrl(`/produits/${product._id}/pin`),
        { pinned },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (data.status !== "ok" || !data.data) {
        throw new Error(data.msg || "Impossible de modifier l'affichage du produit.");
      }

      setProducts((current) =>
        current.map((item) => (item._id === product._id ? data.data : item))
      );
      setMessage({
        text: pinned ? "Produit épinglé en tête de liste." : "Produit retiré de la tête de liste.",
        type: "success"
      });
    } catch (err) {
      setMessage({
        text: err.response?.data?.msg || err.message || "Impossible de modifier l'affichage du produit.",
        type: "error"
      });
    } finally {
      setPinningProductIds((current) => current.filter((id) => id !== product._id));
    }
  };

  const handleMovePinnedProduct = async (productId, direction) => {
    if (reorderingPinned || pinningProductIds.length > 0) return;

    const currentPinned = products
      .filter((product) => product.pinned && product.isArchived !== true)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    const currentIndex = currentPinned.findIndex((product) => product._id === productId);
    const nextIndex = currentIndex + direction;
    if (currentIndex < 0 || nextIndex < 0 || nextIndex >= currentPinned.length) return;

    const previousProducts = products;
    const nextPinned = [...currentPinned];
    [nextPinned[currentIndex], nextPinned[nextIndex]] = [
      nextPinned[nextIndex],
      nextPinned[currentIndex]
    ];
    const updatedPinned = new Map(
      nextPinned.map((product, index) => [product._id, { ...product, position: index + 1 }])
    );
    const nextProducts = products.map((product) => updatedPinned.get(product._id) || product);

    setProducts(nextProducts);
    setReorderingPinned(true);
    try {
      const token = localStorage.getItem("token") || "";
      const { data } = await api.put(
        buildApiUrl("/produits/reorder"),
        { ids: nextPinned.map((product) => product._id) },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (data.status !== "ok") {
        throw new Error(data.msg || "Impossible d'enregistrer le nouvel ordre.");
      }
      setMessage({ text: "Ordre d'affichage mis à jour.", type: "success" });
    } catch (err) {
      setProducts(previousProducts);
      setMessage({
        text: err.response?.data?.msg || err.message || "Impossible d'enregistrer le nouvel ordre.",
        type: "error"
      });
    } finally {
      setReorderingPinned(false);
    }
  };

  // Ajouter produit (POST /products/add)
  const handleAdd = async (e) => {
    e.preventDefault();
    if (addSubmissionLock.current) return;
    const errors = validateProductValues(form, requireAllProductFields);
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      const firstInvalidField = Object.keys(errors)[0];
      window.setTimeout(() => {
        const field = document.querySelector(`[data-product-field="${firstInvalidField}"]`);
        field?.scrollIntoView({ block: "center", behavior: "smooth" });
        field?.focus();
      }, 0);
      return;
    }

    addSubmissionLock.current = true;
    setIsAdding(true);
    setAddError("");
    setDuplicateArchivedProduct(null);
    try {
      const formData = new FormData();
      formData.append('name', form.name);
      formData.append('description', form.description || "");
      formData.append('quantite', form.quantite || "0");
      formData.append('prixAchat', form.prixAchat);
      formData.append('prixVente', form.prixVente);
      formData.append('unite', form.unite);
      formData.append("categories", JSON.stringify(form.categoryIds));
      formData.append("categorie", form.categoryIds[0]);
      formData.append("sousCategories", JSON.stringify(form.subCategoryIds));
      formData.append("sousCategorie", form.subCategoryIds[0] || "");
      formData.append('venteParGros', form.venteParGros);
      formData.append('prixVenteGros', form.prixVenteGros || "");
      formData.append('uniteGros', form.uniteGros || "");
      
      appendImageManifest(formData, form.images);

      const response = await api.post(`${API_URL}/add`, formData);
      const data = response.data;
      console.log("Réponse du serveur (add):", data);
      
      if (data.status === "ok") {
        setMessage({ text: "Produit ajouté avec succès", type: "success" });
        setRecentlySavedProductId(data.produit?._id || null);
        setForm((current) => ({
          name: "",
          description: "",
          quantite: "0",
          prixAchat: "",
          prixVente: "",
          unite: current.unite || "piece",
          categoryIds: current.categoryIds,
          subCategoryIds: current.subCategoryIds,
          images: [],
          venteParGros: current.venteParGros,
          prixVenteGros: "",
          uniteGros: current.venteParGros ? current.uniteGros : ""
        }));
        setFormErrors({});
        setAddSuccess(true);
        try {
          window.sessionStorage.removeItem(getDraftKey("create"));
        } catch (storageError) {
          console.warn("Impossible de supprimer le brouillon du produit:", storageError);
        }
        await fetchProducts();
      } else {
        setAddError(data.message || data.msg || "Impossible d’ajouter le produit.");
      }
    } catch (err) {
      console.error("Erreur add:", err);
      const errorText = err.response?.data?.message || err.response?.data?.msg || "Impossible d’ajouter le produit.";
      if (err.response?.status === 409) {
        const normalizedName = String(form.name).trim().replace(/\s+/g, " ").toLocaleLowerCase();
        const archivedProduct = products.find(
          (product) =>
            product.isArchived === true &&
            String(product.name || "").trim().replace(/\s+/g, " ").toLocaleLowerCase() === normalizedName
        );
        setDuplicateArchivedProduct(archivedProduct || null);
        setFormErrors((current) => ({ ...current, name: errorText }));
      } else {
        setAddError(errorText);
      }
    } finally {
      addSubmissionLock.current = false;
      setIsAdding(false);
    }
  };

  // Ouvrir modal pour modifier
  const handleEditClick = (product) => {
    setEditError("");
    setFormErrors({});
    setDuplicateArchivedProduct(null);
    setAddSuccess(false);
    setEditingId(product._id);
    setEditForm({
      name: product.name,
      description: product.description || "",
      quantite: product.quantite,
      prixAchat: product.prixAchat || "",
      prixVente: product.prixVente || "",
      unite: product.unite || "piece",
      categoryIds: getProductCategoryIds(product),
      subCategoryIds: getProductSubCategoryIds(product),
      images: product.images || [],
      venteParGros: product.venteParGros || false,
      prixVenteGros: product.prixVenteGros ?? "",
      uniteGros: product.uniteGros || ""
    });
    setShowAddForm(false);
    setOpen(true);
  };

  const handleDuplicateProduct = (product) => {
    setOpen(false);
    setEditingId(null);
    setEditError("");
    setAddError("");
    setAddSuccess(false);
    setDuplicateArchivedProduct(null);
    setFormErrors({});
    setForm({
      name: `${product.name} (copie)`,
      description: product.description || "",
      quantite: String(product.quantite ?? 0),
      prixAchat: product.prixAchat ?? "",
      prixVente: product.prixVente ?? "",
      unite: product.unite || "piece",
      categoryIds: getProductCategoryIds(product),
      subCategoryIds: getProductSubCategoryIds(product),
      images: product.images || [],
      venteParGros: Boolean(product.venteParGros),
      prixVenteGros: product.prixVenteGros ?? "",
      uniteGros: product.uniteGros || ""
    });
    setShowAddForm(true);
  };

  // Modifier produit (PUT /products/update/:id)
  const handleUpdate = async () => {
    if (updateSubmissionLock.current) return;
    if (!editingId) return;

    const errors = validateProductValues(editForm, requireAllProductFields);
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      const firstInvalidField = Object.keys(errors)[0];
      window.setTimeout(() => {
        const field = document.querySelector(`[data-product-field="${firstInvalidField}"]`);
        field?.scrollIntoView({ block: "center", behavior: "smooth" });
        field?.focus();
      }, 0);
      return;
    }

    updateSubmissionLock.current = true;
    setIsUpdating(true);
    setEditError("");
    setDuplicateArchivedProduct(null);
    try {
      const formData = new FormData();
      formData.append('name', editForm.name);
      formData.append('description', editForm.description || "");
      formData.append('quantite', editForm.quantite);
      formData.append('prixAchat', editForm.prixAchat);
      formData.append('prixVente', editForm.prixVente);
      formData.append('unite', editForm.unite);
      formData.append("categories", JSON.stringify(editForm.categoryIds));
      formData.append("categorie", editForm.categoryIds[0]);
      formData.append("sousCategories", JSON.stringify(editForm.subCategoryIds));
      formData.append("sousCategorie", editForm.subCategoryIds[0] || "");
      formData.append('venteParGros', editForm.venteParGros);
      formData.append('prixVenteGros', editForm.prixVenteGros || "");
      formData.append('uniteGros', editForm.uniteGros || "");
      
      appendImageManifest(formData, editForm.images);

      const response = await api.put(`${API_URL}/update/${editingId}`, formData);
      const data = response.data;
      console.log("Réponse du serveur:", data);
      
      if (data.status === "ok") {
        try {
          window.sessionStorage.removeItem(getDraftKey("edit", editingId));
        } catch (storageError) {
          console.warn("Impossible de supprimer le brouillon du produit:", storageError);
        }
        await returnToProductList({
          productId: editingId,
          successMessage: "Produit modifié"
        });
      } else {
        setMessage({ text: data.msg || "Erreur lors de la modification", type: "error" });
      }
    } catch (err) {
      console.error("Erreur update:", err);
      const errorText = err.response?.data?.message || err.response?.data?.msg || "Impossible de modifier le produit.";
      if (err.response?.status === 409) {
        const normalizedName = String(editForm.name).trim().replace(/\s+/g, " ").toLocaleLowerCase();
        const archivedProduct = products.find(
          (product) =>
            product.isArchived === true &&
            product._id !== editingId &&
            String(product.name || "").trim().replace(/\s+/g, " ").toLocaleLowerCase() === normalizedName
        );
        setDuplicateArchivedProduct(archivedProduct || null);
        setFormErrors((current) => ({ ...current, name: errorText }));
      } else {
        setEditError(errorText);
      }
    } finally {
      updateSubmissionLock.current = false;
      setIsUpdating(false);
    }
  };

  // Supprimer produit (DELETE /products/delete/:id)
  const handleDelete = async (id) => {
    if (window.confirm("Êtes-vous sûr de vouloir supprimer ce produit?")) {
      try {
        const { data } = await api.delete(`${API_URL}/delete/${id}`);
        if (data.status === "ok") {
          setMessage({ text: "Produit supprimé avec succès", type: "success" });
          await fetchProducts();
        } else {
          setMessage({ text: data.msg || "Erreur lors de la suppression", type: "error" });
        }
      } catch (err) {
        console.error("Erreur delete:", err);
        setMessage({ text: "Erreur lors de la suppression", type: "error" });
      }
    }
  };

  const handleArchiveProduct = async (product) => {
    const shouldArchive = product.isArchived !== true;
    if (shouldArchive && !window.confirm(`Archiver « ${product.name} » ?`)) {
      return;
    }

    setProcessingArchive(true);
    try {
      const action = shouldArchive ? "archive" : "unarchive";
      const { data } = await api.patch(buildApiUrl(`/produits/${product._id}/${action}`));
      if (data.status !== "ok") {
        throw new Error(data.msg || "Impossible de modifier l'archivage du produit.");
      }

      setSelectedProductIds((current) => current.filter((id) => id !== product._id));
      setMessage({
        text: shouldArchive ? "Produit archivé avec succès." : "Produit désarchivé avec succès.",
        type: "success"
      });
      await fetchProducts();
      return true;
    } catch (err) {
      setMessage({
        text: err.response?.data?.msg || err.message || "Impossible de modifier l'archivage du produit.",
        type: "error"
      });
      return false;
    } finally {
      setProcessingArchive(false);
    }
  };

  const handleArchiveSelected = async () => {
    if (!selectedProductIds.length || archiveFilter === "all") {
      return;
    }

    const shouldArchive = archiveFilter !== "true";
    if (
      shouldArchive &&
      !window.confirm(`Archiver les ${selectedProductIds.length} produits sélectionnés ?`)
    ) {
      return;
    }

    setProcessingArchive(true);
    try {
      const { data } = await api.patch(buildApiUrl("/produits/archive-many"), {
        ids: selectedProductIds,
        isArchived: shouldArchive
      });
      if (data.status !== "ok") {
        throw new Error(data.msg || "Impossible de modifier les produits sélectionnés.");
      }

      setSelectedProductIds([]);
      setMessage({
        text: shouldArchive ? "Produits archivés avec succès." : "Produits désarchivés avec succès.",
        type: "success"
      });
      await fetchProducts();
    } catch (err) {
      setMessage({
        text: err.response?.data?.msg || err.message || "Impossible de modifier les produits sélectionnés.",
        type: "error"
      });
    } finally {
      setProcessingArchive(false);
    }
  };

  const toggleProductSelection = (productId) => {
    setSelectedProductIds((current) =>
      current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId]
    );
  };

  const pinnedPosition = (productId) =>
    pinnedProducts.findIndex((product) => product._id === productId);

  const isEditingProduct = open && Boolean(editingId);
  const closeProductForm = () => returnToProductList({ productId: editingId });
  const viewSavedProductList = () =>
    returnToProductList({
      productId: recentlySavedProductId,
      successMessage: "Produit ajouté"
    });
  const unarchiveDuplicateProduct = async () => {
    if (!duplicateArchivedProduct) return;
    const unarchived = await handleArchiveProduct(duplicateArchivedProduct);
    if (unarchived) {
      setDuplicateArchivedProduct(null);
      setFormErrors((current) => ({
        ...current,
        name: "Ce nom est maintenant utilisé. Choisissez un autre nom."
      }));
    }
  };
  const addAnotherProduct = () => {
    setAddSuccess(false);
    setAddError("");
    setFormErrors({});
    setDuplicateArchivedProduct(null);
    setRecentlySavedProductId(null);
  };

  if (showAddForm || open) {
    return (
      <ProductFormScreen
        mode={isEditingProduct ? "edit" : "create"}
        productId={isEditingProduct ? editingId : null}
        value={isEditingProduct ? editForm : form}
        setValue={isEditingProduct ? setEditForm : setForm}
        categories={categories}
        subCategories={subCategories}
        products={products}
        requireAllProductFields={Boolean(requireAllProductFields)}
        fieldErrors={formErrors}
        setFieldErrors={setFormErrors}
        setDuplicateArchivedProduct={setDuplicateArchivedProduct}
        submissionError={isEditingProduct ? editError : addError}
        duplicateArchivedProduct={duplicateArchivedProduct}
        onUnarchiveDuplicate={unarchiveDuplicateProduct}
        isSubmitting={isEditingProduct ? isUpdating : isAdding}
        onSubmit={isEditingProduct ? handleUpdate : handleAdd}
        onBack={closeProductForm}
        addSuccess={!isEditingProduct && addSuccess}
        onAddAnother={addAnotherProduct}
        onViewList={viewSavedProductList}
      />
    );
  }

  return (
    <Container
      ref={productListRef}
      maxWidth="md"
      className="product-manager-list-screen"
      sx={{ py: 4 }}
    >
      <Typography variant="h4" sx={{ mb: 3, fontWeight: "bold" }}>
        Gestion des Produits
      </Typography>

      {/* Messages d'alerte */}
      {message.text && (
        <Alert
          severity={message.type}
          sx={{ mb: 3 }}
          onClose={() => setMessage({ text: "", type: "" })}
        >
          {message.text}
        </Alert>
      )}
      {archiveFilter === "pinned" && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Les produits épinglés apparaissent en premier sur les pages client et gros. Utilisez les flèches dans la liste pour modifier leur ordre.
        </Typography>
      )}
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "center", mb: 3 }}>
        <Button
          variant="contained"
          color="primary"
          onClick={() => {
            if (isAdding || addSubmissionLock.current) return;
            const nextShowAddForm = !showAddForm;
            if (nextShowAddForm) {
              setFormErrors({});
              setAddError("");
              setEditError("");
              setDuplicateArchivedProduct(null);
              setAddSuccess(false);
              setEditingId(null);
            }
            setShowAddForm(nextShowAddForm);
          }}
          disabled={isAdding}
        >
          {showAddForm ? "Masquer le formulaire" : "Ajouter un produit"}
        </Button>
        <TextField
          label="Recherche de produit"
          placeholder="Nom, description, catégorie, unité..."
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          fullWidth
          sx={{ minWidth: 240 }}
        />
      </Box>
      <Box
        role="tablist"
        aria-label="Filtres des produits"
        sx={{
          display: "flex",
          flexWrap: { xs: "nowrap", sm: "wrap" },
          overflowX: { xs: "auto", sm: "visible" },
          gap: 1,
          alignItems: "center",
          mb: 3,
          pb: { xs: 1, sm: 0 },
          WebkitOverflowScrolling: "touch"
        }}
      >
        {[
          { value: "false", label: `Actifs (${activeProducts.length})` },
          { value: "true", label: `Archivés (${archivedProducts.length})` },
          { value: "pinned", label: `Épinglés (${pinnedProducts.length})` },
          { value: "all", label: `Tous (${products.length})` }
        ].map((filter) => (
          <Button
            key={filter.value}
            role="tab"
            aria-selected={archiveFilter === filter.value}
            variant={archiveFilter === filter.value ? "contained" : "outlined"}
            onClick={() => setArchiveFilter(filter.value)}
            sx={{ minHeight: 44, minWidth: "max-content", flexShrink: 0 }}
          >
            {filter.label}
          </Button>
        ))}
        {archiveFilter !== "all" && (
          <>
            <FormControlLabel
              control={
                <Checkbox
                  checked={displayedProducts.length > 0 && selectedProductIds.length === displayedProducts.length}
                  indeterminate={selectedProductIds.length > 0 && selectedProductIds.length < displayedProducts.length}
                  onChange={(event) =>
                    setSelectedProductIds(
                      event.target.checked ? displayedProducts.map((product) => product._id) : []
                    )
                  }
                  disabled={displayedProducts.length === 0 || processingArchive}
                />
              }
              label="Tout sélectionner"
            />
            {selectedProductIds.length > 0 && (
              <Button
                variant="outlined"
                color={archiveFilter === "true" ? "success" : "warning"}
                onClick={handleArchiveSelected}
                disabled={processingArchive}
              >
                {archiveFilter === "true" ? "Désarchiver" : "Archiver"} la sélection ({selectedProductIds.length})
              </Button>
            )}
          </>
        )}
      </Box>

      {showAddForm && (
        <Box
          component="form"
          onSubmit={handleAdd}
          sx={{
            mb: 4,
            p: { xs: 2, md: 4 },
            border: "1px solid #ddd",
            borderRadius: 3,
            backgroundColor: "#f9f9f9",
            maxWidth: "100%"
          }}
        >
          {/* Header avec titre et indicateur de progression */}
          <Box sx={{ mb: 3 }}>
            <Typography variant="h5" sx={{ mb: 2, fontWeight: "bold", color: "#1f2937" }}>
              Ajouter un nouveau produit
            </Typography>
            {addError && <Alert severity="error" sx={{ mb: 2 }}>{addError}</Alert>}
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 2 }}>
              <Typography variant="body2" sx={{ color: "#666" }}>
                Progression de complétion
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: "bold", color: "#1f2937" }}>
                {progress.completed}/{progress.total} sections
              </Typography>
            </Box>
            <Box sx={{ width: "100%", height: 8, backgroundColor: "#e5e7eb", borderRadius: 4, overflow: "hidden" }}>
              <Box
                sx={{
                  height: "100%",
                  width: `${(progress.completed / progress.total) * 100}%`,
                  backgroundColor: "#3b82f6",
                  transition: "width 0.3s ease"
                }}
              />
            </Box>
          </Box>

          {/* Section 1: Informations Générales */}
          <Box sx={{ mb: 4, pb: 3, borderBottom: "2px solid #e5e7eb" }}>
            <Typography variant="h6" sx={{ mb: 2, color: "#1f2937", display: "flex", alignItems: "center", gap: 1 }}>
              📋 Informations générales
            </Typography>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={12}>
                <TextField
                  fullWidth
                  label="Nom du produit *"
                  placeholder="Ex: Fromage artisanal"
                  id="product-name"
                  aria-label="Nom du produit"
                  aria-describedby={formErrors.name ? "name-error" : undefined}
                  required
                  value={form.name}
                  onChange={(e) => {
                    setForm({ ...form, name: e.target.value });
                    setAddError("");
                    validateField("name", e.target.value);
                  }}
                  error={!!formErrors.name}
                  helperText={formErrors.name || ""}
                  variant="outlined"
                  size="medium"
                  sx={{ minHeight: isMobile ? 56 : "auto" }}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label={requireAllProductFields ? "Description *" : "Description"}
                  placeholder="Décrivez votre produit..."
                  id="product-description"
                  aria-label="Description du produit"
                  value={form.description}
                  onChange={(e) => {
                    if (e.target.value.length <= 500) {
                      setForm({ ...form, description: e.target.value });
                    }
                  }}
                  multiline
                  minRows={3}
                  maxRows={6}
                  required={requireAllProductFields}
                  helperText={`${form.description.length}/500 caractères`}
                  variant="outlined"
                />
              </Grid>
            </Grid>
          </Box>

          {/* Section 2: Tarification */}
          <Box sx={{ mb: 4, pb: 3, borderBottom: "2px solid #e5e7eb" }}>
            <Typography variant="h6" sx={{ mb: 2, color: "#1f2937", display: "flex", alignItems: "center", gap: 1 }}>
              💰 Tarification
            </Typography>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField
                  fullWidth
                  label={requireAllProductFields ? "Prix d'achat (TND) *" : "Prix d'achat (TND)"}
                  id="cost-price"
                  aria-label="Prix d'achat en TND"
                  aria-describedby={formErrors.prixAchat ? "prixAchat-error" : undefined}
                  placeholder="0.00"
                  value={form.prixAchat}
                  onChange={(e) => {
                    setForm({ ...form, prixAchat: e.target.value });
                    validateField("prixAchat", e.target.value);
                  }}
                  type="number"
                  required={requireAllProductFields}
                  inputProps={{ step: 0.01, min: 0 }}
                  error={!!formErrors.prixAchat}
                  helperText={formErrors.prixAchat || "Coût d'achat unitaire"}
                  variant="outlined"
                  size="medium"
                  sx={{ minHeight: isMobile ? 56 : "auto" }}
                  InputProps={{
                    startAdornment: <Typography sx={{ mr: 1 }}>TND</Typography>
                  }}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  fullWidth
                  label="Prix de vente (TND) *"
                  id="sell-price"
                  aria-label="Prix de vente en TND"
                  aria-describedby={formErrors.prixVente ? "prixVente-error" : undefined}
                  placeholder="0.00"
                  value={form.prixVente}
                  onChange={(e) => {
                    setForm({ ...form, prixVente: e.target.value });
                    validateField("prixVente", e.target.value);
                  }}
                  type="number"
                  required
                  inputProps={{ step: 0.01, min: 0 }}
                  error={!!formErrors.prixVente}
                  helperText={formErrors.prixVente || "Prix public de vente"}
                  variant="outlined"
                  size="medium"
                  sx={{ minHeight: isMobile ? 56 : "auto" }}
                  InputProps={{
                    startAdornment: <Typography sx={{ mr: 1 }}>TND</Typography>
                  }}
                />
              </Grid>
              {form.prixAchat && form.prixVente && (
                <Grid item xs={12}>
                  <Box sx={{
                    p: 2,
                    backgroundColor: "#ecfdf5",
                    borderLeft: "4px solid #10b981",
                    borderRadius: 1
                  }}>
                    <Typography variant="body2" sx={{ color: "#065f46" }}>
                      <strong>Marge bénéficiaire:</strong> {calculateMargin()}%
                    </Typography>
                  </Box>
                </Grid>
              )}
            </Grid>
          </Box>

          {/* Section 3: Quantité et Unité */}
          <Box sx={{ mb: 4, pb: 3, borderBottom: "2px solid #e5e7eb" }}>
            <Typography variant="h6" sx={{ mb: 2, color: "#1f2937", display: "flex", alignItems: "center", gap: 1 }}>
              📦 Quantité & Unité
            </Typography>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <Box>
                  <Typography variant="body2" sx={{ mb: 1, fontWeight: "500", color: "#374151" }}>
                    Quantité {requireAllProductFields ? "*" : ""}
                  </Typography>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={() => {
                        const newVal = Math.max(0, Number(form.quantite) - 1);
                        setForm({ ...form, quantite: String(newVal) });
                        validateField("quantite", String(newVal));
                      }}
                      sx={{ minWidth: isMobile ? 48 : "auto", height: isMobile ? 48 : "auto" }}
                    >
                      −
                    </Button>
                    <TextField
                      type="number"
                      required={requireAllProductFields}
                      value={form.quantite}
                      onChange={(e) => {
                        setForm({ ...form, quantite: e.target.value });
                        validateField("quantite", e.target.value);
                      }}
                      inputProps={{ min: 0 }}
                      error={!!formErrors.quantite}
                      sx={{
                        flex: 1,
                        "& input": { textAlign: "center", fontSize: isMobile ? 18 : 16 },
                        minHeight: isMobile ? 48 : "auto"
                      }}
                    />
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={() => {
                        const newVal = Number(form.quantite) + 1;
                        setForm({ ...form, quantite: String(newVal) });
                        validateField("quantite", String(newVal));
                      }}
                      sx={{ minWidth: isMobile ? 48 : "auto", height: isMobile ? 48 : "auto" }}
                    >
                      +
                    </Button>
                  </Box>
                  {formErrors.quantite && (
                    <Typography id="quantite-error" variant="caption" sx={{ color: "#dc2626", display: "block", mt: 0.5 }}>
                      {formErrors.quantite}
                    </Typography>
                  )}
                </Box>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  fullWidth
                  select
                  SelectProps={{ native: true }}
                  label={requireAllProductFields ? "Unité *" : "Unité"}
                  id="unit-select"
                  aria-label="Unité de mesure"
                  aria-describedby={formErrors.unite ? "unite-error" : undefined}
                  required={requireAllProductFields}
                  value={form.unite}
                  onChange={(e) => {
                    setForm({ ...form, unite: e.target.value });
                    validateField("unite", e.target.value);
                  }}
                  error={!!formErrors.unite}
                  helperText={formErrors.unite || "Sélectionnez une unité"}
                  variant="outlined"
                  size="medium"
                  sx={{ minHeight: isMobile ? 56 : "auto" }}
                >
                  <option value="">-- Choisir --</option>
                  <option value="kg">Kilogramme (kg)</option>
                  <option value="litre">Litre (l)</option>
                  <option value="piece">Pièce</option>
                  <option value="boite">Boîte</option>
                  <option value="carton">Carton</option>
                  <option value="paquet">Paquet</option>
                </TextField>
              </Grid>
            </Grid>
          </Box>

          {/* Section 4: Vente en Gros (conditionnelle) */}
          <Box sx={{ mb: 4 }}>
            <FormControlLabel
              control={
                <Checkbox
                  checked={form.venteParGros}
                  onChange={(e) => {
                    setForm({
                      ...form,
                      venteParGros: e.target.checked,
                      prixVenteGros: "",
                      uniteGros: ""
                    });
                  }}
                />
              }
              label={<Typography sx={{ fontWeight: "500" }}>Activer la vente en gros</Typography>}
            />
            <Box
              sx={{
                overflow: "hidden",
                transition: "max-height 0.3s ease, opacity 0.3s ease",
                maxHeight: form.venteParGros ? 400 : 0,
                opacity: form.venteParGros ? 1 : 0,
                mt: form.venteParGros ? 2 : 0,
                pb: 3,
                borderBottom: form.venteParGros ? "2px solid #e5e7eb" : "none"
              }}
            >
              <Typography variant="h6" sx={{ mb: 2, color: "#1f2937", display: "flex", alignItems: "center", gap: 1 }}>
                📊 Tarification en gros
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={12} sm={6}>
                  <TextField
                    fullWidth
                    label={form.venteParGros ? "Prix de vente par groupe (TND) *" : "Prix de vente par groupe (TND)"}
                    id="bulk-price"
                    aria-label="Prix de vente en gros"
                    placeholder="0.00"
                    value={form.prixVenteGros}
                    onChange={(e) => setForm({ ...form, prixVenteGros: e.target.value })}
                    type="number"
                    required={form.venteParGros}
                    inputProps={{ step: 0.01, min: 0 }}
                    disabled={!form.venteParGros}
                    variant="outlined"
                    size="medium"
                    sx={{ minHeight: isMobile ? 56 : "auto" }}
                    InputProps={{
                      startAdornment: <Typography sx={{ mr: 1 }}>TND</Typography>
                    }}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    fullWidth
                    label={requireAllProductFields ? "Unité de vente gros (ex: carton) *" : "Unité de vente gros (ex: carton)"}
                    id="bulk-unit"
                    aria-label="Unité de vente gros"
                    placeholder="Ex: carton, boîte..."
                    value={form.uniteGros}
                    onChange={(e) => setForm({ ...form, uniteGros: e.target.value })}
                    disabled={!form.venteParGros}
                    required={requireAllProductFields && form.venteParGros}
                    variant="outlined"
                    size="medium"
                    sx={{ minHeight: isMobile ? 56 : "auto" }}
                  />
                </Grid>
              </Grid>
            </Box>
          </Box>

          {/* Section 5: Catégorie et Médias */}
          <Box sx={{ mb: 4, pb: 3, borderBottom: "2px solid #e5e7eb" }}>
            <Typography variant="h6" sx={{ mb: 2, color: "#1f2937", display: "flex", alignItems: "center", gap: 1 }}>
              🏷️ Catégorie
            </Typography>
            <CategoryMultiSelect
              label="Catégories"
              options={categories}
              selectedIds={form.categoryIds}
              onChange={(categoryIds) => {
                setForm((current) => ({ ...current, categoryIds }));
                validateField("categoryIds", categoryIds);
              }}
              required
              showPrimary
            />
            {formErrors.categoryIds && (
              <Typography color="error" variant="body2" role="alert">
                {formErrors.categoryIds}
              </Typography>
            )}
            <CategoryMultiSelect
              label="Sous-catégories"
              options={subCategories}
              selectedIds={form.subCategoryIds}
              onChange={(subCategoryIds) => {
                setForm((current) => ({ ...current, subCategoryIds }));
                validateField("subCategoryIds", subCategoryIds);
              }}
              required={requireAllProductFields}
            />
            {formErrors.subCategoryIds && (
              <Typography color="error" variant="body2" role="alert">
                {formErrors.subCategoryIds}
              </Typography>
            )}
          </Box>

          {/* Section 6: Images - Drag & Drop */}
          <Box sx={{ mb: 4 }}>
            <Typography variant="h6" sx={{ mb: 2, color: "#1f2937", display: "flex", alignItems: "center", gap: 1 }}>
              🖼️ Médias & Galerie
            </Typography>
            <ProductPhotoCapture
              disabled={isAdding}
              onImageUploaded={(imageUrl) => {
                setForm((current) => ({ ...current, images: [...current.images, imageUrl] }));
                setMessage({ text: "Image préparée et ajoutée au produit.", type: "success" });
              }}
            />
            <Box
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith("image/"));
                setForm({ ...form, images: [...form.images, ...files] });
              }}
              sx={{
                border: dragActive ? "2px solid #3b82f6" : "2px dashed #cbd5e1",
                borderRadius: 2,
                p: 3,
                textAlign: "center",
                backgroundColor: dragActive ? "#eff6ff" : "#f8fafc",
                transition: "all 0.2s ease",
                cursor: "pointer"
              }}
            >
              <input
                type="file"
                id="image-upload"
                hidden
                multiple
                accept="image/*"
                onChange={(e) => {
                  const newFiles = Array.from(e.target.files || []);
                  setForm({ ...form, images: [...form.images, ...newFiles] });
                }}
                aria-label="Télécharger des images"
              />
              <Box component="label" htmlFor="image-upload" sx={{ cursor: "pointer", display: "block" }}>
                <CloudUpload sx={{ fontSize: 40, color: "#3b82f6", mb: 1 }} />
                <Typography variant="h6" sx={{ mb: 1, color: "#1f2937" }}>
                  Glissez vos images ici
                </Typography>
                <Typography variant="body2" sx={{ color: "#666", mb: 2 }}>
                  ou
                </Typography>
                <Button
                  component="span"
                  variant="contained"
                  size="small"
                >
                  Sélectionner des fichiers
                </Button>
              </Box>
            </Box>

            {form.images.length > 0 && (
              <Box sx={{ mt: 3 }}>
                <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: "bold", color: "#1f2937" }}>
                  Images sélectionnées ({form.images.length})
                </Typography>
                <Grid container spacing={1}>
                  {form.images.map((image, index) => (
                    <Grid item xs={6} sm={4} md={3} key={index}>
                      <Card sx={{ position: "relative", borderRadius: 2 }}>
                        <CardMedia
                          component="img"
                          height="120"
                          image={typeof image === "string"
                            ? optimizeImage(resolveMediaUrl(image), 200)
                            : URL.createObjectURL(image)}
                          alt={`Image ${index + 1}`}
                          loading="lazy"
                          decoding="async"
                          width="200"
                          sx={{ borderRadius: 2 }}
                        />
                        <Button
                          size="small"
                          color="error"
                          onClick={() => {
                            const newImages = form.images.filter((_, i) => i !== index);
                            setForm({ ...form, images: newImages });
                          }}
                          sx={{
                            position: "absolute",
                            top: 4,
                            right: 4,
                            minWidth: 32,
                            height: 32,
                            backgroundColor: "rgba(255,255,255,0.9)"
                          }}
                        >
                          ✕
                        </Button>
                      </Card>
                    </Grid>
                  ))}
                </Grid>
              </Box>
            )}
          </Box>

          {/* Bouton Soumettre - Sticky sur mobile */}
          <Box sx={{
            display: "flex",
            gap: 2,
            flexDirection: isMobile ? "column-reverse" : "row",
            position: isMobile ? "fixed" : "relative",
            bottom: isMobile ? 0 : "auto",
            left: isMobile ? 0 : "auto",
            right: isMobile ? 0 : "auto",
            p: isMobile ? 2 : 0,
            backgroundColor: isMobile ? "white" : "transparent",
            borderTop: isMobile ? "1px solid #e5e7eb" : "none",
            zIndex: 10
          }}>
            <Button
              variant="outlined"
              fullWidth={isMobile}
              onClick={() => setShowAddForm(false)}
              disabled={isAdding}
            >
              Annuler
            </Button>
            <Button
              variant="contained"
              color="primary"
              type="submit"
              disabled={isAdding}
              fullWidth={isMobile}
              size={isMobile ? "large" : "medium"}
              sx={{ minHeight: isMobile ? 48 : "auto" }}
            >
              {isAdding ? "Enregistrement..." : "✓ Ajouter le produit"}
            </Button>
          </Box>
        </Box>
      )}

      {/* Tableau Produits */}
      {loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
          <CircularProgress />
        </Box>
      ) : products.length === 0 ? (
        <Alert severity="info">
          {archiveFilter === "true" ? "Aucun produit archivé." : "Aucun produit disponible dans ce filtre."}
        </Alert>
      ) : (
        <>
          {displayedProducts.length === 0 ? (
            <Alert severity="info">Aucun produit trouvé pour cette recherche.</Alert>
          ) : isMobile ? (
            <Grid container spacing={1} className="product-manager-mobile-grid">
              {displayedProducts.map((product) => (
                <Grid item xs={6} key={product._id} className="product-manager-mobile-grid-item">
                  <Card
                    variant="outlined"
                    className={`product-manager-mobile-card${product._id === highlightedProductId ? " product-manager-highlighted" : ""}`}
                  >
                    {archiveFilter !== "all" && (
                      <FormControlLabel
                        control={
                          <Checkbox
                            checked={selectedProductIds.includes(product._id)}
                            onChange={() => toggleProductSelection(product._id)}
                            disabled={processingArchive}
                            size="small"
                          />
                        }
                        label="Sélectionner"
                      />
                    )}
                    {product.images?.length > 0 && (
                      <CardMedia
                        component="img"
                        className="product-manager-mobile-image"
                        image={optimizeImage(resolveMediaUrl(product.images[0]), 200)}
                        alt={product.name}
                        loading="lazy"
                        decoding="async"
                        width="200"
                        height="200"
                      />
                    )}
                    <Box sx={{ mb: 1, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                      <Typography className="product-manager-mobile-title" variant="subtitle1" fontWeight="bold">
                        {product.name}
                      </Typography>
                      {product.isArchived === true && (
                        <Chip
                          label={`Archivé${product.archivedAt ? ` le ${new Date(product.archivedAt).toLocaleDateString("fr-FR")}` : ""}`}
                          color="warning"
                          size="small"
                        />
                      )}
                      <Typography className="product-manager-mobile-category" variant="caption" color="textSecondary">
                        {getProductCategories(product).map((category) => category.nom).filter(Boolean).join(", ") || "Sans catégorie"}
                      </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1, flexWrap: 'wrap', gap: 1 }}>
                      <Typography className="product-manager-mobile-price" variant="body2" color="textSecondary">
                        {getProductCategories(product).map((category) => category.nom).filter(Boolean).join(", ") || "Sans catégorie"} · {product.prixVente} DT
                      </Typography>
                      <IconButton
                        aria-label="Afficher détails du produit"
                        onClick={() => setExpandedProductId(expandedProductId === product._id ? null : product._id)}
                        size="small"
                        className="product-manager-mobile-button"
                        sx={{ border: '1px solid rgba(0,0,0,0.12)', borderRadius: 1 }}
                      >
                        <Info />
                      </IconButton>
                    </Box>
                    {expandedProductId === product._id && (
                      <Box sx={{ mb: 1, p: 1, border: '1px solid #e0e0e0', borderRadius: 2, backgroundColor: '#fafafa' }}>
                        <Typography className="product-manager-mobile-details" variant="body2" color="textSecondary" sx={{ mb: 1 }}>
                          {product.description || "Aucune description pour ce produit."}
                        </Typography>
                        <Grid container spacing={1}>
                          <Grid item xs={6}>
                            <Typography variant="caption" color="textSecondary">Quantité</Typography>
                            <Typography>{product.quantite} {product.unite}</Typography>
                          </Grid>
                          <Grid item xs={6}>
                            <Typography variant="caption" color="textSecondary">Prix vente</Typography>
                            <Typography>{product.prixVente} DT</Typography>
                          </Grid>
                          <Grid item xs={6}>
                            <Typography variant="caption" color="textSecondary">Prix achat</Typography>
                            <Typography>{product.prixAchat} DT</Typography>
                          </Grid>
                          <Grid item xs={6}>
                            <Typography variant="caption" color="textSecondary">Gros</Typography>
                            <Typography>{product.venteParGros ? "Oui" : "Non"}</Typography>
                          </Grid>
                          {product.venteParGros && (
                            <Grid item xs={12}>
                              <Typography variant="caption" color="textSecondary">Prix gros</Typography>
                              <Typography>{product.prixVenteGros ? `${product.prixVenteGros} DT / ${product.uniteGros || product.unite}` : "-"}</Typography>
                            </Grid>
                          )}
                        </Grid>
                      </Box>
                    )}
                    <Box sx={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
                      <Button
                        variant={product.pinned ? "contained" : "outlined"}
                        color={product.pinned ? "primary" : "inherit"}
                        startIcon={product.pinned ? <PushPin /> : <PushPinOutlined />}
                        onClick={() => handleTogglePin(product)}
                        disabled={reorderingPinned || pinningProductIds.length > 0}
                        fullWidth
                        sx={{
                          minHeight: 40,
                          minWidth: 0,
                          px: 0.75,
                          fontSize: "0.68rem",
                          whiteSpace: "normal",
                          overflowWrap: "anywhere"
                        }}
                      >
                        {product.pinned ? "Retirer de la tête de liste" : "Afficher en premier"}
                      </Button>
                      {product.pinned && (
                        <Chip
                          icon={<PushPin />}
                          label="Épinglé"
                          size="small"
                          color="primary"
                          sx={{ alignSelf: "flex-start", maxWidth: "100%" }}
                        />
                      )}
                      {product.pinned && product.isArchived !== true && (
                        <Box sx={{ display: "flex", gap: 0.5 }}>
                          <IconButton
                            aria-label={`Monter ${product.name}`}
                            onClick={() => handleMovePinnedProduct(product._id, -1)}
                            disabled={
                              pinnedPosition(product._id) === 0 ||
                              reorderingPinned ||
                              pinningProductIds.length > 0
                            }
                            sx={{ width: 44, height: 44 }}
                          >
                            <ArrowUpward />
                          </IconButton>
                          <IconButton
                            aria-label={`Descendre ${product.name}`}
                            onClick={() => handleMovePinnedProduct(product._id, 1)}
                            disabled={
                              pinnedPosition(product._id) === pinnedProducts.length - 1 ||
                              reorderingPinned ||
                              pinningProductIds.length > 0
                            }
                            sx={{ width: 44, height: 44 }}
                          >
                            <ArrowDownward />
                          </IconButton>
                        </Box>
                      )}
                      <Button
                        variant="text"
                        onClick={() => handleDuplicateProduct(product)}
                        sx={{ minHeight: 44 }}
                      >
                        Dupliquer
                      </Button>
                      <Box sx={{ display: "flex", gap: 1, justifyContent: "flex-end" }}>
                        <Button
                          size="small"
                          variant="outlined"
                          color={product.isArchived === true ? "success" : "warning"}
                          onClick={() => handleArchiveProduct(product)}
                          disabled={processingArchive}
                        >
                          {product.isArchived === true ? "Désarchiver" : "Archiver"}
                        </Button>
                        <IconButton
                          aria-label="Modifier le produit"
                          onClick={() => handleEditClick(product)}
                          color="warning"
                          size="small"
                          className="product-manager-mobile-button"
                          sx={{ border: '1px solid rgba(0,0,0,0.12)', borderRadius: 1 }}
                        >
                          <Edit />
                        </IconButton>
                        <IconButton
                          aria-label="Supprimer le produit"
                          onClick={() => handleDelete(product._id)}
                          color="error"
                          size="small"
                          className="product-manager-mobile-button"
                          sx={{ border: '1px solid rgba(0,0,0,0.12)', borderRadius: 1 }}
                        >
                          <Delete />
                        </IconButton>
                      </Box>
                    </Box>
                  </Card>
                </Grid>
              ))}
            </Grid>
      ) : (
        <TableContainer component={Paper}>
          <Table>
            <TableHead sx={{ backgroundColor: "#f5f5f5" }}>
              <TableRow>
                {archiveFilter !== "all" && <TableCell sx={{ fontWeight: "bold" }}>Sélection</TableCell>}
                <TableCell sx={{ fontWeight: "bold" }}>Nom</TableCell>
                <TableCell sx={{ fontWeight: "bold" }}>État</TableCell>
                <TableCell sx={{ fontWeight: "bold" }}>Prix Achat</TableCell>
                <TableCell sx={{ fontWeight: "bold" }}>Prix Vente</TableCell>
                <TableCell sx={{ fontWeight: "bold" }}>Vente gros</TableCell>
                <TableCell sx={{ fontWeight: "bold" }}>Prix gros</TableCell>
                <TableCell sx={{ fontWeight: "bold" }}>Catégorie</TableCell>
                <TableCell sx={{ fontWeight: "bold" }}>Images</TableCell>
                <TableCell sx={{ fontWeight: "bold" }}>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {displayedProducts.map((product) => (
                <TableRow
                  key={product._id}
                  hover
                  className={product._id === highlightedProductId ? "product-manager-highlighted" : ""}
                >
                  {archiveFilter !== "all" && (
                    <TableCell padding="checkbox">
                      <Checkbox
                        checked={selectedProductIds.includes(product._id)}
                        onChange={() => toggleProductSelection(product._id)}
                        disabled={processingArchive}
                        inputProps={{ "aria-label": `Sélectionner ${product.name}` }}
                      />
                    </TableCell>
                  )}
                  <TableCell>{product.name}</TableCell>
                  <TableCell>
                    {product.isArchived === true ? (
                      <Chip
                        label={`Archivé${product.archivedAt ? ` le ${new Date(product.archivedAt).toLocaleDateString("fr-FR")}` : ""}`}
                        color="warning"
                        size="small"
                      />
                    ) : (
                      "Actif"
                    )}
                  </TableCell>
                  <TableCell>{product.prixAchat} DT</TableCell>
                  <TableCell>{product.prixVente} DT</TableCell>
                  <TableCell>{product.venteParGros ? "Oui" : "Non"}</TableCell>
                  <TableCell>
                    {product.venteParGros
                      ? product.prixVenteGros
                        ? `${product.prixVenteGros} DT`
                        : "-"
                      : "-"}
                  </TableCell>
                  <TableCell>
                    {getProductCategories(product).map((category) => category.nom).filter(Boolean).join(", ") || "-"}
                  </TableCell>
                  <TableCell>
                    {product.images && product.images.length > 0 ? (
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                        {product.images.slice(0, 3).map((image, index) => (
                          <img
                            key={index}
                            src={optimizeImage(resolveMediaUrl(image), 200)}
                            alt={`Produit ${index + 1}`}
                            loading="lazy"
                            decoding="async"
                            width="200"
                            height="200"
                            onError={(e) => { e.currentTarget.src = 'https://via.placeholder.com/50'; }}
                            style={{ width: 50, height: 50, objectFit: 'cover', borderRadius: 4 }}
                          />
                        ))}
                        {product.images.length > 3 && (
                          <Typography variant="caption">+{product.images.length - 3} autres</Typography>
                        )}
                      </Box>
                    ) : (
                      <Typography variant="body2" color="textSecondary">Aucune image</Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="text"
                      onClick={() => handleDuplicateProduct(product)}
                      sx={{ minHeight: 44, mr: 1 }}
                    >
                      Dupliquer
                    </Button>
                    <Button
                      variant="outlined"
                      color={product.isArchived === true ? "success" : "warning"}
                      onClick={() => handleArchiveProduct(product)}
                      disabled={processingArchive}
                      sx={{ mr: 1 }}
                    >
                      {product.isArchived === true ? "Désarchiver" : "Archiver"}
                    </Button>
                    <Button
                      variant={product.pinned ? "contained" : "outlined"}
                      color={product.pinned ? "primary" : "inherit"}
                      startIcon={product.pinned ? <PushPin /> : <PushPinOutlined />}
                      onClick={() => handleTogglePin(product)}
                      disabled={reorderingPinned || pinningProductIds.length > 0}
                      sx={{ minHeight: 40, mb: 1, whiteSpace: "normal" }}
                    >
                      {product.pinned ? "Retirer de la tête de liste" : "Afficher en premier"}
                    </Button>
                    {product.pinned && (
                      <Chip
                        icon={<PushPin />}
                        label="Épinglé"
                        size="small"
                        color="primary"
                        sx={{ display: "flex", width: "fit-content", mb: 1 }}
                      />
                    )}
                    {product.pinned && product.isArchived !== true && (
                      <Box sx={{ display: "flex", gap: 0.5, mb: 1 }}>
                        <IconButton
                          aria-label={`Monter ${product.name}`}
                          onClick={() => handleMovePinnedProduct(product._id, -1)}
                          disabled={
                            pinnedPosition(product._id) === 0 ||
                            reorderingPinned ||
                            pinningProductIds.length > 0
                          }
                          sx={{ width: 44, height: 44 }}
                        >
                          <ArrowUpward />
                        </IconButton>
                        <IconButton
                          aria-label={`Descendre ${product.name}`}
                          onClick={() => handleMovePinnedProduct(product._id, 1)}
                          disabled={
                            pinnedPosition(product._id) === pinnedProducts.length - 1 ||
                            reorderingPinned ||
                            pinningProductIds.length > 0
                          }
                          sx={{ width: 44, height: 44 }}
                        >
                          <ArrowDownward />
                        </IconButton>
                      </Box>
                    )}
                    <IconButton
                      aria-label="Modifier le produit"
                      onClick={() => handleEditClick(product)}
                      color="warning"
                      size="large"
                      sx={{ mr: 1, border: '1px solid rgba(0,0,0,0.12)', borderRadius: 1 }}
                    >
                      <Edit />
                    </IconButton>
                    <IconButton
                      aria-label="Supprimer le produit"
                      onClick={() => handleDelete(product._id)}
                      color="error"
                      size="large"
                      sx={{ border: '1px solid rgba(0,0,0,0.12)', borderRadius: 1 }}
                    >
                      <Delete />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
          )}
        </>
      )}

      {/* Modal Modifier */}
      <Dialog
        open={open}
        onClose={() => {
          if (!updateSubmissionLock.current) setOpen(false);
        }}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>Modifier le produit</DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          {editError && <Alert severity="error" sx={{ mb: 2 }}>{editError}</Alert>}
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Nom du produit"
                value={editForm.name}
                onChange={(e) => {
                  setEditForm({ ...editForm, name: e.target.value });
                  setEditError("");
                }}
                fullWidth
                margin="normal"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Description"
                value={editForm.description}
                onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                fullWidth
                margin="normal"
                multiline
                minRows={3}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Quantité"
                value={editForm.quantite}
                onChange={(e) => setEditForm({ ...editForm, quantite: e.target.value })}
                fullWidth
                margin="normal"
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                label="Prix d'achat"
                value={editForm.prixAchat}
                onChange={(e) => setEditForm({ ...editForm, prixAchat: e.target.value })}
                type="number"
                fullWidth
                margin="normal"
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                label="Prix de vente"
                value={editForm.prixVente}
                onChange={(e) => setEditForm({ ...editForm, prixVente: e.target.value })}
                type="number"
                fullWidth
                margin="normal"
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                label="Unité vente gros"
                value={editForm.uniteGros}
                onChange={(e) => setEditForm({ ...editForm, uniteGros: e.target.value })}
                fullWidth
                margin="normal"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={editForm.venteParGros}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        venteParGros: e.target.checked,
                        prixVenteGros: e.target.checked ? editForm.prixVenteGros : ""
                      })
                    }
                  />
                }
                label="Vente par gros"
              />
            </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              label="Prix de vente par groupe"
              value={editForm.prixVenteGros}
              onChange={(e) => setEditForm({ ...editForm, prixVenteGros: e.target.value })}
              type="number"
              fullWidth
              margin="normal"
              disabled={!editForm.venteParGros}
              required={editForm.venteParGros}
              InputProps={{ inputProps: { min: 0 } }}
            />
          </Grid>
          <Grid item xs={12} sm={4}>
            <TextField
              select
              SelectProps={{ native: true }}
              label="Unité"
              value={editForm.unite}
              onChange={(e) => setEditForm({ ...editForm, unite: e.target.value })}
              fullWidth
              margin="normal"
            >
                <option value="">Sélectionner</option>
                <option value="kg">kg</option>
                <option value="litre">litre</option>
                <option value="piece">pièce</option>
                <option value="carton">carton</option>
              </TextField>
            </Grid>
            <Grid item xs={12}>
              <CategoryMultiSelect
                label="Catégories"
                options={categories}
                selectedIds={editForm.categoryIds}
                onChange={(categoryIds) => setEditForm((current) => ({ ...current, categoryIds }))}
                required
                showPrimary
              />
            </Grid>
            <Grid item xs={12}>
              <CategoryMultiSelect
                label="Sous-catégories"
                options={subCategories}
                selectedIds={editForm.subCategoryIds}
                onChange={(subCategoryIds) => setEditForm((current) => ({ ...current, subCategoryIds }))}
                required={requireAllProductFields}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <Button
                variant="outlined"
                component="label"
                startIcon={<CloudUpload />}
                sx={{ mt: 2, height: 56 }}
                fullWidth
              >
                Ajouter de nouvelles images
                <input
                  type="file"
                  hidden
                  multiple
                  accept="image/*"
                  onChange={(e) => {
                    setEditForm((current) => ({
                      ...current,
                      newImages: [...current.newImages, ...Array.from(e.target.files || [])]
                    }));
                    e.target.value = "";
                  }}
                />
              </Button>
            </Grid>
            <Grid item xs={12} sm={6}>
              <ProductPhotoCapture
                disabled={isUpdating}
                onImageUploaded={(imageUrl) => {
                  setEditForm((current) => ({
                    ...current,
                    newImages: [...current.newImages, imageUrl]
                  }));
                  setMessage({ text: "Image préparée et ajoutée au produit.", type: "success" });
                }}
              />
            </Grid>
          </Grid>
          {editForm.images.length > 0 && (
            <Box sx={{ mt: 2 }}>
              <Typography variant="subtitle1">Images actuelles:</Typography>
              <Grid container spacing={1}>
                {editForm.images.map((image, index) => (
                  <Grid item xs={6} sm={4} md={3} key={index}>
                    <Card>
                      <CardMedia
                        component="img"
                        height="100"
                        image={optimizeImage(resolveMediaUrl(image), 200)}
                        alt={`Image actuelle ${index + 1}`}
                        loading="lazy"
                        decoding="async"
                        width="200"
                        onError={(e) => { e.currentTarget.src = 'https://via.placeholder.com/100'; }}
                      />
                    </Card>
                  </Grid>
                ))}
              </Grid>
            </Box>
          )}
          {editForm.newImages?.length > 0 && (
            <Box sx={{ mt: 2 }}>
              <Typography variant="subtitle1">Nouvelles images à ajouter:</Typography>
              <Grid container spacing={1}>
                {editForm.newImages.map((image, index) => (
                  <Grid item xs={6} sm={4} md={3} key={index}>
                    <Card>
                      <CardMedia
                        component="img"
                        height="100"
                        image={typeof image === "string"
                          ? optimizeImage(resolveMediaUrl(image), 200)
                          : URL.createObjectURL(image)}
                        alt={`Nouvelle image ${index + 1}`}
                        loading="lazy"
                        decoding="async"
                        width="200"
                      />
                    </Card>
                  </Grid>
                ))}
              </Grid>
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setOpen(false)} disabled={isUpdating}>Annuler</Button>
          <Button variant="contained" onClick={handleUpdate} color="primary" disabled={isUpdating}>
            {isUpdating ? "Enregistrement..." : "Enregistrer"}
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
};

export default ProductManager;
