import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import api, { buildApiUrl } from "../api";
import { subscribeToPush } from "../utils/pushNotifications";
import CategoryManager from "./CategoryManager";
import SubCategoryManager from "./SubCategoryManager";
import ProductManager from "./ProductManager";
import useSettings from "../context/SettingsContext";
import "./AdminDashboard.css";

const SUPER_ADMIN_EMAILS = [
  "oussama.negzaoui24@gmail.com",
  "abir@gmail.com"
];

const panels = [
  {
    id: "categories",
    label: "Gerer categories",
    title: "Gestion des categories",
    description: "Ajoutez, modifiez et supprimez les categories."
  },
  {
    id: "subcategories",
    label: "Gerer sous-familles",
    title: "Gestion des sous-familles",
    description: "Ajoutez des sous-familles utilisées par les produits."
  },
  {
    id: "products",
    label: "Gerer produits",
    title: "Gestion des produits",
    description: "Administrez le catalogue produit depuis ce panneau."
  },
  {
    id: "admin",
    label: "Creer un admin",
    title: "Creer un nouvel administrateur",
    description: "Ajoutez un nouveau compte admin rapidement."
  },
  {
    id: "video",
    label: "Modifier la video",
    title: "Modifier la video de la page client",
    description: "Definissez l'URL de la video hero affichee sur la page client."
  },
  {
    id: "users",
    label: "Utilisateurs",
    title: "Consulter et mettre a jour les utilisateurs",
    description: "Affichez tous vos utilisateurs, leurs roles et interventions."
  },
  {
    id: "accounts",
    label: "Demandes de comptes",
    title: "Demandes de comptes en attente",
    description: "Approuvez ou refusez les nouvelles demandes de compte."
  },
  {
    id: "orders",
    label: "Commandes",
    title: "Suivi des commandes",
    description: "Visualisez les commandes et mettez a jour leur statut."
  },
  {
    id: "settings",
    label: "Paramètres",
    title: "Paramètres administrateur",
    description: "Configurez l'affichage des prix et les validations produits."
  }
];

const VALID_ORDER_STATUSES = ["pending", "confirmed", "cancelled"];
const MAX_HERO_VIDEO_BYTES = 8 * 1024 * 1024;
const MAX_HERO_IMAGE_BYTES = 1024 * 1024;

const getHeroMediaEndpoint = (slot) =>
  slot === "home" ? "/settings/hero-media" : `/settings/hero-media/${slot}`;

const readVideoDuration = (file) =>
  new Promise((resolve, reject) => {
    const video = document.createElement("video");
    const objectUrl = URL.createObjectURL(file);
    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
      video.removeAttribute("src");
    };
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const duration = video.duration;
      cleanup();
      if (!Number.isFinite(duration)) {
        reject(new Error("Impossible de lire la durée de cette vidéo."));
        return;
      }
      resolve(duration);
    };
    video.onerror = () => {
      cleanup();
      reject(new Error("Impossible de lire les métadonnées de cette vidéo."));
    };
    video.src = objectUrl;
  });

