import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import api from "../api";
import useAuth from "../context/AuthContext";
import useScrollDirection from "../hooks/useScrollDirection";
import "./Home.css";

function SocialIcon({ type }) {
  if (type === "facebook") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="social-icon-svg">
        <path
          fill="currentColor"
          d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.6 1.6-1.6h1.7V4.8c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.2V11H8v3h2.4v8h3.1Z"
        />
      </svg>
    );
  }

  if (type === "instagram") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="social-icon-svg">
        <path
          fill="currentColor"
          d="M7.5 3h9A4.5 4.5 0 0 1 21 7.5v9a4.5 4.5 0 0 1-4.5 4.5h-9A4.5 4.5 0 0 1 3 16.5v-9A4.5 4.5 0 0 1 7.5 3Zm0 1.8A2.7 2.7 0 0 0 4.8 7.5v9a2.7 2.7 0 0 0 2.7 2.7h9a2.7 2.7 0 0 0 2.7-2.7v-9a2.7 2.7 0 0 0-2.7-2.7h-9Zm9.45 1.35a1.05 1.05 0 1 1 0 2.1 1.05 1.05 0 0 1 0-2.1ZM12 7.5A4.5 4.5 0 1 1 7.5 12 4.5 4.5 0 0 1 12 7.5Zm0 1.8A2.7 2.7 0 1 0 14.7 12 2.7 2.7 0 0 0 12 9.3Z"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="social-icon-svg">
      <path
        fill="currentColor"
        d="M19.05 4.94A9.94 9.94 0 0 0 3 12a9.88 9.88 0 0 0 1.35 4.99L3 21l4.14-1.3A9.94 9.94 0 1 0 19.05 4.94ZM12 20.1a8.1 8.1 0 0 1-4.13-1.13l-.3-.18-2.46.77.8-2.4-.2-.32A8.1 8.1 0 1 1 12 20.1Zm4.45-6.03c-.24-.12-1.4-.69-1.62-.77-.22-.08-.38-.12-.54.12s-.61.77-.74.93c-.14.16-.28.18-.52.06a6.54 6.54 0 0 1-1.92-1.19 7.27 7.27 0 0 1-1.34-1.67c-.14-.24 0-.37.1-.49.1-.1.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.3-.74-1.78-.2-.47-.4-.41-.54-.42h-.46c-.16 0-.42.06-.64.3s-.84.82-.84 2 .86 2.32.98 2.48c.12.16 1.68 2.56 4.07 3.58.57.25 1.02.4 1.37.5.58.19 1.1.16 1.52.1.46-.07 1.4-.57 1.6-1.12.2-.55.2-1.03.14-1.13-.06-.1-.22-.16-.46-.28Z"
      />
    </svg>
  );
}

