const CACHE_NAME = "fromagerie-smine-cache-v5";
const CLOUDINARY_MAX_AGE = 60 * 24 * 60 * 60 * 1000;
const CLOUDINARY_MAX_ENTRIES = 300;
const CLOUDINARY_CACHE_TIME_PARAM = "__fromagerie_cached_at";
const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/manifest.json",
  "/logo192.png",
  "/logo512.png",
  "/favicon.ico"
];

const isApiRequest = (url) => {
  const pathname = url.pathname.startsWith("/api/") ? url.pathname.slice(4) : url.pathname;
  return ["users", "categories", "subcategories", "produits", "commercial-clients", "orders", "notifications", "push", "settings"]
    .some((path) => pathname === `/${path}` || pathname.startsWith(`/${path}/`));
};

const isCloudinaryImage = (url) =>
  url.hostname === "res.cloudinary.com" &&
  url.pathname.includes("/image/upload/") &&
  !url.pathname.includes("/video/upload/");

const getCloudinaryCacheTime = (request) => {
  const cachedUrl = new URL(request.url);
  const cachedAt = Number(cachedUrl.searchParams.get(CLOUDINARY_CACHE_TIME_PARAM));
  return Number.isFinite(cachedAt) ? cachedAt : 0;
};

const getCanonicalUrl = (request) => {
  const url = new URL(request.url);
  url.searchParams.delete(CLOUDINARY_CACHE_TIME_PARAM);
  return url.href;
};

const trimCloudinaryCache = async (cache) => {
  const now = Date.now();
  const imageRequests = (await cache.keys()).filter((request) =>
    isCloudinaryImage(new URL(request.url))
  );
  const activeRequests = [];

  await Promise.all(imageRequests.map(async (request) => {
    if (now - getCloudinaryCacheTime(request) > CLOUDINARY_MAX_AGE) {
      await cache.delete(request);
    } else {
      activeRequests.push(request);
    }
  }));

  activeRequests.sort((left, right) =>
    getCloudinaryCacheTime(left) - getCloudinaryCacheTime(right)
  );
  const excessCount = Math.max(0, activeRequests.length - CLOUDINARY_MAX_ENTRIES);
  await Promise.all(activeRequests.slice(0, excessCount).map((request) => cache.delete(request)));
};

const cloudinaryImageCacheFirst = async (request) => {
  const cache = await caches.open(CACHE_NAME);
  const canonicalUrl = getCanonicalUrl(request);
  const cachedRequests = (await cache.keys())
    .filter((cachedRequest) =>
      isCloudinaryImage(new URL(cachedRequest.url)) &&
      getCanonicalUrl(cachedRequest) === canonicalUrl &&
      Date.now() - getCloudinaryCacheTime(cachedRequest) <= CLOUDINARY_MAX_AGE
    )
    .sort((left, right) => getCloudinaryCacheTime(right) - getCloudinaryCacheTime(left));

  if (cachedRequests.length > 0) {
    return cache.match(cachedRequests[0]);
  }

  const response = await fetch(request);
  if (response && (response.ok || response.type === "opaque")) {
    const cacheUrl = new URL(request.url);
    cacheUrl.searchParams.set(CLOUDINARY_CACHE_TIME_PARAM, String(Date.now()));
    await cache.put(new Request(cacheUrl.href, request), response.clone());
    await trimCloudinaryCache(cache);
  }
  return response;
};

const isStaticAsset = (url) => {
  return url.origin === self.location.origin && (url.pathname.startsWith("/static/") || /\.(?:js|css|png|jpg|jpeg|svg|webp|ico|json)$/i.test(url.pathname));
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

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      )
    )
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

  if (url.origin !== self.location.origin) {
    if (isCloudinaryImage(url)) {
      event.respondWith(cloudinaryImageCacheFirst(request));
    }
    return;
  }

  if (url.pathname.startsWith("/api/") || isApiRequest(url)) {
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

  if (request.destination === "font") {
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
