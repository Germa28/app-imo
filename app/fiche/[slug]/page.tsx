import { notFound } from "next/navigation";
import { headers } from "next/headers";
import type { Metadata } from "next";
import QRCode from "qrcode";
import { getApartmentBySlug, getSettings } from "@/lib/data";
import { currentUser } from "@/lib/auth";
import { one } from "@/lib/db";
import { fcfa, plural } from "@/lib/format";
import PrintButton from "@/components/PrintButton";
import "./fiche.css";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await getApartmentBySlug((await params).slug);
  return { title: a ? `Fiche — ${a.name}` : "Fiche", robots: { index: false } };
}

export default async function Fiche({ params }: Props) {
  const slug = (await params).slug;
  const a = await getApartmentBySlug(slug);
  if (!a) notFound();
  // fiche d'un appartement non publié : réservée à l'équipe connectée
  if (!a.published && !(await currentUser())) notFound();
  const s = await getSettings();
  const extra = await one(`SELECT checkin_time, checkout_time, house_rules FROM apartments WHERE id = $1`, [a.id]);
  const h = await headers();
  const base = process.env.SITE_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const url = `${base}/appartements/${a.slug}`;
  const qr = await QRCode.toString(url, { type: "svg", margin: 0, color: { dark: "#1c2626", light: "#ffffff" } });
  const photos = a.photos.slice(0, 4);
  const rules = String(extra?.house_rules ?? "").split("\n").map((x) => x.trim()).filter(Boolean);

  return (
    <div className="fiche-page">
      <div className="fiche-toolbar no-print">
        <PrintButton />
        <span className="tiny">Astuce : choisissez « Enregistrer au format PDF » comme imprimante pour obtenir un fichier à envoyer.</span>
      </div>

      <article className="fiche">
        <header className="f-head">
          <div>
            <div className="f-brand">{s.name}</div>
            <div className="f-contact">{[s.phone, s.email, s.address].filter(Boolean).join(" · ")}</div>
          </div>
          <div className="f-code">Réf. {a.code}</div>
        </header>

        <h1>{a.name}</h1>
        <div className="f-where">{a.type} · {a.property_name} · {a.neighborhood ? `${a.neighborhood}, ` : ""}{a.city}</div>
        {a.summary && <p className="f-summary">{a.summary}</p>}

        {photos.length > 0 && (
          <div className={`f-photos n${photos.length}`}>
            {photos.map((p, i) => <img key={p.id} src={p.url} alt={p.caption ?? ""} className={i === 0 ? "main" : ""} />)}
          </div>
        )}

        <div className="f-facts">
          <div><b>{a.surface ?? "—"}{a.surface ? " m²" : ""}</b><span>Surface</span></div>
          <div><b>{a.bedrooms}</b><span>{a.bedrooms > 1 ? "Chambres" : "Chambre"}</span></div>
          <div><b>{a.bathrooms}</b><span>{a.bathrooms > 1 ? "Salles de bain" : "Salle de bain"}</span></div>
          <div><b>{a.capacity}</b><span>Personnes</span></div>
          {a.floor != null && <div><b>{a.floor === 0 ? "RDC" : a.floor}</b><span>Étage</span></div>}
        </div>

        <div className="f-cols">
          <section>
            {a.description && <><h2>Description</h2><p className="f-desc">{a.description}</p></>}
            {a.amenities.length > 0 && <><h2>Équipements</h2><ul className="f-list two">{a.amenities.map((x) => <li key={x}>{x}</li>)}</ul></>}
            {rules.length > 0 && <><h2>Règlement intérieur</h2><ul className="f-list">{rules.map((x) => <li key={x}>{x}</li>)}</ul></>}
          </section>
          <aside>
            <h2>Tarifs</h2>
            <table className="f-prices"><tbody>
              {a.allow_short && a.nightly_price && <tr><td>Nuitée</td><td>{fcfa(a.nightly_price)}</td></tr>}
              {a.allow_short && a.nightly_price && a.min_nights > 1 && <tr><td>Minimum</td><td>{plural(a.min_nights, "nuit", "nuits")}</td></tr>}
              {a.allow_short && a.cleaning_fee > 0 && <tr><td>Ménage</td><td>{fcfa(a.cleaning_fee)}</td></tr>}
              {a.allow_monthly && a.monthly_price && <tr><td>Loyer mensuel</td><td>{fcfa(a.monthly_price)}</td></tr>}
              {a.allow_monthly && a.deposit > 0 && <tr><td>Caution</td><td>{fcfa(a.deposit)}</td></tr>}
              {a.allow_monthly && a.monthly_price && <tr><td>Avance à l'entrée</td><td>{plural(a.advance_months, "mois", "mois")}</td></tr>}
            </tbody></table>
            <h2>Horaires</h2>
            <p className="f-small">Arrivée à partir de {extra?.checkin_time ?? "14:00"}<br />Départ avant {extra?.checkout_time ?? "11:00"}</p>
            <div className="f-qr">
              <div dangerouslySetInnerHTML={{ __html: qr }} />
              <p>Photos, disponibilités et réservation en ligne</p>
              <small>{url.replace(/^https?:\/\//, "")}</small>
            </div>
          </aside>
        </div>
        <footer className="f-foot">Tarifs en FCFA, susceptibles d'évoluer. Disponibilités à jour sur le site.</footer>
      </article>
    </div>
  );
}
