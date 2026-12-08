import ActionForm, { Submit } from "./ActionForm";
import { saveApartmentAction } from "@/app/admin/actions";

type Building = { id: number; name: string; property: string };

export default function ApartmentForm({ a, buildings, amenities }: { a?: any; buildings: Building[]; amenities?: string[] }) {
  const v = a ?? { bedrooms: 1, bathrooms: 1, capacity: 2, status: "DISPONIBLE", published: true, allow_short: true, allow_monthly: true, advance_months: 1, min_nights: 1, cleaning_fee: 0, deposit: 0 };
  return (
    <ActionForm action={saveApartmentAction}>
      {a && <input type="hidden" name="id" value={a.id} />}
      <div className="card pad" style={{ marginBottom: 20 }}>
        <h3>Informations</h3>
        <div className="row-3">
          <label className="field">Nom affiché<input type="text" name="name" defaultValue={v.name} required placeholder="Ex. Studio Cocotiers" /></label>
          <label className="field">Code interne<input type="text" name="code" defaultValue={v.code} required placeholder="Ex. A-101" /></label>
          <label className="field">Type<input type="text" name="type" defaultValue={v.type} placeholder="Studio, F2, F3…" /></label>
        </div>
        <div className="row-2">
          <label className="field">Bâtiment
            <select name="buildingId" defaultValue={v.building_id} required>
              {buildings.map((b) => <option key={b.id} value={b.id}>{b.property} — {b.name}</option>)}
            </select>
          </label>
          <label className="field">État
            <select name="status" defaultValue={v.status}>
              <option value="DISPONIBLE">Disponible à la location</option>
              <option value="EN_TRAVAUX">En travaux</option>
              <option value="HORS_SERVICE">Hors service</option>
            </select>
          </label>
        </div>
        <label className="field">Phrase d'accroche<input type="text" name="summary" defaultValue={v.summary ?? ""} maxLength={160} /></label>
        <label className="field">Description<textarea name="description" defaultValue={v.description ?? ""} style={{ minHeight: 130 }} /></label>
        <details style={{ marginBottom: 12 }}>
          <summary className="small" style={{ cursor: "pointer", color: "var(--brand)", fontWeight: 600 }}>Version anglaise (facultatif, pour les visiteurs en anglais)</summary>
          <label className="field">Phrase d'accroche (anglais)<input type="text" name="summary_en" defaultValue={v.summary_en ?? ""} maxLength={160} /></label>
          <label className="field">Description (anglais)<textarea name="description_en" defaultValue={v.description_en ?? ""} style={{ minHeight: 110 }} /></label>
          <label className="field">Règlement intérieur (anglais)<textarea name="house_rules_en" defaultValue={v.house_rules_en ?? ""} placeholder={"One per line:\nNo smoking\nNo parties"} /></label>
        </details>
        <div className="row-3">
          <label className="field">Surface (m²)<input type="number" name="surface" defaultValue={v.surface ?? ""} /></label>
          <label className="field">Chambres<input type="number" name="bedrooms" defaultValue={v.bedrooms} min={0} /></label>
          <label className="field">Salles de bain<input type="number" name="bathrooms" defaultValue={v.bathrooms} min={0} /></label>
        </div>
        <div className="row-3">
          <label className="field">Personnes max.<input type="number" name="capacity" defaultValue={v.capacity} min={1} /></label>
          <label className="field">Étage<input type="number" name="floor" defaultValue={v.floor ?? ""} /></label>
          <div />
        </div>
        <div className="row-3">
          <label className="field">Arrivée à partir de<input type="text" name="checkin_time" defaultValue={v.checkin_time ?? "14:00"} placeholder="14:00" /></label>
          <label className="field">Départ avant<input type="text" name="checkout_time" defaultValue={v.checkout_time ?? "11:00"} placeholder="11:00" /></label>
          <div />
        </div>
        <label className="field">Règlement intérieur<textarea name="house_rules" defaultValue={v.house_rules ?? ""} placeholder={"Un point par ligne :\nNon-fumeur\nPas de fête\nAnimaux sur demande"} />
          <span className="hint">Affiché sur la fiche de l'appartement et sur la fiche descriptive imprimable.</span></label>
        <label className="field">Équipements<textarea name="amenities" defaultValue={(amenities ?? []).join("\n")} placeholder={"Un par ligne :\nClimatisation\nWi-Fi fibre\nGroupe électrogène"} />
          <span className="hint">Un équipement par ligne.</span></label>
      </div>

      <div className="card pad" style={{ marginBottom: 20 }}>
        <h3>Guide d'arrivée</h3>
        <p className="tiny" style={{ marginTop: 0 }}>Privé : le client le voit sur sa page de réservation à partir de 2 jours avant son arrivée, et il est rappelé la veille. L'équipe de ménage voit aussi les consignes d'accès.</p>
        <div className="row-2">
          <label className="field">Nom du Wi-Fi<input type="text" name="wifi_name" maxLength={100} defaultValue={v.wifi_name ?? ""} /></label>
          <label className="field">Mot de passe Wi-Fi<input type="text" name="wifi_password" maxLength={100} defaultValue={v.wifi_password ?? ""} autoComplete="off" /></label>
        </div>
        <label className="field">Accès et clés<textarea name="access_instructions" maxLength={1500} defaultValue={v.access_instructions ?? ""} placeholder={"Ex. Le gardien Paul vous remet les clés (+229 01 …).\nPortail bleu, 2e étage, porte de droite."} /></label>
        <label className="field">Infos utiles<textarea name="arrival_guide" maxLength={3000} defaultValue={v.arrival_guide ?? ""} placeholder={"Un point par ligne :\nSupermarché à 200 m (Erevan)\nPharmacie de garde : …\nGroupe électrogène : interrupteur dans la cuisine"} /></label>
      </div>

      <div className="card pad" style={{ marginBottom: 20 }}>
        <h3>Location et tarifs (FCFA)</h3>
        <label className="check"><input type="checkbox" name="allow_short" defaultChecked={v.allow_short} /> Location à la nuit (courte durée)</label>
        <div className="row-3">
          <label className="field">Prix par nuit<input type="number" name="nightly_price" defaultValue={v.nightly_price ?? ""} /></label>
          <label className="field">Frais de ménage<input type="number" name="cleaning_fee" defaultValue={v.cleaning_fee} /></label>
          <label className="field">Nuits minimum<input type="number" name="min_nights" defaultValue={v.min_nights} min={1} /></label>
        </div>
        <label className="check"><input type="checkbox" name="allow_monthly" defaultChecked={v.allow_monthly} /> Location au mois et à l'année (moyenne et longue durée)</label>
        <div className="row-3">
          <label className="field">Loyer mensuel<input type="number" name="monthly_price" defaultValue={v.monthly_price ?? ""} /></label>
          <label className="field">Caution<input type="number" name="deposit" defaultValue={v.deposit} /></label>
          <label className="field">Mois d'avance à l'entrée<input type="number" name="advance_months" defaultValue={v.advance_months} min={1} max={12} /></label>
        </div>
        <label className="field">Coût d'acquisition ou d'aménagement
          <input type="number" name="acquisition_cost" defaultValue={v.acquisition_cost ?? ""} />
          <span className="hint">Non affiché sur le site. Sert à calculer le retour sur investissement.</span></label>
        <label className="check"><input type="checkbox" name="published" defaultChecked={v.published} /> Visible sur le site</label>
      </div>
      <Submit>{a ? "Enregistrer les modifications" : "Créer l'appartement"}</Submit>
    </ActionForm>
  );
}
