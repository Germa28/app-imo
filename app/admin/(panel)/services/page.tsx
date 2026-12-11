import { requirePerm } from "@/lib/auth";
import { query } from "@/lib/db";
import { fcfa } from "@/lib/format";
import ActionForm, { Submit, ConfirmButton } from "@/components/ActionForm";
import ServiceIcon from "@/components/ServiceIcon";
import { saveServiceAction, deleteServiceAction } from "../../actions-services";
import { SERVICE_ICONS, UNIT_LABEL, type Service } from "@/lib/services";

export const metadata = { title: "Services en plus" };

const ICON_LABEL: Record<string, string> = { car: "Voiture", basket: "Panier", clock: "Horloge", sunrise: "Lever de soleil", sparkles: "Ménage", coffee: "Café",
  baby: "Bébé", shirt: "Linge", utensils: "Repas", flower: "Fleurs", plane: "Avion", key: "Clé" };

function ServiceForm({ s }: { s?: Service & { active: boolean } }) {
  return (
    <ActionForm action={saveServiceAction} resetOnSuccess={!s}>
      {s && <input type="hidden" name="id" value={s.id} />}
      <div className="row-2">
        <label className="field">Nom<input name="name" required maxLength={80} defaultValue={s?.name} placeholder="Navette aéroport" /></label>
        <label className="field">Nom en anglais <span className="hint" style={{ display: "inline" }}>facultatif</span><input name="name_en" maxLength={80} defaultValue={s?.name_en ?? ""} /></label>
      </div>
      <label className="field">Description<input name="description" maxLength={240} defaultValue={s?.description ?? ""} placeholder="Un chauffeur vous attend à l'aéroport avec votre nom." /></label>
      <label className="field">Description en anglais <span className="hint" style={{ display: "inline" }}>facultatif</span><input name="description_en" maxLength={240} defaultValue={s?.description_en ?? ""} /></label>
      <div className="row-3">
        <label className="field">Prix (FCFA)<input name="price" inputMode="numeric" required defaultValue={s?.price} /></label>
        <label className="field">Compté
          <select name="unit" defaultValue={s?.unit ?? "SEJOUR"}>
            {Object.entries(UNIT_LABEL).map(([k, v]) => <option key={k} value={k}>{v.fr}</option>)}
          </select>
        </label>
        <label className="field">Quantité max <span className="hint" style={{ display: "inline" }}>« l'unité »</span><input name="max_qty" inputMode="numeric" defaultValue={s?.max_qty ?? 1} /></label>
      </div>
      <div className="row-2">
        <label className="field">Délai minimum avant l'arrivée (heures)<input name="notice_hours" inputMode="numeric" defaultValue={s?.notice_hours ?? 24} /></label>
        <label className="field">Icône
          <select name="icon" defaultValue={s?.icon ?? "sparkles"}>
            {SERVICE_ICONS.map((i) => <option key={i} value={i}>{ICON_LABEL[i]}</option>)}
          </select>
        </label>
      </div>
      <div className="checks">
        <label><input type="checkbox" name="bookable" defaultChecked={s ? s.bookable : true} /> Proposé au moment de réserver</label>
        <label><input type="checkbox" name="during_stay" defaultChecked={s?.during_stay ?? false} /> Demandable pendant le séjour</label>
        <label><input type="checkbox" name="active" defaultChecked={s ? s.active : true} /> En vente</label>
      </div>
      <Submit>{s ? "Enregistrer" : "Ajouter le service"}</Submit>
    </ActionForm>
  );
}

export default async function ServicesPage() {
  await requirePerm("services.manage");
  const list = await query<Service & { active: boolean; sold: number; revenue: number }>(`
    SELECT s.*, (SELECT count(*)::int FROM booking_services x JOIN bookings b ON b.id = x.booking_id WHERE x.service_id = s.id AND b.status IN ('CONFIRMEE','TERMINEE')) AS sold,
      (SELECT COALESCE(sum(x.total),0)::int FROM booking_services x JOIN bookings b ON b.id = x.booking_id WHERE x.service_id = s.id AND b.status IN ('CONFIRMEE','TERMINEE')) AS revenue
    FROM services s ORDER BY s.active DESC, s.sort_order, s.id`);
  const upcoming = await query(`
    SELECT x.id, x.label, x.qty, x.done, b.id AS bid, b.reference, b.start_date, a.name AS apt, c.full_name
    FROM booking_services x JOIN bookings b ON b.id = x.booking_id JOIN apartments a ON a.id = b.apartment_id JOIN clients c ON c.id = b.client_id
    WHERE b.status = 'CONFIRMEE' AND b.end_date >= CURRENT_DATE AND NOT x.done ORDER BY b.start_date LIMIT 30`);
  return (
    <div>
      <div className="admin-top"><div><h1>Services en plus</h1>
        <p className="page-sub">Navette, courses, départ tardif… proposés au client pendant la réservation et pendant son séjour.</p></div></div>
      <div className="split">
        <div style={{ display: "grid", gap: 14 }}>
          {list.map((s) => (
            <details key={s.id} className={`card svc-admin${s.active ? "" : " off"}`}>
              <summary>
                <span className="svc-ico"><ServiceIcon name={s.icon} /></span>
                <span className="svc-tx"><b>{s.name}</b><small>{fcfa(s.price)} {UNIT_LABEL[s.unit].fr}{s.active ? "" : " · retiré de la vente"}{s.during_stay ? " · aussi pendant le séjour" : ""}</small></span>
                <span className="svc-sold"><b>{s.sold}</b><small>vendu{s.sold > 1 ? "s" : ""} · {fcfa(s.revenue)}</small></span>
              </summary>
              <div className="pad" style={{ paddingTop: 4 }}>
                <ServiceForm s={s} />
                <form action={deleteServiceAction} style={{ marginTop: 8 }}>
                  <input type="hidden" name="id" value={s.id} />
                  <ConfirmButton className="btn btn-ghost btn-sm" message="Supprimer ce service ? S'il a déjà été vendu, il est seulement retiré de la vente.">Supprimer</ConfirmButton>
                </form>
              </div>
            </details>
          ))}
        </div>
        <div style={{ display: "grid", gap: 20, alignContent: "start" }}>
          <div className="card pad"><h3>Nouveau service</h3><ServiceForm /></div>
          <div className="card pad">
            <h3>À préparer</h3>
            {upcoming.length === 0 ? <p className="muted small">Aucun service à livrer pour les séjours en cours ou à venir.</p> : (
              <div className="agenda">{upcoming.map((x) => (
                <a key={x.id} href={`/admin/reservations/${x.bid}`} className="agenda-row">
                  <span className="date-tile"><b>{new Date(x.start_date + "T00:00:00Z").getUTCDate()}</b><small>{["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."][new Date(x.start_date + "T00:00:00Z").getUTCMonth()]}</small></span>
                  <span className="agenda-tx"><b>{x.label}{x.qty > 1 ? ` × ${x.qty}` : ""}</b><span>{x.full_name} · {x.apt}</span></span>
                </a>))}</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
