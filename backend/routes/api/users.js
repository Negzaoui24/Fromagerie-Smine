const router = require("express").Router();
const bcrypt = require("bcryptjs");
const config = require("config");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../../models/User");
const Notification = require("../../models/Notification");
const authMiddleware = require("../../middleware/authMiddleware")
const SUPER_ADMIN_EMAILS = [
    "oussama.negzaoui24@gmail.com"
    
];
const VALID_USER_ROLES = ["user", "gros", "commercial", "admin", "super_admin", "superviseur"];
const RESTRICTED_CREATION_ROLES = ["admin", "super_admin", "commercial", "superviseur"];
const isAdminRole = (role) => ["admin", "super_admin"].includes(role);
const JWT_SECRET = process.env.JWT_SECRET || (config.has && config.has("jwtSecret") ? config.get("jwtSecret") : "dev_jwt_secret");
const TOKEN_EXPIRE = process.env.TOKEN_EXPIRE || (config.has && config.has("tokenExpire") ? config.get("tokenExpire") : "1d");
// @route POST api/users
// @desc Register new user
// @access Public
router.post("/register", async (req, res) => {
    // Destructure required fields from req.body
const { username, email, password, role, phone, address, fiscalId } = req.body;
    const requestedRole = role || "user";

    if (!VALID_USER_ROLES.includes(requestedRole)) {
        return res.status(400).send({ status: "notok", msg: "Rôle utilisateur invalide." });
    }

    if (RESTRICTED_CREATION_ROLES.includes(requestedRole)) {
        const token = req.headers.authorization?.split(" ")[1];

        if (!token) {
            return res.status(401).send({
                status: "notauthorized",
                msg: "Acces refuse. Authentification requise pour creer ce type d'utilisateur."
            });
        }

        try {
            const decoded = jwt.verify(token, JWT_SECRET);
            if (!decoded.id || decoded.type === "reset") {
                return res.status(401).send({ status: "invalidtoken", msg: "Token invalide." });
            }
            const currentUser = await User.findById(decoded.id);

            if (!currentUser) {
                return res.status(403).send({
                    status: "forbidden",
                    msg: "Utilisateur non trouve."
                });
            }

            if (requestedRole === "superviseur" && !isAdminRole(currentUser.role)) {
                return res.status(403).send({
                    status: "forbidden",
                    msg: "Seuls les administrateurs peuvent créer un superviseur."
                });
            }

            // Seuls les super admins peuvent créer d'autres super admins
            if (requestedRole === "super_admin" && !SUPER_ADMIN_EMAILS.includes(currentUser.email)) {
                return res.status(403).send({
                    status: "forbidden",
                    msg: "Seuls les super admins peuvent créer d'autres super admins."
                });
            }

            // Les super admins et admins peuvent créer des admins normaux
            if (requestedRole === "admin" && !["admin", "super_admin"].includes(currentUser.role) && !SUPER_ADMIN_EMAILS.includes(currentUser.email)) {
                return res.status(403).send({
                    status: "forbidden",
                    msg: "Seuls les admins peuvent ajouter d'autres admins."
                });
            }

            if (requestedRole === "commercial" && !["admin", "super_admin"].includes(currentUser.role) && !SUPER_ADMIN_EMAILS.includes(currentUser.email)) {
                return res.status(403).send({
                    status: "forbidden",
                    msg: "Seuls les admins peuvent ajouter des commerciaux."
                });
            }
        } catch (err) {
            return res.status(401).send({
                status: "invalidtoken",
                msg: "Token invalide."
            });
        }
    }

    // Check if any required fields are missing
    if (!username || !email || !password || (!RESTRICTED_CREATION_ROLES.includes(requestedRole) && !fiscalId)) {
      return res
        .status(400)
        .send({ status: "notok", msg: "Veuillez remplir tous les champs obligatoires, y compris la matricule fiscale." });
    }
    // Check if email already exists
    User.findOne({ email: email })
        .then((user) => {
            if (user) {
                return res
                    .status(400)
                    .send({ status: "notokmail", msg: "Email already exists" });
            }
            // Create a new user instance
                const accountStatus = RESTRICTED_CREATION_ROLES.includes(requestedRole) ? "approved" : "pending";
            const newUser = new User({
                    username,
                    email,
                    password,
                    role: requestedRole,
                    phone: phone || "",
                    address: address || "",
                    fiscalId: fiscalId || "",
                    accountStatus
                });
            // Generate salt and hash password
            bcrypt.genSalt(10, (err, salt) => {
                if (err) {
                    return res
                        .status(500)
                        .send({ status: "error", msg: "Internal server error" });
                }
                bcrypt.hash(newUser.password, salt, (err, hash) => {
                    if (err) {
                        return res
                            .status(500)
                            .send({ status: "error", msg: "Internal server error" });
                    }
                    // Replace plain password with hashed password
                    newUser.password = hash;
                    // Save the user to the database
                    newUser
                        .save()
                        .then(async (user) => {
                            if (user.accountStatus !== "approved") {
                                try {
                                    const admins = await User.find({ role: { $in: ["admin", "super_admin"] } }).select("_id username email");
                                    const notifications = admins.map((admin) => ({
                                        recipient: admin._id,
                                        title: "Nouvelle demande de création de compte client",
                                        message: `Un nouveau client (${user.username}) a demandé un compte. Veuillez l'approuver.`,
                                        data: {
                                            userId: user._id,
                                            username: user.username,
                                            email: user.email,
                                            accountStatus: user.accountStatus
                                        }
                                    }));
                                    if (notifications.length > 0) {
                                        await Notification.insertMany(notifications);
                                    }
                                } catch (notificationError) {
                                    console.error("Erreur creation notification admin:", notificationError);
                                }
                            }
                            if (user.accountStatus === "approved") {
                                jwt.sign({ id: user.id, name: user.username, role: user.role },
                                    JWT_SECRET, { expiresIn: TOKEN_EXPIRE },
                                    (err, token) => {
                                        if (err) {
                                            return res
                                                .status(500)
                                                .send({ status: "error", msg: "Internal server error" });
                                        }
                                        res
                                            .status(200)
                                            .send({
                                                status: "ok",
                                                msg: "Successfully registered",
                                                token,
                                                user,
                                            });
                                    }
                                );
                            } else {
                                res.status(200).send({
                                    status: "pending",
                                    msg: "Votre demande de creation de compte a ete envoyee. Elle doit etre approuvee par un administrateur.",
                                    user
                                });
                            }
                        })
                        .catch((err) => {
                            return res
                                .status(500)
                                .send({ status: "error", msg: "Internal server error" });
                        });
                });
            });
        })
        .catch((err) => {
            return res
                .status(500)
                .send({ status: "error", msg: "Internal server error" });
        });
});
router.get("/", authMiddleware, async (req, res) => {
  try {
    console.log("[GET /users] req.user:", req.user);
    const currentUser = await User.findById(req.user.id);
    console.log("[GET /users] currentUser found:", !!currentUser);

    if (currentUser?.role === "superviseur") {
      const clients = await User.find({ role: "user" })
        .select("_id username accountStatus createdAt");
      return res.status(200).json({ status: "ok", users: clients });
    }

    if (!currentUser || (!isAdminRole(currentUser.role) && !SUPER_ADMIN_EMAILS.includes(currentUser.email))) {
      console.log("[GET /users] Forbidden - user not admin");
      return res.status(403).json({ status: "forbidden", msg: "Accès interdit." });
    }

    const users = await User.find().select("-password");
    console.log("[GET /users] Found users:", users.length);
    res.status(200).json({ status: "ok", users });
  } catch (err) {
    console.error("Erreur recuperation utilisateurs:", err);
    res.status(500).json({ status: "error", msg: "Erreur serveur lors de la lecture des utilisateurs." });
  }
});

