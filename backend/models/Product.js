const mongoose = require('mongoose');

const ProduitSchema = new mongoose.Schema({
  name: { type: String, required: true },
  description: { type: String, default: "" },
  quantite: { type: Number, default: 0 },
  prixAchat: { type: Number, default: 0 },
  prixVente: { type: Number, required: true },
  venteParGros: { type: Boolean, default: false },
  pinned: { type: Boolean, default: false },
  position: { type: Number, default: 0 },
  isArchived: { type: Boolean, default: false },
  archivedAt: { type: Date, default: null },
  prixVenteGros: {
    type: Number,
    default: null,
    required: function () {
      return this.venteParGros;
    }
  },
  uniteGros: { type: String, default: null },
  unite: {
    type: String,
    enum: ['kg', 'litre', 'piece', 'boite', 'carton', 'paquet'],
    default: 'piece'
  },
  
  // Liaison vers la catégorie
  categorie: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Categorie',
    required: true,
    default: null
  },

  sousCategorie: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'SubCategorie',
    required: false,
    default: null
  },

  images: [{ type: String }]
}, { timestamps: true });

module.exports = mongoose.model('Produit', ProduitSchema);
