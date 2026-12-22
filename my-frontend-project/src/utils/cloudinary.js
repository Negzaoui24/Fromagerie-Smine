export const optimizeImage = (url, width) => {
  if (typeof url !== "string" || !/^https:\/\/res\.cloudinary\.com\//i.test(url)) {
    return url;
  }

  const uploadIndex = url.indexOf("/upload/");
  if (uploadIndex < 0) {
    return url;
  }

  const transformation = `f_auto,q_auto,c_limit,w_${width}`;
  const insertionPoint = uploadIndex + "/upload/".length;
  return `${url.slice(0, insertionPoint)}${transformation}/${url.slice(insertionPoint)}`;
};
