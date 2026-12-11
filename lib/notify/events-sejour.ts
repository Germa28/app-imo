// Notifications du séjour en poche : sommes à payer, paiements reçus, check-in, signalements, états des lieux.
import type pg from "pg";
import { notify, siteUrl } from "./index";
import { fcfa } from "../format";
import { formatDate } from "../dates";
import { bookingCtx } from "./events";

type Db = pg.Pool | pg.PoolClient;
const first = (name: string) => String(name).trim().split(/\s+/)[0];

async function chargeCtx(db: Db, chargeId: number) {
  const { rows: [ch] } = await db.query(`SELECT * FROM charges WHERE id = $1`, [chargeId]);
  if (!ch) return null;
  return { ch, b: await bookingCtx(db, ch.booking_id) };
}

export async function onChargeCreated(db: Db, chargeId: number) {
  const x = await chargeCtx(db, chargeId);
  if (!x) return;
  const { ch, b } = x;
  const link = `/compte/sejour/${b.reference}`;
  if (ch.kind !== "LOYER") {
    await notify(db, { staffWithPerm: "bookings.view" }, {
      kind: "equipe", bookingId: b.id, link: `/admin/reservations/${b.id}`, dedupe: `charge-new:${ch.id}`,
      title: ch.kind === "PROLONGATION" ? `Demande de prolongation · ${b.apt}` : `Service demandé · ${ch.label}`,
      body: `${b.full_name} (${b.reference}) · ${fcfa(ch.amount)} à payer.`,
      email: null, whatsapp: `🛎️ ${b.full_name} (${b.apt}) demande : ${ch.label} — ${fcfa(ch.amount)}, en attente de paiement.`,
    });
  }
  await notify(db, { clientId: b.cid }, {
    kind: ch.kind === "LOYER" ? "loyer" : "paiement", bookingId: b.id, link, dedupe: `charge-client:${ch.id}`,
    title: `${ch.label} · ${fcfa(ch.amount)} à payer`,
    body: ch.kind === "LOYER" ? `Échéance du ${formatDate(ch.due_date)} pour ${b.apt}. Payez en ligne depuis votre espace.` : `Payez depuis votre espace pour valider votre demande.`,
    email: {
      heading: ch.kind === "LOYER" ? "Votre prochain loyer" : "Votre demande est enregistrée",
      intro: `Bonjour ${first(b.full_name)},\n${ch.kind === "LOYER" ? `votre loyer arrive à échéance le ${formatDate(ch.due_date)}.` : "votre demande est enregistrée. Elle sera confirmée dès le paiement reçu."}`,
      rows: [["Objet", ch.label], ["Montant", fcfa(ch.amount)], ["Appartement", b.apt], ["Réservation", b.reference]],
      cta: { label: "Payer depuis mon espace", url: siteUrl(link) },
    },
    whatsapp: `${first(b.full_name)}, ${ch.label} : ${fcfa(ch.amount)} à payer pour ${b.apt}. Payez ici : ${siteUrl(link)}`,
  });
}

export async function onChargePaid(db: Db, chargeId: number, method: string) {
  const x = await chargeCtx(db, chargeId);
  if (!x) return;
  const { ch, b } = x;
  await notify(db, { clientId: b.cid }, {
    kind: "paiement", bookingId: b.id, link: `/compte/sejour/${b.reference}`, dedupe: `charge-paid:${ch.id}`,
    title: `Paiement reçu · ${ch.label}`,
    body: ch.kind === "PROLONGATION" ? `C'est confirmé : vous restez jusqu'au ${formatDate(ch.new_end_date)}.` : `Merci ! ${fcfa(ch.amount)} reçus.`,
    email: { heading: "Paiement reçu", intro: `Bonjour ${first(b.full_name)},\nnous confirmons la réception de votre paiement.`,
      rows: [["Objet", ch.label], ["Montant", fcfa(ch.amount)], ["Moyen", method], ["Réservation", b.reference]] },
    whatsapp: ch.kind === "PROLONGATION"
      ? `✅ C'est confirmé ${first(b.full_name)} : vous restez à ${b.apt} jusqu'au ${formatDate(ch.new_end_date)}.`
      : `✅ Reçu : ${fcfa(ch.amount)} pour ${ch.label}. Merci ${first(b.full_name)} !`,
  });
  if (ch.kind !== "LOYER") {
    await notify(db, { staffWithPerm: "bookings.view" }, {
      kind: "equipe", bookingId: b.id, link: `/admin/reservations/${b.id}`, dedupe: `charge-paid-staff:${ch.id}`,
      title: ch.kind === "PROLONGATION" ? `Prolongation payée · ${b.apt}` : `Service payé · à préparer`,
      body: `${ch.label} · ${b.full_name} (${b.reference})`, email: null, whatsapp: null,
    });
  }
}

