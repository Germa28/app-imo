"use client";
import { useState } from "react";
import ActionForm, { Submit } from "./ActionForm";
import { saveBrandAction } from "@/app/admin/actions-notifs";
import { PRESETS, palette, contrast, FONT_PAIRS } from "@/lib/theme";

export default function BrandPicker({ brand, accent, font }: { brand: string; accent: string; font: string }) {
  const [f, setF] = useState(font);
  const [b, setB] = useState(brand);
  const [a, setA] = useState(accent);
  const p = palette(b, a);
  const adjusted = p.brand.toLowerCase() !== b.toLowerCase();

  return (
    <ActionForm action={saveBrandAction}>
      <p className="small muted" style={{ marginTop: 0 }}>En attendant les couleurs officielles de l'entreprise, choisissez une palette. Le site, l'administration, les e-mails et les fiches PDF suivent automatiquement.</p>
      <div className="preset-grid">
        {PRESETS.map((x) => (
          <button key={x.name} type="button" className={`preset ${x.brand === b && x.accent === a ? "on" : ""}`} onClick={() => { setB(x.brand); setA(x.accent); }}>
            <span className="sw"><i style={{ background: x.brand }} /><i style={{ background: x.accent }} /></span>{x.name}
          </button>
        ))}
      </div>
      <div className="row-2" style={{ marginTop: 14 }}>
        <label className="field">Couleur principale
          <span className="color-in"><input type="color" value={b} onChange={(e) => setB(e.target.value)} aria-label="Couleur principale" /><input type="text" name="brand_color" value={b} onChange={(e) => setB(e.target.value)} pattern="#[0-9a-fA-F]{6}" /></span>
        </label>
        <label className="field">Couleur d'accent
          <span className="color-in"><input type="color" value={a} onChange={(e) => setA(e.target.value)} aria-label="Couleur d'accent" /><input type="text" name="accent_color" value={a} onChange={(e) => setA(e.target.value)} pattern="#[0-9a-fA-F]{6}" /></span>
        </label>
      </div>
      <div className="field" style={{ marginTop: 6 }}>Police
        <input type="hidden" name="font_pair" value={f} />
        <div className="font-grid">
          {Object.entries(FONT_PAIRS).map(([k, v]) => (
            <button key={k} type="button" className={`font-opt ${f === k ? "on" : ""}`} onClick={() => setF(k)}>
              <span style={{ fontFamily: v.display }}>Résidences</span>
              <small style={{ fontFamily: v.body }}>{v.note}</small>
            </button>
          ))}
        </div>
      </div>
      {adjusted && <div className="alert alert-warn">Cette couleur est trop claire pour du texte blanc : elle sera légèrement assombrie ({p.brand}) pour rester lisible.</div>}

      <div className="brand-preview" style={{ ["--pv-brand" as any]: p.brand, ["--pv-deep" as any]: p.brandDeep, ["--pv-soft" as any]: p.brandSoft, ["--pv-accent" as any]: p.accent, ["--pv-accent-soft" as any]: p.accentSoft }}>
        <div className="pv-bar"><span className="pv-logo">R</span> Aperçu <span className="pv-chip">Libre ce soir</span></div>
        <div className="pv-body">
          <b>Studio Cocotiers</b>
          <span className="pv-price">25 000 FCFA / nuit</span>
          <span className="pv-btn">Réserver</span>
          <span className="pv-ghost">Contraste du bouton : {contrast(p.brand, "#ffffff").toFixed(1)} : 1</span>
        </div>
      </div>
      <Submit>Appliquer la charte</Submit>
    </ActionForm>
  );
}