const formatMegabytes = (bytes) => `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;

function AdminDashboard() {
  const { settings, loading: settingsLoading, error: settingsLoadError, saveSettings } = useSettings();
  const currentAdminEmail = localStorage.getItem("email") || "";
  const currentUserName = localStorage.getItem("name") || "vous";
  const currentUserRole = localStorage.getItem("role") || "";
  const navigate = useNavigate();
  const canCreateAdmin = currentUserRole === "super_admin" || currentUserRole === "admin";
  const isSuperviseur = currentUserRole === "superviseur";
  const isCommercialUser = currentUserRole === "commercial";
  const canViewOrders = currentUserRole === "admin" || currentUserRole === "super_admin" || isCommercialUser || isSuperviseur;
  const canViewUsers = canCreateAdmin || isSuperviseur;
  const visiblePanels = useMemo(() => {
    if (isSuperviseur) return panels.filter(panel => panel.id === "orders" || panel.id === "users");
    if (canCreateAdmin) return panels;
    if (isCommercialUser) return panels.filter(panel => panel.id === "orders");
    return [];
  }, [canCreateAdmin, isCommercialUser, isSuperviseur]);
  const [searchParams] = useSearchParams();
  const [activePanel, setActivePanel] = useState(() => {
    // Pour utilisateurs commerciaux, afficher le panneau des ordres par défaut
    if (isCommercialUser || isSuperviseur) {
      return "orders";
    }
    // Pour admins, afficher d'abord les boutons d'action, pas la gestion des categories
    return "";
  });
  const [adminForm, setAdminForm] = useState({
    username: "",
    email: "",
    password: "",
    role: "admin"
  });
  const [adminMessage, setAdminMessage] = useState({ text: "", type: "" });
  const [heroMedia, setHeroMedia] = useState(null);
  const [mediaSlot, setMediaSlot] = useState("home");
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [canCancelUpload, setCanCancelUpload] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [adminSettings, setAdminSettings] = useState(settings);
  const [settingsMessage, setSettingsMessage] = useState({ text: "", type: "" });
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [videoMessage, setVideoMessage] = useState("");
  const [videoMessageType, setVideoMessageType] = useState("success");
  const [isSubmittingAdmin, setIsSubmittingAdmin] = useState(false);
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState("");
  const [userFeedback, setUserFeedback] = useState({ text: "", type: "" });
  const [pendingAccounts, setPendingAccounts] = useState([]);
  const [pendingAccountsLoading, setPendingAccountsLoading] = useState(false);
  const [pendingAccountsError, setPendingAccountsError] = useState("");
  const [pendingAccountActionId, setPendingAccountActionId] = useState("");
  const [pendingAccountFeedback, setPendingAccountFeedback] = useState({ text: "", type: "" });
  const [editingUserId, setEditingUserId] = useState(null);
  const [showAdminForm, setShowAdminForm] = useState(false);
  const [editUserForm, setEditUserForm] = useState({
    username: "",
    email: "",
    role: "user"
  });
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState("");
  const [orderFeedback, setOrderFeedback] = useState({ text: "", type: "" });
  const [selectedCommercialId, setSelectedCommercialId] = useState("");
  const [commercials, setCommercials] = useState([]);
  const [commercialsLoading, setCommercialsLoading] = useState(false);
  const [pushStatus, setPushStatus] = useState("");
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushPending, setPushPending] = useState(false);

  const orderRefs = useRef({});
  const mediaUploadLock = useRef(false);
  const mediaUploadRequest = useRef(null);
  const [highlightOrderId, setHighlightOrderId] = useState(null);

  useEffect(() => {
    setAdminSettings(settings);
  }, [settings]);

  // Ref pour scroller vers la section du contenu
  const contentPanelRef = useRef(null);

  // Scroll automatique vers le formulaire quand activePanel change
  useEffect(() => {
    if (contentPanelRef.current) {
      contentPanelRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [activePanel]);

  useEffect(() => {
    const panelParam = searchParams.get("panel");
    const orderIdParam = searchParams.get("orderId");
    const notificationId = searchParams.get("notificationId");

    if (panelParam === "orders" && canViewOrders) {
      setActivePanel("orders");
    }
    if (panelParam === "users" && canViewUsers) {
      setActivePanel("users");
    }
    if (panelParam === "accounts" && canCreateAdmin) {
      setActivePanel("accounts");
    }
    if (orderIdParam) {
      setHighlightOrderId(orderIdParam);
    }
    if (notificationId) {
      api.patch(`/notifications/${encodeURIComponent(notificationId)}/read`)
        .catch((error) => {
          console.error("Impossible de marquer la notification comme lue:", error);
        });
    }
  }, [searchParams, canViewOrders, canViewUsers, canCreateAdmin]);

  useEffect(() => {
    if (!canCreateAdmin) {
      return undefined;
    }

    let isMounted = true;
    setHeroMedia(null);
    api.get(buildApiUrl(getHeroMediaEndpoint(mediaSlot)))
      .then((response) => {
        if (isMounted) {
          setHeroMedia(response.data.data);
        }
      })
      .catch((error) => {
        console.error("Impossible de récupérer le média de la page client:", error);
        if (isMounted) {
          setVideoMessageType("error");
          setVideoMessage(error.response?.data?.msg || "Impossible de récupérer le visuel de la page client.");
        }
      });

    return () => {
      isMounted = false;
    };
  }, [canCreateAdmin, mediaSlot]);

  useEffect(() => {
    if (activePanel !== "orders" || !highlightOrderId || orders.length === 0) {
      return;
    }

    const highlightedElement = orderRefs.current[highlightOrderId];
    if (highlightedElement) {
      highlightedElement.scrollIntoView({ behavior: "smooth", block: "center" });
      highlightedElement.classList.add("admin-order-card-focused");
      const timer = setTimeout(() => {
        highlightedElement.classList.remove("admin-order-card-focused");
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [activePanel, highlightOrderId, orders]);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      const pushPermissionGranted = Notification.permission === "granted";
      setPushEnabled(pushPermissionGranted);
      if (pushPermissionGranted && (canCreateAdmin || isCommercialUser)) {
        subscribeToPush(buildApiUrl(""), localStorage.getItem("token") || "")
          .catch((error) => console.error("Erreur synchronisation abonnement push:", error));
      }

    }

  }, [canCreateAdmin, isCommercialUser]);

  const activeConfig = useMemo(
    () => visiblePanels.find((panel) => panel.id === activePanel),
    [activePanel, visiblePanels]
  );

  const handleCreateAdmin = async (event) => {
    event.preventDefault();
    setIsSubmittingAdmin(true);
    setAdminMessage({ text: "", type: "" });

    try {
      if (!canCreateAdmin) {
        setAdminMessage({
          text: "Seuls les super admins peuvent ajouter d'autres admins.",
          type: "error"
        });
        return;
      }

      // Vérifier que seuls les super admins peuvent créer d'autres super admins
      if (adminForm.role === "super_admin" && !SUPER_ADMIN_EMAILS.includes(currentAdminEmail) && currentUserRole !== "super_admin") {
        setAdminMessage({
          text: "Seuls les super admins peuvent créer d'autres super admins.",
          type: "error"
        });
        return;
      }

      const response = await api.post(
        buildApiUrl("/users/register"),
        {
          username: adminForm.username,
          email: adminForm.email,
          password: adminForm.password,
          role: adminForm.role,
        },
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token") || ""}`
          }
        }
      );

      setAdminMessage({
        text: response.data.msg || "Nouvel administrateur cree avec succes.",
        type: "success"
      });
      setAdminForm({
        username: "",
        email: "",
        password: "",
        role: "admin"
      });
    } catch (error) {
      setAdminMessage({
        text: error.response?.data?.msg || "Impossible de creer le nouvel administrateur.",
        type: "error"
      });
    } finally {
      setIsSubmittingAdmin(false);
    }
  };

  const handleSaveAdminSettings = async (event) => {
    event.preventDefault();
    setIsSavingSettings(true);
    setSettingsMessage({ text: "", type: "" });
    try {
      const nextSettings = {
        showPriceHome: adminSettings.showPriceHome,
        showPriceGros: adminSettings.showPriceGros,
        requireAllProductFields: adminSettings.requireAllProductFields,
        accountCreationMode: adminSettings.accountCreationMode,
      };
      const savedSettings = await saveSettings(nextSettings);
      setAdminSettings(savedSettings);
      setSettingsMessage({ text: "Paramètres enregistrés avec succès.", type: "success" });
    } catch (error) {
      setSettingsMessage({
        text: error.response?.data?.msg || error.message || "Impossible d'enregistrer les paramètres.",
        type: "error"
      });
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleMediaSelection = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) {
      return;
    }

    if (mediaUploadLock.current) return;
    mediaUploadLock.current = true;
    setIsUploadingMedia(true);
    setUploadProgress(0);
    setVideoMessage("");
    setVideoMessageType("success");

    const extension = file.name.split(".").pop()?.toLowerCase();
    const isVideo = ["mp4", "webm", "mov"].includes(extension);
    const isImage = file.type.startsWith("image/");

    try {
      if (!isVideo && !isImage) {
        throw new Error("Sélectionnez une image ou une vidéo MP4, WebM ou MOV.");
      }
      if (
        isVideo &&
        file.type &&
        !["video/mp4", "video/webm", "video/quicktime"].includes(file.type.toLowerCase())
      ) {
        throw new Error("Le format de la vidéo doit être MP4, WebM ou MOV.");
      }
      if (isVideo && isImage) {
        throw new Error("Le type et l'extension du fichier ne correspondent pas.");
      }

      if (isVideo && file.size > MAX_HERO_VIDEO_BYTES) {
        throw new Error(
          `Vidéo trop lourde (${(file.size / (1024 * 1024)).toFixed(1)} Mo). Compressez-la avant l'envoi : 8 Mo maximum, 720p, sans son, environ 10 à 12 secondes (HandBrake ou ffmpeg).`
        );
      }
      if (isImage && file.size > MAX_HERO_IMAGE_BYTES) {
        throw new Error(
          `Image trop lourde (${(file.size / (1024 * 1024)).toFixed(1)} Mo). Compressez-la avant l'envoi : 1 Mo maximum.`
        );
      }

      let durationWarning = "";
      let uploadOptions;
      let cloudName;
      if (isVideo) {
        const duration = await readVideoDuration(file);
        if (duration > 20) {
          durationWarning = "Attention : cette vidéo dépasse 20 secondes.";
          setVideoMessage(durationWarning);
        }
        const { data } = await api.post(buildApiUrl("/media/video-signature"), { slot: mediaSlot });
        cloudName = data.cloudName;
        uploadOptions = {
          api_key: data.apiKey,
          timestamp: data.timestamp,
          signature: data.signature,
          upload_preset: data.uploadPreset,
          folder: data.folder
        };
      } else {
        cloudName = process.env.REACT_APP_CLOUDINARY_CLOUD_NAME;
        const uploadPreset = process.env.REACT_APP_CLOUDINARY_UPLOAD_PRESET;
        if (!cloudName || !uploadPreset) {
          throw new Error("Configurez les variables Cloudinary pour envoyer l'image.");
        }
        uploadOptions = { upload_preset: uploadPreset };
      }

      if (!cloudName) {
        throw new Error("Le compte Cloudinary n'est pas configuré.");
      }

      const formData = new FormData();
      formData.append("file", file);
      Object.entries(uploadOptions).forEach(([key, value]) => formData.append(key, value));

      const uploadData = await new Promise((resolve, reject) => {
        const request = new XMLHttpRequest();
        mediaUploadRequest.current = request;
        setCanCancelUpload(true);
        request.open("POST", `https://api.cloudinary.com/v1_1/${cloudName}/${isVideo ? "video" : "image"}/upload`);
        request.upload.addEventListener("progress", (progressEvent) => {
          if (progressEvent.lengthComputable) {
            setUploadProgress(Math.round((progressEvent.loaded / progressEvent.total) * 100));
          }
        });
        request.addEventListener("load", () => {
          let response;
          try {
            response = JSON.parse(request.responseText);
          } catch (error) {
            reject(new Error("Cloudinary a renvoyé une réponse invalide."));
            return;
          }
          if (request.status < 200 || request.status >= 300 || !response.secure_url) {
            reject(new Error(response.error?.message || "L'envoi du fichier vers Cloudinary a échoué."));
            return;
          }
          mediaUploadRequest.current = null;
          setCanCancelUpload(false);
          resolve(response);
        });
        request.addEventListener("error", () => reject(new Error("La connexion à Cloudinary a échoué.")));
        request.addEventListener("abort", () => reject(new Error("Envoi annulé.")));
        request.send(formData);
      });
      if (!Number.isFinite(uploadData.bytes)) {
        throw new Error("Cloudinary n'a pas retourné le poids final du média.");
      }

      const nextMedia = {
        kind: isVideo ? "video" : "image",
        src: uploadData.secure_url,
        name: file.name,
        publicId: uploadData.public_id,
        cloudName,
        provider: isVideo ? "cloudinary-video" : "cloudinary",
        bytes: uploadData.bytes
      };
      const { data: savedMedia } = await api.put(buildApiUrl(getHeroMediaEndpoint(mediaSlot)), nextMedia);
      setHeroMedia(savedMedia.data);
      const mediaLabel = mediaSlot === "home" ? "l'accueil" : "la page gros";
      const warning = durationWarning ? ` ${durationWarning}` : "";
      setVideoMessage(`Média de ${mediaLabel} mis à jour (${formatMegabytes(uploadData.bytes)}).${warning}`);
    } catch (error) {
      setVideoMessageType("error");
      setVideoMessage(
        error.response?.data?.msg ||
        error.message ||
        "Impossible d'enregistrer le média."
      );
    } finally {
      mediaUploadRequest.current = null;
      setCanCancelUpload(false);
      mediaUploadLock.current = false;
      setIsUploadingMedia(false);
    }
  };

  const cancelMediaUpload = () => {
    mediaUploadRequest.current?.abort();
  };

  const fetchUsers = useCallback(async () => {
    if (!canViewUsers) {
      return;
    }

    setUsersLoading(true);
    setUsersError("");

    try {
      const response = await api.get(buildApiUrl("/users"), {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token") || ""}`
        }
      });
      setUsers(Array.isArray(response.data.users) ? response.data.users : []);
    } catch (error) {
      setUsersError(error.response?.data?.msg || "Impossible de charger les utilisateurs.");
    } finally {
      setUsersLoading(false);
    }
  }, [canViewUsers]);

  const fetchPendingAccounts = useCallback(async () => {
    if (!canCreateAdmin) {
      return;
    }

    setPendingAccountsLoading(true);
    setPendingAccountsError("");
    try {
      const response = await api.get(buildApiUrl("/users/pending"));
      setPendingAccounts(Array.isArray(response.data.users) ? response.data.users : []);
    } catch (error) {
      setPendingAccountsError(error.response?.data?.msg || "Impossible de charger les demandes de comptes.");
    } finally {
      setPendingAccountsLoading(false);
    }
  }, [canCreateAdmin]);

  const handlePendingAccountAction = async (userId, action) => {
    if (!userId || !["approve", "reject"].includes(action)) {
      return;
    }
    if (action === "reject" && !window.confirm("Confirmer le refus de cette demande de compte ?")) {
      return;
    }

    setPendingAccountActionId(userId);
    setPendingAccountFeedback({ text: "", type: "" });
    try {
      const response = await api.patch(buildApiUrl(`/users/${userId}/${action}`));
      setPendingAccounts((current) => current.filter((user) => user._id !== userId));
      setPendingAccountFeedback({
        text: response.data?.msg || (action === "approve" ? "Compte approuvé." : "Demande refusée."),
        type: "success"
      });
    } catch (error) {
      setPendingAccountFeedback({
        text: error.response?.data?.msg || "Impossible de traiter cette demande.",
        type: "error"
      });
    } finally {
      setPendingAccountActionId("");
    }
  };

  const fetchCommercials = useCallback(async () => {
    if (!canCreateAdmin && !isSuperviseur) {
      return;
    }

    setCommercialsLoading(true);

    try {
      const response = await api.get(buildApiUrl("/users/commercials"));
      const commercialUsers = Array.isArray(response.data.commercials) ? response.data.commercials : [];
      setCommercials(commercialUsers);
    } catch (error) {
      console.error("Erreur chargement commerciaux:", error);
      setCommercials([]);
    } finally {
      setCommercialsLoading(false);
    }
  }, [canCreateAdmin, isSuperviseur]);

  const fetchOrders = useCallback(async () => {
    if (!canViewOrders) {
      return;
    }

    setOrdersLoading(true);
    setOrdersError("");

    try {
      // Admins consulte toutes les commandes, commerciaux consulte seulement les leurs
      const endpoint = isCommercialUser ? "/orders/commercial" : "/orders";
      const response = await api.get(buildApiUrl(endpoint), {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token") || ""}`
        }
      });
      setOrders(Array.isArray(response.data.orders) ? response.data.orders : []);
    } catch (error) {
      setOrdersError(error.response?.data?.msg || "Impossible de charger les commandes.");
    } finally {
      setOrdersLoading(false);
    }
  }, [canViewOrders, isCommercialUser]);

  useEffect(() => {
    if (activePanel === "users" || activePanel === "admin") {
      fetchUsers();
    }
  }, [activePanel, fetchUsers]);

  useEffect(() => {
    if (canCreateAdmin) {
      fetchPendingAccounts();
    }
  }, [activePanel, canCreateAdmin, fetchPendingAccounts]);

  useEffect(() => {
    if (activePanel === "orders") {
      setSelectedCommercialId("");
      fetchOrders();
      if (canCreateAdmin || isSuperviseur) {
        fetchCommercials();
      }
    }
  }, [activePanel, fetchOrders, fetchCommercials, canCreateAdmin, isSuperviseur]);

  const startEditingUser = (user) => {
    setEditingUserId(user._id);
    setEditUserForm({
      username: user.username || "",
      email: user.email || "",
      role: user.role || "user"
    });
    setUserFeedback({ text: "", type: "" });
  };

  const handleEditFieldChange = (field, value) => {
    setEditUserForm((current) => ({ ...current, [field]: value }));
  };

  const handleCancelEdit = () => {
    setEditingUserId(null);
    setEditUserForm({ username: "", email: "", role: "user" });
  };

  const handleSaveUser = async () => {
    if (!editingUserId) {
      return;
    }

    setUserFeedback({ text: "", type: "" });
    try {
      const payload = {};
      if (editUserForm.username.trim()) payload.username = editUserForm.username.trim();
      if (editUserForm.email.trim()) payload.email = editUserForm.email.trim();
      if (editUserForm.role) payload.role = editUserForm.role;

      const response = await api.put(
        buildApiUrl(`/users/${editingUserId}`),
        payload,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token") || ""}`
          }
        }
      );

      const updatedUser = response.data.user;
      setUsers((current) =>
        current.map((user) => (user._id === updatedUser._id ? updatedUser : user))
      );
      setUserFeedback({
        text: response.data.msg || "Utilisateur mis a jour.",
        type: "success"
      });
      handleCancelEdit();
    } catch (error) {
      setUserFeedback({
        text: error.response?.data?.msg || "Impossible de mettre a jour l'utilisateur.",
        type: "error"
      });
    }
  };

  const handleDeleteUser = async (userId) => {
    if (!userId) {
      return;
    }

    setUserFeedback({ text: "", type: "" });
    try {
      await api.delete(buildApiUrl(`/users/${userId}`), {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token") || ""}`
        }
      });
      setUsers((current) => current.filter((user) => user._id !== userId));
      setUserFeedback({
        text: "Utilisateur supprime.",
        type: "success"
      });
    } catch (error) {
      setUserFeedback({
        text: error.response?.data?.msg || "Impossible de supprimer l'utilisateur.",
        type: "error"
      });
    }
  };

  const handleUpdateUserStatus = async (userId, status) => {
    if (!userId || !["pending", "approved", "rejected"].includes(status)) {
      return;
    }

    setUserFeedback({ text: "", type: "" });
    try {
      const response = await api.put(
        buildApiUrl(`/users/${userId}`),
        { accountStatus: status },
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token") || ""}`
          }
        }
      );
      const updatedUser = response.data.user;
      setUsers((current) =>
        current.map((user) => (user._id === updatedUser._id ? updatedUser : user))
      );
      setUserFeedback({
        text: response.data.msg || "Statut utilisateur mis a jour.",
        type: "success"
      });
    } catch (error) {
      setUserFeedback({
        text: error.response?.data?.msg || "Impossible de mettre à jour le statut utilisateur.",
        type: "error"
      });
    }
  };

  const handleUpdateOrderStatus = async (orderId, nextStatus) => {
    if (!orderId || !VALID_ORDER_STATUSES.includes(nextStatus)) {
      return;
    }

    setOrderFeedback({ text: "", type: "" });
    try {
      const response = await api.patch(
        buildApiUrl(`/orders/${orderId}/status`),
        { status: nextStatus },
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token") || ""}`
          }
        }
      );

      const updatedOrder = response.data.order;
      setOrders((current) =>
        current.map((order) =>
          order._id === updatedOrder._id ? updatedOrder : order
        )
      );
      setOrderFeedback({
        text: response.data.msg || "Statut mis a jour.",
        type: "success"
      });
    } catch (error) {
      setOrderFeedback({
        text: error.response?.data?.msg || "Impossible de mettre a jour le statut.",
        type: "error"
      });
    }
  };

  const handleEnablePushNotifications = async () => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setPushStatus("Notifications push non supportées par ce navigateur.");
      return;
    }

    setPushPending(true);
    setPushStatus("");

    try {
      await subscribeToPush(buildApiUrl(""), localStorage.getItem("token") || "");
      setPushEnabled(true);
      setPushStatus("Notifications push activées. Vous recevrez les alertes de nouvelles commandes.");
    } catch (error) {
    console.error("Erreur activation push:", error);
    setPushStatus(`Erreur: ${error.message || "Impossible d'activer les notifications push."}`);
  } finally {
      setPushPending(false);
    }
  };

  const renderPanelContent = () => {
    if (activePanel === "categories") {
      return <CategoryManager />;
    }

    if (activePanel === "subcategories") {
      return <SubCategoryManager />;
    }

    if (activePanel === "products") {
      return <ProductManager />;
    }

    if (activePanel === "admin") {
      if (!canCreateAdmin) {
        return (
          <div className="admin-simple-card">
            <p className="admin-feedback admin-feedback-error">
              Seuls les super admins peuvent ajouter d'autres admins.
            </p>
          </div>
        );
      }

      return (
        <div className="admin-simple-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3>Administrateurs existants</h3>
            {!showAdminForm ? (
              <button type="button" className="admin-primary-button" onClick={() => setShowAdminForm(true)}>Cr�er un nouvel admin</button>
            ) : (
              <div>
                <button type="button" className="admin-secondary-button" onClick={() => setShowAdminForm(false)}>Masquer le formulaire</button>
              </div>
            )}
          </div>

          {users && users.filter(u => u.role === 'admin' || u.role === 'super_admin').length === 0 ? (
            <p>Aucun administrateur trouv�.</p>
          ) : (
            <div className="admin-users-table" style={{ marginBottom: 16 }}>
              {users.filter(u => u.role === 'admin' || u.role === 'super_admin').map(u => (
                <div key={u._id} className="admin-users-row">
                  <div className="admin-users-info">
                    <strong>{u.username}</strong>
                    <span>{u.email}</span>
                    <span className="admin-users-role">{u.role}</span>
                  </div>
                  <div className="admin-users-actions">
                    <button type="button" onClick={() => startEditingUser(u)}>Modifier</button>
                    <button type="button" onClick={() => handleDeleteUser(u._id)}>Supprimer</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {showAdminForm && (
            <form className="admin-form-grid" onSubmit={handleCreateAdmin}>
              <label className="admin-form-field">
              <span>Nom d'utilisateur</span>
              <input
                type="text"
                value={adminForm.username}
                onChange={(event) =>
                  setAdminForm({ ...adminForm, username: event.target.value })
                }
                required
              />
            </label>

            <label className="admin-form-field">
              <span>Email</span>
              <input
                type="email"
                value={adminForm.email}
                onChange={(event) =>
                  setAdminForm({ ...adminForm, email: event.target.value })
                }
                required
              />
            </label>

            <label className="admin-form-field">
              <span>Mot de passe</span>
              <input
                type="password"
                value={adminForm.password}
                onChange={(event) =>
                  setAdminForm({ ...adminForm, password: event.target.value })
                }
                required
              />
            </label>

            <label className="admin-form-field">
              <span>Type d'administrateur</span>
              <div className="admin-role-selection">
                <label className="admin-radio-option">
                  <input
                    type="radio"
                    name="role"
                    value="admin"
                    checked={adminForm.role === "admin"}
                    onChange={(event) =>
                      setAdminForm({ ...adminForm, role: event.target.value })
                    }
                  />
                  <span>Admin</span>
                </label>
                <label className="admin-radio-option">
                  <input
                    type="radio"
                    name="role"
                    value="super_admin"
                    checked={adminForm.role === "super_admin"}
                    onChange={(event) =>
                      setAdminForm({ ...adminForm, role: event.target.value })
                    }
                  />
                  <span>Super Admin</span>
                </label>
                <label className="admin-radio-option">
                  <input
                    type="radio"
                    name="role"
                    value="commercial"
                    checked={adminForm.role === "commercial"}
                    onChange={(event) =>
                      setAdminForm({ ...adminForm, role: event.target.value })
                    }
                  />
                  <span>Commercial</span>
                </label>
                {canCreateAdmin && (
                  <label className="admin-radio-option">
                    <input
                      type="radio"
                      name="role"
                      value="superviseur"
                      checked={adminForm.role === "superviseur"}
                      onChange={(event) =>
                        setAdminForm({ ...adminForm, role: event.target.value })
                      }
                    />
                    <span>Superviseur</span>
                  </label>
                )}
              </div>
            </label>

            <button className="admin-primary-button" type="submit" disabled={isSubmittingAdmin}>
              {isSubmittingAdmin ? "Creation..." : "Creer le nouvel admin"}
            </button>
            </form>
          )}

          {adminMessage.text && (
            <p className={`admin-feedback admin-feedback-${adminMessage.type}`}>
              {adminMessage.text}
            </p>
          )}
        </div>
      );
    }

    if (activePanel === "accounts") {
      return (
        <div className="admin-simple-card admin-users-card">
          {pendingAccountsError && (
            <p className="admin-feedback admin-feedback-error">{pendingAccountsError}</p>
          )}
          {pendingAccountsLoading ? (
            <div className="admin-empty-state"><p>Chargement des demandes de comptes...</p></div>
          ) : pendingAccounts.length === 0 ? (
            <div className="admin-empty-state"><p>Aucune demande de compte en attente.</p></div>
          ) : (
            <div className="admin-users-table">
              {pendingAccounts.map((user) => (
                <div key={user._id} className="admin-users-row">
                  <div className="admin-users-info">
                    <strong>{user.username}</strong>
                    <span>{user.email || user.phone || "Coordonnées non renseignées"}</span>
                    <span>
                      Demande reçue : {user.createdAt
                        ? new Date(user.createdAt).toLocaleString("fr-FR")
                        : "Date indisponible"}
                    </span>
                  </div>
                  <div className="admin-users-actions">
                    <button
                      type="button"
                      onClick={() => handlePendingAccountAction(user._id, "approve")}
                      disabled={pendingAccountActionId === user._id}
                    >
                      {pendingAccountActionId === user._id ? "Traitement..." : "Approuver"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePendingAccountAction(user._id, "reject")}
                      disabled={pendingAccountActionId === user._id}
                    >
                      Refuser
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {pendingAccountFeedback.text && (
            <p className={`admin-feedback admin-feedback-${pendingAccountFeedback.type}`}>
              {pendingAccountFeedback.text}
            </p>
          )}
        </div>
      );
    }

    if (activePanel === "settings") {
      return (
        <div className="admin-simple-card">
          {settingsLoadError && (
            <p className="admin-feedback admin-feedback-error">{settingsLoadError}</p>
          )}
          <form className="admin-form-grid" onSubmit={handleSaveAdminSettings}>
            <section className="admin-account-creation-settings">
              <h3>Création des comptes</h3>
              <label className="admin-setting-choice">
                <input
                  type="radio"
                  name="accountCreationMode"
                  value="simple"
                  checked={adminSettings.accountCreationMode === "simple"}
                  onChange={() => setAdminSettings({ ...adminSettings, accountCreationMode: "simple" })}
                  disabled={settingsLoading || Boolean(settingsLoadError) || isSavingSettings}
                />
                <span>
                  <strong>Création de compte simple</strong>
                  <small>Les nouveaux comptes sont actifs immédiatement et peuvent se connecter sans validation.</small>
                </span>
              </label>
              <label className="admin-setting-choice">
                <input
                  type="radio"
                  name="accountCreationMode"
                  value="approval"
                  checked={adminSettings.accountCreationMode === "approval"}
                  onChange={() => setAdminSettings({ ...adminSettings, accountCreationMode: "approval" })}
                  disabled={settingsLoading || Boolean(settingsLoadError) || isSavingSettings}
                />
                <span>
                  <strong>Création de compte avec acceptation de l'admin</strong>
                  <small>Les nouveaux comptes restent en attente jusqu'à leur approbation par un administrateur.</small>
                </span>
              </label>
            </section>

            <div className="admin-form-field">
              <label>
                <input
                  type="checkbox"
                  checked={adminSettings.showPriceHome}
                  onChange={(e) =>
                    setAdminSettings({
                      ...adminSettings,
                      showPriceHome: e.target.checked,
                    })
                  }
                />
                <span>Afficher les prix sur la page client (Home)</span>
              </label>
            </div>

            <div className="admin-form-field">
              <label>
                <input
                  type="checkbox"
                  checked={adminSettings.showPriceGros}
                  onChange={(e) =>
                    setAdminSettings({
                      ...adminSettings,
                      showPriceGros: e.target.checked,
                    })
                  }
                />
                <span>Afficher les prix sur la page de vente en gros</span>
              </label>
            </div>

            <div className="admin-form-field">
              <label>
                <input
                  type="checkbox"
                  checked={adminSettings.requireAllProductFields}
                  onChange={(e) =>
                    setAdminSettings({
                      ...adminSettings,
                      requireAllProductFields: e.target.checked,
                    })
                  }
                />
                <span>Exiger tous les champs lors de la création de produits</span>
              </label>
            </div>

            <button type="submit" className="admin-primary-button" disabled={settingsLoading || Boolean(settingsLoadError) || isSavingSettings}>
              {settingsLoading ? "Chargement des paramètres..." : isSavingSettings ? "Enregistrement..." : "Enregistrer les paramètres"}
            </button>
          </form>

          {settingsMessage.text && (
            <p className={`admin-feedback admin-feedback-${settingsMessage.type}`} style={{ marginTop: "1rem" }}>
              {settingsMessage.text}
            </p>
          )}
        </div>
      );
    }

    if (activePanel === "video") {
      return (
        <div className="admin-simple-card">
          <div className="admin-form-grid">
            <label className="admin-form-field">
              <span>Emplacement du média</span>
              <select
                value={mediaSlot}
                onChange={(event) => setMediaSlot(event.target.value)}
                disabled={isUploadingMedia}
              >
                <option value="home">Page d'accueil</option>
                <option value="gros">Page gros</option>
              </select>
            </label>
            <label className="admin-form-field">
              <span>Image (1 Mo maximum) ou vidéo MP4, WebM ou MOV (8 Mo maximum)</span>
              <input
                type="file"
                accept="image/*,.mp4,.webm,.mov"
                onChange={handleMediaSelection}
                disabled={isUploadingMedia}
              />
            </label>
            {isUploadingMedia && (
              <div className="admin-inline-actions" aria-live="polite">
                <progress value={uploadProgress} max="100" aria-label="Progression du téléversement" />
                <span>{uploadProgress}%</span>
                {canCancelUpload && (
                  <button className="admin-secondary-button" type="button" onClick={cancelMediaUpload}>
                    Annuler l'envoi
                  </button>
                )}
              </div>
            )}
            <div className="admin-inline-actions">
              <button
                className="admin-secondary-button"
                type="button"
                disabled={isUploadingMedia}
                onClick={async () => {
                  try {
                    await api.delete(buildApiUrl(getHeroMediaEndpoint(mediaSlot)));
                    setHeroMedia(null);
                    setVideoMessageType("success");
                    setVideoMessage("Le visuel personnalise a ete retire.");
                  } catch (error) {
                    setVideoMessageType("error");
                    setVideoMessage(error.response?.data?.msg || "Impossible de supprimer le visuel de la page client.");
                  }
                }}
              >
                Reinitialiser
              </button>
            </div>
          </div>

          {heroMedia && (
            <div className="admin-media-preview">
              <p className="admin-hint">
                Fichier actuel: {heroMedia.name}
                {Number.isFinite(heroMedia.bytes) ? ` (${formatMegabytes(heroMedia.bytes)})` : ""}
              </p>
              {heroMedia.kind === "video" ? (
                <video className="admin-preview-box" src={heroMedia.src} controls preload="metadata" />
              ) : (
                <img className="admin-preview-box" src={heroMedia.src} alt={heroMedia.name} loading="lazy" decoding="async" />
              )}
            </div>
          )}

          <p className="admin-hint">
            La vidéo est envoyée directement de votre navigateur à Cloudinary. Si aucun média n'est défini, un fond de la charte graphique est affiché.
          </p>

          {videoMessage && (
            <p className={`admin-feedback admin-feedback-${videoMessageType}`} role="status">
              {videoMessage}
            </p>
          )}
        </div>
      );
    }

    if (activePanel === "users") {
      const orderedUsers = [...users].sort(
        (left, right) => Number(right.accountStatus === "pending") - Number(left.accountStatus === "pending")
      );

      return (
        <div className="admin-simple-card admin-users-card">
          {usersError && (
            <p className="admin-feedback admin-feedback-error">{usersError}</p>
          )}
          {usersLoading ? (
            <div className="admin-empty-state">
              <p>Chargement des utilisateurs...</p>
            </div>
          ) : (
            <div className="admin-users-table">
              {isSuperviseur && users.length === 0 && (
                <p className="admin-empty-state">Aucun client trouvé.</p>
              )}
              {orderedUsers.map((user) => (
                <div key={user._id} className="admin-users-row">
                  {!isSuperviseur && editingUserId === user._id ? (
                    <div className="admin-users-editing">
                      <label>
                        <span>Nom</span>
                        <input
                          value={editUserForm.username}
                          onChange={(event) =>
                            handleEditFieldChange("username", event.target.value)
                          }
                        />
                      </label>
                      <label>
                        <span>Email</span>
                        <input
                          type="email"
                          value={editUserForm.email}
                          onChange={(event) =>
                            handleEditFieldChange("email", event.target.value)
                          }
                        />
                      </label>
                      <label>
                        <span>Role</span>
                        <select
                          value={editUserForm.role}
                          onChange={(event) =>
                            handleEditFieldChange("role", event.target.value)
                          }
                        >
                          {["user", "commercial", "admin", "super_admin", ...(canCreateAdmin ? ["superviseur"] : [])].map((role) => (
                            <option key={role} value={role}>
                              {role}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  ) : isSuperviseur ? (
                    <div className="admin-users-info">
                      <strong>{user.username}</strong>
                      <span className={`admin-users-status admin-users-status-${user.accountStatus || "approved"}`}>
                        {user.accountStatus === "pending" ? "En attente" : user.accountStatus || "approved"}
                      </span>
                    </div>
                  ) : (
                    <div className="admin-users-info">
                      <strong>{user.username}</strong>
                      <span>{user.email}</span>
                      <span className="admin-users-role">{user.role}</span>
                      <span className={`admin-users-status admin-users-status-${user.accountStatus || 'approved'}`}>
                        {user.accountStatus === "pending" ? "En attente" : user.accountStatus || "approved"}
                      </span>
                      <span className="admin-users-fiscal">
                        Matricule fiscale: {user.fiscalId || "-"}
                      </span>
                      <span className="admin-users-address">
                        Adresse: {user.address || "Non renseignée"}
                      </span>
                    </div>
                  )}
                  {!isSuperviseur && (
                    <div className="admin-users-actions">
                      {editingUserId === user._id ? (
                        <>
                          <button type="button" onClick={handleSaveUser}>
                            Enregistrer
                          </button>
                          <button type="button" onClick={handleCancelEdit}>
                            Annuler
                          </button>
                        </>
                      ) : (
                        <>
                          {user.accountStatus === "pending" && (
                            <>
                              <button type="button" onClick={() => handleUpdateUserStatus(user._id, "approved")}>Approuver</button>
                              <button type="button" onClick={() => handleUpdateUserStatus(user._id, "rejected")}>Refuser</button>
                            </>
                          )}
                          <button type="button" onClick={() => startEditingUser(user)}>
                            Modifier
                          </button>
                          <button type="button" onClick={() => handleDeleteUser(user._id)}>
                            Supprimer
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          {userFeedback.text && (
            <p className={`admin-feedback admin-feedback-${userFeedback.type}`}>
              {userFeedback.text}
            </p>
          )}
        </div>
      );
    }

    if (activePanel === "orders") {
      const filteredOrders = selectedCommercialId
        ? orders.filter((order) => order.commercial?._id === selectedCommercialId)
        : orders;

      return (
        <div className="admin-simple-card admin-orders-card">
          {ordersError && (
            <p className="admin-feedback admin-feedback-error">{ordersError}</p>
          )}
          
          {/* Selector de commercial solo para admins */}
          {(canCreateAdmin || isSuperviseur) && (
            <div className="admin-form-field" style={{ marginBottom: "2rem" }}>
              <label>
                <span>Filtrer par commercial</span>
                <select
                  value={selectedCommercialId}
                  onChange={(event) => setSelectedCommercialId(event.target.value)}
                  disabled={commercialsLoading}
                >
                  <option value="">Tous les commerciaux</option>
                  {commercials.map((commercial) => (
                    <option key={commercial._id} value={commercial._id}>
                      {commercial.username} ({commercial.email})
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {ordersLoading ? (
            <div className="admin-empty-state">
              <p>Chargement des commandes...</p>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="admin-empty-state">
              <p>{selectedCommercialId ? "Aucune commande pour ce commercial." : "Aucune commande enregistrée pour le moment."}</p>
            </div>
          ) : (
            <div className="admin-orders-grid">
              {filteredOrders.map((order) => (
                    <article
                      key={order._id}
                      ref={(node) => {
                        if (node) {
                          orderRefs.current[order._id] = node;
                        }
                      }}
                      className={`admin-order-card${order._id === highlightOrderId ? " admin-order-card-highlight" : ""}`}
                    >
                  <div className="admin-order-meta">
                    <h3>{order.customerName}</h3>
                    <span className={`admin-order-status admin-order-status-${order.status || "pending"}`}>
                      {order.status || "pending"}
                    </span>
                  </div>
                  <p className="admin-order-detail">{order.customerEmail} · {order.customerPhone}</p>
                  {order.customerLocation && (
                    <p className="admin-order-detail">{order.customerLocation}</p>
                  )}
                  <p className="admin-order-detail">
                    Commercial: {order.commercial?.username || "Non attribué"} (
                    {order.commercial?.email || "sans email"})
                  </p>
                  <p className="admin-order-detail">
                    Commandée par {order.createdBy?.username || order.createdBy?.email || "Utilisateur"}
                    {" le "}
                    {new Date(order.createdAt).toLocaleString("fr-FR", {
                      day: "2-digit",
                      month: "long",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit"
                    })}
                  </p>
                  <ul className="admin-order-items">
                    {order.items.map((item) => (
                      <li key={`${order._id}-${item.productId}`}>
                        {item.quantity} × {item.name} ({item.price} DT / {item.unit})
                      </li>
                    ))}
                  </ul>
                  {!isSuperviseur && (
                    <label className="admin-order-status-picker">
                      <span>Statut</span>
                      <select
                        value={order.status || "pending"}
                        onChange={(event) =>
                          handleUpdateOrderStatus(order._id, event.target.value)
                        }
                      >
                        {VALID_ORDER_STATUSES.map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </article>
              ))}
            </div>
          )}
          {orderFeedback.text && (
            <p className={`admin-feedback admin-feedback-${orderFeedback.type}`}>
              {orderFeedback.text}
            </p>
          )}
        </div>
      );
    }

    return (
      <div className="admin-empty-state">
        <p>Choisissez une action pour commencer.</p>
      </div>
    );
  };

  return (
    <main className="admin-dashboard-page">
      <section className="admin-simple-hero">
        <div className="admin-simple-hero-content">
          <p className="admin-kicker">
            {isSuperviseur ? "Espace superviseur" : isCommercialUser ? "Espace commercial" : "Espace admin"}
          </p>
          <h1>
            {isSuperviseur
              ? "Consultation des commandes et des clients"
              : isCommercialUser
                ? "Gestion des commandes"
                : "Administration simple et rapide"}
          </h1>
          <p>
            {isSuperviseur
              ? "Consultez les commandes et la liste des clients en lecture seule."
              : isCommercialUser
                ? "Consultez les commandes qui vous sont assignées et suivez leur evolution."
                : "Utilisez les boutons ci-dessous pour gerer les categories, les produits, creer un admin ou modifier la video de la page client."}
          </p>
          {isCommercialUser && (
  <div className="admin-hero-actions">
    <button
      type="button"
      className="admin-primary-button"
      onClick={() => setActivePanel("orders")}
    >
      Consulter mes commandes
    </button>
    <button
      type="button"
      className="admin-secondary-button"
      onClick={handleEnablePushNotifications}
      disabled={pushPending || pushEnabled}
    >
      {pushEnabled ? "Notifications push activées" : pushPending ? "Activation..." : "Activer notifications push"}
    </button>
    <p className="admin-hint">
      Commandes passées avec le commercial {currentUserName}.
    </p>
  </div>
)}
          {!isCommercialUser && !isSuperviseur && (
            <div className="admin-hero-actions">
             
              <button
                type="button"
                className="admin-secondary-button"
                onClick={handleEnablePushNotifications}
                disabled={pushPending || pushEnabled}
              >
                {pushEnabled ? "Notifications push activées" : pushPending ? "Activation..." : "Activer notifications push"}
              </button>
            </div>
          )}
          {!isSuperviseur && pushStatus && (
            <p className="admin-hint" style={{ marginTop: 10 }}>
              {pushStatus}
            </p>
          )}
        </div>
      </section>

      {visiblePanels.length > 0 ? (
        <section className="admin-actions-wrapper">
          <div className="admin-action-grid">
            {visiblePanels.map((panel) => (
              <button
                key={panel.id}
                type="button"
                className={`admin-action-button${activePanel === panel.id ? " is-active" : ""}`}
                onClick={() => setActivePanel(panel.id)}
              >
                <strong>
                  {panel.label}
                  {panel.id === "accounts" && pendingAccounts.length > 0 && (
                    <span className="admin-pending-badge">{pendingAccounts.length}</span>
                  )}
                </strong>
                <span>{panel.description}</span>
              </button>
            ))}
          </div>

          <section className="admin-content-panel" ref={contentPanelRef}>
            <div className="admin-content-header">
              <h2>{activeConfig?.title || "Actions disponibles"}</h2>
              <p>
                {activeConfig?.description ||
                  "Selectionnez un bouton pour ouvrir le panneau correspondant."}
              </p>
            </div>

            <div className="admin-content-body">{renderPanelContent()}</div>
          </section>
        </section>
      ) : (
        <section className="admin-actions-wrapper">
          <div className="admin-simple-card admin-restricted-card">
            <p>
              {isCommercialUser
                ? "Les commerciaux utilisent la page de vente en gros pour suivre leurs demandes."
                : "Acces reserve aux administrateurs."}
            </p>
            {isCommercialUser && (
              <button
                type="button"
                className="admin-primary-button"
                onClick={() => navigate("/commercial")}
              >
                Acceder a la vente en gros
              </button>
            )}
          </div>
        </section>
      )}
    </main>
  );
}

export default AdminDashboard;
