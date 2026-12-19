const mongoose = require('mongoose');

const ProduitSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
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

  categories: {
    type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Categorie' }],
    default: undefined,
    validate: [
      {
        validator: function (value) {
          return Array.isArray(value) && value.length > 0;
        },
        message: 'Au moins une catégorie est requise.'
      },
      {
        validator: function (value) {
          return !Array.isArray(value) ||
            new Set(value.map((id) => String(id))).size === value.length;
        },
        message: 'Les catégories ne doivent pas être dupliquées.'
      }
    ]
  },

  sousCategorie: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'SubCategorie',
    required: false,
    default: null
  },

  sousCategories: {
    type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'SubCategorie' }],
    default: undefined,
    validate: function (value) {
      return !Array.isArray(value) ||
        new Set(value.map((id) => String(id))).size === value.length;
    },
    message: 'Les sous-catégories ne doivent pas être dupliquées.'
  },

  images: [{ type: String }]
}, { timestamps: true });

ProduitSchema.pre('validate', function () {
  if ((!Array.isArray(this.categories) || this.categories.length === 0) && this.categorie) {
    this.categories = [this.categorie];
  }
  if (Array.isArray(this.categories) && this.categories.length > 0) {
    this.categorie = this.categories[0];
  }

  if ((!Array.isArray(this.sousCategories) || this.sousCategories.length === 0) && this.sousCategorie) {
    this.sousCategories = [this.sousCategorie];
  }
  if (Array.isArray(this.sousCategories) && this.sousCategories.length > 0) {
    this.sousCategorie = this.sousCategories[0];
  } else {
    this.sousCategorie = null;
  }

  if (typeof this.name === 'string') {
    this.name = this.name.trim().replace(/\s+/g, ' ');
  }
});

ProduitSchema.index(
  { name: 1 },
  { unique: true, collation: { locale: 'fr', strength: 2 } }
);

module.exports = mongoose.model('Produit', ProduitSchema);
