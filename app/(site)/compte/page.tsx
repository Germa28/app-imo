import Link from "next/link";
import type { Metadata } from "next";
import { CreditCard, Eye, FileDown, MessageCircle, RotateCcw, XCircle, ArrowRight, UserRound, LogOut, Plus, MapPin, KeyRound, Wifi } from "lucide-react";
import { requireClient } from "@/lib/client-auth";
import { query } from "@/lib/db";
import { getSettings } from "@/lib/data";
import { fcfa, plural } from "@/lib/format";
import { formatDate, todayISO, addDays } from "@/lib/dates";
import StatusBadge from "@/components/StatusBadge";
import ActionForm, { Submit, ConfirmButton } from "@/components/ActionForm";
import { attachAction, clientCancelAction, clientLogoutAction } from "./actions";

export const metadata: Metadata = { title: "Mon compte", robots: { index: false } };

const TABS = { avenir: "À venir", attente: "À payer", passes: "Passés", annules: "Annulés" } as const;
type Tab = keyof typeof TABS;

export default async function Account({ searchParams }: { searchParams: Promise<{ onglet?: string; bienvenue?: string }> }) {
  const me = await requireClient();
  const sp = await searchParams;
  const today = todayISO();
  const [s, rows] = await Promise.all([getSettings(), query(`
    SELECT b.*, a.name AS apt, a.slug, p.neighborhood, p.city, p.address, p.name AS property,
           a.wifi_name, a.wifi_password, a.access_instructions, a.arrival_guide, a.checkin_time, a.checkout_time,
           p.latitude::float AS lat, p.longitude::float AS lng,
           (SELECT url FROM apartment_photos ph WHERE ph.apartment_id = a.id ORDER BY sort_order, id LIMIT 1) AS cover,
           (b.status = 'EN_ATTENTE_PAIEMENT' AND b.expires_at IS NOT NULL AND b.expires_at <= now()) AS expired,
           COALESCE((SELECT SUM(amount) FROM payments WHERE booking_id = b.id), 0) AS paid
    FROM bookings b JOIN apartments a ON a.id = b.apartment_id JOIN buildings bu ON bu.id = a.building_id JOIN properties p ON p.id = bu.property_id
    WHERE b.client_id = $1 ORDER BY b.start_date DESC`, [me.id])]);

  const groups: Record<Tab, any[]> = {
    attente: rows.filter((b) => b.status === "EN_ATTENTE_PAIEMENT" && !b.expired),
    avenir: rows.filter((b) => b.status === "CONFIRMEE" && b.end_date >= today).reverse(),
    passes: rows.filter((b) => b.status === "TERMINEE" || (b.status === "CONFIRMEE" && b.end_date < today)),
    annules: rows.filter((b) => b.status === "ANNULEE" || b.status === "EXPIREE" || b.expired),
  };
  const tab: Tab = (sp.onglet && sp.onglet in TABS ? sp.onglet : groups.attente.length ? "attente" : "avenir") as Tab;
  const list = groups[tab];
  const wa = s.whatsapp ? `https://wa.me/${s.whatsapp}` : null;

  const next = groups.avenir.find((b) => b.start_date >= today) ?? groups.avenir[0];
  const inDays = next ? Math.round((Date.parse(next.start_date) - Date.parse(today)) / 864e5) : null;
  const when = inDays === null ? "" : inDays <= 0 ? "en cours" : inDays === 1 ? "arrivée demain" : `arrivée dans ${inDays} jours`;

  return (
    <div className="container acct">
      <section className="acct-hero">
        <div className="acct-hero-in">
          <span className="acct-kicker">Espace client</span>
          <h1>Bonjour {me.fullName.split(" ")[0]}</h1>
          <p className="acct-next">{next ? <>Prochain séjour : <b>{next.apt}</b>, {when}</> : "Aucun séjour prévu pour l'instant."}</p>
          <div className="acct-stats">
            <Link href="/compte?onglet=avenir"><b>{groups.avenir.length}</b><span>à venir</span></Link>
            <Link href="/compte?onglet=attente" className={groups.attente.length ? "hot" : ""}><b>{groups.attente.length}</b><span>à payer</span></Link>
            <Link href="/compte?onglet=passes"><b>{groups.passes.length}</b><span>{groups.passes.length > 1 ? "séjours passés" : "séjour passé"}</span></Link>
          </div>
          <Link className="btn acct-cta" href="/#appartements"><Plus className="ico" aria-hidden />Nouvelle réservation</Link>
        </div>
      </section>
      {sp.bienvenue && <div className="alert alert-ok">Votre compte est créé. Vos prochaines réservations apparaîtront ici automatiquement.</div>}

      <nav className="acct-tabs" aria-label="Mes réservations">
        {(Object.keys(TABS) as Tab[]).map((k) => (
          <Link key={k} href={`/compte?onglet=${k}`} className={k === tab ? "on" : ""}>
            {TABS[k]} <span className="count">{groups[k].length}</span>
          </Link>
        ))}
      </nav>

      <div className="acct-layout">
        <div className="pass-list">
          {list.length === 0 && (
            <div className="pass-empty">
              <h3>{tab === "attente" ? "Aucun paiement en attente" : tab === "avenir" ? "Aucun séjour à venir" : "Rien ici pour l'instant"}</h3>
              <p className="muted">Une réservation faite avant la création de votre compte ? Ajoutez-la avec sa référence.</p>
              <Link className="btn btn-ghost" href="/#appartements">Voir les appartements <ArrowRight className="ico" aria-hidden /></Link>
            </div>
          )}
          {list.map((b, i) => {
            const pending = b.status === "EN_ATTENTE_PAIEMENT" && !b.expired;
            const past = groups.passes.includes(b);
            const maps = b.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.address}, ${b.city}`)}` : null;
            const waMsg = wa ? `${wa}?text=${encodeURIComponent(`Bonjour, au sujet de ma réservation ${b.reference} (${b.apt}).`)}` : null;
            const guideOpen = b.status === "CONFIRMEE" && today >= addDays(b.start_date, -2) && today < b.end_date;
            return (
              <article key={b.id} className={`pass${pending ? " is-pending" : ""}${past ? " is-past" : ""}`} style={{ animationDelay: `${i * 60}ms` }}>
                <div className="pass-photo">
                  {b.cover ? <img src={b.cover} alt="" /> : <span className="pass-ph" aria-hidden />}
                  <span className="pass-status"><StatusBadge status={b.expired ? "EXPIREE" : b.status} proof={!!b.proof_sent_at} /></span>
                </div>
                <div className="pass-body">
                  <header className="pass-head">
                    <div style={{ minWidth: 0 }}>
                      <h3>{b.apt}</h3>
                      <div className="pass-where"><MapPin className="ico-sm" aria-hidden />{b.property}{b.neighborhood ? ` · ${b.neighborhood}` : ""}</div>
                    </div>
                    <span className="pass-ref">{b.reference}</span>
                  </header>

                  <div className="pass-route">
                    <DayBlock d={b.start_date} label="Arrivée" hint={`dès ${b.checkin_time ?? "14:00"}`} />
                    <div className="pass-mid">
                      <span>{b.nights ? plural(b.nights, "nuit", "nuits") : plural(b.months, "mois", "mois")}</span>
                      <i aria-hidden />
                      <span>{plural(b.guests, "personne", "personnes")}</span>
                    </div>
                    <DayBlock d={b.end_date} label="Départ" hint={`avant ${b.checkout_time ?? "11:00"}`} right />
                  </div>

                  <div className="pass-cut" aria-hidden />

                  <footer className="pass-stub">
                    <div className="pass-amount">
                      <small>{pending ? "À payer" : "Payé"}</small>
                      <b>{fcfa(pending ? b.due_now : b.paid)}</b>
                    </div>
                    <div className="pass-actions">
                      {pending && <Link className="primary" href={`/reservation/${b.reference}`}><CreditCard className="ico-sm" aria-hidden />{b.proof_sent_at ? "Suivre le paiement" : "Payer"}</Link>}
                      {b.status === "CONFIRMEE" && !past && <Link className="primary" href={`/compte/sejour/${b.reference}`}><KeyRound className="ico-sm" aria-hidden />Mon séjour</Link>}
                      {!pending && <Link href={`/reservation/${b.reference}`}><Eye className="ico-sm" aria-hidden />Détails</Link>}
                      <a href={`/fiche/${b.slug}`} target="_blank"><FileDown className="ico-sm" aria-hidden />Fiche</a>
                      {maps && !past && b.status === "CONFIRMEE" && <a href={maps} target="_blank" rel="noopener"><MapPin className="ico-sm" aria-hidden />Itinéraire</a>}
                      {waMsg && <a href={waMsg} target="_blank" rel="noopener"><MessageCircle className="ico-sm" aria-hidden />Nous écrire</a>}
                      {(past || tab === "annules") && <Link href={`/appartements/${b.slug}`}><RotateCcw className="ico-sm" aria-hidden />Réserver à nouveau</Link>}
                      {pending && !b.proof_sent_at && (
                        <form action={clientCancelAction}>
                          <input type="hidden" name="reference" value={b.reference} />
                          <ConfirmButton className="danger" message="Annuler cette réservation ? Les dates seront remises en vente.">
                            <XCircle className="ico-sm" aria-hidden />Annuler
                          </ConfirmButton>
                        </form>
                      )}
                    </div>
                  </footer>
                </div>

                {guideOpen && (
                  <div className="trip-guide pass-guide" id={`guide-${b.id}`}>
                    <b className="pg-title"><KeyRound className="ico-sm" aria-hidden /> Guide d'arrivée</b>
                    <div className="tg-grid">
                      <div><small>Adresse</small>{b.property}{b.address ? `, ${b.address}` : ""}, {b.neighborhood ? `${b.neighborhood}, ` : ""}{b.city}</div>
                      <div><small>Arrivée / départ</small>à partir de {b.checkin_time ?? "14:00"} · avant {b.checkout_time ?? "11:00"}</div>
                      {b.wifi_name && <div><small><Wifi className="ico-xs" aria-hidden /> Wi-Fi</small>{b.wifi_name} · <code>{b.wifi_password ?? "—"}</code></div>}
                    </div>
                    {b.access_instructions && <p className="small" style={{ margin: "10px 0 0", whiteSpace: "pre-line" }}><b>Accès et clés : </b>{b.access_instructions}</p>}
                    {b.arrival_guide && <ul className="small pg-list">{String(b.arrival_guide).split("\n").filter((x: string) => x.trim()).map((x: string, k: number) => <li key={k}>{x}</li>)}</ul>}
                    {b.lat && b.lng && <a className="btn btn-primary btn-sm" style={{ marginTop: 12 }} target="_blank" rel="noopener" href={`https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lng}`}><MapPin className="ico-sm" aria-hidden />Itinéraire</a>}
                  </div>
                )}
                {b.status === "CONFIRMEE" && today < addDays(b.start_date, -2) && (
                  <p className="pass-note"><KeyRound className="ico-sm" aria-hidden /> Votre guide d'arrivée (adresse exacte, accès, Wi-Fi) apparaîtra ici le {formatDate(addDays(b.start_date, -2))}.</p>
                )}
              </article>
            );
          })}
        </div>

        <aside className="acct-side">
          <div className="me-card">
            <div className="me-id">
              <span className="me-av" aria-hidden>{me.fullName.charAt(0).toUpperCase()}</span>
              <div style={{ minWidth: 0 }}><b>{me.fullName}</b><span>{me.email ?? me.phone}</span></div>
            </div>
            <nav className="me-menu">
              <Link href="/compte/profil"><UserRound className="ico-sm" aria-hidden />Mon profil</Link>
              {wa && <a href={wa} target="_blank" rel="noopener"><MessageCircle className="ico-sm" aria-hidden />Nous écrire sur WhatsApp</a>}
              <Link href="/#appartements"><Plus className="ico-sm" aria-hidden />Réserver un autre séjour</Link>
              <form action={clientLogoutAction}><button className="out"><LogOut className="ico-sm" aria-hidden />Déconnexion</button></form>
            </nav>
          </div>
          <div className="me-card">
            <h3>Ajouter une réservation</h3>
            <p className="tiny">Faite avant votre inscription ou par téléphone ? Indiquez sa référence et le numéro utilisé pour réserver.</p>
            <ActionForm action={attachAction} resetOnSuccess>
              <label className="field">Référence<input type="text" name="reference" required placeholder="RES-ABC123" style={{ textTransform: "uppercase" }} /></label>
              <label className="field">Téléphone utilisé<input type="tel" name="phone" placeholder={me.phone} /></label>
              <Submit className="btn btn-primary btn-block">Ajouter</Submit>
            </ActionForm>
          </div>
        </aside>
      </div>
    </div>
  );
}

const JOURS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
/** Une date de séjour en « billet » : le jour en grand, le reste en petit. */
function DayBlock({ d, label, hint, right }: { d: string; label: string; hint: string; right?: boolean }) {
  const dt = new Date(String(d).slice(0, 10) + "T00:00:00Z");
  return (
    <div className={`day-block${right ? " right" : ""}`}>
      <small>{label}</small>
      <div className="db-main"><b>{dt.getUTCDate()}</b><span>{JOURS[dt.getUTCDay()]}<br />{MOIS[dt.getUTCMonth()]} {dt.getUTCFullYear()}</span></div>
      <em>{hint}</em>
    </div>
  );
}
