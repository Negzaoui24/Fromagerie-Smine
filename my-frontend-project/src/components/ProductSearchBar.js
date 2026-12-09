import React from "react";
import "./ProductSearchBar.css";

const ProductSearchBar = ({ value, onChange }) => (
  <div className="product-search-bar">
    <svg className="product-search-icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 4.5 4.5" />
    </svg>
    <input
      type="search"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder="Rechercher par nom, famille ou catégorie..."
      aria-label="Rechercher par nom, famille ou catégorie"
    />
    <button
      type="button"
      onClick={() => onChange("")}
      disabled={!value}
      aria-label="Effacer la recherche"
    >
      ×
    </button>
  </div>
);

export default ProductSearchBar;
