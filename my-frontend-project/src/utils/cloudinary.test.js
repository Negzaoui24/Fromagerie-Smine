import { optimizeImage } from "./cloudinary";

describe("optimizeImage", () => {
  it("adds a delivery transformation after the Cloudinary upload path", () => {
    expect(optimizeImage("https://res.cloudinary.com/demo/image/upload/v123/products/cheese.jpg", 480))
      .toBe("https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_480/v123/products/cheese.jpg");
  });

  it("leaves non-Cloudinary URLs unchanged", () => {
    const url = "https://images.example.com/products/cheese.jpg";
    expect(optimizeImage(url, 480)).toBe(url);
  });
});
