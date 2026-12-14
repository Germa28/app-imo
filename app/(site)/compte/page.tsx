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
import { getI18n } from "@/lib/prefs";
import { fmtDate, type Lang } from "@/lib/i18n";

// textes de l'espace client, en français et en anglais (refonte Horizon)
const LX = {
  fr: { tabs: { avenir: "À venir", attente: "À payer", passes: "Passés", annules: "Annulés" }, kicker: "Espace client", hello: "Bonjour", nextStay: "Prochain séjour :", noStay: "Aucun séjour prévu pour l'instant.",
    ongoing: "en cours", tomorrow: "arrivée demain", inDays: (n: number) => `arrivée dans ${n} jours`, upcoming: "à venir", toPay: "à payer", pastN: (n: number) => n > 1 ? "séjours passés" : "séjour passé",
    newBooking: "Nouvelle réservation", welcome: "Votre compte est créé. Vos prochaines réservations apparaîtront ici automatiquement.", myBookings: "Mes réservations",
    emptyPay: "Aucun paiement en attente", emptyNext: "Aucun séjour à venir", emptyAny: "Rien ici pour l'instant", emptyHint: "Une réservation faite avant la création de votre compte ? Ajoutez-la avec sa référence.", seeApts: "Voir les appartements",
    waAbout: (r: string, a: string) => `Bonjour, au sujet de ma réservation ${r} (${a}).`, arrival: "Arrivée", departure: "Départ", from: (h: string) => `dès ${h}`, before: (h: string) => `avant ${h}`,
    nights: (n: number) => plural(n, "nuit", "nuits"), months: (n: number) => plural(n, "mois", "mois"), people: (n: number) => plural(n, "personne", "personnes"),
    toPayL: "À payer", paid: "Payé", trackPay: "Suivre le paiement", pay: "Payer", myStay: "Mon séjour", details: "Détails", sheet: "Fiche", route: "Itinéraire", write: "Nous écrire", again: "Réserver à nouveau",
    cancelQ: "Annuler cette réservation ? Les dates seront remises en vente.", cancel: "Annuler", guide: "Guide d'arrivée", address: "Adresse", inOut: "Arrivée / départ", fromTo: (a: string, b: string) => `à partir de ${a} · avant ${b}`,
    access: "Accès et clés : ", guideLater: (d: string) => `Votre guide d'arrivée (adresse exacte, accès, Wi-Fi) apparaîtra ici le ${d}.`, profile: "Mon profil", waUs: "Nous écrire sur WhatsApp", another: "Réserver un autre séjour", logout: "Déconnexion",
    addTitle: "Ajouter une réservation", addHint: "Faite avant votre inscription ou par téléphone ? Indiquez sa référence et le numéro utilisé pour réserver.", ref: "Référence", phoneUsed: "Téléphone utilisé", add: "Ajouter" },
  en: { tabs: { avenir: "Upcoming", attente: "To pay", passes: "Past", annules: "Cancelled" }, kicker: "Guest space", hello: "Hello", nextStay: "Next stay:", noStay: "No stay planned yet.",
    ongoing: "in progress", tomorrow: "arriving tomorrow", inDays: (n: number) => `arriving in ${n} days`, upcoming: "upcoming", toPay: "to pay", pastN: (n: number) => n > 1 ? "past stays" : "past stay",
    newBooking: "New booking", welcome: "Your account is ready. Your next bookings will appear here automatically.", myBookings: "My bookings",
    emptyPay: "No payment pending", emptyNext: "No upcoming stay", emptyAny: "Nothing here yet", emptyHint: "Booked before creating your account? Add it with its reference.", seeApts: "See the apartments",
    waAbout: (r: string, a: string) => `Hello, about my booking ${r} (${a}).`, arrival: "Arrival", departure: "Departure", from: (h: string) => `from ${h}`, before: (h: string) => `before ${h}`,
    nights: (n: number) => `${n} night${n > 1 ? "s" : ""}`, months: (n: number) => `${n} month${n > 1 ? "s" : ""}`, people: (n: number) => `${n} guest${n > 1 ? "s" : ""}`,
    toPayL: "To pay", paid: "Paid", trackPay: "Track payment", pay: "Pay", myStay: "My stay", details: "Details", sheet: "Sheet", route: "Directions", write: "Message us", again: "Book again",
    cancelQ: "Cancel this booking? The dates will be released.", cancel: "Cancel", guide: "Arrival guide", address: "Address", inOut: "Check-in / check-out", fromTo: (a: string, b: string) => `from ${a} · before ${b}`,
    access: "Access and keys: ", guideLater: (d: string) => `Your arrival guide (exact address, access, Wi-Fi) will appear here on ${d}.`, profile: "My profile", waUs: "Message us on WhatsApp", another: "Book another stay", logout: "Sign out",
    addTitle: "Add a booking", addHint: "Booked before signing up or by phone? Enter its reference and the phone number used to book.", ref: "Reference", phoneUsed: "Phone used", add: "Add" },
};

