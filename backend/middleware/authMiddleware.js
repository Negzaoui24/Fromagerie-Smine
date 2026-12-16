const jwt = require("jsonwebtoken");
const config = require("config");
const User = require("../models/User");

const parseCookies = (cookieHeader = "") =>
  cookieHeader.split(";").reduce((cookies, cookie) => {
    const [name, ...rest] = cookie.split("=");
    if (!name) return cookies;
    cookies[name.trim()] = decodeURIComponent(rest.join("=").trim());
    return cookies;
  }, {});

const getRequestToken = (req) => {
  const headerToken = req.headers.authorization?.split(" ")[1];
  const cookies = parseCookies(req.headers.cookie || "");
  return headerToken || cookies.auth_token;
};

const verifyAndLoadUser = async (token) => {
  const JWT_SECRET = process.env.JWT_SECRET || config.get("jwtSecret");
  const decoded = jwt.verify(token, JWT_SECRET);
  if (!decoded.id || decoded.type === "reset") {
    throw new Error("Token invalide.");
  }

  const user = await User.findById(decoded.id).select("role email username accountStatus");
  if (!user) {
    throw new Error("Utilisateur non trouvé.");
  }

  if (!["admin", "super_admin"].includes(user.role)) {
    const accountStatus = user.accountStatus || "approved";
    if (accountStatus === "pending") {
      const error = new Error("Votre compte est en attente d'approbation par l'administrateur");
      error.statusCode = 403;
      throw error;
    }
    if (accountStatus === "rejected") {
      const error = new Error("Votre demande de compte a été refusée");
      error.statusCode = 403;
      throw error;
    }
  }

  return {
    ...decoded,
    role: user.role,
    email: user.email,
    name: user.username
  };
};

const authMiddleware = async (req, res, next) => {
  if (req.user) {
    return next();
  }

  console.log("[authMiddleware] Checking token...");
  try {
    const token = getRequestToken(req);
    if (!token) {
      return res.status(401).json({ message: "Accès refusé. Aucun token fourni.", status: "notok" });
    }

    req.user = await verifyAndLoadUser(token);
    console.log("[authMiddleware] Token verified successfully:", { id: req.user.id, role: req.user.role });
    return next();
  } catch (err) {
    console.error("[authMiddleware] Token verification failed:", err.message);
    return res.status(err.statusCode || 401).json({
      message: err.message || "Token invalide.",
      status: "notok",
      error: err.message
    });
  }
};

authMiddleware.optional = async (req, res, next) => {
  if (req.user) {
    return next();
  }
  const hasAuthorizationHeader = Boolean(req.headers.authorization);
  const hasAuthCookie = /(?:^|;)\s*auth_token=/.test(req.headers.cookie || "");
  if (!hasAuthorizationHeader && !hasAuthCookie) {
    return next();
  }

  try {
    const token = getRequestToken(req);
    if (token) {
      req.user = await verifyAndLoadUser(token);
    }
  } catch (err) {
    console.error("[authMiddleware] Optional token ignored:", err.message);
  }
  return next();
};

module.exports = authMiddleware;
