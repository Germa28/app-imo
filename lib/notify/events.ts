// Catalogue des notifications : un événement métier → cloche + e-mail + WhatsApp, pour le client et/ou l'équipe.
import type pg from "pg";
import { notify, siteUrl } from "./index";
import { fcfa, plural, STAY_LABEL } from "../format";
import { formatDate } from "../dates";
import { reviewToken } from "../reviews";
import { ensureClientSpace } from "../client-setup";

type Db = pg.Pool | pg.PoolClient;

export async function bookingCtx(db: Db, bookingId: number) {
  const { rows: [b] } = await db.query(`
    SELECT b.*, a.name AS apt, a.slug, a.code, a.checkin_time, a.checkout_time,
           p.name AS property, p.address, p.neighborhood, p.city,
           c.full_name, c.phone AS client_phone, c.id AS cid,
           to_char(b.expires_at AT TIME ZONE 'Africa/Porto-Novo', 'DD/MM/YYYY à HH24"h"MI') AS deadline,
           s.name AS company, s.whatsapp AS company_wa, s.phone AS company_phone
    FROM bookings b JOIN apartments a ON a.id = b.apartment_id JOIN buildings bu ON bu.id = a.building_id
    JOIN properties p ON p.id = bu.property_id JOIN clients c ON c.id = b.client_id, company_settings s
    WHERE b.id = $1 AND s.id = 1`, [bookingId]);
  return b;
}

const stay = (b: any) => `${formatDate(b.start_date)} → ${formatDate(b.end_date)}`;
const first = (name: string) => String(name).trim().split(/\s+/)[0];
const where = (b: any) => [b.address, b.neighborhood, b.city].filter(Boolean).join(", ");
const recap = (b: any): [string, string][] => [
  ["Réservation", b.reference],
  ["Appartement", b.apt],
  ["Arrivée", formatDate(b.start_date, true)],
  ["Départ", formatDate(b.end_date, true)],
  ["Durée", b.nights ? plural(b.nights, "nuit", "nuits") : plural(b.months, "mois", "mois")],
];

// ---------------- Client ----------------

export async function onBookingCreated(db: Db, bookingId: number) {
  const b = await bookingCtx(db, bookingId);
  if (!b) return;
  const pay = siteUrl(`/reservation/${b.reference}`);
  if (b.status === "EN_ATTENTE_PAIEMENT") {
    await notify(db, { clientId: b.cid }, {
      kind: "reservation", bookingId, link: `/reservation/${b.reference}`,
      title: `Réservation ${b.reference} enregistrée`,
      body: `Payez ${fcfa(b.due_now)} avant le ${b.deadline} pour confirmer ${b.apt}.`,
      email: {
        heading: "Votre réservation est enregistrée",
        intro: `Bonjour ${first(b.full_name)},\nvos dates sont bloquées jusqu'au ${b.deadline}. Payez ${fcfa(b.due_now)} pour confirmer votre séjour : la page ci-dessous donne nos numéros Mobile Money et la référence à indiquer.`,
        rows: [...recap(b), ["À payer pour confirmer", fcfa(b.due_now)]],
        cta: { label: "Voir comment payer", url: pay },
        outro: "Sans paiement avant l'échéance, les dates seront remises en vente.",
      },
      whatsapp: `Bonjour ${first(b.full_name)}, votre réservation ${b.reference} (${b.apt}, ${stay(b)}) est enregistrée. Payez ${fcfa(b.due_now)} avant le ${b.deadline} pour la confirmer : ${pay}`,
    });
  }
  if (b.source === "site" && b.status === "EN_ATTENTE_PAIEMENT") {
    await notify(db, { staffWithPerm: "bookings.view" }, {
      kind: "equipe", bookingId, link: `/admin/reservations/${b.id}`, urgent: true,
      title: `Nouvelle réservation en ligne · ${b.reference}`,
      body: `${b.full_name} · ${b.apt} · ${stay(b)} · ${fcfa(b.due_now)} à payer.`,
      email: { heading: `Nouvelle réservation ${b.reference}`, intro: `${b.full_name} (${b.client_phone}) vient de réserver en ligne.`,
        rows: [...recap(b), ["À payer", fcfa(b.due_now)]], cta: { label: "Ouvrir la réservation", url: siteUrl(`/admin/reservations/${b.id}`) } },
      whatsapp: `🏠 Nouvelle réservation ${b.reference} : ${b.full_name} (${b.client_phone}), ${b.apt}, ${stay(b)}, ${fcfa(b.due_now)} à payer.`,
    });
  }
}

