"use client";
// Clair / sombre : mémorisé sur cet appareil ; au premier passage, on suit le réglage du téléphone.
import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export default function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => { setDark(document.documentElement.dataset.theme === "dark"); }, []);
  const flip = () => {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch { /* navigation privée */ }
    setDark(!dark);
  };
  return (
    <button type="button" className="theme-toggle" onClick={flip} aria-label={dark ? "Mode clair" : "Mode sombre"} title={dark ? "Mode clair" : "Mode sombre"}>
      {dark ? <Sun aria-hidden /> : <Moon aria-hidden />}
    </button>
  );
}
