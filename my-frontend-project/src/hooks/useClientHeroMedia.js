import { useState, useEffect } from "react";
import api, { buildApiUrl } from "../api";

const defaultHeroMedia = {
  kind: "video",
  src: "https://res.cloudinary.com/davdhrcwz/video/upload/v1783335288/SnapSave_App_4496105043840517_1080p_uyuv7x.mp4",
  name: "videoHero"
};

/**
 * Hook pour gérer le média hero du client
 * Charge automatiquement videoHero.mp4 par défaut
 */
export const useClientHeroMedia = () => {
  const [clientHeroMedia, setClientHeroMedia] = useState(null);

  useEffect(() => {
    let isMounted = true;
    api.get(buildApiUrl("/settings/hero-media"))
      .then((response) => {
        if (isMounted) {
          setClientHeroMedia(response.data.data || defaultHeroMedia);
        }
      })
      .catch((error) => {
        console.error("Impossible de récupérer le média de la page client:", error);
        if (isMounted) {
          setClientHeroMedia(defaultHeroMedia);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  return { clientHeroMedia };
};

export default useClientHeroMedia;