export async function onProofSubmitted(db: Db, bookingId: number) {
  const b = await bookingCtx(db, bookingId);
  if (!b) return;
  await notify(db, { clientId: b.cid }, {
    kind: "paiement", bookingId, link: `/reservation/${b.reference}`,
    title: "Paiement signalé, vérification en cours",
    body: `Nous vérifions votre paiement pour ${b.reference}. Vous serez prévenu dès la confirmation.`,
    email: null, whatsapp: null, // le client vient d'agir sur le site : la cloche suffit
  });
  await notify(db, { staffWithPerm: "payments.confirm" }, {
    kind: "equipe", bookingId, link: `/admin/reservations/${b.id}`, urgent: true,
    title: `Paiement à vérifier · ${b.reference}`,
    body: `${b.full_name} annonce avoir payé ${fcfa(b.due_now)}. ID de transaction : ${b.proof_reference ?? "—"}.`,
    email: { heading: `Paiement à vérifier : ${b.reference}`, intro: `${b.full_name} annonce avoir payé. Vérifiez la réception sur votre compte, puis confirmez la réservation.`,
      rows: [["Montant attendu", fcfa(b.due_now)], ["ID de transaction", b.proof_reference ?? "—"], ...recap(b)],
      cta: { label: "Vérifier et confirmer", url: siteUrl(`/admin/reservations/${b.id}`) } },
    whatsapp: `💰 Paiement à vérifier ${b.reference} : ${fcfa(b.due_now)}, ID ${b.proof_reference ?? "—"} (${b.full_name}). ${siteUrl(`/admin/reservations/${b.id}`)}`,
  });
}

export async function onBookingConfirmed(db: Db, bookingId: number, p: { amount: number; method: string; online?: boolean }) {
  // espace client ouvert automatiquement (ou réservation rattachée au compte existant)
  const setup = await ensureClientSpace(db, bookingId);
  const b = await bookingCtx(db, bookingId);
  if (!b) return;
  const space = setup ? siteUrl(`/compte/activer/${setup}`) : siteUrl("/compte");
  await notify(db, { clientId: b.cid }, {
    kind: "confirmation", bookingId, link: `/reservation/${b.reference}`,
    title: `Séjour confirmé · ${b.apt}`,
    body: `Paiement de ${fcfa(p.amount)} reçu. Arrivée le ${formatDate(b.start_date, true)} à partir de ${b.checkin_time ?? "14:00"}.`,
    email: {
      heading: "Votre séjour est confirmé",
      intro: `Bonjour ${first(b.full_name)},\nnous avons bien reçu votre paiement. Votre séjour est confirmé, voici votre reçu.`,
      rows: [...recap(b), ["Montant reçu", fcfa(p.amount)], ["Moyen de paiement", p.method],
        ...(b.deposit > 0 && b.stay_type !== "COURT" ? [["Dont caution (remboursable)", fcfa(b.deposit)] as [string, string]] : []),
        ["Arrivée à partir de", b.checkin_time ?? "14:00"], ["Adresse", where(b) || b.property]],
      cta: setup ? { label: "Activer mon espace client", url: space } : { label: "Mon espace client", url: space },
      outro: setup
        ? "Votre espace client est prêt : choisissez votre mot de passe avec le bouton ci-dessus. Vous y trouverez vos reçus, et 2 jours avant l'arrivée votre guide (adresse exacte, accès, Wi-Fi)."
        : "Cette réservation est dans votre espace client. 2 jours avant l'arrivée, votre guide (adresse exacte, accès, Wi-Fi) y sera disponible.",
    },
    whatsapp: `✅ ${first(b.full_name)}, votre séjour ${b.reference} est confirmé : ${b.apt}, ${stay(b)}. Paiement reçu : ${fcfa(p.amount)}. Arrivée à partir de ${b.checkin_time ?? "14:00"}. ${setup ? `Votre espace client est prêt, choisissez votre mot de passe ici : ${space}` : `Votre espace : ${space}`}`,
  });
  if (p.online) {
    await notify(db, { staffWithPerm: "bookings.view" }, {
      kind: "equipe", bookingId, link: `/admin/reservations/${b.id}`, urgent: true,
      title: `Paiement en ligne reçu · ${b.reference}`,
      body: `${fcfa(p.amount)} payés par ${b.full_name}. Réservation confirmée automatiquement.`,
      email: null,
      whatsapp: `✅ Paiement en ligne reçu ${b.reference} : ${fcfa(p.amount)} (${b.full_name}, ${b.apt}, ${stay(b)}).`,
    });
  }
}

