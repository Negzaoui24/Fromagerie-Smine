import { getProductCategories, getProductCategoryIds } from "./productCategories";

describe("product category compatibility", () => {
  it("returns all selected categories for a multi-category product", () => {
    const product = {
      categories: [{ _id: "category-a" }, { _id: "category-b" }],
      categorie: { _id: "category-a" }
    };

    expect(getProductCategoryIds(product)).toEqual(["category-a", "category-b"]);
  });

  it("falls back to the legacy primary category when categories is absent or empty", () => {
    const legacyProduct = { categorie: { _id: "category-old" } };
    const emptyArrayProduct = {
      categories: [],
      categorie: { _id: "category-old" }
    };

    expect(getProductCategoryIds(legacyProduct)).toEqual(["category-old"]);
    expect(getProductCategoryIds(emptyArrayProduct)).toEqual(["category-old"]);
  });
});
