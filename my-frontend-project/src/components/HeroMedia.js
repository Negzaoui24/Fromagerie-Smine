import React, { useEffect, useState } from "react";

const getVideoPoster = (media) => {
  if (media?.provider !== "cloudinary-video" || !media?.cloudName || !media?.publicId) return "";
  const publicId = encodeURI(media.publicId);
  return `https://res.cloudinary.com/${media.cloudName}/video/upload/so_0,f_auto,q_auto,w_1280,c_limit/${publicId}.jpg`;
};

function HeroMedia({ media, className, imageAlt = "Visuel de présentation" }) {
  const [canPlayVideo, setCanPlayVideo] = useState(false);

  useEffect(() => {
    if (media?.kind !== "video") {
      setCanPlayVideo(false);
      return undefined;
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    let firstFrame;
    let secondFrame;

    const updatePlayback = () => {
      setCanPlayVideo(false);
      const shouldPlay =
        window.innerWidth >= 768 &&
        !connection?.saveData &&
        !reducedMotion.matches;
      if (!shouldPlay) return;

      firstFrame = window.requestAnimationFrame(() => {
        secondFrame = window.requestAnimationFrame(() => setCanPlayVideo(true));
      });
    };

    updatePlayback();
    window.addEventListener("resize", updatePlayback);
    reducedMotion.addEventListener?.("change", updatePlayback);
    connection?.addEventListener?.("change", updatePlayback);

    return () => {
      window.removeEventListener("resize", updatePlayback);
      reducedMotion.removeEventListener?.("change", updatePlayback);
      connection?.removeEventListener?.("change", updatePlayback);
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
    };
  }, [media?.kind, media?.src]);

  if (media?.kind === "image") {
    return (
      <img
        className={className}
        src={media.src}
        alt={imageAlt}
        decoding="async"
        fetchPriority="high"
        width="1280"
        height="720"
      />
    );
  }

  if (media?.kind === "video") {
    const poster = getVideoPoster(media);
    return (
      <>
        {poster ? (
          <img
            className={className}
            src={poster}
            alt=""
            aria-hidden="true"
            decoding="async"
            fetchPriority="high"
            width="1280"
            height="720"
          />
        ) : (
          <div className={`${className} bg-video-fallback`} aria-hidden="true" />
        )}
        {canPlayVideo && (
          <video
            className={`${className} hero-media-video`}
            src={media.src}
            preload="metadata"
            muted
            playsInline
            loop
            autoPlay
            aria-label="Vidéo de présentation"
          />
        )}
      </>
    );
  }

  return <div className={`${className} bg-video-fallback`} aria-hidden="true" />;
}

export default HeroMedia;
