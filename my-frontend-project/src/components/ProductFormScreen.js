import React, { useEffect, useMemo, useRef, useState } from "react";
import { getProductCategoryIds, getProductSubCategoryIds } from "../utils/productCategories";
import { resolveMediaUrl } from "../config/media";
import { optimizeImage } from "../utils/cloudinary";
import "./ProductForm.css";

const UNIT_OPTIONS = [
  ["kg", "Kilogramme (kg)"],
  ["litre", "Litre"],
  ["piece", "Pièce"],
  ["boite", "Boîte"],
  ["carton", "Carton"],
  ["paquet", "Paquet"]
];

const normalizeDecimal = (value) => String(value).replace(",", ".");
const getImageKey = (image, index) =>
  typeof image === "string" ? image : `${image.name}-${image.lastModified}-${index}`;

const getDraftKey = (mode, productId) =>
  `fromagerie-smine:product-form:${mode}:${productId || "new"}`;

const hasDraftContent = (draft) =>
  Boolean(
    draft &&
    (draft.name ||
      draft.description ||
      draft.prixVente ||
      draft.prixAchat ||
    draft.uniteGros ||
    draft.venteParGros ||
    (draft.unite && draft.unite !== "piece") ||
    (draft.quantite !== undefined && String(draft.quantite) !== "0") ||
      draft.categoryIds?.length ||
      draft.subCategoryIds?.length ||
      draft.images?.some((image) => typeof image === "string"))
  );

const loadImage = (file) =>
  new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Le navigateur ne peut pas lire cette image."));
    };
    image.src = objectUrl;
  });

const canvasToBlob = (canvas, type, quality) =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("La compression de cette image a échoué."));
    }, type, quality);
  });

const compressImage = async (file, onProgress) => {
  onProgress(10);
  const image = await loadImage(file);
  onProgress(35);

  const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));

  const context = canvas.getContext("2d");
  if (!context) throw new Error("Le navigateur ne peut pas traiter cette image.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  onProgress(70);

  let blob = await canvasToBlob(canvas, "image/webp", 0.8);
  let extension = "webp";
  if (blob.type !== "image/webp") {
    blob = await canvasToBlob(canvas, "image/jpeg", 0.8);
    extension = "jpg";
  }
  onProgress(100);

  const safeName = file.name.replace(/\.[^.]+$/, "").replace(/[^\w-]/g, "-") || "produit";
  return new File([blob], `${safeName}.${extension}`, { type: blob.type });
};

