const formatProductName = (name) => {
  if (typeof name !== "string") {
    return "";
  }

  return name
    .toLocaleLowerCase("fr-TN")
    .replace(/(^|[\s'-])([a-zà-öø-ÿ])/g, (_, boundary, letter) =>
      `${boundary}${letter.toLocaleUpperCase("fr-TN")}`
    )
    .replace(/(\d+(?:[.,]\d+)?)(kg|p|g|t|l)\b/gi, (_, amount, unit) =>
      `${amount}${unit.toUpperCase()}`
    );
};

export default formatProductName;
