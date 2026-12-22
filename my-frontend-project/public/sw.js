const CACHE_NAME = "fromagerie-smine-cache-v4";
const API_CACHE = "fromagerie-smine-api-cache-v1";
const CLOUDINARY_IMAGE_CACHE = "fromagerie-smine-cloudinary-images-v1";
const CLOUDINARY_IMAGE_MAX_AGE = 60 * 24 * 60 * 60 * 1000;
const CLOUDINARY_IMAGE_MAX_ENTRIES = 300;
const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/manifest.json",
  "/logo192.png",
  "/logo512.png",
  "/favicon.ico"
];

const getApiPath = (pathname) =>
  pathname.startsWith("/api/") ? pathname.slice(4) : pathname;

const isApiRequest = (url) => {
  const pathname = getApiPath(url.pathname);
  return ["users", "categories", "subcategories", "produits", "commercial-clients", "orders", "notifications", "push", "stripe", "settings"]
    .some((path) => pathname === `/${path}` || pathname.startsWith(`/${path}/`));
};

const isUncachedApiRequest = (url) => {
  const pathname = getApiPath(url.pathname);
  return ["/produits", "/settings", "/users", "/notifications"]
    .some((path) => pathname === path || pathname.startsWith(`${path}/`));
};

const isStaticAsset = (url) => {
  return url.origin === self.location.origin && (url.pathname.startsWith("/static/") || /\.(?:js|css|png|jpg|jpeg|svg|webp|ico|json)$/i.test(url.pathname));
};

const pruneCloudinaryImageCache = async () => {
  const cache = await caches.open(CLOUDINARY_IMAGE_CACHE);
  const entries = await Promise.all(
    (await cache.keys()).map(async (key) => {
      const response = await cache.match(key);
      return {
        key,
        cachedAt: Number(response?.headers.get("x-fromagerie-cached-at")) || 0
      };
    })
  );
  const now = Date.now();
  const expiredEntries = entries.filter((entry) => now - entry.cachedAt >= CLOUDINARY_IMAGE_MAX_AGE);
  await Promise.all(expiredEntries.map((entry) => cache.delete(entry.key)));

  const remainingEntries = entries
    .filter((entry) => !expiredEntries.includes(entry))
    .sort((left, right) => left.cachedAt - right.cachedAt);
  const overflow = remainingEntries.slice(0, Math.max(0, remainingEntries.length - CLOUDINARY_IMAGE_MAX_ENTRIES));
  await Promise.all(overflow.map((entry) => cache.delete(entry.key)));
};

const cacheFirst = async (request) => {
  const cache = await caches.open(CACHE_NAME);
  const cachedResponse = await cache.match(request);
  if (cachedResponse) {
    return cachedResponse;
  }
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    console.warn("cacheFirst: fetch a échoué pour", request.url, error);
    return new Response("", { status: 503, statusText: "Service Unavailable" });
  }
};

const networkFirst = async (request, cacheName = CACHE_NAME) => {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      cache.put(request, response.clone());
      return response;
    }
    throw new Error("Fetch failed");
  } catch (error) {
    const cachedResponse = await cache.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }
    return new Response("Offline", {
      status: 503,
      statusText: "Service Unavailable",
      headers: { "Content-Type": "text/plain" },
    });
  }
};

const cacheFirstCloudinaryImage = async (request) => {
  const cache = await caches.open(CLOUDINARY_IMAGE_CACHE);
  const cachedResponse = await cache.match(request);
  if (cachedResponse) {
    const cachedAt = Number(cachedResponse.headers.get("x-fromagerie-cached-at"));
    if (Number.isFinite(cachedAt) && Date.now() - cachedAt < CLOUDINARY_IMAGE_MAX_AGE) {
      return cachedResponse;
    }
    await cache.delete(request);
  }

  const response = await fetch(request);
  if (!response.ok || response.type === "opaque") return response;

  try {
    const headers = new Headers(response.headers);
    headers.set("x-fromagerie-cached-at", String(Date.now()));
    await cache.put(request, new Response(response.clone().body, {
      status: response.status,
      statusText: response.statusText,
      headers
    }));
    await pruneCloudinaryImageCache();
  } catch (error) {
    console.warn("Impossible de conserver cette image Cloudinary dans le cache :", error);
  }
  return response;
};

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      caches.keys().then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((name) =>
              name !== CACHE_NAME &&
              name !== API_CACHE &&
              name !== CLOUDINARY_IMAGE_CACHE
            )
            .map((name) => caches.delete(name))
        )
      ),
      caches.open(API_CACHE).then((cache) =>
        cache.keys().then((requests) =>
          Promise.all(
            requests
              .filter((request) => isUncachedApiRequest(new URL(request.url)))
              .map((request) => cache.delete(request))
          )
        )
      ),
      pruneCloudinaryImageCache()
    ])
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== "GET") {
    return;
  }

  if (url.hostname === "api.cloudinary.com") {
    return;
  }

  if (
    url.hostname === "res.cloudinary.com" &&
    request.destination === "image"
  ) {
    event.respondWith(cacheFirstCloudinaryImage(request));
    return;
  }

  if (url.origin !== self.location.origin) {
    return;
  }

  if (isApiRequest(url)) {
    if (isUncachedApiRequest(url)) {
      return;
    }
    event.respondWith(networkFirst(request, API_CACHE));
    return;
  }

  if (request.headers.get("accept")?.includes("text/html")) {
    event.respondWith(networkFirst(request));
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (request.destination === "image" || request.destination === "font") {
    event.respondWith(cacheFirst(request));
    return;
  }
});

const notifyClientsToSync = async () => {
  const clients = await self.clients.matchAll({ includeUncontrolled: true });
  return Promise.all(
    clients.map((client) =>
      client.postMessage({
        type: "sync-offline-actions",
      })
    )
  );
};

self.addEventListener("sync", (event) => {
  if (event.tag === "fromagerie-smine-sync") {
    event.waitUntil(notifyClientsToSync());
  }
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "Nouvelle notification",
    body: "Vous avez une nouvelle notification.",
    icon: "/logo192.png",
    data: { url: "/" }
  };

  if (event.data) {
    try {
      payload = event.data.json();
    } catch (err) {
      payload.body = event.data.text();
    }
  }

  const options = {
    body: payload.body,
    icon: payload.icon || "/logo192.png",
    badge: payload.badge || "/favicon.ico",
    data: payload.data || { url: "/" },
    vibrate: [100, 50, 100]
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const notificationData = event.notification.data || {};
  const targetUrl = new URL(notificationData.url || "/", self.location.origin);
  if (targetUrl.origin !== self.location.origin) {
    targetUrl.href = new URL("/", self.location.origin).href;
  }
  const message = {
    type: "navigate-to-notification",
    url: `${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`,
    notificationId:
      notificationData.notificationId || targetUrl.searchParams.get("notificationId")
  };

  event.waitUntil(
    self.clients.matchAll({ includeUncontrolled: true, type: "window" }).then(async (clientList) => {
      const existingClient = clientList.find((client) => {
        try {
          return new URL(client.url).origin === self.location.origin;
        } catch (error) {
          return false;
        }
      });
      if (existingClient) {
        existingClient.postMessage(message);
        return existingClient.focus();
      }
      return self.clients.openWindow(targetUrl.href);
    })
  );
});
