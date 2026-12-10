const path = require("path");
const backendDirectory = path.resolve(__dirname, "..");

require("dotenv").config({ path: path.resolve(backendDirectory, ".env"), quiet: true });
require("dotenv").config({ path: path.resolve(backendDirectory, ".env.local"), quiet: true });
process.env.NODE_CONFIG_DIR = path.resolve(backendDirectory, "config");

const mongoose = require("mongoose");
const config = require("config");
const Produit = require("../models/Product");

const mongoUrl =
  process.env.MONGO_URL ||
  process.env.MONGODB_URI ||
  (config.has("mongo_url")
    ? config.get("mongo_url")
    : "mongodb://localhost:27017/fromagerie_db");
const applyChanges = process.argv.slice(2).includes("--apply");
const unknownArguments = process.argv.slice(2).filter((argument) => argument !== "--apply");

const runMigration = async () => {
  if (unknownArguments.length > 0) {
    console.error("Usage : node scripts/migratePinned.js [--apply]");
    process.exitCode = 1;
    return;
  }

  mongoose.set("strictQuery", true);

  try {
    await mongoose.connect(mongoUrl, { serverSelectionTimeoutMS: 5000 });
    const missingFields = {
      $or: [
        { pinned: { $exists: false } },
        { position: { $exists: false } }
      ]
    };
    const missingCount = await Produit.countDocuments(missingFields);

    if (!applyChanges) {
      console.log(`Produits sans pinned ou position : ${missingCount}`);
      return;
    }

    const pinnedResult = await Produit.updateMany(
      { pinned: { $exists: false } },
      { $set: { pinned: false } }
    );
    const positionResult = await Produit.updateMany(
      { position: { $exists: false } },
      { $set: { position: 0 } }
    );

    console.log(`Produits à compléter : ${missingCount}`);
    console.log(
      `Migration terminée : ${pinnedResult.modifiedCount + positionResult.modifiedCount} champs complétés.`
    );
  } catch (err) {
    console.error("Échec de la migration des champs pinned et position.");
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      try {
        await mongoose.disconnect();
      } catch (err) {
        console.error("Impossible de fermer la connexion à la base de données.");
        process.exitCode = 1;
      }
    }
  }
};

runMigration();
