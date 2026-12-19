import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import useAuth, { getRoleHome } from "../context/AuthContext";

const ProtectedRoute = ({ children, loginPath = "/Login", requiredRoles }) => {
  const location = useLocation();
  const { session } = useAuth();

  if (session.status === "loading") {
    return (
      <main
        role="status"
        aria-live="polite"
        style={{ minHeight: "50vh", display: "grid", placeItems: "center" }}
      >
        Vérification de votre session...
      </main>
    );
  }

  if (session.status !== "authenticated") {
    return <Navigate to={loginPath} state={{ from: location }} replace />;
  }

  if (requiredRoles && !requiredRoles.includes(session.role)) {
    return <Navigate to={getRoleHome(session.role)} replace />;
  }

  return children;
};

export default ProtectedRoute;
