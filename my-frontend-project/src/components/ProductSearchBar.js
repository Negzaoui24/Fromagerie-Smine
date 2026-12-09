import React, { useEffect, useState } from "react";
import "./ProductSearchBar.css";

const mobileSearchQuery = "(max-width: 600px)";

const ProductSearchBar = ({ value, onChange }) => {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia(mobileSearchQuery).matches
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia(mobileSearchQuery);
    const updateIsMobile = (event) => setIsMobile(event.matches);

    mediaQuery.addEventListener("change", updateIsMobile);
    return () => mediaQuery.removeEventListener("change", updateIsMobile);
  }, []);

  return (
    <div className="product-search-bar">
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={
          isMobile
            ? "Rechercher un produit"
            : "Rechercher par nom, famille ou catégorie..."
        }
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
};

export default ProductSearchBar;