function ProductImage({ image, index, isPrimary, onMakePrimary, onRemove }) {
  const [src, setSrc] = useState(typeof image === "string" ? optimizeImage(resolveMediaUrl(image), 200) : "");

  useEffect(() => {
    if (typeof image === "string") {
      setSrc(optimizeImage(resolveMediaUrl(image), 200));
      return undefined;
    }

    const objectUrl = URL.createObjectURL(image);
    setSrc(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [image]);

  return (
    <figure className="product-form-image">
      <img
        src={src}
        alt={`Produit ${index + 1}`}
        loading="lazy"
        decoding="async"
        width="200"
        height="200"
      />
      {isPrimary && <figcaption className="product-form-primary-badge">Photo principale</figcaption>}
      {!isPrimary && (
        <button
          type="button"
          className="product-form-image-action"
          onClick={onMakePrimary}
        >
          Définir comme photo principale
        </button>
      )}
      <button
        type="button"
        className="product-form-image-remove"
        aria-label={`Supprimer la photo ${index + 1}`}
        onClick={onRemove}
      >
        ×
      </button>
    </figure>
  );
}

function ProductFormScreen({
  mode,
  productId,
  value,
  setValue,
  categories,
  subCategories,
  products,
  requireAllProductFields,
  fieldErrors,
  setFieldErrors,
  setDuplicateArchivedProduct,
  submissionError,
  duplicateArchivedProduct,
  onUnarchiveDuplicate,
  isSubmitting,
  onSubmit,
  onBack,
  addSuccess,
  onAddAnother,
  onViewList
}) {
  const isEditing = mode === "edit";
  const fileInputRef = useRef(null);
  const formRef = useRef(null);
  const [moreOptionsOpen, setMoreOptionsOpen] = useState(
    isEditing &&
      Boolean(
        String(value.description || "").trim() ||
        String(value.prixAchat ?? "").trim() ||
        String(value.quantite ?? "").trim()
      )
  );
  const [categorySearch, setCategorySearch] = useState("");
  const [subCategorySearch, setSubCategorySearch] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [processingImages, setProcessingImages] = useState([]);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const [resumeDraft, setResumeDraft] = useState(null);
  const [draftPromptOpen, setDraftPromptOpen] = useState(false);
  const [draftChecked, setDraftChecked] = useState(false);
  const draftKey = getDraftKey(mode, productId);
  const initialSnapshot = useRef(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return undefined;

    const updateKeyboardInset = () => {
      setKeyboardInset(
        Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
      );
    };
    updateKeyboardInset();
    viewport.addEventListener("resize", updateKeyboardInset);
    viewport.addEventListener("scroll", updateKeyboardInset);
    return () => {
      viewport.removeEventListener("resize", updateKeyboardInset);
      viewport.removeEventListener("scroll", updateKeyboardInset);
    };
  }, []);

  if (initialSnapshot.current === null) {
    initialSnapshot.current = JSON.stringify({
      ...value,
      images: value.images.map((image) =>
        typeof image === "string" ? image : `${image.name}:${image.size}:${image.lastModified}`
      )
    });
  }

  const selectedCategoryIds = useMemo(() => value.categoryIds || [], [value.categoryIds]);
  const relatedSubCategoryIds = useMemo(() => {
    const ids = new Set();
    products.forEach((product) => {
      const productCategoryIds = getProductCategoryIds(product);
      if (productCategoryIds.some((id) => selectedCategoryIds.includes(id))) {
        getProductSubCategoryIds(product).forEach((id) => ids.add(id));
      }
    });
    return ids;
  }, [products, selectedCategoryIds]);

  const filteredCategories = useMemo(() => {
    const query = categorySearch.trim().toLocaleLowerCase();
    return query
      ? categories.filter((category) => category.nom.toLocaleLowerCase().includes(query))
      : categories;
  }, [categories, categorySearch]);

  const filteredSubCategories = useMemo(() => {
    const query = subCategorySearch.trim().toLocaleLowerCase();
    return subCategories
      .filter((subCategory) => relatedSubCategoryIds.has(subCategory._id))
      .filter((subCategory) => !query || subCategory.nom.toLocaleLowerCase().includes(query));
  }, [relatedSubCategoryIds, subCategories, subCategorySearch]);

  useEffect(() => {
    try {
      const storedDraft = window.sessionStorage.getItem(draftKey);
      const parsedDraft = storedDraft ? JSON.parse(storedDraft) : null;
      if (hasDraftContent(parsedDraft)) {
        setResumeDraft(parsedDraft);
        setDraftPromptOpen(true);
      }
    } catch (error) {
      console.warn("Impossible de lire le brouillon du produit:", error);
    } finally {
      setDraftChecked(true);
    }
  }, [draftKey]);

  useEffect(() => {
    if (!draftChecked || draftPromptOpen || addSuccess) return;
    try {
      const draft = {
        ...value,
        images: value.images.filter((image) => typeof image === "string")
      };
      window.sessionStorage.setItem(draftKey, JSON.stringify(draft));
    } catch (error) {
      console.warn("Impossible d'enregistrer le brouillon du produit:", error);
    }
  }, [addSuccess, draftChecked, draftKey, draftPromptOpen, value]);

  const clearDraft = () => {
    try {
      window.sessionStorage.removeItem(draftKey);
    } catch (error) {
      console.warn("Impossible de supprimer le brouillon du produit:", error);
    }
  };

  const updateField = (field, nextValue) => {
    setValue((current) => ({ ...current, [field]: nextValue }));
    if (field === "name") setDuplicateArchivedProduct(null);
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const handleBack = () => {
    const currentSnapshot = JSON.stringify({
      ...value,
      images: value.images.map((image) =>
        typeof image === "string" ? image : `${image.name}:${image.size}:${image.lastModified}`
      )
    });
    if (
      currentSnapshot !== initialSnapshot.current &&
      !window.confirm("Les modifications saisies ne seront pas enregistrées. Quitter le formulaire ?")
    ) {
      return;
    }
    onBack();
  };

  const handleImageSelection = async (event) => {
    const selectedFiles = Array.from(event.target.files || []);
    event.target.value = "";
    if (!selectedFiles.length) return;

    const existingFileCount = value.images.filter((image) => typeof image !== "string").length;
    if (existingFileCount + selectedFiles.length > 10) {
      setPhotoError("Vous pouvez ajouter jusqu'à 10 nouvelles photos à la fois.");
      return;
    }

    setPhotoError("");
    const tasks = selectedFiles.map((file, index) => {
      const id = `${Date.now()}-${index}-${file.name}`;
      setProcessingImages((current) => [...current, { id, name: file.name, progress: 0 }]);
      return { file, id };
    });

    const compressedFiles = [];
    for (const task of tasks) {
      if (!task.file.type.startsWith("image/")) {
        setPhotoError(`« ${task.file.name} » n'est pas une image valide.`);
        setProcessingImages((current) => current.filter((item) => item.id !== task.id));
        continue;
      }
      try {
        const compressed = await compressImage(task.file, (progress) => {
          setProcessingImages((current) =>
            current.map((item) => item.id === task.id ? { ...item, progress } : item)
          );
        });
        compressedFiles.push(compressed);
      } catch (error) {
        setPhotoError(`${task.file.name} : ${error.message}`);
      } finally {
        setProcessingImages((current) => current.filter((item) => item.id !== task.id));
      }
    }

    if (compressedFiles.length) {
      setValue((current) => ({ ...current, images: [...current.images, ...compressedFiles] }));
    }
  };

  const toggleCategory = (categoryId) => {
    const nextCategoryIds = selectedCategoryIds.includes(categoryId)
      ? selectedCategoryIds.filter((id) => id !== categoryId)
      : [...selectedCategoryIds, categoryId];
    const nextRelatedSubCategoryIds = new Set();
    products.forEach((product) => {
      if (getProductCategoryIds(product).some((id) => nextCategoryIds.includes(id))) {
        getProductSubCategoryIds(product).forEach((id) => nextRelatedSubCategoryIds.add(id));
      }
    });
    setValue((current) => ({
      ...current,
      categoryIds: nextCategoryIds,
      subCategoryIds: current.subCategoryIds.filter((id) => nextRelatedSubCategoryIds.has(id))
    }));
    setFieldErrors((current) => {
      const next = { ...current };
      delete next.categoryIds;
      delete next.subCategoryIds;
      return next;
    });
  };

  const toggleSubCategory = (subCategoryId) => {
    const nextIds = (value.subCategoryIds || []).includes(subCategoryId)
      ? value.subCategoryIds.filter((id) => id !== subCategoryId)
      : [...(value.subCategoryIds || []), subCategoryId];
    updateField("subCategoryIds", nextIds);
  };

  const makePrimary = (index) => {
    if (index === 0) return;
    setValue((current) => {
      const images = [...current.images];
      const [primary] = images.splice(index, 1);
      return { ...current, images: [primary, ...images] };
    });
  };

  const removeImage = (index) =>
    setValue((current) => ({
      ...current,
      images: current.images.filter((_, imageIndex) => imageIndex !== index)
    }));

  const resumeSavedDraft = () => {
    if (resumeDraft) {
      setValue((current) => ({
        ...current,
        ...resumeDraft,
        images: Array.isArray(resumeDraft.images)
          ? resumeDraft.images.filter((image) => typeof image === "string")
          : current.images
      }));
      if (resumeDraft.description || resumeDraft.prixAchat || Number(resumeDraft.quantite) > 0) {
        setMoreOptionsOpen(true);
      }
    }
    setDraftPromptOpen(false);
  };

  const startWithoutDraft = () => {
    clearDraft();
    setDraftPromptOpen(false);
  };

  const hasWholesaleDetails = value.venteParGros;

  if (addSuccess) {
    return (
      <section className="product-form-screen product-form-success" aria-labelledby="product-form-title">
        <header className="product-form-header">
          <button type="button" className="product-form-back" onClick={onViewList} aria-label="Retour à la liste">
            <span aria-hidden="true">←</span>
          </button>
          <h1 id="product-form-title">Produit ajouté</h1>
        </header>
        <div className="product-form-success-content">
          <p role="status">Le produit a été ajouté.</p>
          <button type="button" className="product-form-primary-button" onClick={onAddAnother}>
            Ajouter un autre
          </button>
          <button type="button" className="product-form-secondary-button" onClick={onViewList}>
            Voir la liste
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      className="product-form-screen"
      aria-labelledby="product-form-title"
      style={{ "--product-form-keyboard-inset": `${keyboardInset}px` }}
    >
      <header className="product-form-header">
        <button type="button" className="product-form-back" onClick={handleBack} aria-label="Retour à la liste">
          <span aria-hidden="true">←</span>
        </button>
        <h1 id="product-form-title">{isEditing ? "Modifier le produit" : "Nouveau produit"}</h1>
      </header>

      <div className="product-form-scroll-region" ref={formRef}>
        {draftPromptOpen && (
          <aside className="product-form-draft-prompt" aria-label="Brouillon disponible">
            <div>
              <strong>Un brouillon est disponible</strong>
              <p>Reprenez les informations enregistrées pendant cette session.</p>
            </div>
            <button type="button" onClick={resumeSavedDraft}>Reprendre le brouillon</button>
            <button type="button" className="product-form-text-button" onClick={startWithoutDraft}>
              Nouvelle saisie
            </button>
          </aside>
        )}

        <form
          className="product-form-fields"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (
              requireAllProductFields &&
              (
                !String(value.description || "").trim() ||
                !String(value.prixAchat ?? "").trim() ||
                !String(value.quantite ?? "").trim()
              )
            ) {
              setMoreOptionsOpen(true);
            }
            onSubmit(event);
          }}
        >
          <section className="product-form-group product-form-photo-section">
            <h2 className="product-form-section-title">Photo du produit</h2>
            <input
              ref={fileInputRef}
              className="product-form-file-input"
              type="file"
              accept="image/*"
              multiple
              autoComplete="off"
              onChange={handleImageSelection}
              aria-label="Choisir des photos du produit"
            />
            <button
              type="button"
              className="product-form-photo-trigger"
              onClick={() => fileInputRef.current?.click()}
              disabled={isSubmitting || processingImages.length > 0}
            >
              <span className="product-form-photo-plus" aria-hidden="true">+</span>
              <span>Ajouter une photo</span>
              <small>Appareil photo ou galerie</small>
            </button>
            {photoError && <p className="product-form-error" role="alert">{photoError}</p>}
            {processingImages.map((item) => (
              <div className="product-form-image-progress" key={item.id}>
                <span>{item.name}</span>
                <progress value={item.progress} max="100" aria-label={`Compression de ${item.name}`} />
                <small>{item.progress} %</small>
              </div>
            ))}
            {value.images.length > 0 && (
              <div className="product-form-image-grid">
                {value.images.map((image, index) => (
                  <ProductImage
                    key={getImageKey(image, index)}
                    image={image}
                    index={index}
                    isPrimary={index === 0}
                    onMakePrimary={() => makePrimary(index)}
                    onRemove={() => removeImage(index)}
                  />
                ))}
              </div>
            )}
          </section>

          <div className="product-form-field">
            <label htmlFor="product-name">Nom du produit</label>
            <input
              id="product-name"
              data-product-field="name"
              name="name"
              type="text"
              autoComplete="off"
              autoCapitalize="sentences"
              enterKeyHint="next"
              value={value.name}
              onChange={(event) => updateField("name", event.target.value)}
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={fieldErrors.name ? "product-name-error" : undefined}
              disabled={isSubmitting}
            />
            {fieldErrors.name && <p id="product-name-error" className="product-form-error">{fieldErrors.name}</p>}
            {duplicateArchivedProduct && (
              <button
                type="button"
                className="product-form-unarchive-button"
                onClick={onUnarchiveDuplicate}
                disabled={isSubmitting}
              >
                Désarchiver ce produit
              </button>
            )}
          </div>

          <div className="product-form-price-row">
            <div className="product-form-field">
              <label htmlFor="product-sale-price">
                Prix de vente <span>(TND)</span>
              </label>
              <div className="product-form-input-suffix">
                <input
                  id="product-sale-price"
                  data-product-field="prixVente"
                  name="prixVente"
                  type="text"
                  inputMode="decimal"
                  enterKeyHint="next"
                  autoComplete="off"
                  placeholder="0,000"
                  value={String(value.prixVente ?? "").replace(".", ",")}
                  onChange={(event) => {
                    if (/^\d*(?:[.,]\d{0,3})?$/.test(event.target.value)) {
                      updateField("prixVente", normalizeDecimal(event.target.value));
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.prixVente)}
                  aria-describedby={fieldErrors.prixVente ? "product-sale-price-error" : undefined}
                  disabled={isSubmitting}
                />
                <span aria-hidden="true">TND</span>
              </div>
              {fieldErrors.prixVente && <p id="product-sale-price-error" className="product-form-error">{fieldErrors.prixVente}</p>}
            </div>
            <div className="product-form-field">
              <label htmlFor="product-unit">Unité{requireAllProductFields ? "" : <span className="product-form-optional">optionnel</span>}</label>
              <select
                id="product-unit"
                data-product-field="unite"
                name="unite"
                autoComplete="off"
                value={value.unite || "piece"}
                onChange={(event) => updateField("unite", event.target.value)}
                aria-invalid={Boolean(fieldErrors.unite)}
                disabled={isSubmitting}
              >
                {UNIT_OPTIONS.map(([unit, label]) => <option value={unit} key={unit}>{label}</option>)}
              </select>
              {fieldErrors.unite && <p className="product-form-error">{fieldErrors.unite}</p>}
            </div>
          </div>

          <section className="product-form-group">
            <div className="product-form-label-row">
              <h2 className="product-form-section-title">Catégories</h2>
            </div>
            {categories.length > 8 && (
              <label className="product-form-search">
                <span>Rechercher une catégorie</span>
                <input
                  type="search"
                  autoComplete="off"
                  placeholder="Nom de catégorie"
                  value={categorySearch}
                  onChange={(event) => setCategorySearch(event.target.value)}
                />
              </label>
            )}
            <div
              className="product-form-chip-list"
              data-product-field="categoryIds"
              role="group"
              aria-label="Catégories"
              tabIndex="-1"
            >
              {filteredCategories.map((category) => {
                const selected = selectedCategoryIds.includes(category._id);
                return (
                  <button
                    type="button"
                    className={`product-form-chip${selected ? " is-selected" : ""}`}
                    key={category._id}
                    aria-pressed={selected}
                    onClick={() => toggleCategory(category._id)}
                    disabled={isSubmitting}
                  >
                    {selected && <span aria-hidden="true">✓</span>}
                    {category.nom}
                  </button>
                );
              })}
            </div>
            {fieldErrors.categoryIds && <p className="product-form-error" role="alert">{fieldErrors.categoryIds}</p>}
          </section>

          {selectedCategoryIds.length > 0 && (
            <section className="product-form-group">
              <h2 className="product-form-section-title">
                Sous-catégories <span className="product-form-optional">{requireAllProductFields ? "" : "optionnel"}</span>
              </h2>
              {filteredSubCategories.length > 8 && (
                <label className="product-form-search">
                  <span>Rechercher une sous-catégorie</span>
                  <input
                    type="search"
                    autoComplete="off"
                    placeholder="Nom de sous-catégorie"
                    value={subCategorySearch}
                    onChange={(event) => setSubCategorySearch(event.target.value)}
                  />
                </label>
              )}
              <div
                className="product-form-chip-list"
                data-product-field="subCategoryIds"
                role="group"
                aria-label="Sous-catégories"
                tabIndex="-1"
              >
                {filteredSubCategories.map((subCategory) => {
                  const selected = (value.subCategoryIds || []).includes(subCategory._id);
                  return (
                    <button
                      type="button"
                      className={`product-form-chip${selected ? " is-selected" : ""}`}
                      key={subCategory._id}
                      aria-pressed={selected}
                      onClick={() => toggleSubCategory(subCategory._id)}
                      disabled={isSubmitting}
                    >
                      {selected && <span aria-hidden="true">✓</span>}
                      {subCategory.nom}
                    </button>
                  );
                })}
                {filteredSubCategories.length === 0 && (
                  <p className="product-form-muted">Aucune sous-catégorie liée à ces catégories.</p>
                )}
              </div>
              {fieldErrors.subCategoryIds && <p className="product-form-error" role="alert">{fieldErrors.subCategoryIds}</p>}
            </section>
          )}

          <section className="product-form-group product-form-wholesale">
            <label className="product-form-switch-row">
              <input
                type="checkbox"
                role="switch"
                autoComplete="off"
                checked={Boolean(value.venteParGros)}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setValue((current) => ({
                    ...current,
                    venteParGros: checked,
                    prixVenteGros: checked ? current.prixVenteGros : "",
                    uniteGros: checked ? current.uniteGros : ""
                  }));
                }}
                disabled={isSubmitting}
              />
              <span className="product-form-switch" aria-hidden="true" />
              <span className="product-form-switch-copy">
                <strong>Vente en gros</strong>
                <small>Proposez un tarif et une unité adaptés aux commandes en gros.</small>
              </span>
            </label>
            <div className={`product-form-wholesale-fields${hasWholesaleDetails ? " is-open" : ""}`}>
              {hasWholesaleDetails && (
                <>
                  <div className="product-form-field">
                    <label htmlFor="product-wholesale-price">
                      Prix de vente en gros <span>(TND)</span>
                    </label>
                    <div className="product-form-input-suffix">
                      <input
                        id="product-wholesale-price"
                        data-product-field="prixVenteGros"
                        name="prixVenteGros"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="0,000"
                        value={String(value.prixVenteGros ?? "").replace(".", ",")}
                        onChange={(event) => {
                          if (/^\d*(?:[.,]\d{0,3})?$/.test(event.target.value)) {
                            updateField("prixVenteGros", normalizeDecimal(event.target.value));
                          }
                        }}
                        aria-invalid={Boolean(fieldErrors.prixVenteGros)}
                        disabled={isSubmitting}
                      />
                      <span aria-hidden="true">TND</span>
                    </div>
                    {fieldErrors.prixVenteGros && <p className="product-form-error">{fieldErrors.prixVenteGros}</p>}
                  </div>
                  <div className="product-form-field">
                    <label htmlFor="product-wholesale-unit">
                      Unité de vente en gros
                      {!requireAllProductFields && <span className="product-form-optional">optionnel</span>}
                    </label>
                    <input
                      id="product-wholesale-unit"
                      data-product-field="uniteGros"
                      name="uniteGros"
                      type="text"
                      autoComplete="off"
                      autoCapitalize="sentences"
                      placeholder="Exemple : carton"
                      value={value.uniteGros || ""}
                      onChange={(event) => updateField("uniteGros", event.target.value)}
                      aria-invalid={Boolean(fieldErrors.uniteGros)}
                      disabled={isSubmitting}
                    />
                    {fieldErrors.uniteGros && <p className="product-form-error">{fieldErrors.uniteGros}</p>}
                  </div>
                </>
              )}
            </div>
          </section>

          <section className="product-form-group product-form-more">
            <button
              type="button"
              className="product-form-more-toggle"
              aria-expanded={moreOptionsOpen}
              onClick={() => setMoreOptionsOpen((open) => !open)}
            >
              <span>Plus d’options</span>
              <span aria-hidden="true">{moreOptionsOpen ? "−" : "+"}</span>
            </button>
            {moreOptionsOpen && (
              <div className="product-form-more-fields">
                <div className="product-form-field">
                  <label htmlFor="product-description">
                    Description
                    {!requireAllProductFields && <span className="product-form-optional">optionnel</span>}
                  </label>
                  <textarea
                    id="product-description"
                    data-product-field="description"
                    name="description"
                    rows="4"
                    maxLength="500"
                    autoComplete="off"
                    autoCapitalize="sentences"
                    value={value.description || ""}
                    onChange={(event) => updateField("description", event.target.value)}
                    aria-invalid={Boolean(fieldErrors.description)}
                    disabled={isSubmitting}
                  />
                  <div className="product-form-character-count">{(value.description || "").length}/500</div>
                  {fieldErrors.description && <p className="product-form-error">{fieldErrors.description}</p>}
                </div>

                <div className="product-form-field">
                  <label htmlFor="product-cost-price">
                    Prix d’achat <span>(TND)</span>
                    {!requireAllProductFields && <span className="product-form-optional">optionnel</span>}
                  </label>
                  <div className="product-form-input-suffix">
                    <input
                      id="product-cost-price"
                      data-product-field="prixAchat"
                      name="prixAchat"
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="0,000"
                      value={String(value.prixAchat ?? "").replace(".", ",")}
                      onChange={(event) => {
                        if (/^\d*(?:[.,]\d{0,3})?$/.test(event.target.value)) {
                          updateField("prixAchat", normalizeDecimal(event.target.value));
                        }
                      }}
                      aria-invalid={Boolean(fieldErrors.prixAchat)}
                      disabled={isSubmitting}
                    />
                    <span aria-hidden="true">TND</span>
                  </div>
                  <p className="product-form-muted">Visible uniquement par l’administration.</p>
                  {fieldErrors.prixAchat && <p className="product-form-error">{fieldErrors.prixAchat}</p>}
                </div>

                <div className="product-form-field">
                  <label htmlFor="product-quantity">
                    Stock disponible
                    {!requireAllProductFields && <span className="product-form-optional">optionnel</span>}
                  </label>
                  <div className="product-form-quantity-control">
                    <button
                      type="button"
                      aria-label="Diminuer le stock"
                      onClick={() => updateField("quantite", String(Math.max(0, Number(value.quantite || 0) - 1)))}
                      disabled={isSubmitting}
                    >
                      −
                    </button>
                    <input
                      id="product-quantity"
                      data-product-field="quantite"
                      name="quantite"
                      type="number"
                      inputMode="numeric"
                      min="0"
                      step="1"
                      autoComplete="off"
                      value={value.quantite ?? "0"}
                      onChange={(event) => updateField("quantite", event.target.value)}
                      aria-invalid={Boolean(fieldErrors.quantite)}
                      disabled={isSubmitting}
                    />
                    <button
                      type="button"
                      aria-label="Augmenter le stock"
                      onClick={() => updateField("quantite", String(Number(value.quantite || 0) + 1))}
                      disabled={isSubmitting}
                    >
                      +
                    </button>
                  </div>
                  {fieldErrors.quantite && <p className="product-form-error">{fieldErrors.quantite}</p>}
                </div>
              </div>
            )}
          </section>

          {submissionError && <p className="product-form-error product-form-submission-error" role="alert">{submissionError}</p>}
        </form>
      </div>

      <footer className="product-form-footer">
        <button
          type="submit"
          className="product-form-primary-button"
          onClick={() => formRef.current?.querySelector("form")?.requestSubmit()}
          disabled={isSubmitting || processingImages.length > 0}
        >
          {isSubmitting ? "Enregistrement…" : "Enregistrer le produit"}
        </button>
      </footer>
    </section>
  );
}

export { getDraftKey };
export default ProductFormScreen;
