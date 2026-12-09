import React from "react";
import "./ProductSearchBar.css";

const ProductSearchBar = ({ value, onChange }) => (
  <div className="product-search-bar">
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