router.put("/:id", authMiddleware, async (req, res) => {
  try {
    const currentUser = await User.findById(req.user.id);
    if (currentUser?.role === "superviseur") {
      return res.status(403).json({ status: "forbidden", msg: "Le compte superviseur est en lecture seule." });
    }
    if (!currentUser || (!isAdminRole(currentUser.role) && !SUPER_ADMIN_EMAILS.includes(currentUser.email))) {
      return res.status(403).json({ status: "forbidden", msg: "Accès interdit." });
    }

    const updatePayload = {};
    const { username, email, role, accountStatus } = req.body;
    if (username) updatePayload.username = username;
    if (email) updatePayload.email = email;
    if (role !== undefined) {
      if (!VALID_USER_ROLES.includes(role)) {
        return res.status(400).json({ status: "notok", msg: "Rôle utilisateur invalide." });
      }
      if (role === "superviseur" && !isAdminRole(currentUser.role)) {
        return res.status(403).json({ status: "forbidden", msg: "Seuls les administrateurs peuvent attribuer le rôle superviseur." });
      }
      updatePayload.role = role;
    }
    if (accountStatus && ["pending", "approved", "rejected"].includes(accountStatus)) {
      updatePayload.accountStatus = accountStatus;
    }

    const updatedUser = await User.findByIdAndUpdate(req.params.id, updatePayload, { new: true }).select("-password");
    if (!updatedUser) {
      return res.status(404).json({ status: "notok", msg: "Utilisateur non trouve." });
    }

    res.status(200).json({ status: "ok", user: updatedUser });
  } catch (err) {
    console.error("Erreur mise a jour utilisateur:", err);
    res.status(500).json({ status: "error", msg: "Erreur serveur lors de la mise a jour." });
  }
});