export const metadata: Metadata = { title: "Mon compte", robots: { index: false } };

type Tab = "avenir" | "attente" | "passes" | "annules";

export default async function Account({ searchParams }: { searchParams: Promise<{ onglet?: string; bienvenue?: string }> }) {
  const me = await requireClient();
  const sp = await searchParams;
  const { lang } = await getI18n();
  const L = LX[lang];
  const TABS = L.tabs;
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
  const tab: Tab = (sp.onglet && sp.onglet in L.tabs ? sp.onglet : groups.attente.length ? "attente" : "avenir") as Tab;
  const list = groups[tab];
  const wa = s.whatsapp ? `https://wa.me/${s.whatsapp}` : null;

  const next = groups.avenir.find((b) => b.start_date >= today) ?? groups.avenir[0];
  const inDays = next ? Math.round((Date.parse(next.start_date) - Date.parse(today)) / 864e5) : null;
  const when = inDays === null ? "" : inDays <= 0 ? L.ongoing : inDays === 1 ? L.tomorrow : L.inDays(inDays);

  return (
    <div className="container acct">
      <section className="acct-hero">
        <div className="acct-hero-in">
          <span className="acct-kicker">{L.kicker}</span>
          <h1>{L.hello} {me.fullName.split(" ")[0]}</h1>
          <p className="acct-next">{next ? <>{L.nextStay} <b>{next.apt}</b>, {when}</> : L.noStay}</p>
          <div className="acct-stats">
            <Link href="/compte?onglet=avenir"><b>{groups.avenir.length}</b><span>{L.upcoming}</span></Link>
            <Link href="/compte?onglet=attente" className={groups.attente.length ? "hot" : ""}><b>{groups.attente.length}</b><span>{L.toPay}</span></Link>
            <Link href="/compte?onglet=passes"><b>{groups.passes.length}</b><span>{L.pastN(groups.passes.length)}</span></Link>
          </div>
          <Link className="btn acct-cta" href="/appartements"><Plus className="ico" aria-hidden />{L.newBooking}</Link>
        </div>
      </section>
      {sp.bienvenue && <div className="alert alert-ok">{L.welcome}</div>}

      <nav className="acct-tabs" aria-label={L.myBookings}>
        {(Object.keys(L.tabs) as Tab[]).map((k) => (
          <Link key={k} href={`/compte?onglet=${k}`} className={k === tab ? "on" : ""}>
            {TABS[k]} <span className="count">{groups[k].length}</span>
          </Link>
        ))}
      </nav>

      <div className="acct-layout">
        <div className="pass-list">
          {list.length === 0 && (
            <div className="pass-empty">
              <h3>{tab === "attente" ? L.emptyPay : tab === "avenir" ? L.emptyNext : L.emptyAny}</h3>
              <p className="muted">{L.emptyHint}</p>
              <Link className="btn btn-ghost" href="/appartements">{L.seeApts} <ArrowRight className="ico" aria-hidden /></Link>
            </div>
          )}
          {list.map((b, i) => {
            const pending = b.status === "EN_ATTENTE_PAIEMENT" && !b.expired;
            const past = groups.passes.includes(b);
            const maps = b.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.address}, ${b.city}`)}` : null;
            const waMsg = wa ? `${wa}?text=${encodeURIComponent(L.waAbout(b.reference, b.apt))}` : null;
            const guideOpen = b.status === "CONFIRMEE" && today >= addDays(b.start_date, -2) && today < b.end_date;
            return (
              <article key={b.id} className={`pass${pending ? " is-pending" : ""}${past ? " is-past" : ""}`} style={{ animationDelay: `${i * 60}ms` }}>
                <div className="pass-photo">
                  {b.cover ? <img src={b.cover} alt="" /> : <span className="pass-ph" aria-hidden />}
                  <span className="pass-status"><StatusBadge status={b.expired ? "EXPIREE" : b.status} proof={!!b.proof_sent_at} lang={lang} /></span>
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
                    <DayBlock d={b.start_date} label={L.arrival} hint={L.from(b.checkin_time ?? "14:00")} lang={lang} />
                    <div className="pass-mid">
                      <span>{b.nights ? L.nights(b.nights) : L.months(b.months)}</span>
                      <i aria-hidden />
                      <span>{L.people(b.guests)}</span>
                    </div>
                    <DayBlock d={b.end_date} label={L.departure} hint={L.before(b.checkout_time ?? "11:00")} right lang={lang} />
                  </div>

                  <div className="pass-cut" aria-hidden />

                  <footer className="pass-stub">
                    <div className="pass-amount">
                      <small>{pending ? L.toPayL : L.paid}</small>
                      <b>{fcfa(pending ? b.due_now : b.paid)}</b>
                    </div>
                    <div className="pass-actions">
                      {pending && <Link className="primary" href={`/reservation/${b.reference}`}><CreditCard className="ico-sm" aria-hidden />{b.proof_sent_at ? L.trackPay : L.pay}</Link>}
                      {b.status === "CONFIRMEE" && !past && <Link className="primary" href={`/compte/sejour/${b.reference}`}><KeyRound className="ico-sm" aria-hidden />{L.myStay}</Link>}
                      {!pending && <Link href={`/reservation/${b.reference}`}><Eye className="ico-sm" aria-hidden />{L.details}</Link>}
                      <a href={`/fiche/${b.slug}`} target="_blank"><FileDown className="ico-sm" aria-hidden />{L.sheet}</a>
                      {maps && !past && b.status === "CONFIRMEE" && <a href={maps} target="_blank" rel="noopener"><MapPin className="ico-sm" aria-hidden />{L.route}</a>}
                      {waMsg && <a href={waMsg} target="_blank" rel="noopener"><MessageCircle className="ico-sm" aria-hidden />{L.write}</a>}
                      {(past || tab === "annules") && <Link href={`/appartements/${b.slug}`}><RotateCcw className="ico-sm" aria-hidden />{L.again}</Link>}
                      {pending && !b.proof_sent_at && (
                        <form action={clientCancelAction}>
                          <input type="hidden" name="reference" value={b.reference} />
                          <ConfirmButton className="danger" message={L.cancelQ}>
                            <XCircle className="ico-sm" aria-hidden />{L.cancel}
                          </ConfirmButton>
                        </form>
                      )}
                    </div>
                  </footer>
                </div>

                {guideOpen && (
                  <div className="trip-guide pass-guide" id={`guide-${b.id}`}>
                    <b className="pg-title"><KeyRound className="ico-sm" aria-hidden /> {L.guide}</b>
                    <div className="tg-grid">
                      <div><small>{L.address}</small>{b.property}{b.address ? `, ${b.address}` : ""}, {b.neighborhood ? `${b.neighborhood}, ` : ""}{b.city}</div>
                      <div><small>{L.inOut}</small>{L.fromTo(b.checkin_time ?? "14:00", b.checkout_time ?? "11:00")}</div>
                      {b.wifi_name && <div><small><Wifi className="ico-xs" aria-hidden /> Wi-Fi</small>{b.wifi_name} · <code>{b.wifi_password ?? "—"}</code></div>}
                    </div>
                    {b.access_instructions && <p className="small" style={{ margin: "10px 0 0", whiteSpace: "pre-line" }}><b>{L.access}</b>{b.access_instructions}</p>}
                    {b.arrival_guide && <ul className="small pg-list">{String(b.arrival_guide).split("\n").filter((x: string) => x.trim()).map((x: string, k: number) => <li key={k}>{x}</li>)}</ul>}
                    {b.lat && b.lng && <a className="btn btn-primary btn-sm" style={{ marginTop: 12 }} target="_blank" rel="noopener" href={`https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lng}`}><MapPin className="ico-sm" aria-hidden />{L.route}</a>}
                  </div>
                )}
                {b.status === "CONFIRMEE" && today < addDays(b.start_date, -2) && (
                  <p className="pass-note"><KeyRound className="ico-sm" aria-hidden /> {L.guideLater(fmtDate(addDays(b.start_date, -2), lang))}</p>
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
              <Link href="/compte/profil"><UserRound className="ico-sm" aria-hidden />{L.profile}</Link>
              {wa && <a href={wa} target="_blank" rel="noopener"><MessageCircle className="ico-sm" aria-hidden />{L.waUs}</a>}
              <Link href="/appartements"><Plus className="ico-sm" aria-hidden />{L.another}</Link>
              <form action={clientLogoutAction}><button className="out"><LogOut className="ico-sm" aria-hidden />{L.logout}</button></form>
            </nav>
          </div>
          <div className="me-card">
            <h3>{L.addTitle}</h3>
            <p className="tiny">{L.addHint}</p>
            <ActionForm action={attachAction} resetOnSuccess>
              <label className="field">{L.ref}<input type="text" name="reference" required placeholder="RES-ABC123" style={{ textTransform: "uppercase" }} /></label>
              <label className="field">{L.phoneUsed}<input type="tel" name="phone" placeholder={me.phone} /></label>
              <Submit className="btn btn-primary btn-block">{L.add}</Submit>
            </ActionForm>
          </div>
        </aside>
      </div>
    </div>
  );
}

const JOURS: Record<Lang, string[]> = { fr: ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."], en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] };
const MOIS: Record<Lang, string[]> = { fr: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] };
/** Une date de séjour en « billet » : le jour en grand, le reste en petit. */
function DayBlock({ d, label, hint, right, lang = "fr" }: { d: string; label: string; hint: string; right?: boolean; lang?: Lang }) {
  const dt = new Date(String(d).slice(0, 10) + "T00:00:00Z");
  return (
    <div className={`day-block${right ? " right" : ""}`}>
      <small>{label}</small>
      <div className="db-main"><b>{dt.getUTCDate()}</b><span>{JOURS[lang][dt.getUTCDay()]}<br />{MOIS[lang][dt.getUTCMonth()]} {dt.getUTCFullYear()}</span></div>
      <em>{hint}</em>
    </div>
  );
}
