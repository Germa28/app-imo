"use client";
import { useState } from "react";
import { Star } from "lucide-react";

import { useI18n } from "./Prefs";

export default function StarInput({ name, label, big = false, required = false }: { name: string; label: string; big?: boolean; required?: boolean }) {
  const { t, lang } = useI18n();
  const WORDS = t.starWords;
  const [v, setV] = useState(0);
  const [hover, setHover] = useState(0);
  const shown = hover || v;
  return (
    <fieldset className={`stars-in ${big ? "big" : ""}`}>
      <legend>{label}</legend>
      <input type="hidden" name={name} value={v || ""} required={required} />
      <div onMouseLeave={() => setHover(0)} role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={v === n} aria-label={lang === "en" ? `${n} star${n > 1 ? "s" : ""}` : `${n} étoile${n > 1 ? "s" : ""}`}
            className={n <= shown ? "on" : ""} onMouseEnter={() => setHover(n)} onClick={() => setV(n)}>
            <Star aria-hidden />
          </button>
        ))}
        {big && <span className="stars-word">{WORDS[shown]}</span>}
      </div>
    </fieldset>
  );
}
