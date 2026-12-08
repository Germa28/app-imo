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

  return (
    <div className="container">
      <div className="acct-head">
        <span className="acct-av" aria-hidden>{me.fullName.charAt(0).toUpperCase()}</span>
        <div className="acct-kicker">Espace client</div>
        <h1>Bonjour {me.fullName.split(" ")[0]}</h1>
        <Link className="btn btn-primary" href="/#appartements"><Plus className="ico" aria-hidden />Nouvelle réservation</Link>
      </div>
      {sp.bienvenue && <div className="alert alert-ok">Votre compte est créé. Vos prochaines réservations apparaîtront ici automatiquement.</div>}

      <nav className="acct-tabs" aria-label="Mes réservations">
        {(Object.keys(TABS) as Tab[]).map((k) => (
          <Link key={k} href={`/compte?onglet=${k}`} className={k === tab ? "on" : ""}>
            {TABS[k]} <span className="count">{groups[k].length}</span>
          </Link>
        ))}
      </nav>

      <div className="acct-layout">
        <div>
          {list.length === 0 && (
            <div className="empty" style={{ marginTop: 0 }}>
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
            return (
              <article key={b.id} className="trip" style={{ animationDelay: `${i * 60}ms` }}>
                <div className="trip-main">
                  {b.cover ? <img src={b.cover} alt="" /> : <div />}
                  <div style={{ minWidth: 0 }}>
                    <div className="trip-top">
                      <div style={{ minWidth: 0 }}>
                        <h3>{b.apt}</h3>
                        <div className="pcard-where"><MapPin className="ico-sm" aria-hidden />{b.neighborhood ? `${b.neighborhood}, ` : ""}{b.city}</div>
                      </div>
                      <div className="trip-meta">
                        <StatusBadge status={b.expired ? "EXPIREE" : b.status} proof={!!b.proof_sent_at} />
                        <span className="trip-ref">{b.reference}</span>
                      </div>
                    </div>
                    <div className="trip-dates">
                      <div><small>Arrivée</small><b>{formatDate(b.start_date, true)}</b></div>
                      <span className="arrow"><ArrowRight className="ico" aria-hidden /></span>
                      <div><small>Départ</small><b>{formatDate(b.end_date, true)}</b></div>
                      <div className="trip-amount">
                        <small>{pending ? "À payer" : "Payé"}</small>
                        <b>{fcfa(pending ? b.due_now : b.paid)}</b>
                        <div className="tiny">{b.nights ? plural(b.nights, "nuit", "nuits") : plural(b.months, "mois", "mois")} · {plural(b.guests, "pers.", "pers.")}</div>
                      </div>
                    </div>
                  </div>
                </div>
                {b.status === "CONFIRMEE" && today >= addDays(b.start_date, -2) && today < b.end_date && (
                  <div className="trip-guide" id={`guide-${b.id}`}>
                    <b><KeyRound className="ico-sm" aria-hidden /> Guide d'arrivée</b>
                    <div className="tg-grid">
                      <div><small>Adresse</small>{b.property}{b.address ? `, ${b.address}` : ""}, {b.neighborhood ? `${b.neighborhood}, ` : ""}{b.city}</div>
                      <div><small>Arrivée / départ</small>à partir de {b.checkin_time ?? "14:00"} · avant {b.checkout_time ?? "11:00"}</div>
                      {b.wifi_name && <div><small><Wifi className="ico-xs" aria-hidden /> Wi-Fi</small>{b.wifi_name} · <code>{b.wifi_password ?? "—"}</code></div>}
                    </div>
                    {b.access_instructions && <p className="small" style={{ margin: "8px 0 0", whiteSpace: "pre-line" }}><b>Accès et clés : </b>{b.access_instructions}</p>}
                    {b.arrival_guide && <ul className="small" style={{ margin: "8px 0 0", paddingLeft: 18 }}>{String(b.arrival_guide).split("\n").filter((x: string) => x.trim()).map((x: string, k: number) => <li key={k}>{x}</li>)}</ul>}
                    {b.lat && b.lng && <a className="btn btn-primary btn-sm" style={{ marginTop: 10 }} target="_blank" rel="noopener" href={`https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lng}`}><MapPin className="ico-sm" aria-hidden />Itinéraire</a>}
                  </div>
                )}
                {b.status === "CONFIRMEE" && today < addDays(b.start_date, -2) && (
                  <div className="trip-guide muted small" style={{ background: "transparent" }}><KeyRound className="ico-sm" aria-hidden /> Votre guide d'arrivée (adresse exacte, accès, Wi-Fi) apparaîtra ici le {formatDate(addDays(b.start_date, -2))}.</div>
                )}
                <div className="trip-actions">
                  {pending && <Link className="primary" href={`/reservation/${b.reference}`}><CreditCard className="ico-sm" aria-hidden />{b.proof_sent_at ? "Suivre le paiement" : "Payer"}</Link>}
                  {!pending && <Link href={`/reservation/${b.reference}`}><Eye className="ico-sm" aria-hidden />Détails</Link>}
                  <a href={`/fiche/${b.slug}`} target="_blank"><FileDown className="ico-sm" aria-hidden />Fiche</a>
                  {maps && !past && b.status === "CONFIRMEE" && <a href={maps} target="_blank" rel="noopener"><MapPin className="ico-sm" aria-hidden />Itinéraire</a>}
                  {waMsg && <a href={waMsg} target="_blank" rel="noopener"><MessageCircle className="ico-sm" aria-hidden />Nous écrire</a>}
                  {(past || tab === "annules") && <Link href={`/appartements/${b.slug}`}><RotateCcw className="ico-sm" aria-hidden />Réserver à nouveau</Link>}
                  {pending && !b.proof_sent_at && (
                    <form action={clientCancelAction} style={{ marginLeft: "auto" }}>
                      <input type="hidden" name="reference" value={b.reference} />
                      <ConfirmButton className="danger" message="Annuler cette réservation ? Les dates seront remises en vente.">
                        <XCircle className="ico-sm" aria-hidden />Annuler
                      </ConfirmButton>
                    </form>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        <aside style={{ display: "grid", gap: 16 }}>
          <div className="card pad acct-card">
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <span className="account-chip" style={{ padding: 0, border: 0 }}><span className="avatar" style={{ width: 44, height: 44, fontSize: 18 }}>{me.fullName.charAt(0).toUpperCase()}</span></span>
              <div style={{ minWidth: 0 }}><b>{me.fullName}</b><div className="tiny" style={{ overflowWrap: "anywhere" }}>{me.email}</div><div className="tiny">{me.phone}</div></div>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
              <Link className="btn btn-ghost btn-sm" href="/compte/profil"><UserRound className="ico-sm" aria-hidden />Mon profil</Link>
              <form action={clientLogoutAction}><button className="btn btn-ghost btn-sm"><LogOut className="ico-sm" aria-hidden />Déconnexion</button></form>
            </div>
          </div>
          <div className="card pad acct-card">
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