export async function onRentPaid(db: Db, scheduleId: number, method: string) {
  const { rows: [s] } = await db.query(`SELECT * FROM rent_schedules WHERE id = $1`, [scheduleId]);
  if (!s) return;
  const b = await bookingCtx(db, s.booking_id);
  await notify(db, { clientId: b.cid }, {
    kind: "loyer", bookingId: b.id, link: `/reservation/${b.reference}`, dedupe: `rent-paid:${s.id}`,
    title: `Loyer reçu · ${s.label}`,
    body: `Nous avons reçu ${fcfa(s.amount)} pour ${b.apt}. Merci !`,
    email: { heading: "Reçu de loyer", intro: `Bonjour ${first(b.full_name)},\nnous confirmons la réception de votre loyer.`,
      rows: [["Échéance", `${s.label} (${formatDate(s.due_date)})`], ["Montant", fcfa(s.amount)], ["Moyen", method], ["Appartement", b.apt], ["Réservation", b.reference]] },
    whatsapp: `Reçu : ${fcfa(s.amount)} pour ${s.label} (${b.apt}). Merci ${first(b.full_name)} !`,
  });
}

export async function onBookingCancelled(db: Db, bookingId: number, by: "equipe" | "client") {
  const b = await bookingCtx(db, bookingId);
  if (!b) return;
  if (by === "equipe") {
    await notify(db, { clientId: b.cid }, {
      kind: "annulation", bookingId, link: `/reservation/${b.reference}`,
      title: `Réservation ${b.reference} annulée`,
      body: `Votre réservation pour ${b.apt} (${stay(b)}) a été annulée. Contactez-nous pour toute question.`,
      email: { heading: "Votre réservation a été annulée", intro: `Bonjour ${first(b.full_name)},\nvotre réservation a été annulée. Si vous aviez payé, nous vous contactons pour le remboursement.`,
        rows: recap(b), cta: { label: "Choisir d'autres dates", url: siteUrl(`/appartements/${b.slug}`) } },
      whatsapp: `Bonjour ${first(b.full_name)}, votre réservation ${b.reference} (${b.apt}, ${stay(b)}) a été annulée. Écrivez-nous pour toute question.`,
    });
  } else {
    await notify(db, { staffWithPerm: "bookings.view" }, {
      kind: "equipe", bookingId, link: `/admin/reservations/${b.id}`,
      title: `Annulée par le client · ${b.reference}`,
      body: `${b.full_name} a annulé ${b.apt} (${stay(b)}). Les dates sont de nouveau libres.`,
      email: null, whatsapp: null,
    });
  }
}

