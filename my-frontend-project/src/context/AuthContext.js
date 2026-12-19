import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const AuthContext = createContext(null);

const readStoredSession = () => {
  const token = localStorage.getItem("token");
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
    const syncSession = () => setSession(readStoredSession());
    const handleExpiredSession = () => {
      localStorage.removeItem("token");
      localStorage.removeItem("name");
      localStorage.removeItem("email");
      localStorage.removeItem("role");
      syncSession();
    };

    syncSession();
    window.addEventListener("storage", syncSession);
    window.addEventListener("auth:session-expired", handleExpiredSession);
    return () => {
      window.removeEventListener("storage", syncSession);
      window.removeEventListener("auth:session-expired", handleExpiredSession);
    };
  }, []);

  const signIn = useCallback((token, role) => {
    setSession({
      status: token ? "authenticated" : "unauthenticated",
      token: token || null,
      role: String(role || "").toLowerCase().trim()
    });
  }, []);

  const signOut = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("name");
    localStorage.removeItem("email");
    localStorage.removeItem("role");
    setSession({ status: "unauthenticated", token: null, role: "" });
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
