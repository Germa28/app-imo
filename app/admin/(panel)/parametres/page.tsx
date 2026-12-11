import { requirePerm } from "@/lib/auth";
import { query } from "@/lib/db";
import { getGatewayConfig } from "@/lib/gateway";
import { hasEncKey, mask } from "@/lib/crypto";
import { saveGatewayAction } from "../../actions-gestion";
import { saveNotifSettingsAction, testNotifAction, retryFailedAction } from "../../actions-notifs";
import BrandPicker from "@/components/BrandPicker";
import { require2faAction } from "../../actions-2fa";
import { getPaymentMethods, getSettings } from "@/lib/data";
import { newAssistantTokenAction, revokeAssistantTokenAction } from "../../actions-assistant";
import ActionForm, { Submit } from "@/components/ActionForm";
import { saveSettingsAction, savePaymentMethodAction } from "../../actions";

const KINDS: Record<string, string> = { MOBILE_MONEY: "Mobile Money", VIREMENT: "Virement bancaire", ESPECES: "Espèces", AUTRE: "Autre" };

function MethodFields({ m }: { m?: any }) {
  return (
    <>
      {m && <input type="hidden" name="id" value={m.id} />}
      <div className="row-3">
        <label className="field">Nom affiché<input type="text" name="label" defaultValue={m?.label ?? ""} required placeholder="Ex. MTN MoMo" /></label>
        <label className="field">Type
          <select name="kind" defaultValue={m?.kind ?? "MOBILE_MONEY"}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        <label className="field">Ordre<input type="number" name="sort_order" defaultValue={m?.sort_order ?? 0} /></label>
      </div>
      <div className="row-2">
        <label className="field">Numéro / IBAN<input type="text" name="number" defaultValue={m?.number ?? ""} placeholder="01 XX XX XX XX" /></label>
        <label className="field">Au nom de<input type="text" name="account_name" defaultValue={m?.account_name ?? ""} /></label>
      </div>
      <label className="field">Consigne pour le client<input type="text" name="instructions" defaultValue={m?.instructions ?? ""} /></label>
      <label className="check"><input type="checkbox" name="active" defaultChecked={m ? m.active : true} /> Proposé aux clients</label>
    </>
  );
}