export async function onBookingExpired(db: Db, bookingId: number) {
  const b = await bookingCtx(db, bookingId);
  if (!b) return;
  await notify(db, { clientId: b.cid }, {
    kind: "annulation", bookingId, link: `/appartements/${b.slug}`, dedupe: `expired:${b.id}`,
    title: "Délai de paiement dépassé",
    body: `Sans paiement reçu, les dates de ${b.reference} ont été libérées. Vous pouvez réserver à nouveau.`,
    email: { heading: "Votre réservation a expiré", intro: `Bonjour ${first(b.full_name)},\nnous n'avons pas reçu votre paiement à temps : les dates ont été remises en vente. Si vous avez payé, écrivez-nous avec votre référence.`,
      rows: recap(b), cta: { label: "Réserver à nouveau", url: siteUrl(`/appartements/${b.slug}`) } },
    whatsapp: `Bonjour ${first(b.full_name)}, le délai de paiement de ${b.reference} est dépassé et les dates ont été libérées. Si vous avez payé, répondez-nous avec votre ID de transaction.`,
  });
}

export async function onPaymentReminder(db: Db, bookingId: number) {
  const b = await bookingCtx(db, bookingId);
  if (!b) return;
  const pay = siteUrl(`/reservation/${b.reference}`);
  await notify(db, { clientId: b.cid }, {
    kind: "rappel", bookingId, link: `/reservation/${b.reference}`, dedupe: `pay-reminder:${b.id}`,
    title: "Plus que quelques heures pour payer",
    body: `Vos dates pour ${b.apt} restent bloquées jusqu'au ${b.deadline}. Montant : ${fcfa(b.due_now)}.`,
    email: { heading: "N'oubliez pas votre paiement", intro: `Bonjour ${first(b.full_name)},\nvos dates sont bloquées jusqu'au ${b.deadline}. Après, elles seront remises en vente.`,
      rows: [...recap(b), ["À payer", fcfa(b.due_now)]], cta: { label: "Payer maintenant", url: pay } },
    whatsapp: `⏰ ${first(b.full_name)}, il vous reste jusqu'au ${b.deadline} pour payer ${fcfa(b.due_now)} et confirmer ${b.reference} (${b.apt}) : ${pay}`,
  });
}

export async function onArrivalReminder(db: Db, bookingId: number) {
  const b = await bookingCtx(db, bookingId);
  if (!b) return;
  const maps = where(b) ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where(b))}` : null;
  await notify(db, { clientId: b.cid }, {
    kind: "rappel", bookingId, link: `/reservation/${b.reference}#guide`, dedupe: `arrival:${b.id}`,
    title: `C'est demain : ${b.apt}`,
    body: `Arrivée à partir de ${b.checkin_time ?? "14:00"} · ${where(b) || b.property}.`,
    email: { heading: "Votre arrivée, c'est demain", intro: `Bonjour ${first(b.full_name)},\nnous vous attendons demain. Prévenez-nous de votre heure d'arrivée pour la remise des clés.\nVotre guide d'arrivée (accès, Wi-Fi, adresses utiles) est sur votre page de réservation : ${siteUrl(`/reservation/${b.reference}#guide`)}`,
      rows: [["Appartement", b.apt], ["Adresse", where(b) || b.property], ["Arrivée à partir de", b.checkin_time ?? "14:00"], ["Départ avant", `${b.checkout_time ?? "11:00"} le ${formatDate(b.end_date)}`], ["Contact", b.company_phone ?? ""]],
      cta: maps ? { label: "Voir l'itinéraire", url: maps } : undefined },
    whatsapp: `🔑 ${first(b.full_name)}, c'est demain ! ${b.apt}, ${where(b) || b.property}. Arrivée à partir de ${b.checkin_time ?? "14:00"}. Répondez à ce message avec votre heure d'arrivée. Guide d'arrivée (accès, Wi-Fi) : ${siteUrl(`/reservation/${b.reference}#guide`)}`,
  });
}

