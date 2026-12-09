import formatProductName from "./formatProductName";

describe("formatProductName", () => {
  test("capitalizes words and keeps quantity units uppercase", () => {
    expect(formatProductName("fromage blanc 5p 250g 1kg 24t 1.8kg 1l"))
      .toBe("Fromage Blanc 5P 250G 1KG 24T 1.8KG 1L");
  });

  test("returns an empty string for non-string values", () => {
    expect(formatProductName(null)).toBe("");
  });
});
