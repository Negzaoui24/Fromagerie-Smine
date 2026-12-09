const authMiddleware = require("./authMiddleware");

const supervisorAllowedRoutes = [
  { method: "GET", path: "/orders" },
  { method: "GET", path: "/users" },
  { method: "GET", path: "/users/commercials" },
  { method: "POST", path: "/users/logout" }
];

const normalizePath = (path) => path.replace(/\/+$/, "") || "/";

const supervisorReadOnly = (req, res, next) => {
  const requestPath = normalizePath(req.path);
  const isPublicAuthRoute =
    req.method === "POST" &&
    ["/users/register", "/users/login"].includes(requestPath);
  if (isPublicAuthRoute) {
    return next();
  }

  return authMiddleware.optional(req, res, () => {
    if (req.user?.role !== "superviseur") {
      return next();
    }

    const isAllowed = supervisorAllowedRoutes.some(
      (route) => route.method === req.method && route.path === requestPath
    );
    if (isAllowed) {
      return next();
    }

    return res.status(403).json({
      status: "forbidden",
      msg: "Accès interdit : le compte superviseur dispose d'un accès en lecture seule."
    });
  });
};

module.exports = supervisorReadOnly;