export async function onThankYou(db: Db, bookingId: number) {
  const b = await bookingCtx(db, bookingId);
  if (!b) return;
  const token = await reviewToken(db, b.id);
  await notify(db, { clientId: b.cid }, {
    kind: "sejour", bookingId, link: `/avis/${token}`, dedupe: `thanks:${b.id}`,
    title: "Merci pour votre séjour",
    body: `Comment s'est passé votre séjour à ${b.apt} ? Votre avis aide les prochains voyageurs (1 minute).`,
    email: { heading: "Merci pour votre séjour", intro: `Bonjour ${first(b.full_name)},\nmerci d'avoir séjourné à ${b.apt}. Pouvez-vous nous dire en une minute comment cela s'est passé ? Votre avis sera publié sur notre site, avec votre prénom seulement.`,
      cta: { label: "Donner mon avis", url: siteUrl(`/avis/${token}`) } },
    whatsapp: `🙏 Merci ${first(b.full_name)} pour votre séjour à ${b.apt} ! Votre avis en 1 minute : ${siteUrl(`/avis/${token}`)}`,
  });
}

/** 2 jours avant l'arrivée : le guide (accès, Wi-Fi) est disponible dans l'espace client. */
export async function onGuideReady(db: Db, bookingId: number) {
  const b = await bookingCtx(db, bookingId);
  if (!b) return;
  await notify(db, { clientId: b.cid }, {
    kind: "rappel", bookingId, link: `/compte#guide-${b.id}`, dedupe: `guide:${b.id}`,
    title: `Votre guide d'arrivée · ${b.apt}`,
    body: "Adresse exacte, accès, clés et Wi-Fi : tout est dans votre espace.",
    email: { heading: "Votre guide d'arrivée est prêt", intro: `Bonjour ${first(b.full_name)},\nvotre arrivée approche. L'adresse exacte, les consignes d'accès et le Wi-Fi sont dans votre espace client.`,
      cta: { label: "Voir mon guide", url: siteUrl(`/compte#guide-${b.id}`) } },
    whatsapp: null,
  });
}

export async function onReviewPosted(db: Db, reviewId: number) {
  const { rows: [r] } = await db.query(`SELECT r.rating, r.comment, r.author_name, a.code FROM reviews r JOIN apartments a ON a.id = r.apartment_id WHERE r.id = $1`, [reviewId]);
  if (!r) return;
  await notify(db, { staffWithPerm: "reviews.manage" }, {
    kind: "avis", link: "/admin/avis", dedupe: `review:${reviewId}`, urgent: r.rating <= 2,
    title: `Nouvel avis ${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)} · ${r.code}`,
    body: `${r.author_name}${r.comment ? ` : « ${String(r.comment).slice(0, 140)} »` : ""}`, email: null, whatsapp: null,
  });
}

export async function onRentDue(db: Db, scheduleId: number, stage: "j3" | "j0" | "retard") {
  const { rows: [s] } = await db.query(`SELECT * FROM rent_schedules WHERE id = $1 AND NOT paid`, [scheduleId]);
  if (!s) return;
  const b = await bookingCtx(db, s.booking_id);
  const titles = { j3: `Loyer dans 3 jours · ${fcfa(s.amount)}`, j0: `Loyer à payer aujourd'hui · ${fcfa(s.amount)}`, retard: `Loyer en retard · ${fcfa(s.amount)}` };
  await notify(db, { clientId: b.cid }, {
    kind: "loyer", bookingId: b.id, link: `/compte/sejour/${b.reference}`, dedupe: `rent-${stage}:${s.id}`,
    title: titles[stage],
    body: `${s.label} pour ${b.apt}, échéance du ${formatDate(s.due_date)}. Indiquez ${b.reference} dans le motif du paiement.`,
    email: { heading: titles[stage], intro: `Bonjour ${first(b.full_name)},\n${stage === "retard" ? "nous n'avons pas encore reçu votre loyer." : "voici un rappel pour votre prochain loyer."} Indiquez la référence ${b.reference} dans le motif du paiement.`,
      rows: [["Échéance", `${s.label} · ${formatDate(s.due_date)}`], ["Montant", fcfa(s.amount)], ["Appartement", b.apt]],
      cta: { label: "Voir les moyens de paiement", url: siteUrl(`/reservation/${b.reference}`) } },
    whatsapp: `${stage === "retard" ? "⚠️" : "📅"} ${first(b.full_name)}, ${stage === "j3" ? "dans 3 jours" : stage === "j0" ? "aujourd'hui" : "en retard"} : loyer de ${fcfa(s.amount)} pour ${b.apt} (${s.label}). Référence à indiquer : ${b.reference}.`,
  });
  if (stage === "retard") {
    await notify(db, { staffWithPerm: "payments.confirm" }, {
      kind: "equipe", bookingId: b.id, link: `/admin/reservations/${b.id}`, dedupe: `rent-late-staff:${s.id}`,
      title: `Loyer en retard · ${b.full_name}`, body: `${s.label} (${fcfa(s.amount)}) dû le ${formatDate(s.due_date)} pour ${b.apt}.`,
      email: null, whatsapp: null,
    });
  }
}

