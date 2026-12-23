import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { getPublic } from "../api";

const CatalogContext = createContext(null);
const CACHE_KEY = "fromagerie-smine:public-catalog:v1";
const CACHE_TTL = 5 * 60 * 1000;

export const DEFAULT_HERO_MEDIA = {
  kind: "video",
  src: "https://res.cloudinary.com/davdhrcwz/video/upload/v1783335288/SnapSave_App_4496105043840517_1080p_uyuv7x.mp4",
  name: "videoHero"
};

const readCatalogCache = () => {
  try {
    const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "null");
    if (
      cached &&
      Array.isArray(cached.categories) &&
      Array.isArray(cached.products) &&
      Number.isFinite(cached.updatedAt)
    ) {
      return cached;
    }
  } catch (error) {
    console.warn("Impossible de lire le cache temporaire du catalogue:", error);
  }
  return null;
};

const saveCatalogCache = (categories, products) => {
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({
      categories,
      products,
      updatedAt: Date.now()
    }));
  } catch (error) {
    console.warn("Impossible de mémoriser le catalogue pour cette session:", error);
  }
};

export const CatalogProvider = ({ children }) => {
  const [initialCache] = useState(readCatalogCache);
  const [categories, setCategories] = useState(initialCache?.categories || []);
  const [products, setProducts] = useState(initialCache?.products || []);
  const [heroMedia, setHeroMedia] = useState(null);
  const [heroMediaLoaded, setHeroMediaLoaded] = useState(false);
  const [loading, setLoading] = useState(!initialCache);
  const [error, setError] = useState("");
  const hasCatalogData = useRef(Boolean(initialCache));
  const controllerRef = useRef(null);
  const heroControllerRef = useRef(null);

  const refreshCatalog = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    if (!hasCatalogData.current) setLoading(true);
    setError("");

    try {
      const [categoriesResponse, productsResponse] = await Promise.all([
        getPublic("/categories", { signal: controller.signal }),
        getPublic("/produits", { signal: controller.signal })
      ]);
      if (controller.signal.aborted) return null;

      const nextCategories = categoriesResponse.data?.categories;
      const nextProducts = productsResponse.data?.produits;
      if (!Array.isArray(nextCategories) || !Array.isArray(nextProducts)) {
        throw new Error("Le serveur a renvoyé un catalogue invalide.");
      }

      setCategories(nextCategories);
      setProducts(nextProducts);
      saveCatalogCache(nextCategories, nextProducts);
      hasCatalogData.current = true;
      return nextProducts;
    } catch (requestError) {
      if (!controller.signal.aborted) {
        console.error("Impossible de charger le catalogue public:", requestError);
        setError("Impossible de charger le catalogue pour le moment.");
      }
      return null;
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setLoading(false);
      }
    }
  }, []);

  const refreshHeroMedia = useCallback(async () => {
    heroControllerRef.current?.abort();
    const controller = new AbortController();
    heroControllerRef.current = controller;
    try {
      const response = await getPublic("/settings/hero-media", { signal: controller.signal });
      if (!controller.signal.aborted) {
        setHeroMedia(response.data?.data || null);
        setHeroMediaLoaded(true);
      }
    } catch (requestError) {
      if (!controller.signal.aborted) {
        console.error("Impossible de charger le média d'accueil:", requestError);
        setHeroMedia(null);
        setHeroMediaLoaded(true);
      }
    } finally {
      if (heroControllerRef.current === controller) {
        heroControllerRef.current = null;
      }
    }
  }, []);

  useEffect(() => {
    const cache = readCatalogCache();
    const cacheAge = cache ? Date.now() - cache.updatedAt : null;
    let disposed = false;
    const scheduleRefresh = (delay) => {
      refreshTimer = window.setTimeout(async () => {
        await refreshCatalog();
        if (!disposed) scheduleRefresh(CACHE_TTL);
      }, delay);
    };
    let refreshTimer;

    refreshHeroMedia();
    if (!cache || cacheAge >= CACHE_TTL) {
      refreshCatalog().finally(() => {
        if (!disposed) scheduleRefresh(CACHE_TTL);
      });
    } else {
      scheduleRefresh(CACHE_TTL - cacheAge);
    }
    const invalidateCatalog = () => {
      try {
        sessionStorage.removeItem(CACHE_KEY);
      } catch (storageError) {
        console.warn("Impossible d'invalider le cache du catalogue:", storageError);
      }
      refreshCatalog();
    };

    const handleCatalogInvalidation = (event) => {
      invalidateCatalog();
      if (event.detail?.heroMedia) refreshHeroMedia();
    };
    window.addEventListener("catalog:invalidate", handleCatalogInvalidation);
    return () => {
      disposed = true;
      window.clearTimeout(refreshTimer);
      window.removeEventListener("catalog:invalidate", handleCatalogInvalidation);
      const controller = controllerRef.current;
      controllerRef.current = null;
      controller?.abort();
      const heroController = heroControllerRef.current;
      heroControllerRef.current = null;
      heroController?.abort();
    };
  }, [refreshCatalog, refreshHeroMedia]);

  return (
    <CatalogContext.Provider value={{
      categories,
      products,
      heroMedia,
      heroMediaLoaded,
      loading,
      error,
      refreshCatalog
    }}>
      {children}
    </CatalogContext.Provider>
  );
};

export const useCatalog = () => {
  const context = useContext(CatalogContext);
  if (!context) {
    throw new Error("useCatalog doit être utilisé dans CatalogProvider.");
  }
  return context;
};
