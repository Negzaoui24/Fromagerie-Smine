import React, { useEffect } from "react";
import Register from "./components/Register";
import Login from "./components/Login";
import ForgotPassword from "./components/ForgotPassword";
import ResetPassword from "./components/ResetPassword";
import EditProfile from "./components/EditProfile";
import Home from "./pages/Home";
import AdminDashboard from "./pages/AdminDashboard";
import GrosPage from "./pages/gros";
import LoginSelection from "./pages/LoginSelection";
import { Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import Navbar from "./pages/Navbar";
import ClientDashboard from "./pages/ClientDashboard";
import ProductDetails from "./pages/ProductDetails";
import { loadStripe } from "@stripe/stripe-js";
import { Elements } from "@stripe/react-stripe-js";
import CheckoutForm from "./pages/CheckoutForm";
import ProtectedRoute from "./components/ProtectedRoute";
import OfflineBanner from "./components/OfflineBanner";
import api from "./api";

const stripePromise = loadStripe(
  process.env.REACT_APP_STRIPE_PUBLISHABLE_KEY || "pk_test_placeholder"
);

function NotificationNavigationBridge() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return undefined;

    const handleServiceWorkerMessage = async (event) => {
      if (event.data?.type !== "navigate-to-notification") return;
      const target = new URL(event.data.url || "/", window.location.origin);
      if (target.origin !== window.location.origin) return;

      const notificationId =
        event.data.notificationId || target.searchParams.get("notificationId");
      if (notificationId) {
        try {
          await api.patch(`/notifications/${encodeURIComponent(notificationId)}/read`);
        } catch (error) {
          if ([403, 404].includes(error.response?.status)) {
            console.error("La notification push ne correspond pas à cet utilisateur.");
            return;
          }
          if (error.response?.status !== 401) {
            console.error("Impossible de marquer la notification push comme lue:", error);
          }
        }
      }

      navigate(`${target.pathname}${target.search}${target.hash}`, {
        replace: true,
        state: location.state
      });
    };

    navigator.serviceWorker.addEventListener("message", handleServiceWorkerMessage);
    return () => navigator.serviceWorker.removeEventListener("message", handleServiceWorkerMessage);
  }, [location.state, navigate]);

  return null;
}

const App = () => {
  return (
    <>
      <NotificationNavigationBridge />
      <OfflineBanner />
      <Routes>
        <Route path="/" element={<Navigate to="/client/home" replace />} />
      <Route path="/login-selection" element={<LoginSelection />} />
      <Route path="/register" element={<Register />} />
      <Route path="/Login" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/profile" element={
        <ProtectedRoute requiredRoles={["user", "gros", "commercial", "admin", "super_admin"]} loginPath="/Login">
          <>
            <Navbar space="client" />
            <EditProfile />
          </>
        </ProtectedRoute>
      } />
      <Route path="/login" element={<Navigate to="/Login" replace />} />
      {/* Redirection des pages de login spécifiques vers la page unifiée */}
      <Route path="/gros/login" element={<Navigate to="/Login?target=gros" replace />} />
      <Route path="/commercial/login" element={<Navigate to="/Login?target=commercial" replace />} />
      <Route path="/client" element={<Navigate to="/client/home" replace />} />
      <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />

      <Route path="/home" element={<Navigate to="/client/home" replace />} />
      <Route path="/products" element={<Navigate to="/admin/products" replace />} />
      <Route path="/categories" element={<Navigate to="/admin/categories" replace />} />
      <Route path="/dashboard" element={<Navigate to="/admin/dashboard" replace />} />
      <Route path="/client-dashboard" element={<Navigate to="/client/home" replace />} />
      <Route path="/checkout" element={<Navigate to="/client/checkout" replace />} />

      <Route path="/client/home" element={
        <>
          <Navbar space="client" />
          <Home />
        </>
      } />

      <Route path="/client/produit/:productId" element={
        <>
          <Navbar space="client" />
          <ProductDetails />
        </>
      } />

      <Route path="/commercial" element={
        <ProtectedRoute requiredRoles={["commercial", "admin", "super_admin"]} loginPath="/Login?target=commercial">
          <>
            <Navbar space="admin" />
            <AdminDashboard />
          </>
        </ProtectedRoute>
      } />

      <Route path="/gros" element={
        <ProtectedRoute requiredRoles={["user", "gros"]} loginPath="/Login?target=gros">
          <>
            <Navbar space="gros" />
            <GrosPage />
          </>
        </ProtectedRoute>
      } />

      <Route path="/client/dashboard" element={
        <ProtectedRoute loginPath="/Login">
          <>
            <Navbar space="client" />
            <ClientDashboard />
          </>
        </ProtectedRoute>
      } />

      <Route path="/client/checkout" element={
        <ProtectedRoute loginPath="/Login">
          <>
            <Navbar space="client" />
            <Elements stripe={stripePromise}>
              <CheckoutForm />
            </Elements>
          </>
        </ProtectedRoute>
      } />

      <Route path="/admin/products" element={<Navigate to="/admin/dashboard" replace />} />

      <Route path="/admin/categories" element={<Navigate to="/admin/dashboard" replace />} />

      <Route path="/admin/dashboard" element={
        <ProtectedRoute requiredRoles={["admin", "super_admin", "superviseur"]} loginPath="/Login">
          <>
            <Navbar space="admin" />
            <AdminDashboard />
          </>
        </ProtectedRoute>
      } />

      <Route path="*" element={<Navigate to="/client/home" replace />} />
    </Routes>
    </>
  );
};

export default App;