router.delete("/:id", authMiddleware, async (req, res) => {
  try {
    const currentUser = await User.findById(req.user.id);
    if (currentUser?.role === "superviseur") {
      return res.status(403).json({ status: "forbidden", msg: "Le compte superviseur est en lecture seule." });
    }
    if (!currentUser || (!isAdminRole(currentUser.role) && !SUPER_ADMIN_EMAILS.includes(currentUser.email))) {
      return res.status(403).json({ status: "forbidden", msg: "Accès interdit." });
    }

    if (req.params.id === currentUser.id) {
      return res.status(400).json({ status: "notok", msg: "Vous ne pouvez pas supprimer votre propre compte." });
    }

    const deletedUser = await User.findByIdAndDelete(req.params.id);
    if (!deletedUser) {
      return res.status(404).json({ status: "notok", msg: "Utilisateur non trouve." });
    }

    res.status(200).json({ status: "ok", msg: "Utilisateur supprime." });
  } catch (err) {
    console.error("Erreur suppression utilisateur:", err);
    res.status(500).json({ status: "error", msg: "Erreur serveur lors de la suppression." });
  }
});
router.get("/commercials", async (req, res) => {
  try {
    const commercials = await User.find({ role: "commercial" }).select(
      "username email"
    );
    res.status(200).json({ status: "ok", commercials });
  } catch (err) {
    console.error("Erreur recuperation commerciaux:", err);
    res.status(500).json({ status: "error", msg: "Erreur serveur lors de la lecture des commerciaux." });
  }
});
router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  try {
    // Vérifier que les identifiants sont fournis
    if (!email || !password) {
      return res.status(400).json({ 
        message: "Email et mot de passe requis", 
        msg: "Email et mot de passe requis" 
      });
    }

    // Vérifier la connexion MongoDB
    if (mongoose.connection.readyState !== 1) {
      console.warn("⚠️  MongoDB pas connecté (state: " + mongoose.connection.readyState + "), tentative de reconnexion...");
      return res.status(503).json({ 
        message: "Service temporairement indisponible", 
        msg: "Veuillez réessayer dans quelques secondes" 
      });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ 
        message: "Utilisateur non trouvé", 
        msg: "Utilisateur non trouvé" 
      });
    }

    const accountStatus = user.accountStatus || "approved";
    console.log(`[login] User account status: ${accountStatus}`);
    if (accountStatus !== "approved") {
      return res.status(403).json({ 
        message: "Compte non approuve", 
        msg: accountStatus === "rejected" ? "Votre demande a ete refusee." : "Votre compte est en attente d'approbation par un administrateur." 
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ 
        message: "Mot de passe incorrect", 
        msg: "Mot de passe incorrect" 
      });
    }

    const token = jwt.sign(
      { id: user._id, name: user.username, role: user.role },
      JWT_SECRET,
      { expiresIn: TOKEN_EXPIRE }
    );

    const cookieOptions = {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      maxAge: 24 * 60 * 60 * 1000,
      path: "/"
    };

    res.cookie("auth_token", token, cookieOptions);
    res.cookie("auth_state", "true", { ...cookieOptions, httpOnly: false });
    res.cookie("user_role", user.role, { ...cookieOptions, httpOnly: false });
    res.cookie("user_name", user.username, { ...cookieOptions, httpOnly: false });
    res.cookie("user_email", user.email, { ...cookieOptions, httpOnly: false });

    res.json({
      message: "Connexion réussie",
      msg: "Connexion réussie",
      token,
      username: user.username,
      email: user.email,
      role: user.role,
    });
  } catch (err) {
    console.error("❌ Erreur login:", err.message);
    console.error("Stack:", err.stack);
    res.status(500).json({ 
      message: "Erreur serveur", 
      msg: "Erreur serveur: " + err.message 
    });
  }
});

router.post("/logout", authMiddleware, (req, res) => {
  res.clearCookie("auth_token", { path: "/" });
  res.clearCookie("auth_state", { path: "/" });
  res.clearCookie("user_role", { path: "/" });
  res.clearCookie("user_name", { path: "/" });
  res.clearCookie("user_email", { path: "/" });
  res.json({ status: "ok", msg: "Déconnecté." });
});