// ---------------- Comptes ----------------

export async function onWelcome(db: Db, clientId: number) {
  const { rows: [c] } = await db.query(`SELECT full_name FROM clients WHERE id = $1`, [clientId]);
  await notify(db, { clientId }, {
    kind: "compte", link: "/compte", dedupe: `welcome:${clientId}`,
    title: "Bienvenue dans votre espace client",
    body: "Vos réservations, paiements et rappels apparaîtront ici.",
    email: { heading: "Bienvenue !", intro: `Bonjour ${first(c?.full_name ?? "")},\nvotre compte est créé. Vous y retrouverez vos réservations, vos paiements et les fiches des appartements.`,
      cta: { label: "Mon espace client", url: siteUrl("/compte") } },
    whatsapp: null,
  });
}

export async function onClientPasswordReset(db: Db, clientId: number) {
  await notify(db, { clientId }, {
    kind: "securite", link: "/compte/profil",
    title: "Mot de passe réinitialisé",
    body: "Notre équipe a réinitialisé votre mot de passe à votre demande. Changez-le dans votre profil.",
    email: { heading: "Votre mot de passe a été réinitialisé", intro: "Notre équipe vient de réinitialiser votre mot de passe. Si ce n'est pas vous qui l'avez demandé, contactez-nous immédiatement." },
    whatsapp: null,
  });
}

// ---------------- Équipe ----------------

export async function onMaintenanceAssigned(db: Db, taskId: number) {
  const { rows: [t] } = await db.query(`SELECT m.*, a.code, a.name FROM maintenance_tasks m JOIN apartments a ON a.id = m.apartment_id WHERE m.id = $1`, [taskId]);
  if (!t?.assigned_to) return;
  await notify(db, { userId: t.assigned_to }, {
    kind: "maintenance", link: "/admin/maintenance", dedupe: `maint-assigned:${t.id}`,
    title: `Intervention confiée · ${t.code}`,
    body: `${t.description}${t.planned_date ? ` — prévue le ${formatDate(t.planned_date)}` : ""}.`,
    email: { heading: `Nouvelle intervention : ${t.code}`, intro: t.description, rows: [["Appartement", `${t.code} · ${t.name}`], ["Date prévue", t.planned_date ? formatDate(t.planned_date) : "à planifier"]],
      cta: { label: "Voir la maintenance", url: siteUrl("/admin/maintenance") } },
    whatsapp: null,
  });
}

export async function onPaymentNeedsAttention(db: Db, bookingId: number, reason: string) {
  const b = await bookingCtx(db, bookingId);
  if (!b) return;
  await notify(db, { staffWithPerm: "payments.confirm" }, {
    kind: "equipe", bookingId, link: `/admin/reservations/${b.id}`, urgent: true, dedupe: `attention:${b.id}`,
    title: `À traiter · ${b.reference}`, body: `Paiement en ligne reçu mais ${reason}`,
    email: { heading: `Paiement à traiter : ${b.reference}`, intro: `Le client a payé en ligne, mais ${reason}. Contactez-le pour proposer d'autres dates ou le rembourser.`, rows: recap(b),
      cta: { label: "Ouvrir la réservation", url: siteUrl(`/admin/reservations/${b.id}`) } },
    whatsapp: `⚠️ Paiement en ligne ${b.reference} à traiter : ${reason}`,
  });
}

export { STAY_LABEL };
