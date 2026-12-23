import { DEFAULT_HERO_MEDIA, useCatalog } from "../context/CatalogContext";

export const useClientHeroMedia = () => {
  const { heroMedia, heroMediaLoaded } = useCatalog();
  return {
    clientHeroMedia: heroMediaLoaded
      ? heroMedia || DEFAULT_HERO_MEDIA
      : null
  };
};

export default useClientHeroMedia;
