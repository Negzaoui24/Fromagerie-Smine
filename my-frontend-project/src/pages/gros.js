import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import api, { getPublic } from "../api";
import useClientHeroMedia from "../hooks/useClientHeroMedia";
import ProductSearchBar from "../components/ProductSearchBar";
import CategoryBar from "../components/CategoryBar";
import ProductCard, { formatTnd } from "../components/ProductCard";
import normalizeProductSearchText from "../utils/normalizeProductSearchText";
import useSettings from "../context/SettingsContext";
import { useCatalog } from "../context/CatalogContext";
import { loadCartItems, saveCartItems } from "../utils/offline";
import { resolveMediaUrl } from "../config/media";
import { optimizeImage } from "../utils/cloudinary";
import { getProductCategories, getProductSubCategories } from "../utils/productCategories";
import useScrollDirection from "../hooks/useScrollDirection";
import WholesaleOrderForm from "../components/WholesaleOrderForm";
import "./gros.css";

function GrosPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { settings } = useSettings();
  const {
    categories,
    products,
    loading: catalogLoading,
    refreshCatalog: refreshSharedCatalog
  } = useCatalog();
  const userRole = localStorage.getItem("role") || "";
  const isGrosClient = userRole === "user";
  
  const [selectedCat, setSelectedCat] = useState("");
  const [selectedSubCat, setSelectedSubCat] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [visibleCount, setVisibleCount] = useState(24);
  const [error, setError] = useState("");
  const [cartItems, setCartItems] = useState(() => {
    try {
      return loadCartItems();
    } catch (error) {
      console.warn("Impossible de charger le panier sauvegardé:", error);
      return [];
    }
  });
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [orderConfirmation, setOrderConfirmation] = useState("");
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [cartMessage, setCartMessage] = useState("");
  const [cartMessageType, setCartMessageType] = useState("success");
  const [wholesaleCustomer, setWholesaleCustomer] = useState({
    nom: "",
    phone: "",
    email: "",
    localisation: ""
  });
  const [commercialOptions, setCommercialOptions] = useState([]);
  const [selectedCommercialId, setSelectedCommercialId] = useState("");
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState("");
  const [showOrders, setShowOrders] = useState(false);
  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [isLoggedIn, setIsLoggedIn] = useState(Boolean(localStorage.getItem("token")));
  const cartHistoryEntryAdded = React.useRef(false);
  const orderSubmissionLock = React.useRef(false);
  const { direction, scrollY, isInputFocused } = useScrollDirection();
  const [activeView, setActiveView] = useState("catalog");
  const { clientHeroMedia } = useClientHeroMedia();
  const viewSections = {
    catalog: "products",
    cart: "cart",
  };
  const viewLabels = [
    { key: "catalog", label: "Explorer la sélection" },
    { key: "cart", label: "Panier actif" },
  ];

  const handleViewToggle = (viewKey) => {
    setActiveView(viewKey);
    scrollToSection(viewSections[viewKey]);
  };

  const hasWholesaleInfo = useMemo(
    () =>
      ["nom", "phone", "email", "localisation"].every((field) =>
        Boolean(wholesaleCustomer[field]?.trim())
      ),
    [wholesaleCustomer]
  );

  const checkoutRequirements = useMemo(() => {
    const reasons = [];
    if (!cartItems.length) {
      reasons.push("Ajoutez au moins un produit au panier.");
    }
    if (!hasWholesaleInfo) {
      reasons.push("Complétez les informations du client en gros.");
    }
    if (!selectedCommercialId) {
      reasons.push("Choisissez un commercial référent.");
    }
    return reasons;
  }, [cartItems.length, hasWholesaleInfo, selectedCommercialId]);

  const canValidateOrder = checkoutRequirements.length === 0 && isLoggedIn;
  const isQuickBarVisible =
    (direction !== "down" || scrollY <= 10) &&
    !isInputFocused &&
    !cartDrawerOpen;

  const openCartDrawer = () => {
    if (!cartDrawerOpen) {
      navigate(`${location.pathname}${location.search}${location.hash}`, {
        state: {
          ...(location.state && typeof location.state === "object" ? location.state : {}),
          grosCartDrawer: true
        }
      });
      cartHistoryEntryAdded.current = true;
      setCartDrawerOpen(true);
    }
  };

  const closeCartDrawer = useCallback(() => {
    setCartDrawerOpen(false);
    if (cartHistoryEntryAdded.current) {
      cartHistoryEntryAdded.current = false;
      navigate(-1);
    }
  }, [navigate]);

  const scrollToSection = useCallback((sectionId) => {
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    window.location.hash = sectionId;
  }, []);

  useEffect(() => {
    const storedCustomer = localStorage.getItem("grosCustomerInfo");
    if (!storedCustomer) {
      return;
    }

    try {
      const parsed = JSON.parse(storedCustomer);
      setWholesaleCustomer((current) => ({
        ...current,
        ...parsed
      }));
    } catch (err) {
      console.error("Impossible de parser le client commercial en mémoire:", err);
    }
  }, []);

  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key === "token") {
        setIsLoggedIn(Boolean(localStorage.getItem("token")));
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const fetchCommercialOptions = useCallback(async () => {
    try {
      const { data } = await api.get("/users/commercials");
      setCommercialOptions(Array.isArray(data.commercials) ? data.commercials : []);
    } catch (err) {
      console.error("Erreur chargement commerciaux:", err);
      setCommercialOptions([]);
    }
  }, []);

  const fetchGrosOrders = useCallback(async () => {
    if (!isGrosClient && userRole !== "commercial" && userRole !== "admin" && userRole !== "super_admin") {
      setOrders([]);
      return;
    }

    const token = localStorage.getItem("token");
    if (!token || !isLoggedIn) {
      setOrders([]);
      return;
    }

    setOrdersLoading(true);
    setOrdersError("");

    try {
      const { data } = await api.get("/orders/client");
      setOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch (err) {
      setOrdersError(err.message || "Impossible de charger les commandes.");
    } finally {
      setOrdersLoading(false);
    }
  }, [isGrosClient, isLoggedIn, userRole]);


  const addToCart = async (product) => {
    try {
      await getPublic(`/produits/${product._id}`);
    } catch (requestError) {
      if (requestError.response?.status === 404) {
        setCartItems((current) => current.filter((item) => item.productId !== product._id));
        setCartMessageType("error");
        setCartMessage("Cet article n'est plus disponible et n'a pas été ajouté au panier.");
        refreshCatalog();
      } else {
        setCartMessageType("error");
        setCartMessage("Impossible de vérifier la disponibilité de cet article.");
      }
      return;
    }

    const price = Number(product.prixVenteGros || product.prixVente || 0);
    if (!price) {
      setCartMessageType("error");
      setCartMessage("Ce produit n'a pas de prix en gros défini.");
      return;
    }

    setCartItems((current) => {
      const existing = current.find((item) => item.productId === product._id);
      if (existing) {
        return current.map((item) =>
          item.productId === product._id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [
        ...current,
        {
          productId: product._id,
          name: product.name,
          quantity: 1,
          price,
          unit: product.uniteGros || product.unite
        }
      ];
    });

    setCartMessageType("success");
    setCartMessage(`${product.name} ajouté au panier.`);
  };

  const updateCartQuantity = async (productId, delta) => {
    if (delta > 0) {
      try {
        await getPublic(`/produits/${productId}`);
      } catch (requestError) {
        if (requestError.response?.status === 404) {
          setCartItems((current) => current.filter((item) => item.productId !== productId));
          setCartMessageType("error");
          setCartMessage("Cet article n'est plus disponible et a été retiré du panier.");
          refreshCatalog();
        } else {
          setCartMessageType("error");
          setCartMessage("Impossible de vérifier la disponibilité de cet article.");
        }
        return;
      }
    }

    setCartItems((current) =>
      current
        .map((item) => {
          if (item.productId !== productId) {
            return item;
          }

          const nextQuantity = item.quantity + delta;
          if (nextQuantity <= 0) {
            return null;
          }

          return { ...item, quantity: nextQuantity };
        })
        .filter(Boolean)
    );
  };

  const setCartQuantity = (productId, rawValue) => {
    const quantity = Number(rawValue);
    if (!rawValue || Number.isNaN(quantity) || quantity < 1) {
      return;
    }

    setCartItems((current) =>
      current.map((item) =>
        item.productId === productId ? { ...item, quantity: Math.floor(quantity) } : item
      )
    );
  };

  const removeCartItem = (productId) => {
    setCartItems((current) => current.filter((item) => item.productId !== productId));
  };

  const handleWholesaleCustomerChange = (field, value) => {
    setWholesaleCustomer((current) => {
      const next = { ...current, [field]: value };
      try {
        localStorage.setItem("grosCustomerInfo", JSON.stringify(next));
      } catch (err) {
        console.warn("Impossible de mémoriser le client commercial:", err);
      }
      return next;
    });
  };

  const handleCheckout = async () => {
    if (orderSubmissionLock.current) return;
    if (!isLoggedIn) {
      setCartMessageType("error");
      setCartMessage("Connectez-vous pour valider la commande.");
      navigate("/gros/login");
      return;
    }

    if (checkoutRequirements.length) {
      setCartMessageType("error");
      setCartMessage(checkoutRequirements[0]);
      return;
    }

    orderSubmissionLock.current = true;
    setIsSubmittingOrder(true);
    setOrderConfirmation("");
    setCartMessageType("success");
    setCartMessage("Envoi de votre commande...");  

    try {
      const currentCatalog = await refreshCatalog();
      if (!currentCatalog) {
        setCartMessageType("error");
        setCartMessage("Impossible de vérifier la disponibilité des articles. Réessayez.");
        return;
      }

      const availableProductIds = new Set(currentCatalog.map((product) => product._id));
      const unavailableItems = cartItems.filter((item) => !availableProductIds.has(item.productId));
      if (unavailableItems.length > 0) {
        setCartMessageType("error");
        setCartMessage("Un ou plusieurs articles ne sont plus disponibles. Votre panier a été conservé.");
        return;
      }

      await api.post("/orders/client", {
        customerName: wholesaleCustomer.nom.trim(),
        customerEmail: wholesaleCustomer.email.trim(),
        customerPhone: wholesaleCustomer.phone.trim(),
        customerLocation: wholesaleCustomer.localisation.trim(),
        commercialId: selectedCommercialId,
        items: cartItems.map((item) => ({
          productId: item.productId,
          name: item.name,
          quantity: item.quantity,
          price: item.price,
          unit: item.unit
        }))
      });

      setCartMessageType("success");
      setCartMessage("Votre demande a été enregistrée.");
      setCartItems([]);
      setOrderConfirmation("Votre demande a été enregistrée.");
      closeCartDrawer();
      fetchGrosOrders();
    } catch (err) {
      setCartMessageType("error");
      setCartMessage(err.response?.data?.msg || err.message || "Une erreur est survenue pendant la validation.");
    } finally {
      orderSubmissionLock.current = false;
      setIsSubmittingOrder(false);
    }
  };

  const cartSummary = useMemo(() => {
    const quantity = cartItems.reduce((sum, item) => sum + item.quantity, 0);
    const total = cartItems.reduce((sum, item) => sum + item.quantity * item.price, 0);
    return { quantity, total };
  }, [cartItems]);

  useEffect(() => {
    saveCartItems(cartItems);
  }, [cartItems]);

  useEffect(() => {
    if (!cartDrawerOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        closeCartDrawer();
      }
    };
    const handlePopState = () => {
      cartHistoryEntryAdded.current = false;
      setCartDrawerOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("popstate", handlePopState);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("popstate", handlePopState);
      document.body.style.overflow = previousOverflow;
    };
  }, [cartDrawerOpen, closeCartDrawer]);

  const orderStatusLabels = useMemo(
    () => ({
      pending: "En attente",
      confirmed: "Confirmée",
      accepted: "Acceptée",
      rejected: "Rejetée",
      shipped: "Expédiée",
      delivered: "Livrée",
      cancelled: "Annulée"
    }),
    []
  );

  const selectedCommercial = useMemo(
    () => commercialOptions.find((option) => option._id === selectedCommercialId),
    [commercialOptions, selectedCommercialId]
  );

  const refreshCatalog = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const currentProducts = await refreshSharedCatalog();
      if (!currentProducts) {
        setError("Impossible de charger le catalogue commercial pour le moment.");
      }
      return currentProducts;
    } catch (err) {
      console.error("Erreur chargement catalogue commercial:", err);
      setError("Impossible de charger le catalogue commercial pour le moment.");
      return null;
    } finally {
      setLoading(false);
    }
  }, [refreshSharedCatalog]);

  useEffect(() => {
    if (catalogLoading) return;
    const availableProductIds = new Set(products.map((product) => product._id));
    const hasUnavailableItems = cartItems.some((item) => !availableProductIds.has(item.productId));
    if (hasUnavailableItems) {
      setCartMessageType("error");
      setCartMessage("Un ou plusieurs articles ne sont plus disponibles. Votre panier a été conservé.");
    }
  }, [catalogLoading, products, cartItems]);

  useEffect(() => {
    fetchCommercialOptions();
  }, [fetchCommercialOptions]);

  const handleToggleOrders = () => {
    setShowOrders((current) => {
      const next = !current;
      if (next) {
        fetchGrosOrders();
      }
      return next;
    });
  };

  useEffect(() => {
    if (commercialOptions.length && !selectedCommercialId) {
      setSelectedCommercialId(commercialOptions[0]._id);
    }
  }, [commercialOptions, selectedCommercialId]);

  useEffect(() => {
    if (location.pathname !== "/gros") {
      return;
    }

    const sectionKey = location.hash?.replace("#", "");
    if (!sectionKey) {
      return;
    }

    scrollToSection(sectionKey);
    const hashToViewMap = {
      products: "catalog",
      cart: "cart"
    };
    if (hashToViewMap[sectionKey]) {
      setActiveView(hashToViewMap[sectionKey]);
    }
  }, [location.pathname, location.hash, scrollToSection]);

  const wholesaleProducts = useMemo(
    () => products.filter((product) => product.venteParGros),
    [products]
  );

  const subcategoriesForSelectedCategory = useMemo(() => {
    if (!selectedCat) return [];
    const map = new Map();
    wholesaleProducts
      .filter((product) =>
        getProductCategories(product).some((category) => category._id === selectedCat)
      )
      .forEach((product) => {
        getProductSubCategories(product).forEach((subCat) => {
          if (subCat?._id) map.set(subCat._id, subCat);
        });
      });
    return Array.from(map.values()).sort((a, b) => a.nom.localeCompare(b.nom));
  }, [selectedCat, wholesaleProducts]);

  const normalizedSearch = normalizeProductSearchText(productSearch.trim());
  const filteredProducts = useMemo(() => {
    let result = selectedCat
      ? wholesaleProducts.filter((product) =>
          getProductCategories(product).some((category) => category._id === selectedCat)
        )
      : wholesaleProducts;
    if (selectedSubCat) {
      result = result.filter((product) =>
        getProductSubCategories(product).some((subCategory) => subCategory._id === selectedSubCat)
      );
    }
    if (normalizedSearch) {
      result = result.filter((product) =>
        [
          product.name,
          ...getProductCategories(product).map((category) => category.nom),
          ...getProductSubCategories(product).map((subCategory) => subCategory.nom)
        ].some((value) => normalizeProductSearchText(value).includes(normalizedSearch))
      );
    }
    return result;
  }, [normalizedSearch, selectedCat, selectedSubCat, wholesaleProducts]);

  useEffect(() => {
    setVisibleCount(24);
  }, [normalizedSearch, selectedCat, selectedSubCat]);
  const visibleProducts = filteredProducts.slice(0, visibleCount);

  const wholesaleCategories = useMemo(
    () =>
      categories.filter((category) =>
        wholesaleProducts.some((product) =>
          getProductCategories(product).some((productCategory) => productCategory._id === category._id)
        )
      ),
    [categories, wholesaleProducts]
  );

  const selectedCategory = wholesaleCategories.find((category) => category._id === selectedCat);
  const selectedSubCategory = subcategoriesForSelectedCategory.find(
    (subCat) => subCat._id === selectedSubCat
  );

  return (
    <main className="commercial-page">
      {orderConfirmation && (
        <p className="commercial-order-confirmation" role="status">
          {orderConfirmation}
        </p>
      )}
      <div className={`commercial-quick-bar ${isQuickBarVisible ? "is-visible" : ""}`}>
        <button
          type="button"
          className="commercial-quick-bar-btn"
          onClick={() => scrollToSection("cart")}
          aria-label={`Ouvrir la section panier, ${cartSummary.quantity} articles`}
        >
          Panier
          {cartSummary.quantity > 0 && (
            <span
              className="commercial-quick-bar-badge"
              aria-live="polite"
              aria-label={`${cartSummary.quantity} articles sélectionnés`}
            >
              {cartSummary.quantity}
            </span>
          )}
        </button>
        <button
          type="button"
          className="commercial-quick-bar-btn"
          onClick={() => scrollToSection("orders")}
        >
          Mes demandes
        </button>
      </div>

      {cartSummary.quantity > 0 && (
        <button
          type="button"
          className={`commercial-floating-cart${isQuickBarVisible ? " is-above-quick-bar" : ""}`}
          onClick={openCartDrawer}
          aria-label="Voir le panier"
          title="Voir le panier"
        >
          <ShoppingCartIcon />
          <span
            className="commercial-floating-cart-badge"
            aria-live="polite"
            aria-label={`${cartSummary.quantity} articles sélectionnés`}
          >
            {cartSummary.quantity}
          </span>
        </button>
      )}

      {cartDrawerOpen && (
        <div
          className="commercial-cart-drawer-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeCartDrawer();
            }
          }}
        >
          <aside
            className="commercial-cart-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="commercial-cart-drawer-title"
          >
            <header className="commercial-cart-drawer-header">
              <h2 id="commercial-cart-drawer-title">Votre panier</h2>
              <button
                type="button"
                className="commercial-cart-drawer-close"
                onClick={closeCartDrawer}
                aria-label="Fermer le panier"
              >
                ×
              </button>
            </header>

            <div className="commercial-cart-drawer-content">
              {cartItems.length === 0 ? (
                <p className="commercial-empty-state">Votre panier est vide.</p>
              ) : (
                <div className="commercial-cart-drawer-items">
                  {cartItems.map((item) => {
                    const cartProductImage = products.find((product) => product._id === item.productId)?.images?.[0];
                    return (
                    <article key={item.productId} className="commercial-cart-drawer-item">
                      {cartProductImage && (
                        <img
                          src={optimizeImage(resolveMediaUrl(cartProductImage), 120)}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          width="60"
                          height="60"
                          style={{ width: 60, height: 60, objectFit: "contain", flexShrink: 0 }}
                        />
                      )}
                      <div className="commercial-cart-drawer-item-info">
                        <strong>{item.name}</strong>
                        <span>
                          {formatTnd(item.price)} <sup>TND</sup> / {item.unit}
                        </span>
                      </div>
                      <div className="commercial-cart-drawer-item-actions">
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.productId, -1)}
                          aria-label={`Réduire ${item.name}`}
                        >
                          −
                        </button>
                        <span aria-label={`Quantité : ${item.quantity}`}>{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.productId, 1)}
                          aria-label={`Augmenter ${item.name}`}
                        >
                          +
                        </button>
                        <button
                          type="button"
                          className="commercial-cart-drawer-remove"
                          onClick={() => removeCartItem(item.productId)}
                          aria-label={`Supprimer ${item.name}`}
                        >
                          Supprimer
                        </button>
                      </div>
                    </article>
                    );
                  })}
                </div>
              )}
              <div className="commercial-cart-drawer-summary">
                <span>{cartSummary.quantity} article(s)</span>
                <strong>{formatTnd(cartSummary.total)} <sup>TND</sup></strong>
              </div>
              <WholesaleOrderForm
                customer={wholesaleCustomer}
                onCustomerChange={handleWholesaleCustomerChange}
                commercialOptions={commercialOptions}
                selectedCommercialId={selectedCommercialId}
                onCommercialChange={setSelectedCommercialId}
              />
              {checkoutRequirements.length > 0 && (
                <p className="commercial-cta-hint">{checkoutRequirements[0]}</p>
              )}
              {cartMessage && (
                <p className={`commercial-feedback commercial-feedback-${cartMessageType}`} role="status">
                  {cartMessage}
                </p>
              )}
              {!isLoggedIn && (
                <div className="commercial-alert commercial-alert-inline">
                  <p>Connectez-vous pour finaliser votre commande.</p>
                  <button
                    type="button"
                    className="commercial-btn commercial-btn-secondary"
                    onClick={() => navigate("/gros/login")}
                  >
                    Se connecter / Créer un compte
                  </button>
                </div>
              )}
              {selectedCommercial && (
                <p className="commercial-hint">
                  Commercial sélectionné : {selectedCommercial.username} ({selectedCommercial.email})
                </p>
              )}
            </div>
            <footer className="commercial-cart-drawer-footer">
              <button
                type="button"
                className="commercial-btn commercial-cart-drawer-checkout"
                onClick={handleCheckout}
                disabled={!canValidateOrder || isSubmittingOrder}
              >
                Valider la commande
              </button>
            </footer>
          </aside>
        </div>
      )}

      <section className="commercial-hero-video">
        {clientHeroMedia?.kind === "video" ? (
          <video autoPlay muted loop playsInline className="commercial-bg-video" aria-label="Video de presentation">
            <source src={clientHeroMedia.src} type="video/mp4" />
          </video>
        ) : clientHeroMedia?.kind === "image" ? (
          <img className="commercial-bg-video commercial-hero-image" src={clientHeroMedia.src} alt="Visuel de presentation" />
        ) : (
          <div className="commercial-bg-video commercial-bg-video-fallback" aria-hidden="true" />
        )}
        <div className="commercial-overlay" />

        <div className="commercial-welcome-text">
          <h2>Bienvenue a</h2>
          <h1>Fromagerie Smine - Vente en gros</h1>
          <p>
            Decouvrez notre selection exclusive de fromages artisanaux en gros,
            preparees avec soin pour offrir qualite, fraicheur et saveur authentique.
            
          </p>
          <button
            className="commercial-btn commercial-welcome-btn"
            type="button"
            onClick={() => scrollToSection("products")}
          >
            Explorer notre selection
          </button>
        </div>
      </section>

      

      <section className="commercial-view-toolbar">
        <div className="commercial-view-toggle">
          {viewLabels.map((view) => (
            <button
              key={view.key}
              type="button"
              className={`commercial-view-pill${activeView === view.key ? " is-active" : ""}`}
              onClick={() => handleViewToggle(view.key)}
            >
              {view.label}
            </button>
          ))}
        </div>
      </section>

      <section id="products" className="commercial-section commercial-products-section">
        <div className="commercial-section-head">
          <p className="commercial-section-kicker">Articles en gros</p>
          <h2>
            {selectedCategory
              ? `Produits - ${selectedCategory.nom}${selectedSubCategory ? ` / ${selectedSubCategory.nom}` : ""}`
              : "Tous les articles en gros"}
          </h2>
          
        </div>
        <CategoryBar
          categories={wholesaleCategories}
          selectedCategoryId={selectedCat}
          onCategorySelect={(categoryId) => {
            setSelectedCat(categoryId);
            setSelectedSubCat("");
            if (categoryId) {
              scrollToSection("products");
            }
          }}
          subcategories={selectedCat ? subcategoriesForSelectedCategory : []}
          selectedSubcategoryId={selectedSubCat}
          onSubcategorySelect={setSelectedSubCat}
        />

        <ProductSearchBar value={productSearch} onChange={setProductSearch} />

        {error && <div className="commercial-alert">{error}</div>}

        {loading || catalogLoading ? (
          <div className="commercial-empty-state">Chargement du catalogue...</div>
        ) : filteredProducts.length === 0 ? (
          <div className="commercial-empty-state">
            {productSearch.trim()
              ? "Aucun produit trouvé."
              : "Aucun produit en gros disponible pour ce filtre. Essayez une autre catégorie."}
          </div>
        ) : (
          <div className="commercial-product-grid product-grid">
            {visibleProducts.map((product, index) => (
              <ProductCard
                key={product._id}
                product={product}
                showPrice={settings.showPriceGros}
                wholesale
                loading={index === 0 ? "eager" : "lazy"}
                quantity={cartItems.find((item) => item.productId === product._id)?.quantity || 0}
                onAdd={() => addToCart(product)}
                onIncrease={() => updateCartQuantity(product._id, 1)}
                onDecrease={() => updateCartQuantity(product._id, -1)}
                onSetQuantity={(value) => setCartQuantity(product._id, value)}
              />
            ))}
          </div>
        )}
        {!loading && !catalogLoading && visibleCount < filteredProducts.length && (
          <button
            type="button"
            className="catalog-load-more"
            onClick={() => setVisibleCount((count) => count + 24)}
          >
            Voir plus ({filteredProducts.length - visibleCount} restants)
          </button>
        )}
      </section>

      <section id="cart" className="commercial-section commercial-cart-section">
        <div className="commercial-section-head">
          <p className="commercial-section-kicker">Panier en gros</p>
          <h2>Composez, ajustez et validez votre sélection</h2>
          <p>
            Ajoutez les articles à votre panier, puis connectez-vous pour confirmer la commande avec votre
            commercial référent.
          </p>
        </div>

        <div className="commercial-cart-grid">
          <div className="commercial-cart-items">
            {cartItems.length === 0 ? (
              <div className="commercial-empty-state">
                Aucun article pour le moment. Choisissez une référence et cliquez sur "Ajouter au panier".
              </div>
            ) : (
              cartItems.map((item) => {
                const itemTotal = item.quantity * item.price;
                const cartProductImage = products.find((product) => product._id === item.productId)?.images?.[0];
                return (
                  <article key={item.productId} className="commercial-cart-item">
                    {cartProductImage && (
                      <img
                        src={optimizeImage(resolveMediaUrl(cartProductImage), 120)}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        width="60"
                        height="60"
                        style={{ width: 60, height: 60, objectFit: "contain", flexShrink: 0 }}
                      />
                    )}
                    <div className="commercial-cart-item-content">
                      <strong>{item.name}</strong>
                      <p>
                        {item.quantity} × {formatTnd(item.price)} <sup>TND</sup> / {item.unit}
                      </p>
                      <p className="commercial-cart-item-total">
                        Sous-total : {formatTnd(itemTotal)} <sup>TND</sup>
                      </p>
                    </div>
                    <div className="commercial-cart-item-actions">
                              <button type="button" onClick={() => updateCartQuantity(item.productId, -1)} aria-label={`Réduire ${item.name}`}>
                        -
                      </button>
                      <div className="commercial-quantity-control">
                        <input
                          type="number"
                          min="1"
                          step="1"
                          className="commercial-quantity-input"
                          value={item.quantity}
                          onChange={(event) => setCartQuantity(item.productId, event.target.value)}
                          aria-label={`Quantité pour ${item.name}`}
                        />
                      </div>
                      <button type="button" onClick={() => updateCartQuantity(item.productId, 1)} aria-label={`Augmenter ${item.name}`}>
                        +
                      </button>
                      <button type="button" className="commercial-cart-remove" onClick={() => removeCartItem(item.productId)}>
                        Supprimer
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>

          <aside className="commercial-cart-sidebar">
            <div className="commercial-cart-summary">
              <p>{cartSummary.quantity} article(s) dans le panier</p>
              <strong>{formatTnd(cartSummary.total)} <sup>TND</sup></strong>
            </div>

            <button
              type="button"
              className="commercial-btn commercial-btn-secondary"
              onClick={() => setCartItems([])}
              disabled={cartItems.length === 0}
            >
              Vider le panier
            </button>

            <WholesaleOrderForm
              customer={wholesaleCustomer}
              onCustomerChange={handleWholesaleCustomerChange}
              commercialOptions={commercialOptions}
              selectedCommercialId={selectedCommercialId}
              onCommercialChange={setSelectedCommercialId}
            />

            <div className="commercial-cart-actions-wrapper">
              <div className="commercial-cart-actions">
                <button
                  type="button"
                  className="commercial-btn"
                  onClick={handleCheckout}
                  disabled={!canValidateOrder}
                >
                  {canValidateOrder ? "Valider la commande" : "Informations manquantes"}
                </button>
                {checkoutRequirements.length > 0 && (
                  <p className="commercial-cta-hint">{checkoutRequirements[0]}</p>
                )}
              </div>
            </div>

            {cartMessage && (
              <p className={`commercial-feedback commercial-feedback-${cartMessageType}`}>{cartMessage}</p>
            )}

            {!isLoggedIn && (
              <div className="commercial-alert commercial-alert-inline">
                <p>
                  Connectez-vous ou créez un compte pour associer un commercial et finaliser votre commande.
                </p>
                <button
                  type="button"
                  className="commercial-btn commercial-btn-secondary"
                  onClick={() => navigate("/gros/login")}
                >
                  Se connecter / Créer un compte
                </button>
              </div>
            )}

            {selectedCommercial && (
              <p className="commercial-hint">
                Commercial sélectionné : {selectedCommercial.username} ({selectedCommercial.email})
              </p>
            )}
          </aside>
        </div>
      </section>
      <section id="orders" className="commercial-section commercial-orders-section">
        <div className="commercial-section-head">
          <p className="commercial-section-kicker">Demandes</p>
          <h2>Consultez vos commandes</h2>
          <p>
            Retrouvez ici l'historique de vos demandes validées et suivez leur statut une fois traitées.
          </p>
        </div>

        {ordersError && <div className="commercial-alert">{ordersError}</div>}
        {(isGrosClient || userRole === "commercial" || userRole === "admin" || userRole === "super_admin") ? (
          <>
            <div className="commercial-orders-toggle-wrapper">
              <button
                type="button"
                className="commercial-btn commercial-btn-secondary"
                onClick={handleToggleOrders}
              >
                {showOrders ? "Masquer mes commandes" : "Afficher mes commandes"}
              </button>
            </div>

            {showOrders && (
              ordersLoading ? (
                <div className="commercial-empty-state">Chargement des commandes...</div>
              ) : orders.length === 0 ? (
                <div className="commercial-empty-state">
                  Aucune commande enregistrée pour le moment. Validez une demande depuis le panier.
                </div>
              ) : (
                <div className="commercial-order-grid">
                  {orders.map((order) => {
                    const orderCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
                    const orderTotal = order.items.reduce((sum, item) => sum + item.quantity * item.price, 0);
                    const isExpanded = expandedOrderId === order._id;
                    return (
                      <article key={order._id} className="commercial-order-card">
                        <div className="commercial-order-meta">
                          <h3>{order.customerName || order.customerEmail || "Commande"}</h3>
                          <span className={`commercial-order-status commercial-order-status-${order.status || "pending"}`}>
                            {orderStatusLabels[order.status] || orderStatusLabels.pending}
                          </span>
                        </div>
                        <p className="commercial-order-detail">
                          {order.customerEmail} · {order.customerPhone}
                        </p>
                        <p className="commercial-order-detail">
                          {order.customerLocation ? `${order.customerLocation} · ` : ""}{orderCount} article(s) · {formatTnd(orderTotal)} <sup>TND</sup>
                        </p>
                        <p className="commercial-order-detail">
                          Commandée le {new Date(order.createdAt).toLocaleDateString("fr-FR", {
                            day: "2-digit",
                            month: "long",
                            year: "numeric"
                          })}
                        </p>

                        <button
                          type="button"
                          className="commercial-btn commercial-btn-secondary commercial-order-detail-btn"
                          onClick={() => setExpandedOrderId(isExpanded ? null : order._id)}
                        >
                          {isExpanded ? "Masquer le détail" : "Détail"}
                        </button>

                        {isExpanded && (
                          <ul className="commercial-order-items">
                            {order.items.map((item) => (
                              <li key={`${order._id}-${item.productId}`}>
                                {item.quantity}× {formatTnd(item.price)} <sup>TND</sup> / {item.unit}
                              </li>
                            ))}
                          </ul>
                        )}
                      </article>
                    );
                  })}
                </div>
              )
            )}
          </>
        ) : (
          <div className="commercial-alert commercial-alert-inline">
            <p>Connectez-vous pour consulter vos demandes en gros.</p>
            <button
              type="button"
              className="commercial-btn commercial-btn-secondary"
              onClick={() => navigate("/gros/login")}
            >
              Se connecter à l’espace gros
            </button>
          </div>
        )}
      </section>


    </main>
  );
}

function ShoppingCartIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M8 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm8 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm-9.7-3.2h10.9c.7 0 1.3-.4 1.5-1l2.2-6.3a.8.8 0 0 0-.8-1.1H6.2L5.6 3.8A1.6 1.6 0 0 0 4 2.6H2.8a.8.8 0 0 0 0 1.6H4l2.4 10.1a1.6 1.6 0 0 0 1.6 1.3Z"
      />
    </svg>
  );
}

export default GrosPage;