import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import api from "../api";

export const DEFAULT_SETTINGS = {
  showPriceHome: true,
  showPriceGros: true,
  requireAllProductFields: true,
  accountCreationMode: "approval"
};

const SettingsContext = createContext(null);

const normalizeSettings = (settings) =>
  Object.keys(DEFAULT_SETTINGS).reduce((normalized, key) => {
    normalized[key] = key === "accountCreationMode"
      ? ["simple", "approval"].includes(settings?.[key])
        ? settings[key]
        : DEFAULT_SETTINGS[key]
      : typeof settings?.[key] === "boolean"
        ? settings[key]
        : DEFAULT_SETTINGS[key];
    return normalized;
  }, {});

export const SettingsProvider = ({ children }) => {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let isMounted = true;
    api.get("/settings")
      .then((response) => {
        if (isMounted) {
          setSettings(normalizeSettings(response.data?.data));
          setError("");
        }
      })
      .catch((requestError) => {
        console.error("Impossible de charger les paramètres:", requestError);
        if (isMounted) {
          setSettings(DEFAULT_SETTINGS);
          setError(requestError.response?.data?.msg || "Impossible de charger les paramètres.");
        }
      })
      .finally(() => {
        if (isMounted) {
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const saveSettings = useCallback(async (nextSettings) => {
    const payload = normalizeSettings(nextSettings);
    const response = await api.put("/settings", payload);
    if (response.data?.status !== "ok" || !response.data?.data) {
      throw new Error(response.data?.msg || "Impossible d'enregistrer les paramètres.");
    }

    const savedSettings = normalizeSettings(response.data.data);
    setSettings(savedSettings);
    setError("");
    return savedSettings;
  }, []);

  return (
    <SettingsContext.Provider value={{ settings, loading, error, saveSettings }}>
      {children}
    </SettingsContext.Provider>
  );
};

const useSettings = () => {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error("useSettings doit être utilisé dans SettingsProvider.");
  }
  return context;
};

export default useSettings;
