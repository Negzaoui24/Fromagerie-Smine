import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getPublic } from "../api";
import { resolveMediaUrl } from "../config/media";
import { useCatalog } from "../context/CatalogContext";
import { optimizeImage } from "../utils/cloudinary";

const ProductDetails = () => {
  const { productId } = useParams();
  const { products, loading: catalogLoading } = useCatalog();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();
    setUnavailable(false);
    setError("");

    if (catalogLoading) {
      setLoading(true);
      return () => {
        isMounted = false;
        controller.abort();
      };
    }

    const cachedProduct = products.find((item) => item._id === productId);
    if (cachedProduct) {
      setProduct(cachedProduct);
      setLoading(false);
      return () => {
        isMounted = false;
        controller.abort();
      };
    }

    setLoading(true);
    setProduct(null);
    getPublic(`/produits/${productId}`, { signal: controller.signal })
      .then(({ data }) => {
        if (isMounted) {
          setProduct(data.produit);
        }
      })
      .catch((requestError) => {
        if (!isMounted) return;
        if (requestError.response?.status === 404) {
          setUnavailable(true);
        } else {
          setError("Impossible de charger cet article pour le moment.");
        }
      })
      .finally(() => {
        if (isMounted && !controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [catalogLoading, productId, products]);

  return (
    <main className="client-section">
      {loading ? (
        <p className="client-empty-state">Chargement de l'article...</p>
      ) : unavailable ? (
        <>
          <h1>Cet article n'est plus disponible</h1>
          <Link className="client-btn" to="/client/home">Retour au catalogue</Link>
        </>
      ) : error ? (
        <>
          <p className="client-alert">{error}</p>
          <Link className="client-btn" to="/client/home">Retour au catalogue</Link>
        </>
      ) : product ? (
        <article className="client-product-card">
          {product.images?.[0] && (
            <img
              className="client-product-image"
              src={optimizeImage(resolveMediaUrl(product.images[0]), 900)}
              alt={product.name}
              loading="eager"
              decoding="async"
              width="900"
              height="900"
            />
          )}
          <div className="client-product-body">
            <h1>{product.name}</h1>
            <p>{product.description}</p>
            <p>{product.prixVente} DT</p>
            <Link className="client-btn" to="/client/home">Retour au catalogue</Link>
          </div>
        </article>
      ) : null}
    </main>
  );
};

export default ProductDetails;
