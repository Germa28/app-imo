import Link from "next/link";
import { requirePerm } from "@/lib/auth";
import { query } from "@/lib/db";
import ActionForm, { Submit } from "@/components/ActionForm";
import { addPropertyAction, addBuildingAction } from "../../actions";
import { updatePropertyAction, updateBuildingAction } from "../../actions-gestion";
import { saveAreaAction, addPlaceAction, deletePlaceAction } from "../../actions-quartier";
import { PLACE_CATS } from "@/lib/places";

const TYPES: Record<string, string> = { RESIDENCE: "Résidence", IMMEUBLE: "Immeuble", VILLA: "Villa" };

function PropertyFields({ p }: { p?: any }) {
  return (
    <>
      <label className="field">Nom<input type="text" name="name" required defaultValue={p?.name ?? ""} /></label>
      <div className="row-2">
        <label className="field">Type
          <select name="type" defaultValue={p?.type ?? "RESIDENCE"}>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        <label className="field">Adresse<input type="text" name="address" defaultValue={p?.address ?? ""} /></label>
      </div>
      <div className="row-2">
        <label className="field">Quartier<input type="text" name="neighborhood" defaultValue={p?.neighborhood ?? ""} /></label>
        <label className="field">Ville<input type="text" name="city" defaultValue={p?.city ?? "Cotonou"} /></label>
      </div>
      <label className="field">Position sur la carte<input type="text" name="gps" defaultValue={p?.latitude ? `${p.latitude}, ${p.longitude}` : ""} placeholder="6.3654, 2.4183" />
        <span className="hint">Dans Google Maps : appui long sur le bâtiment, puis copiez les deux nombres affichés.</span></label>
      <label className="field">Description (affichée sur la fiche de chaque appartement)<textarea name="description" defaultValue={p?.description ?? ""} /></label>
    </>
  );
}

