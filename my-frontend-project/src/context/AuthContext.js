import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const AuthContext = createContext(null);

const getTokenExpiration = (token) => {
  try {
    const encodedPayload = token.split(".")[1];
    if (!encodedPayload) return false;
    const normalizedPayload = encodedPayload.replace(/-/g, "+").replace(/_/g, "/");
    const paddedPayload = normalizedPayload.padEnd(
      normalizedPayload.length + ((4 - (normalizedPayload.length % 4)) % 4),
      "="
    );
    const binaryPayload = window.atob(paddedPayload);
    const decodedPayload = decodeURIComponent(
      Array.from(binaryPayload)
        .map((character) => `%${character.charCodeAt(0).toString(16).padStart(2, "0")}`)
        .join("")
    );
    const expiration = Number(JSON.parse(decodedPayload).exp);
    return Number.isFinite(expiration) ? expiration * 1000 : null;
  } catch (error) {
    return null;
  }
};

const isTokenUnexpired = (token) => {
  const expiration = getTokenExpiration(token);
  return expiration !== null && expiration > Date.now();
};

const clearStoredSession = () => {
  localStorage.removeItem("token");
  localStorage.removeItem("name");
  localStorage.removeItem("email");
  localStorage.removeItem("role");
};

const readStoredSession = () => {
  let token = localStorage.getItem("token");
  if (token && !isTokenUnexpired(token)) {
    clearStoredSession();
    token = null;
  }
  return {
    status: token ? "authenticated" : "unauthenticated",
    token,
    role: (localStorage.getItem("role") || "").toLowerCase().trim()
  };
};

export const getRoleHome = (role) => {
  const normalizedRole = String(role || "").toLowerCase().trim();
  if (["admin", "super_admin", "superviseur"].includes(normalizedRole)) return "/admin/dashboard";
  if (normalizedRole === "commercial") return "/commercial";
  if (["user", "gros"].includes(normalizedRole)) return "/gros";
  return "/client/home";
};

export const getRequestedPath = (from) => {
  if (typeof from === "string" && from.startsWith("/") && !from.startsWith("//")) {
    return from;
  }
  if (from && typeof from === "object" && typeof from.pathname === "string") {
    const pathname = from.pathname.startsWith("//") ? "/" : from.pathname;
    return `${pathname}${from.search || ""}${from.hash || ""}`;
  }
  return "";
};

export function AuthProvider({ children }) {
  const [session, setSession] = useState({ status: "loading", token: null, role: "" });

  useEffect(() => {
    let expirationTimer;
    const syncSession = () => {
      if (expirationTimer) window.clearTimeout(expirationTimer);
      const nextSession = readStoredSession();
      setSession(nextSession);
      if (nextSession.token) {
        const expiration = getTokenExpiration(nextSession.token);
        const delay = Math.max(0, expiration - Date.now());
        expirationTimer = window.setTimeout(
          syncSession,
          Math.min(delay, 2147483647)
        );
      }
    };
    const handleExpiredSession = () => {
      clearStoredSession();
      syncSession();
    };

    syncSession();
    window.addEventListener("storage", syncSession);
    window.addEventListener("auth:session-changed", syncSession);
    window.addEventListener("auth:session-expired", handleExpiredSession);
    return () => {
      window.removeEventListener("storage", syncSession);
      window.removeEventListener("auth:session-changed", syncSession);
      window.removeEventListener("auth:session-expired", handleExpiredSession);
      if (expirationTimer) window.clearTimeout(expirationTimer);
    };
  }, []);

  const signIn = useCallback((token, role) => {
    setSession({
      status: token ? "authenticated" : "unauthenticated",
      token: token || null,
      role: String(role || "").toLowerCase().trim()
    });
    window.dispatchEvent(new Event("auth:session-changed"));
  }, []);

  const signOut = useCallback(() => {
    clearStoredSession();
    setSession({ status: "unauthenticated", token: null, role: "" });
    window.dispatchEvent(new Event("auth:session-changed"));
  }, []);

  const value = useMemo(() => ({ session, signIn, signOut }), [session, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth doit être utilisé dans AuthProvider.");
  }
  return context;
}
