const getId = (value) => (typeof value === "string" ? value : value?._id);

export const getProductCategories = (product) => {
  if (Array.isArray(product?.categories) && product.categories.length > 0) {
    return product.categories.filter(Boolean);
  }
  return product?.categorie ? [product.categorie] : [];
};

export const getProductCategoryIds = (product) =>
  getProductCategories(product).map(getId).filter(Boolean);

export const getProductSubCategories = (product) => {
  if (Array.isArray(product?.sousCategories) && product.sousCategories.length > 0) {
    return product.sousCategories.filter(Boolean);
  }
  return product?.sousCategorie ? [product.sousCategorie] : [];
};

export const getProductSubCategoryIds = (product) =>
  getProductSubCategories(product).map(getId).filter(Boolean);
