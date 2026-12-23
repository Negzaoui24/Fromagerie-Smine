import { optimizeImage } from "./cloudinary";

test("adds Cloudinary transformations after the upload segment", () => {
  expect(optimizeImage(
    "https://res.cloudinary.com/demo/image/upload/v123/product.jpg",
    480
  )).toBe(
    "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_480/v123/product.jpg"
  );
});

test("leaves non-Cloudinary image URLs unchanged", () => {
  const externalUrl = "https://images.example.com/product.jpg";
  expect(optimizeImage(externalUrl, 200)).toBe(externalUrl);
  expect(optimizeImage("/uploads/product.jpg", 200)).toBe("/uploads/product.jpg");
});
