import { useEffect, useState } from "react";

export function useScrollCollapse(): boolean {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    let previousScrollY = window.scrollY;

    const handleScroll = () => {
      const currentScrollY = window.scrollY;

      if (currentScrollY <= 8 || currentScrollY < previousScrollY - 4) {
        setCollapsed(false);
      } else if (currentScrollY > previousScrollY + 4) {
        setCollapsed(true);
      }

      previousScrollY = currentScrollY;
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return collapsed;
}