function HeaderUserMenu({
  buttonRef,
  open,
  onToggle,
  buttonClassName = "",
  dropdownClassName = "",
  items,
  greeting,
  socialLinks = []
}) {
  return (
    <>
      <button
        ref={buttonRef}
        className={`navbar-menu-button ${buttonClassName}`.trim()}
        onClick={onToggle}
        type="button"
        aria-label={open ? "Fermer le menu utilisateur" : "Ouvrir le menu utilisateur"}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls="navbar-user-menu"
      >
        <span className="navbar-menu-icon-desktop" aria-hidden="true">{open ? "×" : "☰"}</span>
        <span className="navbar-menu-icon-mobile" aria-hidden="true">{open ? "×" : "⋮"}</span>
      </button>
      {open && (
        <div
          className={`navbar-dropdown ${dropdownClassName}`.trim()}
          id="navbar-user-menu"
          role="menu"
        >
          {greeting && <div className="navbar-menu-greeting" role="presentation">{greeting}</div>}
          {items.map((item) => (
            <button
              key={item.key}
              className={`nav-link${item.isDestructive ? " logout-link" : ""}`}
              onClick={item.onClick}
              type="button"
              role="menuitem"
            >
              {item.label}
            </button>
          ))}
          {socialLinks.length > 0 && (
            <div className="social-links-group navbar-dropdown-socials">
              {socialLinks.map((link) => (
                <a
                  key={link.label}
                  className="social-icon-button"
                  href={link.external}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={link.label}
                  title={link.label}
                >
                  <SocialIcon type={link.type} />
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}

function Navbar({ space }) {
  const navigate = useNavigate();
  const location = useLocation();
  const name = localStorage.getItem("name");
  const { session, signOut } = useAuth();
  const token = session.status === "authenticated" ? session.token : null;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef(null);
  const menuButtonRef = useRef(null);
  const [notifications, setNotifications] = useState([]);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const [notificationError, setNotificationError] = useState("");
  const notificationRequestRef = useRef(null);
  const notificationControllerRef = useRef(null);
  const whatsappUrl = "https://wa.me/21654344633";

  const currentSpace =
    space ||
    (location.pathname.startsWith("/admin")
      ? "admin"
      : location.pathname.startsWith("/gros")
        ? "gros"
        : "client");
  const isAdminSpace = currentSpace === "admin";
  const isGrosSpace = currentSpace === "gros";
  const isClientSpace = currentSpace === "client";
  const isAuthenticated = Boolean(token);
  const { direction, scrollY, isInputFocused } = useScrollDirection();
  const hideGrosNavbar =
    isGrosSpace &&
    direction === "down" &&
    scrollY > 10 &&
    !menuOpen &&
    !notificationOpen &&
    !isInputFocused;
  const isSuperviseur = localStorage.getItem("role") === "superviseur";

  const handleMenuClick = (callback) => {
    callback();
    setMenuOpen(false);
  };

  const handleLogout = () => {
    signOut();
    setMenuOpen(false);
    navigate("/client/home", {
      replace: true,
    });
  };

  const fetchNotifications = useCallback(async () => {
    if (!token || document.visibilityState !== "visible") {
      return null;
    }
    if (notificationRequestRef.current) return notificationRequestRef.current;

    const controller = new AbortController();
    notificationControllerRef.current = controller;
    setLoadingNotifications(true);
    setNotificationError("");
    const request = api.get("/notifications", { signal: controller.signal })
      .then((response) => {
        setNotifications(response.data.notifications || []);
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          console.error("Erreur chargement notifications:", error);
          setNotificationError("Impossible de charger les notifications. Vérifiez le serveur ou le token utilisateur.");
        }
      })
      .finally(() => {
        if (notificationRequestRef.current === request) {
          notificationRequestRef.current = null;
          notificationControllerRef.current = null;
          setLoadingNotifications(false);
        }
      });
    notificationRequestRef.current = request;
    return request;
  }, [token]);

  useEffect(() => {
    if (!token || !isAdminSpace || isSuperviseur) return undefined;
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fetchNotifications();
      } else {
        notificationControllerRef.current?.abort();
        notificationControllerRef.current = null;
        notificationRequestRef.current = null;
        setLoadingNotifications(false);
      }
    };
    handleVisibilityChange();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      notificationControllerRef.current?.abort();
      notificationControllerRef.current = null;
      notificationRequestRef.current = null;
    };
  }, [token, isAdminSpace, isSuperviseur, fetchNotifications]);

  useEffect(() => {
    if (!menuOpen) {
      return undefined;
    }

    const closeMenu = () => setMenuOpen(false);

    const handleClickOutside = (event) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(event.target)) {
        closeMenu();
      }
    };
    const handleMenuKeyDown = (event) => {
      if (event.key === "Escape") {
        closeMenu();
        menuButtonRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    document.addEventListener("keydown", handleMenuKeyDown);
    window.addEventListener("scroll", closeMenu, true);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleMenuKeyDown);
      window.removeEventListener("scroll", closeMenu, true);
    };
  }, [menuOpen]);

  const handleNotificationClick = async (notification) => {
    const markedRead = await markNotificationRead(notification._id);
    if (!markedRead) return;
    setNotificationOpen(false);

    const orderId = notification.data?.orderId;
    const isCommercialNotification = session.role === "commercial";
    if (isCommercialNotification) {
      const params = new URLSearchParams({ panel: "orders", notificationId: notification._id });
      if (orderId) params.set("orderId", orderId);
      navigate(`/commercial?${params.toString()}`, { replace: true });
      return;
    }

    const targetUrl = notification.data?.url;
    if (typeof targetUrl === "string" && targetUrl.startsWith("/") && !targetUrl.startsWith("//")) {
      const target = new URL(targetUrl, window.location.origin);
      target.searchParams.set("notificationId", notification._id);
      navigate(`${target.pathname}${target.search}${target.hash}`, { replace: true });
      return;
    }

    if (orderId) {
      navigate(`/admin/dashboard?panel=orders&orderId=${orderId}&notificationId=${notification._id}`, { replace: true });
    } else {
      navigate(`/admin/dashboard?panel=orders&notificationId=${notification._id}`, { replace: true });
    }
  };

  const brandTarget = isAdminSpace
    ? "/admin/dashboard"
    : isGrosSpace
      ? "/gros"
      : "/client/home";
  const brandLabel = isAdminSpace
    ? isSuperviseur ? "Espace Superviseur" : "Espace Admin"
    : isGrosSpace ? "Vente en gros" : "Fromagerie Smine";
  const showGrosLinkInClientMenu = isClientSpace && location.pathname !== "/client/home";
  const showClientDashboardLink = isClientSpace && location.pathname !== "/client/home";
  const guestMenuItems = [
    {
      key: "login",
      label: "Se connecter",
      onClick: () => handleMenuClick(goToLogin)
    },
    {
      key: "contact",
      label: "Contactez-nous",
      onClick: () =>
        handleMenuClick(() =>
          scrollToSection({ sectionId: "contact", sectionPath: "/client/home" })
        )
    }
  ];
  const links = isAdminSpace
    ? []
    : isGrosSpace
      ? [
          { label: "Catalogue", sectionId: "products", sectionPath: "/gros" },
          { label: "Panier", sectionId: "cart", sectionPath: "/gros" }
        ]
      : [
          { label: "Contactez-nous", sectionId: "contact", sectionPath: "/client/home" },
          ...(showClientDashboardLink ? [{ label: "Espace Client", to: "/client/dashboard" }] : []),
          ...(showGrosLinkInClientMenu ? [{ label: "Vente en gros", to: "/gros" }] : [])
        ];
  const socialLinks =
    isClientSpace || isGrosSpace
      ? [
          {
            label: "Facebook",
            type: "facebook",
            external: "https://www.facebook.com/fromagerie.smine.nabeul?locale=fr_FR"
          },
          {
            label: "Instagram",
            type: "instagram",
            external: "https://www.instagram.com/fromagerie.smine/"
          },
          {
            label: "WhatsApp",
            type: "whatsapp",
            external: whatsappUrl
          }
        ]
      : [];
  const sectionPaths = {
    client: "/client/home",
    gros: "/gros"
  };

  const scrollToSection = (link) => {
    const targetPath = link.sectionPath || sectionPaths[link.sectionSpace] || sectionPaths[currentSpace] || "/client/home";
    navigate(`${targetPath}#${link.sectionId}`);
  };

  const goToLogin = () => {
    navigate("/login");
  };

  const goToGrosCart = () => {
    navigate("/gros#cart");
  };

  const goToGrosOrders = () => {
    navigate("/gros#orders");
  };

  const menuItems = !isAuthenticated
    ? guestMenuItems
    : isGrosSpace
      ? [
          { key: "orders", label: "Mes demandes", onClick: () => handleMenuClick(goToGrosOrders) },
          {
            key: "profile",
            label: "Modifier mes données",
            onClick: () => handleMenuClick(() => navigate("/profile"))
          },
          {
            key: "logout",
            label: "Se déconnecter",
            isDestructive: true,
            onClick: () => handleMenuClick(handleLogout)
          }
        ]
      : [
          ...links.map((link) => ({
            key: link.to || link.sectionId || link.label,
            label: link.label,
            onClick: () => {
              if (link.sectionId) {
                handleMenuClick(() => scrollToSection(link));
                return;
              }
              handleMenuClick(() => navigate(link.to));
            }
          })),
          ...(!isSuperviseur
            ? [{
                key: "profile",
                label: "Modifier mes données",
                onClick: () => handleMenuClick(() => navigate("/profile"))
              }]
            : []),
          {
            key: "logout",
            label: "Se déconnecter",
            isDestructive: true,
            onClick: () => handleMenuClick(handleLogout)
          }
        ];

  const menuGreeting =
    isClientSpace && isAuthenticated ? `Bonjour, ${name || "vous"}` : "";

  const markNotificationRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((items) =>
        items.map((item) => (item._id === id ? { ...item, read: true } : item))
      );
      return true;
    } catch (error) {
      console.error("Erreur marquage notification lue:", error);
      return false;
    }
  };

  const markAllNotificationsRead = async () => {
    try {
      await api.patch("/notifications/read-all");
      setNotifications((items) => items.map((item) => ({ ...item, read: true })));
    } catch (error) {
      console.error("Erreur marquage toutes notifications lues:", error);
    }
  };

  const handleToggleNotifications = () => {
    setNotificationOpen((prev) => {
      const next = !prev;
      if (next && document.visibilityState === "visible") {
        fetchNotifications();
      }
      return next;
    });
  };

  if (isGrosSpace) {
    return (
      <header className={`site-navbar gros-navbar${hideGrosNavbar ? " gros-navbar-hidden" : ""}`}>
        <button className="navbar-brand" type="button" onClick={() => navigate("/gros")}>
          <img
            src="/logo192.png"
            alt="Fromagerie Smine"
            className="navbar-brand-logo"
          />
          <span>{brandLabel}</span>
        </button>
        <div className="gros-navbar-actions" ref={menuContainerRef}>
          <button
            type="button"
            className="social-icon-button"
            aria-label="Panier"
            title="Panier"
            onClick={goToGrosCart}
          >
            <CartIcon />
          </button>

          <div className="social-links-group">
            {socialLinks.map((link) => (
              <a
                key={link.label}
                className="social-icon-button"
                aria-label={link.label}
                title={link.label}
                href={link.external}
                target="_blank"
                rel="noopener noreferrer"
              >
                <SocialIcon type={link.type} />
              </a>
            ))}
          </div>

          <HeaderUserMenu
            buttonRef={menuButtonRef}
            open={menuOpen}
            onToggle={() => setMenuOpen((isOpen) => !isOpen)}
            buttonClassName="gros-menu-button"
            dropdownClassName="gros-navbar-dropdown"
            items={menuItems}
            socialLinks={isAuthenticated ? socialLinks : []}
          />
        </div>
      </header>
    );
  }

  return (
    <header className="site-navbar">
      <button className="navbar-brand" type="button" onClick={() => navigate(brandTarget)}>
        <img
          src="/logo192.png"
          alt="Fromagerie Smine"
          className="navbar-brand-logo"
        />
        <span>{brandLabel}</span>
      </button>

      <div className="navbar-actions" ref={menuContainerRef}>
        <span className="navbar-greeting">
          {isAdminSpace
            ? `Bienvenue, ${name || "admin"} !`
            : isGrosSpace
              ? "Vente en gros - Connexion clients"
              : "Bienvenue à Fromagerie Smine"}
        </span>
        {token && isAdminSpace && !isSuperviseur && (
          <div className="notification-wrapper">
            <button
              type="button"
              className="notification-button"
              onClick={handleToggleNotifications}
              aria-label="Afficher les notifications"
            >
              <BellIcon />
              {notifications.filter((item) => !item.read).length > 0 && (
                <span className="notification-badge">
                  {notifications.filter((item) => !item.read).length}
                </span>
              )}
            </button>
            {notificationOpen && (
              <div className="notification-dropdown notification-panel">
                <div className="notification-panel-header">
                  <strong>Notifications</strong>
                  <button
                    type="button"
                    className="notification-mark-all"
                    onClick={markAllNotificationsRead}
                  >
                    Tout lire
                  </button>
                </div>
                {notificationError && (
                  <div className="notification-error">{notificationError}</div>
                )}
                {loadingNotifications && <div className="notification-empty">Chargement...</div>}
                {!loadingNotifications && !notificationError && notifications.length === 0 && (
                  <div className="notification-empty">Aucune notification.</div>
                )}
                {!loadingNotifications && !notificationError && notifications.map((item) => (
                  <button
                    key={item._id}
                    type="button"
                    className={`notification-item ${item.read ? "read" : "unread"}`}
                    onClick={() => handleNotificationClick(item)}
                  >
                    <div className="notification-title">{item.title}</div>
                    <div className="notification-message">{item.message}</div>
                    <div className="notification-time">
                      {new Date(item.createdAt).toLocaleString("fr-FR", {
                        dateStyle: "short",
                        timeStyle: "short"
                      })}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {socialLinks.length > 0 && (
          <div className="social-links-group">
            {socialLinks.map((link) => (
            <a
                key={link.label}
                className="social-icon-button"
                aria-label={link.label}
                title={link.label}
              href={link.external}
              target="_blank"
              rel="noopener noreferrer"
              >
                <SocialIcon type={link.type} />
            </a>
            ))}
          </div>
        )}
        <HeaderUserMenu
          buttonRef={menuButtonRef}
          open={menuOpen}
          onToggle={() => setMenuOpen((isOpen) => !isOpen)}
          buttonClassName="client-menu-button"
          items={menuItems}
          greeting={menuGreeting}
          socialLinks={isAuthenticated ? socialLinks : []}
        />
      </div>
    </header>
  );
}

function CartIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="social-icon-svg">
      <path
        fill="currentColor"
        d="M8 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm8 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm-9.7-3.2h10.9c.7 0 1.3-.4 1.5-1l2.2-6.3a.8.8 0 0 0-.8-1.1H6.2L5.6 3.8A1.6 1.6 0 0 0 4 2.6H2.8a.8.8 0 0 0 0 1.6H4l2.4 10.1a1.6 1.6 0 0 0 1.6 1.3Z"
      />
    </svg>
  );
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="social-icon-svg">
      <path
        fill="currentColor"
        d="M12 2a5 5 0 0 1 5 5v3.04c0 .67.18 1.32.52 1.89l.99 1.78a1 1 0 0 1-.86 1.49H5.35a1 1 0 0 1-.86-1.49l.99-1.78A3.98 3.98 0 0 0 7 10.04V7a5 5 0 0 1 5-5Zm-2 20a2 2 0 0 0 4 0h-4Z"
      />
    </svg>
  );
}

export default Navbar;