import React from "react";
import { resolveMediaUrl } from "../config/media";
import formatProductName from "../utils/formatProductName";
import "./ProductCard.css";

const ProductCard = ({
  product,
  showPrice = true,
  wholesale = false,
  quantity = 0,
  onAdd,
  onIncrease,
  onDecrease,
  onSetQuantity
}) => {
  const image = product.images?.[0];
  const productName = formatProductName(product.name);
  const price = wholesale ? product.prixVenteGros : product.prixVente;
  const unit = wholesale ? product.uniteGros || product.unite : product.unite;
  const promotion = product.promotion;
  const hasPromotion =
    product.enPromotion === true ||
    product.isPromotion === true ||
    promotion === true ||
    (promotion &&
      typeof promotion === "object" &&
      Object.keys(promotion).length > 0 &&
      promotion.active !== false) ||
    (Number(product.prixPromotion) > 0 &&
      Number(product.prixPromotion) < Number(product.prixVente));
  const numericPrice = Number(price);
  const formattedPrice =
    price !== null &&
    price !== undefined &&
    price !== "" &&
    Number.isFinite(numericPrice)
      ? numericPrice.toLocaleString("fr-TN", {
        minimumFractionDigits: 3,
        maximumFractionDigits: 3
      })
      : price;

  return (
    <article className="product-card">
      <div className="product-card__image">
        {image ? (
          <img src={resolveMediaUrl(image)} alt={productName} loading="lazy" />
        ) : (
          <div className="product-card__placeholder" aria-hidden="true" />
        )}
        {hasPromotion && <span className="product-card__promotion">Promotion</span>}
      </div>

      <div className="product-card__content">
        <h3 className="product-card__name" title={productName}>{productName}</h3>
        {product.description && (
          <p className="product-card__description">{product.description}</p>
        )}
        <div className="product-card__footer">
          {showPrice && (
            <p className={`product-card__price${hasPromotion ? " product-card__price--promotion" : ""}`}>
              {price == null ? (
                "Prix à définir"
              ) : (
                <>
                  {formattedPrice} <sup>TND</sup>
                  {unit && <span className="product-card__unit"> / {unit}</span>}
                </>
              )}
            </p>
          )}

          {onAdd && (
            quantity > 0 ? (
              <div className="product-card__quantity">
                <button type="button" onClick={onDecrease} aria-label={`Réduire la quantité de ${productName}`}>
                  −
                </button>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={quantity}
                  onChange={(event) => onSetQuantity(event.target.value)}
                  aria-label={`Quantité pour ${productName}`}
                />
                <button
                  type="button"
                  className="product-card__add"
                  onClick={onIncrease}
                  aria-label={`Ajouter ${productName}`}
                >
                  +
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="product-card__add"
                onClick={onAdd}
                aria-label={`Ajouter ${productName} au panier`}
              >
                +
              </button>
            )
          )}
        </div>
      </div>
    </article>
  );
};

export default ProductCard;
