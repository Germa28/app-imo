"use client";
import { useState } from "react";
import { Copy, Check } from "lucide-react";

export default function CopyField({ value, label }: { value: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="copy-field">
      {label && <span className="tiny">{label}</span>}
      <div>
        <input readOnly value={value} onFocus={(e) => e.currentTarget.select()} aria-label={label ?? "Adresse"} />
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { navigator.clipboard?.writeText(value); setOk(true); setTimeout(() => setOk(false), 1500); }}>
          {ok ? <Check className="ico-sm" aria-hidden /> : <Copy className="ico-sm" aria-hidden />} {ok ? "Copié" : "Copier"}
        </button>
      </div>
    </div>
  );
}