export default async function Residences() {
  await requirePerm("apartments.manage");
  const props = await query(`SELECT * FROM properties ORDER BY name`);
  const buildings = await query(`SELECT b.*, (SELECT count(*) FROM apartments a WHERE a.building_id = b.id AND NOT a.archived) AS apts FROM buildings b ORDER BY b.name`);
  const apts = await query(`SELECT id, code, name, building_id FROM apartments WHERE NOT archived ORDER BY code`);
  const places = await query(`SELECT * FROM places ORDER BY sort_order, id`);

  return (
    <>
      <div className="admin-top"><h1>Résidences et immeubles</h1>
        <Link className="btn btn-primary" href="/admin/appartements/nouveau">+ Nouvel appartement</Link></div>
      <div className="split">
        <div style={{ display: "grid", gap: 20 }}>
          {props.map((p) => (
            <div key={p.id} className="card pad">
              <h3 style={{ marginBottom: 2 }}>{p.name}</h3>
              <div className="tiny">{TYPES[p.type]} · {[p.address, p.neighborhood, p.city].filter(Boolean).join(", ")}</div>
              {p.description && <p className="small muted" style={{ marginTop: 8 }}>{p.description}</p>}

              <table className="t" style={{ marginTop: 10 }}>
                <tbody>
                  {buildings.filter((b) => b.property_id === p.id).map((b) => (
                    <tr key={b.id}>
                      <td>
                        <form action={updateBuildingAction} style={{ display: "flex", gap: 6, alignItems: "center" }}>
                          <input type="hidden" name="id" value={b.id} />
                          <input type="text" name="name" defaultValue={b.name} style={{ marginTop: 0, padding: "6px 8px", fontSize: 14 }} aria-label="Nom du bâtiment" />
                          <input type="number" name="floors" defaultValue={b.floors ?? ""} placeholder="Étages" style={{ marginTop: 0, width: 90, padding: "6px 8px", fontSize: 14 }} aria-label="Étages" />
                          <button className="btn btn-ghost btn-sm">OK</button>
                        </form>
                      </td>
                      <td className="small">
                        {apts.filter((a) => a.building_id === b.id).map((a) => <Link key={a.id} href={`/admin/appartements/${a.id}`} style={{ marginRight: 8 }}>{a.code}</Link>)}
                        {b.apts === 0 && <span className="tiny">Aucun appartement</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <form action={addBuildingAction} style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                <input type="hidden" name="propertyId" value={p.id} />
                <input type="text" name="name" placeholder="Nouveau bâtiment, ex. Bâtiment B" style={{ marginTop: 0, flex: 1, minWidth: 200 }} required />
                <input type="number" name="floors" placeholder="Étages" style={{ marginTop: 0, width: 100 }} />
                <button className="btn btn-ghost btn-sm">Ajouter le bâtiment</button>
              </form>
              <details className="area-adm">
                <summary>Le quartier · {places.filter((x) => x.property_id === p.id).length} lieu(x) utile(s){p.airport_minutes ? ` · aéroport à ${p.airport_minutes} min` : ""}</summary>
                <p className="tiny">Affiché sur la fiche de chaque appartement, dans « Vivre à {p.neighborhood ?? "…"} ».</p>
                <ActionForm action={saveAreaAction}>
                  <input type="hidden" name="propertyId" value={p.id} />
                  <label className="field">Le quartier en deux phrases<textarea name="area_intro" defaultValue={p.area_intro ?? ""} maxLength={600} style={{ minHeight: 60 }} placeholder="Quartier calme des ambassades, à deux pas des restaurants de la route des pêches." /></label>
                  <label className="field">En anglais <span className="hint" style={{ display: "inline" }}>facultatif</span><textarea name="area_intro_en" defaultValue={p.area_intro_en ?? ""} maxLength={600} style={{ minHeight: 50 }} /></label>
                  <label className="field">Aéroport de Cotonou en voiture (minutes)<input name="airport_minutes" inputMode="numeric" defaultValue={p.airport_minutes ?? ""} style={{ maxWidth: 160 }} /></label>
                  <Submit className="btn btn-ghost btn-sm">Enregistrer</Submit>
                </ActionForm>
                <div className="place-list">
                  {places.filter((x) => x.property_id === p.id).map((x) => (
                    <form key={x.id} action={deletePlaceAction} className="place-row">
                      <input type="hidden" name="id" value={x.id} />
                      <span><b>{x.name}</b> <small>{PLACE_CATS[x.category]?.fr} · {x.walk_minutes != null ? `${x.walk_minutes} min à pied` : ""}{x.walk_minutes != null && x.drive_minutes != null ? " · " : ""}{x.drive_minutes != null ? `${x.drive_minutes} min en voiture` : ""}{x.note ? ` · ${x.note}` : ""}</small></span>
                      <button className="btn btn-ghost btn-sm" aria-label={`Retirer ${x.name}`}>Retirer</button>
                    </form>
                  ))}
                </div>
                <ActionForm action={addPlaceAction} resetOnSuccess>
                  <input type="hidden" name="propertyId" value={p.id} />
                  <div className="row-2">
                    <label className="field">Lieu<input name="name" maxLength={80} required placeholder="Supermarché Erevan" /></label>
                    <label className="field">Catégorie<select name="category" defaultValue="RESTAURANT">{Object.entries(PLACE_CATS).map(([k, v]) => <option key={k} value={k}>{v.fr}</option>)}</select></label>
                  </div>
                  <div className="row-3">
                    <label className="field">À pied (min)<input name="walk_minutes" inputMode="numeric" /></label>
                    <label className="field">En voiture (min)<input name="drive_minutes" inputMode="numeric" /></label>
                    <label className="field">Petit mot<input name="note" maxLength={140} placeholder="Ouvert 24 h/24" /></label>
                  </div>
                  <Submit className="btn btn-primary btn-sm">Ajouter le lieu</Submit>
                </ActionForm>
              </details>
              <details style={{ marginTop: 14 }}>
                <summary className="btn btn-ghost btn-sm" style={{ listStyle: "none", display: "inline-flex" }}>Modifier la résidence</summary>
                <ActionForm action={updatePropertyAction} style={{ marginTop: 14 }}>
                  <input type="hidden" name="id" value={p.id} />
                  <PropertyFields p={p} />
                  <Submit>Enregistrer</Submit>
                </ActionForm>
              </details>
            </div>
          ))}
        </div>
        <div className="card pad">
          <h3>Nouvelle résidence ou nouveau bien</h3>
          <ActionForm action={addPropertyAction} resetOnSuccess>
            <PropertyFields />
            <Submit className="btn btn-primary btn-block">Créer</Submit>
          </ActionForm>
        </div>
      </div>
    </>
  );
}
