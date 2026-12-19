import { useEffect, useState } from "react";

const isEditableElement = (element) =>
  element instanceof HTMLElement &&
  (element.isContentEditable || ["INPUT", "SELECT", "TEXTAREA"].includes(element.tagName));

export default function useScrollDirection(threshold = 10) {
  const [direction, setDirection] = useState("up");
  const [scrollY, setScrollY] = useState(0);
  const [isInputFocused, setIsInputFocused] = useState(false);

  useEffect(() => {
    let lastY = window.scrollY;
    let pendingFrame = null;
    let focusFrame = null;
    let latestY = lastY;

    const handleScroll = () => {
      latestY = window.scrollY;
      if (pendingFrame !== null) return;

      pendingFrame = window.requestAnimationFrame(() => {
        const difference = latestY - lastY;
        setScrollY(latestY);
        if (Math.abs(difference) >= threshold) {
          setDirection(difference > 0 ? "down" : "up");
          lastY = latestY;
        }
        pendingFrame = null;
      });
    };

    const handleFocusChange = (event) => {
      setIsInputFocused(isEditableElement(event.target));
    };
    const handleFocusOut = () => {
      if (focusFrame !== null) {
        window.cancelAnimationFrame(focusFrame);
      }
      focusFrame = window.requestAnimationFrame(() => {
        setIsInputFocused(isEditableElement(document.activeElement));
        focusFrame = null;
      });
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    document.addEventListener("focusin", handleFocusChange);
    document.addEventListener("focusout", handleFocusOut);

    setIsInputFocused(isEditableElement(document.activeElement));
    setScrollY(window.scrollY);

    return () => {
      window.removeEventListener("scroll", handleScroll);
      document.removeEventListener("focusin", handleFocusChange);
      document.removeEventListener("focusout", handleFocusOut);
      if (pendingFrame !== null) {
        window.cancelAnimationFrame(pendingFrame);
      }
      if (focusFrame !== null) {
        window.cancelAnimationFrame(focusFrame);
      }
    };
  }, [threshold]);

  return { direction, scrollY, isInputFocused };
}
