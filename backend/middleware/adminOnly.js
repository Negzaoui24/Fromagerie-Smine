const adminOnly = (req, res, next) => {
  if (!req.user || !["admin", "super_admin"].includes(req.user.role)) {
    return res.status(403).json({
      status: "forbidden",
      msg: "Accès réservé aux administrateurs."
    });
  }
  return next();
};

module.exports = adminOnly;