router.get("/me", authMiddleware, (req, res) => {
  res.json({
    status: "ok",
    user: {
      id: req.user.id,
      name: req.user.name,
      role: req.user.role,
      email: req.user.email
    }
  });
});

router.get("/home", authMiddleware, (req, res) => {
  res.json({ msg: `Bienvenue ${req.user.name}! sur la page Home.` });
});

// @route GET api/users/profile/me
// @desc Get current user profile
// @access Private
router.get("/profile/me", authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("-password");
    if (!user) {
      return res.status(404).json({ status: "notok", msg: "Utilisateur non trouvé." });
    }
    res.status(200).json({ status: "ok", user });
  } catch (err) {
    console.error("Erreur recuperation profil:", err);
    res.status(500).json({ status: "error", msg: "Erreur serveur." });
  }
});

// @route PUT api/users/profile/update
// @desc Update current user profile
// @access Private
router.put("/profile/update", authMiddleware, async (req, res) => {
  try {
    const { username, email, phone, address, currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user.id);

    if (!user) {
      return res.status(404).json({ status: "notok", msg: "Utilisateur non trouvé." });
    }

    // Si l'utilisateur veut changer son mot de passe, vérifier l'ancien
    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({ status: "notok", msg: "Mot de passe actuel requis." });
      }

      const isMatch = await bcrypt.compare(currentPassword, user.password);
      if (!isMatch) {
        return res.status(400).json({ status: "notok", msg: "Mot de passe actuel incorrect." });
      }

      // Hash le nouveau mot de passe
      const salt = await bcrypt.genSalt(10);
      user.password = await bcrypt.hash(newPassword, salt);
    }

    // Mettre à jour les autres champs
    if (username) user.username = username;
    if (email) user.email = email;
    if (phone !== undefined) user.phone = phone;
    if (address !== undefined) user.address = address;

    await user.save();
    const updatedUser = await User.findById(user._id).select("-password");

    res.status(200).json({ status: "ok", msg: "Profil mis à jour avec succès.", user: updatedUser });
  } catch (err) {
    console.error("Erreur mise à jour profil:", err);
    res.status(500).json({ status: "error", msg: "Erreur serveur." });
  }
});

// @route POST api/users/forgot-password
// @desc Request password reset
// @access Public
router.post("/forgot-password", async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ status: "notok", msg: "Email requis." });
    }

    const user = await User.findOne({ email });
    if (!user) {
      // Ne pas révéler si l'email existe ou non pour des raisons de sécurité
      return res.status(200).json({ status: "ok", msg: "Si cet email existe, vous recevrez un lien de réinitialisation." });
    }

    // Générer un token de réinitialisation (valid 1 heure)
    const resetToken = jwt.sign({ id: user._id, type: "reset" }, JWT_SECRET, { expiresIn: "1h" });

    // Dans une vrai app, envoyer un email avec le lien
    // Pour dev, on va juste retourner le token
    res.status(200).json({
      status: "ok",
      msg: "Si cet email existe, vous recevrez un lien de réinitialisation.",
      token: process.env.NODE_ENV === "development" ? resetToken : undefined
    });
  } catch (err) {
    console.error("Erreur forgot-password:", err);
    res.status(500).json({ status: "error", msg: "Erreur serveur." });
  }
});

// @route POST api/users/reset-password
// @desc Reset password with token
// @access Public
router.post("/reset-password", async (req, res) => {
  try {
    const { token, newPassword, confirmPassword } = req.body;

    if (!token || !newPassword || !confirmPassword) {
      return res.status(400).json({ status: "notok", msg: "Tous les champs sont requis." });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({ status: "notok", msg: "Les mots de passe ne correspondent pas." });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ status: "notok", msg: "Le mot de passe doit contenir au moins 6 caractères." });
    }

    // Vérifier le token
    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (err) {
      return res.status(400).json({ status: "notok", msg: "Token invalide ou expiré." });
    }

    if (decoded.type !== "reset") {
      return res.status(400).json({ status: "notok", msg: "Token invalide." });
    }

    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(404).json({ status: "notok", msg: "Utilisateur non trouvé." });
    }

    // Hash le nouveau mot de passe
    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    await user.save();

    res.status(200).json({ status: "ok", msg: "Mot de passe réinitialisé avec succès." });
  } catch (err) {
    console.error("Erreur reset-password:", err);
    res.status(500).json({ status: "error", msg: "Erreur serveur." });
  }
});

module.exports = router;
