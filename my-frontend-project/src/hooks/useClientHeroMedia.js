import { useState, useEffect } from "react";
import api, { buildApiUrl } from "../api";

export const useClientHeroMedia = (slot = "home") => {
  const [clientHeroMedia, setClientHeroMedia] = useState(null);

  useEffect(() => {
    let isMounted = true;
    const endpoint = slot === "home"
      ? "/settings/hero-media"
      : `/settings/hero-media/${encodeURIComponent(slot)}`;
    api.get(buildApiUrl(endpoint))
      .then((response) => {
        if (isMounted) {
          setClientHeroMedia(response.data.data || null);
        }
      })
      .catch((error) => {
        console.error("Impossible de récupérer le média de la page client:", error);
        if (isMounted) {
          setClientHeroMedia(null);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [slot]);

  return { clientHeroMedia };
};

export default useClientHeroMedia;
