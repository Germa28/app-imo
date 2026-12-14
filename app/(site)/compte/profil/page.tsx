import Link from "next/link";
import type { Metadata } from "next";
import { requireClient } from "@/lib/client-auth";
import ActionForm, { Submit } from "@/components/ActionForm";
import { updateProfileAction, clientPasswordAction, notifPrefsAction } from "../actions";
import { one } from "@/lib/db";
import { getI18n } from "@/lib/prefs";

export const metadata: Metadata = { title: "Mon profil", robots: { index: false } };

// Mise en page « Account Settings » : libellé et explication à gauche, champs à droite.
export default async function Profile() {
  const me = await requireClient();
  const prefs = await one(`SELECT notify_email, notify_whatsapp FROM clients WHERE id = $1`, [me.id]);
  const en = (await getI18n()).lang === "en";
  const L = en ? { acct: "My account", title: "My profile", info: "Personal details", infoB: "Used for your bookings and to reach you before you arrive.", name: "Full name", phone: "Phone (WhatsApp)", emailHint: "To change your e-mail address, contact us.", save: "Save",
      notifB: "Confirmations, payment reminders, the day before arrival, rent. Always visible in your account's bell.", byEmail: "By e-mail", byWa: "By WhatsApp", pw: "Password", pwB: "Changing the password signs out your other devices.", current: "Current password", next: "New password", confirm: "Confirm", change: "Change password" }
    : { acct: "Mon compte", title: "Mon profil", info: "Informations personnelles", infoB: "Utilisées pour vos réservations et pour vous joindre avant votre arrivée.", name: "Nom complet", phone: "Téléphone (WhatsApp)", emailHint: "Pour changer d'adresse e-mail, contactez-nous.", save: "Enregistrer",
      notifB: "Confirmations, rappels de paiement, veille d'arrivée, loyers. Toujours visibles dans la cloche de votre compte.", byEmail: "Par e-mail", byWa: "Par WhatsApp", pw: "Mot de passe", pwB: "Changer le mot de passe déconnecte vos autres appareils.", current: "Mot de passe actuel", next: "Nouveau mot de passe", confirm: "Confirmer", change: "Changer le mot de passe" };
  return (
    <div className="container" style={{ maxWidth: 940 }}>
      <div className="acct-head">
        <div><div className="breadcrumb"><Link href="/compte">{L.acct}</Link></div><h1>{L.title}</h1></div>
      </div>
      <div className="settings-row">
        <div><h3>{L.info}</h3><p>{L.infoB}</p></div>
        <ActionForm action={updateProfileAction}>
          <div className="row-2">
            <label className="field">{L.name}<input type="text" name="fullName" defaultValue={me.fullName} required maxLength={120} /></label>
            <label className="field">{L.phone}<input type="tel" name="phone" defaultValue={me.phone} required /></label>
          </div>
          <label className="field">E-mail<input type="email" value={me.email} disabled readOnly />
            <span className="hint">{L.emailHint}</span></label>
          <Submit>{L.save}</Submit>
        </ActionForm>
      </div>
      <div className="settings-row">
        <div><h3>Notifications</h3><p>{L.notifB}</p></div>
        <ActionForm action={notifPrefsAction}>
          <label className="check"><input type="checkbox" name="email" defaultChecked={prefs.notify_email} /> {L.byEmail} ({me.email})</label>
          <label className="check"><input type="checkbox" name="whatsapp" defaultChecked={prefs.notify_whatsapp} /> {L.byWa} ({me.phone})</label>
          <Submit>{L.save}</Submit>
        </ActionForm>
      </div>
      <div className="settings-row">
        <div><h3>{L.pw}</h3><p>{L.pwB}</p></div>
        <ActionForm action={clientPasswordAction} resetOnSuccess>
          <label className="field">{L.current}<input type="password" name="current" required autoComplete="current-password" /></label>
          <div className="row-2">
            <label className="field">{L.next}<input type="password" name="next" required minLength={10} autoComplete="new-password" /></label>
            <label className="field">{L.confirm}<input type="password" name="confirm" required autoComplete="new-password" /></label>
          </div>
          <Submit>{L.change}</Submit>
        </ActionForm>
      </div>
    </div>
  );
}
