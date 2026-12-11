"use client";
import { useState } from "react";
import { Copy, Check } from "lucide-react";

/** Un appui = copié (mot de passe Wi-Fi, adresse…). */
export default function CopyChip({ value, label }: { value: string; label: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className={`copy-chip${ok ? " ok" : ""}`} onClick={() => { navigator.clipboard?.writeText(value); setOk(true); setTimeout(() => setOk(false), 1600); }}>
      <span><small>{label}</small><b>{value}</b></span>
      {ok ? <Check aria-hidden /> : <Copy aria-hidden />}
      <i className="sr-only" aria-live="polite">{ok ? "Copié" : ""}</i>
    </button>
  );
}
