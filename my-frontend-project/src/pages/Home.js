import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import api from "../api";
import useClientHeroMedia from "../hooks/useClientHeroMedia";
import ProductSearchBar from "../components/ProductSearchBar";
import CategoryBar from "../components/CategoryBar";
import ProductCard from "../components/ProductCard";
import HeroMedia from "../components/HeroMedia";
import normalizeProductSearchText from "../utils/normalizeProductSearchText";
import useSettings from "../context/SettingsContext";
import { getProductCategories, getProductSubCategories } from "../utils/productCategories";
import "./Home.css";

function Home() {
  const location = useLocation();
  const { clientHeroMedia } = useClientHeroMedia();
  const { settings } = useSettings();
  const [message, setMessage] = useState("");
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [visibleProductCount, setVisibleProductCount] = useState(24);
  const token = localStorage.getItem("token");
  const productsSectionRef = useRef(null);
  const contactSectionRef = useRef(null);
useEffect(() => {
  document.body.classList.add("home-fixed-nav");
  return () => document.body.classList.remove("home-fixed-nav");
}, []);
  useEffect(() => {
    if (!token) {
      setMessage("");
      return;
    }

    api.get("/users/home")
      .then((res) => setMessage(res.data.msg))
      .catch(() => {
        setMessage("");
      });
  }, [token]);

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const { data } = await api.get("/categories");

        if (data.status === "ok" && Array.isArray(data.categories)) {
          setCategories(data.categories);
        } else {
          setCategories([]);
        }
      } catch (error) {
        console.error("Erreur chargement categories:", error);
      }
    };

    fetchCategories();
  }, []);

  useEffect(() => {
    const fetchProducts = async () => {
      setLoadingProducts(true);
      try {
        const { data } = await api.get("/produits");
        setProducts(Array.isArray(data.produits) ? data.produits : []);
      } catch (error) {
        console.error("Erreur chargement produits:", error);
        setProducts([]);
      } finally {
        setLoadingProducts(false);
      }
    };

    fetchProducts();
  }, []);

  useEffect(() => {
    if (location.hash === "#contact") {
      window.requestAnimationFrame(() => {
        contactSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }, [location.hash]);

  const handleCategoryClick = (categoryId) => {
    setSelectedCategoryId(categoryId);
    window.requestAnimationFrame(() => {
      productsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const selectedCategory = categories.find((category) => category._id === selectedCategoryId);
  const normalizedSearch = normalizeProductSearchText(productSearch.trim());
  useEffect(() => {
    setVisibleProductCount(24);
  }, [selectedCategoryId, normalizedSearch]);

  const filteredProducts = products.filter((product) => {
    const productCategories = getProductCategories(product);
    if (selectedCategoryId && !productCategories.some((category) => category._id === selectedCategoryId)) {
      return false;
    }

    return !normalizedSearch || [
      product.name,
      ...productCategories.map((category) => category.nom),
      ...getProductSubCategories(product).map((subCategory) => subCategory.nom)
    ].some((value) => normalizeProductSearchText(value).includes(normalizedSearch));
  });

  return (
    <main className="home-page">
      {location.state?.notice && (
        <p className="home-notice" role="status">
          {location.state.notice}
        </p>
      )}
      <section className="hero-video">
        <HeroMedia media={clientHeroMedia} className="bg-video" />
        <div className="overlay" />

        <div className="welcome-text">
          <h2>Bienvenue à</h2>
          <h1>Fromagerie Smine</h1>
          <p>
            Explorez une large gamme de fromages artisanaux et pressés, tunisiens comme importés, sélectionnés avec soin pour vous garantir qualité, fraîcheur et goût authentique.
          </p>
          <button
            className="btn"
            type="button"
            onClick={() => {
              setSelectedCategoryId("");
              productsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          >
            Découvrir notre catalogue
          </button>
        </div>
      </section>

     

      <section ref={productsSectionRef} className="content-section catalog-section">
        <div className="section-heading">
          <span className="section-kicker">Produits</span>
          <h2>{selectedCategory ? `Sélection - ${selectedCategory.nom}` : "Notre catalogue"}</h2>
        </div>

        <CategoryBar
          categories={categories}
          selectedCategoryId={selectedCategoryId}
          onCategorySelect={(categoryId) => {
            if (categoryId) {
              handleCategoryClick(categoryId);
            } else {
              setSelectedCategoryId("");
            }
          }}
        />

        <ProductSearchBar value={productSearch} onChange={setProductSearch} />

        {loadingProducts ? (
          <p className="empty-state">Chargement des produits...</p>
        ) : filteredProducts.length === 0 ? (
          <p className="empty-state">Aucun produit trouvé.</p>
        ) : (
          <div className="product-grid">
            {filteredProducts.slice(0, visibleProductCount).map((product) => (
              <ProductCard
                key={product._id}
                product={product}
                showPrice={settings.showPriceHome}
              />
            ))}
          </div>
        )}
        {!loadingProducts && filteredProducts.length > visibleProductCount && (
          <button
            type="button"
            className="home-load-more"
            onClick={() => setVisibleProductCount((count) => count + 24)}
          >
            Voir plus ({filteredProducts.length - visibleProductCount} restants)
          </button>
        )}
      </section>

      <section ref={contactSectionRef} id="contact" className="content-section contact-section">
        <div className="contact-shell">
          <div className="section-heading contact-heading">
            <span className="section-kicker">Contact</span>
            <h2>Contactez-nous</h2>
            <p className="section-copy">
              Retrouvez-nous à Nabeul ou laissez-nous un message.
            </p>
          </div>

          <div className="contact-grid">
            <article className="contact-card contact-info-card">
              <h3>Coordonnées</h3>
              <p className="contact-line">
                <strong>Adresse</strong>
                <span>Kawniya, Nabeul</span>
              </p>
              <p className="contact-line">
                <strong>Téléphone</strong>
                <span>54344633</span>
              </p>
              <p className="contact-line">
                <strong>Email</strong>
                <span>fromagerie.smine@gmail.com</span>
              </p>

              <div className="contact-map-frame">
                <iframe
                  title="Carte Google Maps Fromagerie Smine"
                  src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d1380.6903528242242!2d10.728986014883537!3d36.447894241713826!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x13029909f2b92049%3A0xe84d679aa1ecb7d5!2sFromagerie%20Smine!5e0!3m2!1sfr!2stn!4v1761501484881!5m2!1sfr!2stn"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  allowFullScreen
                />
              </div>
            </article>

            <article className="contact-card contact-form-card">
              <h3>Envoyez-nous un message</h3>
              <form className="contact-form">
                <label className="contact-field">
                  <span>Nom</span>
                  <input type="text" placeholder="Votre nom" />
                </label>

                <label className="contact-field">
                  <span>Email</span>
                  <input type="email" placeholder="vous@exemple.com" />
                </label>

                <label className="contact-field">
                  <span>Message</span>
                  <textarea rows="5" placeholder="Écrivez votre message..." />
                </label>

                <button className="btn contact-submit" type="submit">
                  Envoyer
                </button>
              </form>
            </article>
          </div>
        </div>
      </section>

      <footer>
        <p>Fromagerie Smine - Qualité artisanale et savoir-faire tunisien.</p>
      </footer>
    </main>
  );
}

export default Home;
