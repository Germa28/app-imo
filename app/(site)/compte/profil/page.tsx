import Link from "next/link";
import type { Metadata } from "next";
import { requireClient } from "@/lib/client-auth";
import ActionForm, { Submit } from "@/components/ActionForm";
import { updateProfileAction, clientPasswordAction, notifPrefsAction } from "../actions";
import { one } from "@/lib/db";

export const metadata: Metadata = { title: "Mon profil", robots: { index: false } };

// Mise en page « Account Settings » : libellé et explication à gauche, champs à droite.
export default async function Profile() {
  const me = await requireClient();
  const prefs = await one(`SELECT notify_email, notify_whatsapp FROM clients WHERE id = $1`, [me.id]);
  return (
    <div className="container" style={{ maxWidth: 940 }}>
      <div className="acct-head">
        <div><div className="breadcrumb"><Link href="/compte">Mon compte</Link></div><h1>Mon profil</h1></div>
      </div>
      <div className="settings-row">
        <div><h3>Informations personnelles</h3><p>Utilisées pour vos réservations et pour vous joindre avant votre arrivée.</p></div>
        <ActionForm action={updateProfileAction}>
          <div className="row-2">
            <label className="field">Nom complet<input type="text" name="fullName" defaultValue={me.fullName} required maxLength={120} /></label>
            <label className="field">Téléphone (WhatsApp)<input type="tel" name="phone" defaultValue={me.phone} required /></label>
          </div>
          <label className="field">E-mail<input type="email" value={me.email} disabled readOnly />
            <span className="hint">Pour changer d'adresse e-mail, contactez-nous.</span></label>
          <Submit>Enregistrer</Submit>
        </ActionForm>
      </div>
      <div className="settings-row">
        <div><h3>Notifications</h3><p>Confirmations, rappels de paiement, veille d'arrivée, loyers. Toujours visibles dans la cloche de votre compte.</p></div>
        <ActionForm action={notifPrefsAction}>
          <label className="check"><input type="checkbox" name="email" defaultChecked={prefs.notify_email} /> Par e-mail ({me.email})</label>
          <label className="check"><input type="checkbox" name="whatsapp" defaultChecked={prefs.notify_whatsapp} /> Par WhatsApp ({me.phone})</label>
          <Submit>Enregistrer</Submit>
        </ActionForm>
      </div>
      <div className="settings-row">
        <div><h3>Mot de passe</h3><p>Changer le mot de passe déconnecte vos autres appareils.</p></div>
        <ActionForm action={clientPasswordAction} resetOnSuccess>
          <label className="field">Mot de passe actuel<input type="password" name="current" required autoComplete="current-password" /></label>
          <div className="row-2">
            <label className="field">Nouveau mot de passe<input type="password" name="next" required minLength={10} autoComplete="new-password" /></label>
            <label className="field">Confirmer<input type="password" name="confirm" required autoComplete="new-password" /></label>
          </div>
          <Submit>Changer le mot de passe</Submit>
        </ActionForm>
      </div>
    </div>
  );
}
