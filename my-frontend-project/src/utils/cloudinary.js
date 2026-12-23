export const optimizeImage = (url, width) => {
  if (typeof url !== "string" || !url.includes("res.cloudinary.com") || !url.includes("/upload/")) {
    return url;
  }

  const imageWidth = Number.isFinite(Number(width)) ? Math.max(1, Math.round(Number(width))) : 480;
  return url.replace("/upload/", `/upload/f_auto,q_auto,c_limit,w_${imageWidth}/`);
};
