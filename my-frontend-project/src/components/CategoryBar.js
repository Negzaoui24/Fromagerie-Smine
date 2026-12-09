import React, { useEffect, useRef } from "react";
import { resolveMediaUrl } from "../config/media";
import "./CategoryBar.css";

const CategoryBar = ({
  categories,
  selectedCategoryId,
  onCategorySelect,
  subcategories = [],
  selectedSubcategoryId = "",
  onSubcategorySelect
}) => {
  const selectedCategoryRef = useRef(null);
  const selectedSubcategoryRef = useRef(null);
  const previousCategoryId = useRef(selectedCategoryId);
  const previousSubcategoryId = useRef(selectedSubcategoryId);

  useEffect(() => {
    if (previousCategoryId.current !== selectedCategoryId) {
      selectedCategoryRef.current?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "nearest",
        inline: "nearest"
      });
    }
    previousCategoryId.current = selectedCategoryId;
  }, [selectedCategoryId]);

  useEffect(() => {
    if (previousSubcategoryId.current !== selectedSubcategoryId) {
      selectedSubcategoryRef.current?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "nearest",
        inline: "nearest"
      });
    }
    previousSubcategoryId.current = selectedSubcategoryId;
  }, [selectedSubcategoryId]);

  const renderCategoryChoice = (category) => {
    const categoryId = category?._id || "";
    const isAll = !category;
    const isSelected = selectedCategoryId === categoryId;
    const label = category?.nom || category?.name || "Toutes";
    const image = category?.image;
    const icon = typeof category?.icon === "string" ? category.icon : "";
    const initial = Array.from(label)[0]?.toLocaleUpperCase("fr-TN") || "•";

    return (
      <button
        key={categoryId || "all"}
        ref={isSelected ? selectedCategoryRef : null}
        type="button"
        className={`category-bar__choice${isSelected ? " is-selected" : ""}`}
        onClick={() => onCategorySelect(categoryId)}
        aria-pressed={isSelected}
        title={label}
      >
        <span className="category-bar__visual" aria-hidden="true">
          {isAll ? (
            <svg viewBox="0 0 24 24" fill="none">
              <rect x="4" y="4" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.8" />
              <rect x="14" y="4" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.8" />
              <rect x="4" y="14" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.8" />
              <rect x="14" y="14" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.8" />
            </svg>
          ) : image ? (
            <img src={resolveMediaUrl(image)} alt="" loading="lazy" />
          ) : (
            <span className="category-bar__initial">{icon || initial}</span>
          )}
        </span>
        <span className="category-bar__label">{label}</span>
      </button>
    );
  };

  return (
    <div className="category-bar">
      <div
        className="category-bar__main"
        role="group"
        aria-label="Catégories"
      >
        {renderCategoryChoice(null)}
        {categories.map((category) => renderCategoryChoice(category))}
      </div>

      {subcategories.length > 0 && onSubcategorySelect && (
        <div className="category-bar__subcategories" role="group" aria-label="Sous-familles">
          <button
            ref={!selectedSubcategoryId ? selectedSubcategoryRef : null}
            type="button"
            className={`category-bar__subcategory${
              selectedSubcategoryId ? "" : " is-selected"
            }`}
            onClick={() => onSubcategorySelect("")}
            aria-pressed={!selectedSubcategoryId}
          >
            Toutes les sous-familles
          </button>
          {subcategories.map((subcategory) => {
            const isSelected = selectedSubcategoryId === subcategory._id;
            return (
              <button
                key={subcategory._id}
                ref={isSelected ? selectedSubcategoryRef : null}
                type="button"
                className={`category-bar__subcategory${isSelected ? " is-selected" : ""}`}
                onClick={() => onSubcategorySelect(subcategory._id)}
                aria-pressed={isSelected}
                title={subcategory.nom}
              >
                {subcategory.nom}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default CategoryBar;
