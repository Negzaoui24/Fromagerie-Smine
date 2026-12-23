import axios from "axios";

export const API_BASE_URL = process.env.REACT_APP_API_URL || "http://localhost:5000";

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true
});

api.defaults.withCredentials = true;

export const publicApi = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: false
});

publicApi.interceptors.request.use((config) => {
  config.headers = config.headers || {};
  if (typeof config.headers.delete === "function") {
    config.headers.delete("Authorization");
    config.headers.delete("Content-Type");
  }
  delete config.headers.Authorization;
  delete config.headers.authorization;
  delete config.headers["Content-Type"];
  delete config.headers["content-type"];
  return config;
});

const publicGetRequests = new Map();

export const getPublic = (url, config = {}) => {
  const requestUrl = new URL(url, API_BASE_URL).href;
  if (publicGetRequests.has(requestUrl)) {
    return publicGetRequests.get(requestUrl);
  }

  const releaseRequest = () => {
    if (publicGetRequests.get(requestUrl) === request) {
      publicGetRequests.delete(requestUrl);
    }
  };
  const request = publicApi.get(url, config).finally(() => {
    config.signal?.removeEventListener("abort", releaseRequest);
    releaseRequest();
  });
  publicGetRequests.set(requestUrl, request);
  config.signal?.addEventListener("abort", releaseRequest, { once: true });
  return request;
};

api.interceptors.request.use((config) => {
  config.headers = config.headers || {};
  const isPublicAuthRequest = /\/users\/(?:register|login)\/?(?:[?#].*)?$/.test(config.url || "");
  if (config.skipAuth || isPublicAuthRequest) {
    if (typeof config.headers.delete === "function") {
      config.headers.delete("Authorization");
    }
    delete config.headers.Authorization;
    delete config.headers.authorization;
    return config;
  }

  const token = localStorage.getItem("token");
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    const request = response.config || {};
    const method = (request.method || "get").toLowerCase();
    if (method !== "get") {
      const requestUrl = new URL(request.url || "", request.baseURL || API_BASE_URL);
      if (/\/(?:produits|categories|subcategories)(?:\/|$)/.test(requestUrl.pathname) ||
        /\/settings\/hero-media(?:\/|$)/.test(requestUrl.pathname)) {
        window.dispatchEvent(new CustomEvent("catalog:invalidate", {
          detail: { heroMedia: /\/settings\/hero-media(?:\/|$)/.test(requestUrl.pathname) }
        }));
      }
    }
    return response;
  },
  (error) => {
    const request = error.config || {};
    const isPublicAuthRequest = /\/users\/(?:register|login)\/?(?:[?#].*)?$/.test(request.url || "");
    if (
      error.response?.status === 401 &&
      !request.skipAuth &&
      !isPublicAuthRequest &&
      localStorage.getItem("token")
    ) {
      window.dispatchEvent(new Event("auth:session-expired"));
    }
    return Promise.reject(error);
  }
);

export const buildApiUrl = (path = "") => `${API_BASE_URL}${path}`;

export default api;
