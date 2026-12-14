"use client";
// Charte graphique : palette prête ou couleurs libres, ambiance (fond), police. Aperçu en direct.
import { useState } from "react";
import { Shuffle } from "lucide-react";
import ActionForm, { Submit } from "./ActionForm";
import { saveBrandAction } from "@/app/admin/actions-notifs";
import { PRESETS, AMBIANCES, palette, contrast, FONT_PAIRS, DEFAULT_FONT, DEFAULT_AMBIANCE } from "@/lib/theme";
import FACES from "@/lib/font-faces.json";

// aperçu : toutes les polices proposées, chargées seulement sur cette page
const ALL_FACES = Object.values(FACES as Record<string, string>).join("");

/** Couleurs « au hasard » mais harmonieuses : principale sombre et saturée, accent complémentaire vif. */
function hsl(h: number, s: number, l: number) {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return `#${[f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export default function BrandPicker({ brand, accent, font, ambiance, motion = true }: { brand: string; accent: string; font: string; ambiance: string; motion?: boolean }) {
  const [f, setF] = useState(FONT_PAIRS[font] ? font : DEFAULT_FONT);
  const [b, setB] = useState(brand);
  const [a, setA] = useState(accent);
  const [am, setAm] = useState(AMBIANCES[ambiance] ? ambiance : DEFAULT_AMBIANCE);
  const p = palette(b, a);
  const adjusted = p.brand.toLowerCase() !== b.toLowerCase();
  const fp = FONT_PAIRS[f];
  const bg = AMBIANCES[am].bg || `color-mix(in srgb, ${p.brand} 7%, white)`;

  const inspire = () => {
    const h = Math.floor(Math.random() * 360);
    setB(hsl(h, 0.55 + Math.random() * 0.25, 0.24 + Math.random() * 0.08));
    setA(hsl((h + 150 + Math.random() * 60) % 360, 0.8, 0.58));
    setAm(Object.keys(AMBIANCES)[Math.floor(Math.random() * 5)]);
  };

  return (
    <ActionForm action={saveBrandAction}>
      <style dangerouslySetInnerHTML={{ __html: ALL_FACES }} />
      <p className="small muted" style={{ marginTop: 0 }}>Choisissez une palette toute prête, ou cherchez vos propres couleurs. Le site, l'administration, les e-mails et les fiches PDF suivent automatiquement.</p>
      <div className="preset-grid">
        {PRESETS.map((x) => (
          <button key={x.name} type="button" className={`preset ${x.brand === b && x.accent === a ? "on" : ""}`} onClick={() => { setB(x.brand); setA(x.accent); if (x.ambiance) setAm(x.ambiance); }}>
            <span className="sw"><i style={{ background: x.brand }} /><i style={{ background: x.accent }} /></span>{x.name}
          </button>
        ))}
        <button type="button" className="preset inspire" onClick={inspire}><Shuffle className="ico-sm" aria-hidden />Inspirez-moi</button>
      </div>
      <div className="row-2" style={{ marginTop: 14 }}>
        <label className="field">Couleur principale
          <span className="color-in"><input type="color" value={b} onChange={(e) => setB(e.target.value)} aria-label="Couleur principale" /><input type="text" name="brand_color" value={b} onChange={(e) => setB(e.target.value)} pattern="#[0-9a-fA-F]{6}" /></span>
        </label>
        <label className="field">Couleur d'accent
          <span className="color-in"><input type="color" value={a} onChange={(e) => setA(e.target.value)} aria-label="Couleur d'accent" /><input type="text" name="accent_color" value={a} onChange={(e) => setA(e.target.value)} pattern="#[0-9a-fA-F]{6}" /></span>
        </label>
      </div>

      <div className="field" style={{ marginTop: 6 }}>Ambiance (fond du site)
        <input type="hidden" name="ambiance" value={am} />
        <div className="amb-grid">
          {Object.entries(AMBIANCES).map(([k, v]) => (
            <button key={k} type="button" className={`amb-opt ${am === k ? "on" : ""}`} onClick={() => setAm(k)}>
              <span className="amb-sw" style={{ background: v.bg || `color-mix(in srgb, ${p.brand} 7%, white)` }}><i style={{ background: p.brand }} /><i style={{ background: p.accent }} /></span>
              <b>{v.name}</b><small>{v.note}</small>
            </button>
          ))}
        </div>
      </div>

      <div className="field" style={{ marginTop: 6 }}>Police
        <input type="hidden" name="font_pair" value={f} />
        <div className="font-grid">
          {Object.entries(FONT_PAIRS).map(([k, v]) => (
            <button key={k} type="button" className={`font-opt ${f === k ? "on" : ""}`} onClick={() => setF(k)}>
              <span style={{ fontFamily: v.display, fontWeight: v.weight, letterSpacing: v.tracking }}>Résidences</span>
              <b style={{ fontFamily: v.body }}>{v.name}</b>
              <small style={{ fontFamily: v.body }}>{v.note}</small>
            </button>
          ))}
        </div>
      </div>
      {adjusted && <div className="alert alert-warn">Cette couleur est trop claire pour du texte blanc : elle sera légèrement assombrie ({p.brand}) pour rester lisible.</div>}

      <div className="brand-live" style={{ ["--pv-brand" as any]: p.brand, ["--pv-deep" as any]: p.brandDeep, ["--pv-soft" as any]: p.brandSoft, ["--pv-accent" as any]: p.accent, ["--pv-bg" as any]: bg, fontFamily: fp.body }}>
        <div className="bl-hero">
          <span className="bl-pill">● 3 appartements libres ce soir</span>
          <b style={{ fontFamily: fp.display, fontWeight: fp.weight, letterSpacing: fp.tracking }}>Appartements meublés à Cotonou</b>
          <span className="bl-btn">Rechercher</span>
        </div>
        <div className="bl-body">
          <div className="bl-card">
            <span className="bl-img" />
            <b style={{ fontFamily: fp.display, fontWeight: fp.weight, letterSpacing: fp.tracking }}>Studio Cocotiers</b>
            <span className="bl-price">25 000 FCFA / nuit</span>
            <span className="bl-cta">Réserver</span>
          </div>
          <small>Contraste du bouton : {contrast(p.brand, "#ffffff").toFixed(1)} : 1</small>
        </div>
      </div>
      <label className="check-line">
        <input type="checkbox" name="photo_motion" defaultChecked={motion} />
        <span><b>Faire défiler les photos toutes seules</b><br /><small>Accueil, cartes et fiches : les photos se succèdent en fondu lent. Tout s'arrête dès que le visiteur touche une photo.</small></span>
      </label>
      <Submit>Appliquer la charte</Submit>
    </ActionForm>
  );
}
