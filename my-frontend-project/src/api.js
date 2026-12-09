import axios from "axios";

export const API_BASE_URL = process.env.REACT_APP_API_URL || "http://localhost:5000";

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true
});

api.defaults.withCredentials = true;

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

export const buildApiUrl = (path = "") => `${API_BASE_URL}${path}`;

export default api;
