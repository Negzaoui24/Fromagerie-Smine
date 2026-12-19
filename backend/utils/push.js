const webpush = require("web-push");
const PushSubscription = require("../models/PushSubscription");
const User = require("../models/User");

const vapidPublicKey = process.env.VAPID_PUBLIC_KEY;
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY;
const vapidEmail = process.env.VAPID_EMAIL;

if (!vapidPublicKey || !vapidPrivateKey || !vapidEmail) {
  console.warn("[push] VAPID variables manquantes. Configurez VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY et VAPID_EMAIL.");
}

if (vapidPublicKey && vapidPrivateKey && vapidEmail) {
  webpush.setVapidDetails(`mailto:${vapidEmail}`, vapidPublicKey, vapidPrivateKey);
}

const saveSubscription = async (subscription, userId) => {
  try {
    await PushSubscription.findOneAndUpdate(
      { endpoint: subscription.endpoint },
      { $set: { ...subscription, userId } },
      { upsert: true, new: true }
    );
    console.log("[push] Abonnement admin enregistré en base");
  } catch (error) {
    console.error("[push] Impossible d'enregistrer l'abonnement admin:", error);
    throw error;
  }
};

const loadSubscription = async () => {
  try {
    const sub = await PushSubscription.findOne().sort({ createdAt: -1 });
    return sub;
  } catch (error) {
    console.error("[push] Impossible de lire l'abonnement admin:", error);
    return null;
  }
};

const notifyAdminPush = async (order) => {
  if (!vapidPublicKey || !vapidPrivateKey || !vapidEmail) {
    console.warn("[push] VAPID non configuré, notification push non envoyée.");
    return;
  }

  const subscription = await loadSubscription();
  if (!subscription) {
    console.warn("[push] Aucun abonnement admin disponible pour envoyer la notification.");
    return;
  }

  const total = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const payload = JSON.stringify({
    title: "Nouvelle commande",
    body: `Client: ${order.customerName}, Total: ${total} FCFA`,
    icon: "/logo192.png",
    data: {
      url: `/admin/dashboard?panel=orders&orderId=${order._id}`
    }
  });

  try {
    await webpush.sendNotification(subscription, payload);
    console.log(`[push] Notification envoyée à l'admin pour la commande ${order._id}`);
  } catch (err) {
    console.error("[push] Erreur envoi notification admin:", err);
  }
};

const notifyCommercialPush = async (notification) => {
  if (!vapidPublicKey || !vapidPrivateKey || !vapidEmail) {
    console.warn("[push] VAPID non configuré, notification commerciale non envoyée.");
    return;
  }

  try {
    const subscriptions = await PushSubscription.find({ userId: notification.recipient });
    if (subscriptions.length === 0) {
      console.warn("[push] Aucun abonnement disponible pour le commercial destinataire.");
      return;
    }

    const orderId = notification.data?.orderId;
    const notificationId = notification._id;
    const query = new URLSearchParams({
      panel: "orders",
      notificationId: String(notificationId)
    });
    if (orderId) query.set("orderId", String(orderId));

    const payload = JSON.stringify({
      title: notification.title,
      body: notification.message,
      icon: "/logo192.png",
      data: {
        url: `/commercial?${query.toString()}`,
        notificationId: String(notificationId),
        orderId: orderId ? String(orderId) : undefined
      }
    });
    const results = await Promise.allSettled(
      subscriptions.map((subscription) => webpush.sendNotification(subscription, payload))
    );
    results.forEach((result) => {
      if (result.status === "rejected") {
        console.error("[push] Erreur envoi notification au commercial:", result.reason);
      }
    });
  } catch (error) {
    console.error("[push] Erreur préparation notification commerciale:", error);
  }
};

const notifyNewAccountRequestPush = async (user) => {
  if (!vapidPublicKey || !vapidPrivateKey || !vapidEmail) {
    console.warn("[push] VAPID non configuré, notification de demande de compte non envoyée.");
    return;
  }

  try {
    const admins = await User.find({ role: { $in: ["admin", "super_admin"] } }).select("_id");
    if (admins.length === 0) return;

    const subscriptions = await PushSubscription.find({
      userId: { $in: admins.map((admin) => admin._id) }
    });
    if (subscriptions.length === 0) {
      console.warn("[push] Aucun abonnement admin disponible pour les demandes de compte.");
      return;
    }

    const payload = JSON.stringify({
      title: "Nouvelle demande de compte",
      body: `${user.username} (${user.email}) a soumis une demande de compte.`,
      icon: "/logo192.png",
      data: { url: "/admin/dashboard?panel=users" }
    });
    const results = await Promise.allSettled(
      subscriptions.map((subscription) => webpush.sendNotification(subscription, payload))
    );
    results.forEach((result) => {
      if (result.status === "rejected") {
        console.error("[push] Erreur envoi notification de demande de compte:", result.reason);
      }
    });
  } catch (error) {
    console.error("[push] Erreur préparation notification de demande de compte:", error);
  }
};

module.exports = {
  saveSubscription,
  notifyAdminPush,
  notifyCommercialPush,
  notifyNewAccountRequestPush,
  vapidPublicKey
};