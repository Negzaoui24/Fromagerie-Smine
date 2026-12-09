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
  const hasCategoryImages = categories.some(
    (category) => category.image || (typeof category.icon === "string" && category.icon)
  );

  useEffect(() => {
    if (previousCategoryId.current !== selectedCategoryId) {
      selectedCategoryRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "nearest"
      });
    }
    previousCategoryId.current = selectedCategoryId;
  }, [selectedCategoryId]);

  useEffect(() => {
    if (previousSubcategoryId.current !== selectedSubcategoryId) {
      selectedSubcategoryRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "nearest"
      });
    }
    previousSubcategoryId.current = selectedSubcategoryId;
  }, [selectedSubcategoryId]);

  const renderCategoryChoice = (category) => {
    const categoryId = category?._id || "";
    const isSelected = selectedCategoryId === categoryId;
    const label = category?.nom || category?.name || "Toutes";
    const image = category?.image;
    const icon = typeof category?.icon === "string" ? category.icon : "";

    return (
      <button
        key={categoryId || "all"}
        ref={isSelected ? selectedCategoryRef : null}
        type="button"
        className={`category-bar__choice ${
          image || icon
            ? "category-bar__choice--visual"
            : "category-bar__choice--chip"
        }${isSelected ? " is-selected" : ""}`}
        onClick={() => onCategorySelect(categoryId)}
        aria-pressed={isSelected}
        title={label}
      >
        {(image || icon) && (
          <span className="category-bar__visual">
            {image ? (
              <img src={resolveMediaUrl(image)} alt="" loading="lazy" />
            ) : (
              <span aria-hidden="true">{icon}</span>
            )}
          </span>
        )}
        <span className="category-bar__label">{label}</span>
      </button>
    );
  };

  return (
    <div className="category-bar">
      <div
        className={`category-bar__main${
          hasCategoryImages ? " category-bar__main--visuals" : " category-bar__main--chips"
        }`}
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
