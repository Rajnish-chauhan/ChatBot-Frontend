import React, { useEffect, useState } from "react";
import { Sun, Moon } from "lucide-react";

/**
 * Sun & Moon theme toggle component.
 * Renders light styling in Light mode and dark styling in Dark mode.
 */
export default function ThemeToggle() {
  const [isDark, setIsDark] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("theme");
      if (saved) return saved === "dark";
      // Default to dark mode if no previous preference is stored
      return true;
    }
    return true;
  });

  // Apply dark/light class to both root <html> and <body> elements
  const applyTheme = (dark) => {
    const root = document.documentElement;
    const body = document.body;

    if (dark) {
      root.classList.add("dark");
      body.classList.add("dark");
      root.style.colorScheme = "dark";
      localStorage.setItem("theme", "dark");
    } else {
      root.classList.remove("dark");
      body.classList.remove("dark");
      root.style.colorScheme = "light";
      localStorage.setItem("theme", "light");
    }

    // Broadcast theme update event across components
    window.dispatchEvent(new Event("themeChanged"));
  };

  useEffect(() => {
    applyTheme(isDark);
  }, [isDark]);

  // Synchronize state if theme changed across tabs or storage
  useEffect(() => {
    const handleSync = () => {
      const current = localStorage.getItem("theme") || "dark";
      setIsDark(current === "dark");
    };

    window.addEventListener("themeChanged", handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      window.removeEventListener("themeChanged", handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, []);

  const toggleTheme = () => {
    setIsDark((prev) => !prev);
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-700 shadow-xs transition-transform hover:bg-zinc-100 active:scale-95 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
      title={isDark ? "Switch to Light mode" : "Switch to Dark mode"}
      aria-label="Toggle Dark and Light Mode"
    >
      {isDark ? (
        <Sun
          size={17}
          className="pointer-events-none text-zinc-100 transition-transform duration-200 hover:rotate-45"
        />
      ) : (
        <Moon
          size={17}
          className="pointer-events-none text-zinc-700 transition-transform duration-200 hover:-rotate-12"
        />
      )}
    </button>
  );
}