export default async function Settings() {
  const u = await requirePerm("settings.manage");
  const [s, methods] = await Promise.all([getSettings(), getPaymentMethods(false)]);
  const gw = u.isOwner ? await getGatewayConfig() : null;
  const events = u.isOwner ? await query(`SELECT *, to_char(received_at AT TIME ZONE 'Africa/Porto-Novo', 'DD/MM HH24:MI') AS at FROM gateway_events ORDER BY id DESC LIMIT 8`) : [];
  const site = process.env.SITE_URL;
  const notif = await query(`SELECT notify_clients, alert_whatsapp FROM company_settings WHERE id = 1`).then((r) => r[0]);
  const outbox = await query(`SELECT id, channel, to_address, subject, kind, status, attempts, last_error,
      to_char(created_at AT TIME ZONE 'Africa/Porto-Novo', 'DD/MM HH24:MI') AS at FROM outbox ORDER BY id DESC LIMIT 12`);
  const counts: Record<string, number> = {};
  for (const r of await query<{ status: string; n: number }>(`SELECT status, count(*)::int AS n FROM outbox WHERE created_at > now() - interval '7 days' GROUP BY status`)) counts[r.status] = r.n;
  const backups = u.isOwner ? await query(`SELECT file, size_bytes, to_char(created_at AT TIME ZONE 'Africa/Porto-Novo', 'DD/MM/YYYY HH24:MI') AS at,
      created_at > now() - interval '36 hours' AS fresh FROM backup_runs ORDER BY id DESC LIMIT 5`) : [];
  const emailOk = !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
  const waOk = !!(process.env.NOTIFY_WEBHOOK_URL && process.env.NOTIFY_WEBHOOK_SECRET);
  const STATUS: Record<string, [string, string]> = { sent: ["Envoyé", "badge-ok"], pending: ["En attente", "badge-warn"], failed: ["Échec", "badge-bad"], skipped: ["Non configuré", "badge-neutral"] };

  return (
    <>
      <div className="admin-top"><h1>Paramètres</h1></div>
      <div className="split">
        <div style={{ display: "grid", gap: 20 }}>
          {u.isOwner && (
            <div className="card pad" id="assistant">
              <h3>Assistant WhatsApp 24 h/24</h3>
              <p className="small muted">Un agent n8n répond à vos clients sur WhatsApp : disponibilités, prix, lien de réservation prêt à payer, suivi d'une réservation. Il lit votre catalogue en direct grâce à ce jeton.</p>
              <p className="small">{s.assistant_token_hint ? <>Actif · jeton se terminant par <b>…{s.assistant_token_hint}</b></> : "Pas encore activé."}</p>
              <ActionForm action={newAssistantTokenAction}><Submit className="btn btn-primary btn-sm">{s.assistant_token_hint ? "Générer un nouveau jeton" : "Activer et générer le jeton"}</Submit></ActionForm>
              {s.assistant_token_hint && <ActionForm action={revokeAssistantTokenAction} style={{ marginTop: 8 }}><Submit className="btn btn-ghost btn-sm">Désactiver l'assistant</Submit></ActionForm>}
              <p className="tiny" style={{ marginTop: 10 }}>Adresse de l'API : <code>{(process.env.SITE_URL ?? "https://votre-site")}/api/assistant/</code> · Le workflow à importer dans n8n est dans <code>deploy/n8n/assistant-whatsapp.json</code> (mode d'emploi : <code>deploy/ASSISTANT-WHATSAPP.md</code>).</p>
            </div>
          )}
          {u.isOwner && (
            <div className="card pad" id="securite">
              <h3>Sécurité et sauvegardes</h3>
              <ActionForm action={require2faAction}>
                <label className="check"><input type="checkbox" name="require" defaultChecked={s.require_2fa_staff} /> Imposer la double authentification à toute l'équipe</label>
                <p className="tiny" style={{ marginTop: 0 }}>Chaque employé devra configurer un code sur son téléphone avant de pouvoir travailler. {u.totpEnabled ? "" : "Activez-la d'abord sur votre compte (Mon compte)."}</p>
                <Submit className="btn btn-ghost btn-sm">Enregistrer</Submit>
              </ActionForm>
              <h4 style={{ marginBottom: 6 }}>Sauvegardes automatiques</h4>
              {backups.length === 0 ? (
                <div className="alert alert-warn">Aucune sauvegarde enregistrée. Programmez <code>scripts/backup.sh</code> sur le serveur (voir README, « Sauvegardes »).</div>
              ) : (
                <>
                  {!backups[0].fresh && <div className="alert alert-bad">La dernière sauvegarde date de plus de 36 heures : vérifiez la tâche programmée sur le serveur.</div>}
                  <ul className="small" style={{ paddingLeft: 18, margin: 0 }}>
                    {backups.map((b: any) => <li key={b.file}>{b.at} · {b.file} · {(Number(b.size_bytes) / 1048576).toFixed(1)} Mo</li>)}
                  </ul>
                </>
              )}
            </div>
          )}

          <div className="card pad">
            <h3>Identité visuelle</h3>
            <BrandPicker brand={s.brand_color} accent={s.accent_color} font={s.font_pair} ambiance={s.ambiance} motion={s.photo_motion} />
          </div>

          <div className="card pad">
            <h3>Moyens de paiement proposés aux clients</h3>
            <p className="tiny">Ils s'affichent sur la page de paiement, juste après la réservation.</p>
            {methods.map((m) => (
              <form key={m.id} action={savePaymentMethodAction} className="method" style={{ opacity: m.active ? 1 : .6 }}>
                <MethodFields m={m} />
                <button className="btn btn-ghost btn-sm">Enregistrer</button>
              </form>
            ))}
            <details style={{ marginTop: 8 }}>
              <summary className="btn btn-ghost btn-sm" style={{ listStyle: "none" }}>+ Ajouter un moyen de paiement</summary>
              <form action={savePaymentMethodAction} className="method" style={{ marginTop: 12 }}>
                <MethodFields />
                <button className="btn btn-primary btn-sm">Ajouter</button>
              </form>
            </details>
          </div>

          <div className="card pad">
            <h3>Notifications automatiques</h3>
            <p className="small muted">Confirmations, rappels de paiement, veille d'arrivée, loyers, alertes de l'équipe. Elles apparaissent toujours dans la cloche ; e-mail et WhatsApp s'ajoutent quand les canaux sont configurés.</p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: "4px 0 14px" }}>
              <span className={`badge ${emailOk ? "badge-ok" : "badge-neutral"}`}>E-mail (Resend) : {emailOk ? "configuré" : "non configuré"}</span>
              <span className={`badge ${waOk ? "badge-ok" : "badge-neutral"}`}>WhatsApp (n8n) : {waOk ? "configuré" : "non configuré"}</span>
              <span className="badge badge-brand">Cloche : active</span>
            </div>
            {(!emailOk || !waOk) && <p className="tiny">Pour activer un canal, ajoutez ses variables dans le fichier <code>.env</code> du serveur (voir le README), puis redémarrez l'application.</p>}
            <ActionForm action={saveNotifSettingsAction}>
              <label className="check"><input type="checkbox" name="notify_clients" defaultChecked={notif.notify_clients} /> Envoyer les e-mails et WhatsApp aux clients</label>
              <label className="field">Numéro WhatsApp d'alerte de l'équipe
                <input type="text" name="alert_whatsapp" defaultValue={notif.alert_whatsapp ?? ""} placeholder="+229 01 XX XX XX XX" />
                <span className="hint">Reçoit les alertes urgentes : nouvelle réservation en ligne, paiement à vérifier, paiement en ligne reçu.</span></label>
              <Submit className="btn btn-primary btn-sm">Enregistrer</Submit>
            </ActionForm>
            <hr className="sep" />
            <h3>Envoyer un test</h3>
            <ActionForm action={testNotifAction}>
              <div className="row-3">
                <label className="field">Canal<select name="channel"><option value="email">E-mail</option><option value="whatsapp">WhatsApp</option></select></label>
                <label className="field" style={{ gridColumn: "span 2" }}>Destinataire<input type="text" name="to" required placeholder="adresse e-mail ou numéro" /></label>
              </div>
              <Submit className="btn btn-ghost btn-sm">Envoyer le test</Submit>
            </ActionForm>
            <hr className="sep" />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h3 style={{ margin: 0 }}>Derniers envois</h3>
              <span className="tiny">7 jours : {counts.sent ?? 0} envoyés · {counts.failed ?? 0} échecs · {counts.skipped ?? 0} non configurés · {counts.pending ?? 0} en attente</span>
            </div>
            <div className="table-wrap" style={{ marginTop: 8 }}><table className="t"><tbody>
              {outbox.length === 0 && <tr><td className="muted">Aucun envoi pour l'instant.</td></tr>}
              {outbox.map((o: any) => (
                <tr key={o.id}><td className="small" style={{ whiteSpace: "nowrap" }}>{o.at}</td><td className="small">{o.channel === "email" ? "E-mail" : "WhatsApp"}<div className="tiny" style={{ overflowWrap: "anywhere" }}>{o.to_address}</div></td>
                  <td className="small">{o.subject ?? o.kind}{o.last_error && o.status !== "sent" ? <div className="tiny">{o.last_error}</div> : null}</td>
                  <td><span className={`badge ${STATUS[o.status][1]}`}>{STATUS[o.status][0]}</span></td></tr>))}
            </tbody></table></div>
            {((counts.failed ?? 0) + (counts.skipped ?? 0)) > 0 && (
              <form action={retryFailedAction} style={{ marginTop: 10 }}><button className="btn btn-ghost btn-sm">Relancer les envois non partis (7 jours)</button></form>
            )}
          </div>

          {gw && (
            <div className="card pad">
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                <h3 style={{ margin: 0 }}>Paiement en ligne automatique (FedaPay)</h3>
                {gw.enabled ? <span className="badge badge-ok">Activé · {gw.environment === "live" ? "réel" : "test"}</span> : <span className="badge badge-neutral">Désactivé</span>}
              </div>
              <p className="small muted" style={{ marginTop: 8 }}>
                Prêt à l'emploi mais désactivé. Une fois activé, le client peut payer par MoMo, Moov ou carte sur la page sécurisée de FedaPay,
                et sa réservation se confirme toute seule. Les paiements par transfert ci-dessus restent disponibles.
              </p>
              {!hasEncKey() && <div className="alert alert-warn">Pour enregistrer des clés, ajoutez d'abord <code>PAYMENT_ENC_KEY</code> dans le fichier <code>.env</code> du serveur (voir le README).</div>}
              <ol className="steps small" style={{ margin: "8px 0 14px" }}>
                <li><span>Créez un compte sur fedapay.com et récupérez la clé secrète (Paramètres → API).</span></li>
                <li><span>Déclarez le webhook <code>{site ? `${site}/api/paiements/fedapay` : "https://VOTRE-DOMAINE/api/paiements/fedapay"}</code> et copiez son secret.</span></li>
                <li><span>Testez d'abord en environnement « test », puis passez en « réel ».</span></li>
              </ol>
              <ActionForm action={saveGatewayAction}>
                <div className="row-2">
                  <label className="field">Environnement
                    <select name="environment" defaultValue={gw.environment}><option value="sandbox">Test (sandbox)</option><option value="live">Réel (live)</option></select>
                  </label>
                  <div />
                </div>
                <label className="field">Clé secrète API
                  <input type="password" name="secret_key" autoComplete="off" placeholder={gw.secretKey ? `Enregistrée : ${mask(gw.secretKey)} — laisser vide pour la garder` : "sk_sandbox_…"} />
                </label>
                <label className="field">Secret du webhook
                  <input type="password" name="webhook_secret" autoComplete="off" placeholder={gw.webhookSecret ? `Enregistré : ${mask(gw.webhookSecret)} — laisser vide pour le garder` : "wh_sandbox_…"} />
                  <span className="hint">Les clés sont chiffrées dans la base et ne sont jamais réaffichées en entier.</span>
                </label>
                <label className="check"><input type="checkbox" name="enabled" defaultChecked={gw.enabled} /> Activer le paiement en ligne sur le site</label>
                <Submit>Enregistrer</Submit>
              </ActionForm>
              {events.length > 0 && (
                <>
                  <h3 style={{ marginTop: 20 }}>Derniers avis de FedaPay</h3>
                  <div className="table-wrap"><table className="t"><tbody>{events.map((e) => (
                    <tr key={e.id}><td className="small">{e.at}</td><td className="small">{e.event_name ?? "—"}</td>
                      <td>{e.verified ? <span className="badge badge-ok">Signé</span> : <span className="badge badge-bad">Rejeté</span>}</td>
                      <td className="small">{e.outcome}</td></tr>))}
                  </tbody></table></div>
                </>
              )}
            </div>
          )}
        </div>

        <div className="card pad">
          <h3>Entreprise</h3>
          <ActionForm action={saveSettingsAction}>
            <label className="field">Nom de l'entreprise<input type="text" name="name" defaultValue={s.name} required /></label>
            <label className="field">Slogan (titre de la page d'accueil)<input type="text" name="tagline" defaultValue={s.tagline ?? ""} /></label>
            <label className="field">Slogan en anglais <span className="hint" style={{ display: "inline" }}>(facultatif, site en anglais)</span><input type="text" name="tagline_en" defaultValue={s.tagline_en ?? ""} placeholder="Furnished apartments in Cotonou, by the night or by the month" /></label>
            <label className="field">Téléphone<input type="text" name="phone" defaultValue={s.phone ?? ""} /></label>
            <label className="field">WhatsApp<input type="text" name="whatsapp" defaultValue={s.whatsapp ?? ""} placeholder="2290197000000" />
              <span className="hint">Avec l'indicatif, sans + ni espaces. Sert aux boutons WhatsApp du site.</span></label>
            <label className="field">E-mail<input type="email" name="email" defaultValue={s.email ?? ""} /></label>
            <label className="field">Adresse<input type="text" name="address" defaultValue={s.address ?? ""} /></label>
            <label className="field">Délai de paiement (heures)<input type="number" name="hold_hours" defaultValue={s.hold_hours} min={1} />
              <span className="hint">Durée pendant laquelle les dates restent bloquées pour un client qui n'a pas encore payé.</span></label>
            <label className="field">Message sur la page de paiement<textarea name="payment_note" defaultValue={s.payment_note ?? ""} /></label>
            <label className="field">Répartition des charges générales
              <select name="allocation_key" defaultValue={s.allocation_key}>
                <option value="AUCUNE">Ne pas répartir</option>
                <option value="EGALE">À parts égales entre les appartements</option>
                <option value="CA">Au prorata du chiffre d'affaires</option>
                <option value="SURFACE">Au prorata de la surface</option>
              </select>
              <span className="hint">Utilisé seulement pour la rentabilité par appartement.</span></label>
            <Submit className="btn btn-primary btn-block">Enregistrer</Submit>
          </ActionForm>
        </div>
      </div>
    </>
  );
}