export async function onCheckinDone(db: Db, bookingId: number) {
  const b = await bookingCtx(db, bookingId);
  if (!b) return;
  await notify(db, { staffWithPerm: "bookings.view" }, {
    kind: "equipe", bookingId, link: `/admin/reservations/${b.id}`, dedupe: `checkin:${b.id}`,
    title: `Check-in en ligne fait · ${b.full_name}`,
    body: `${b.apt}, arrivée le ${formatDate(b.start_date)}. Pièce d'identité et contrat reçus.`, email: null, whatsapp: null,
  });
}

export async function onIssueReported(db: Db, taskId: number) {
  const { rows: [t] } = await db.query(`SELECT * FROM maintenance_tasks WHERE id = $1`, [taskId]);
  if (!t?.booking_id) return;
  const b = await bookingCtx(db, t.booking_id);
  await notify(db, { staffWithPerm: "maintenance.manage" }, {
    kind: "equipe", bookingId: b.id, link: `/admin/maintenance`, urgent: t.urgency === "URGENTE", dedupe: `issue:${t.id}`,
    title: `${t.urgency === "URGENTE" ? "Urgent · " : ""}Problème signalé · ${b.apt}`,
    body: `${b.full_name} : ${String(t.description).slice(0, 200)}`,
    email: null, whatsapp: `🔧 ${t.urgency === "URGENTE" ? "URGENT — " : ""}${b.full_name} (${b.apt}) signale : ${String(t.description).slice(0, 300)}`,
  });
  await notify(db, { clientId: b.cid }, {
    kind: "sejour", bookingId: b.id, link: `/compte/sejour/${b.reference}`, dedupe: `issue-ack:${t.id}`,
    title: "Signalement bien reçu", body: "Notre équipe s'en occupe et vous recontacte rapidement.", email: null,
    whatsapp: `Bien reçu ${first(b.full_name)} : notre équipe s'occupe de votre signalement et vous recontacte rapidement.`,
  });
}

export async function onIssueResolved(db: Db, taskId: number) {
  const { rows: [t] } = await db.query(`SELECT * FROM maintenance_tasks WHERE id = $1`, [taskId]);
  if (!t?.booking_id || !t.from_client) return;
  const b = await bookingCtx(db, t.booking_id);
  await notify(db, { clientId: b.cid }, {
    kind: "sejour", bookingId: b.id, link: `/compte/sejour/${b.reference}`, dedupe: `issue-done:${t.id}`,
    title: "Problème réglé", body: String(t.description).slice(0, 200), email: null,
    whatsapp: `✅ ${first(b.full_name)}, le problème signalé est réglé. Bon séjour !`,
  });
}

export async function onInspectionReady(db: Db, inspectionId: number) {
  const { rows: [i] } = await db.query(`SELECT * FROM inspections WHERE id = $1`, [inspectionId]);
  if (!i) return;
  const b = await bookingCtx(db, i.booking_id);
  const what = i.kind === "ENTREE" ? "d'entrée" : "de sortie";
  await notify(db, { clientId: b.cid }, {
    kind: "sejour", bookingId: b.id, link: `/compte/sejour/${b.reference}#etat-des-lieux`, dedupe: `insp:${i.id}`,
    title: `État des lieux ${what} à valider`, body: `Vérifiez les photos et validez l'état des lieux ${what} de ${b.apt}.`,
    email: { heading: `État des lieux ${what}`, intro: `Bonjour ${first(b.full_name)},\nl'état des lieux ${what} de ${b.apt} est prêt. Vérifiez les photos et validez-le depuis votre espace.`,
      rows: [["Appartement", b.apt], ["Réservation", b.reference]], cta: { label: "Voir l'état des lieux", url: siteUrl(`/compte/sejour/${b.reference}#etat-des-lieux`) } },
    whatsapp: `${first(b.full_name)}, l'état des lieux ${what} de ${b.apt} est prêt. Vérifiez et validez-le ici : ${siteUrl(`/compte/sejour/${b.reference}#etat-des-lieux`)}`,
  });
}
