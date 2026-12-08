"use server";
import fs from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { one, query, tx } from "@/lib/db";
import { COOKIE, COOKIE_2FA, signSession, sign2fa, read2fa } from "@/lib/session";
import { decrypt } from "@/lib/crypto";
import { verifyCode, hashRecovery } from "@/lib/totp";
import { requirePerm, log } from "@/lib/auth";
import { todayISO } from "@/lib/dates";
import { recordBookingPayment, LedgerError } from "@/lib/ledger";
import { isOverlapError } from "@/lib/availability";
import { clientIp } from "@/lib/request";
import { pool } from "@/lib/db";
import { onRentPaid, onBookingCancelled } from "@/lib/notify/events";
import { kickOutbox } from "@/lib/notify/kick";

type State = { error?: string; ok?: string } | undefined;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const int = (fd: FormData, k: string) => { const v = str(fd, k).replace(/\s/g, ""); return v === "" ? null : Math.round(Number(v)); };
const bool = (fd: FormData, k: string) => fd.get(k) === "on";

// ---------- Connexion ----------

type LoginState = { error?: string; email?: string; step?: "code" } | undefined;

// Hachage factice : on compare toujours un mot de passe, même si l'e-mail n'existe pas (même durée de réponse).
const DUMMY_HASH = "$2b$10$UjFOTBJnWu0UFR9Yo8qZMeM5OfqVWTJZleWrLUM/fTSSqfFAi2NJq";
const MAX_FAILS_PER_EMAIL = 5;   // en 15 minutes
const MAX_FAILS_PER_IP = 20;     // en 15 minutes

export async function loginAction(_p: LoginState, fd: FormData): Promise<LoginState> {
  const email = str(fd, "email").toLowerCase().slice(0, 200);
  const ip = await clientIp();
  const [{ by_email, by_ip }] = await query(`
    SELECT count(*) FILTER (WHERE lower(email) = $1) AS by_email, count(*) FILTER (WHERE ip = $2) AS by_ip
    FROM login_attempts WHERE NOT success AND created_at > now() - interval '15 minutes'`, [email, ip ?? "?"]);
  if (by_email >= MAX_FAILS_PER_EMAIL || (ip && by_ip >= MAX_FAILS_PER_IP))
    return { error: "Trop de tentatives. Réessayez dans 15 minutes.", email };

  const u = await one(`SELECT id, password_hash, session_version, must_change_password, totp_enabled FROM users WHERE lower(email) = $1 AND active`, [email]);
  const ok = await bcrypt.compare(str(fd, "password"), u?.password_hash ?? DUMMY_HASH);
  await query(`INSERT INTO login_attempts (email, ip, success) VALUES ($1,$2,$3)`, [email, ip, !!(u && ok)]);
  if (!u || !ok) return { error: "E-mail ou mot de passe incorrect.", email };

  if (u.totp_enabled) {
    // mot de passe correct : on demande maintenant le code de l'application d'authentification
    (await cookies()).set(COOKIE_2FA, await sign2fa(u.id, u.session_version), {
      httpOnly: true, sameSite: "strict", secure: secureCookie(), path: "/admin", maxAge: 300,
    });
    return { step: "code", email };
  }
  await openSession(u.id, u.session_version, ip);
  redirect(u.must_change_password ? "/admin/compte?premiere=1" : "/admin");
}

const secureCookie = () => process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIE !== "1";

async function openSession(uid: number, sv: number, ip: string | null) {
  (await cookies()).set(COOKIE, await signSession(uid, sv), {
    httpOnly: true, sameSite: "strict", secure: secureCookie(), path: "/", maxAge: 12 * 3600,
  });
  await query(`UPDATE users SET last_login_at = now() WHERE id = $1`, [uid]);
  await log(uid, "connexion", "user", uid, ip ?? undefined);
}

/** Deuxième étape : code à 6 chiffres, ou un code de secours. */
export async function loginCodeAction(_p: LoginState, fd: FormData): Promise<LoginState> {
  const jar = await cookies();
  const pending = await read2fa(jar.get(COOKIE_2FA)?.value);
  if (!pending) return { error: "Le délai est dépassé. Reprenez la connexion depuis le début." };
  const ip = await clientIp();
  const key = `2fa:${pending.uid}`;
  const [{ fails }] = await query(`SELECT count(*)::int AS fails FROM login_attempts
    WHERE email = $1 AND NOT success AND created_at > now() - interval '15 minutes'`, [key]);
  if (fails >= 5) { jar.delete({ name: COOKIE_2FA, path: "/admin" }); return { error: "Trop de codes erronés. Réessayez dans 15 minutes." }; }

  const code = str(fd, "code");
  const ok = await tx(async (c) => {
    const { rows: [u] } = await c.query(`SELECT id, session_version, totp_secret_enc, totp_last_step, totp_recovery, must_change_password
      FROM users WHERE id = $1 AND active AND totp_enabled FOR UPDATE`, [pending.uid]);
    if (!u || u.session_version !== pending.sv || !u.totp_secret_enc) return null;
    const step = verifyCode(decrypt(u.totp_secret_enc), code, u.totp_last_step === null ? null : Number(u.totp_last_step));
    if (step !== null) { await c.query(`UPDATE users SET totp_last_step = $2 WHERE id = $1`, [u.id, step]); return u; }
    const h = hashRecovery(code);
    if (code.replace(/[^A-Za-z0-9]/g, "").length === 8 && u.totp_recovery.includes(h)) {
      await c.query(`UPDATE users SET totp_recovery = array_remove(totp_recovery, $2) WHERE id = $1`, [u.id, h]);
      await c.query(`INSERT INTO activity_log (user_id, action, entity, entity_id, details) VALUES ($1, 'code de secours utilisé', 'user', $1, $2)`,
        [u.id, `${u.totp_recovery.length - 1} code(s) restant(s)`]);
      return u;
    }
    return null;
  });
  await query(`INSERT INTO login_attempts (email, ip, success) VALUES ($1,$2,$3)`, [key, ip, !!ok]);
  if (!ok) return { step: "code", error: "Code incorrect." };
  jar.delete({ name: COOKIE_2FA, path: "/admin" });
  await openSession(ok.id, ok.session_version, ip);
  redirect(ok.must_change_password ? "/admin/compte?premiere=1" : "/admin");
}

export async function logoutAction() {
  (await cookies()).delete(COOKIE);
  redirect("/admin/login");
}

// ---------- Réservations ----------

/** Valide le paiement d'une réservation : encaissement + écritures dans le grand livre. */
export async function confirmPaymentAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("payments.confirm");
  const bookingId = int(fd, "bookingId")!;
  const amount = int(fd, "amount") ?? 0;
  const method = str(fd, "method");
  if (amount <= 0) return { error: "Indiquez le montant reçu." };
  if (!method) return { error: "Indiquez le moyen de paiement." };
  try {
    await tx((c) => recordBookingPayment(c, { bookingId, amount, method, reference: str(fd, "reference") || null, userId: u.id }));
  } catch (e) {
    if (e instanceof LedgerError) return { error: e.message };
    if (isOverlapError(e)) return { error: "Ces dates chevauchent une réservation déjà confirmée. Proposez d'autres dates au client." };
    throw e;
  }
  await log(u.id, "paiement validé", "booking", bookingId, `${amount} FCFA par ${method}`);
  kickOutbox();
  revalidatePath("/admin", "layout");
  return { ok: "Paiement enregistré, réservation confirmée." };
}

/** Encaisse une échéance de loyer d'une location au mois. */
export async function payScheduleAction(fd: FormData) {
  const u = await requirePerm("payments.confirm");
  const scheduleId = int(fd, "scheduleId")!;
  const method = str(fd, "method") || "Mobile Money";
  await tx(async (c) => {
    const { rows: [s] } = await c.query(
      `SELECT s.*, b.apartment_id, b.reference, b.id AS bid FROM rent_schedules s JOIN bookings b ON b.id = s.booking_id
       WHERE s.id = $1 AND NOT s.paid FOR UPDATE OF s`, [scheduleId]);
    if (!s) return;
    const { rows: [pay] } = await c.query(
      `INSERT INTO payments (booking_id, schedule_id, amount, method, reference, received_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [s.bid, s.id, s.amount, method, str(fd, "reference") || null, u.id]);
    await c.query(
      `INSERT INTO transactions (direction, category_id, amount, date, label, apartment_id, payment_id, created_by)
       VALUES ('REVENU', (SELECT id FROM categories WHERE name = 'Loyers'), $1, $2, $3, $4, $5, $6)`,
      [s.amount, s.due_date, `${s.label} ${s.reference}`, s.apartment_id, pay.id, u.id]);
    await c.query(`UPDATE rent_schedules SET paid = true WHERE id = $1`, [s.id]);
    await onRentPaid(c, s.id, method);
  });
  await log(u.id, "loyer encaissé", "rent_schedule", scheduleId);
  kickOutbox();
  revalidatePath("/admin", "layout");
}

export async function setBookingStatusAction(fd: FormData) {
  const u = await requirePerm("bookings.manage");
  const id = int(fd, "bookingId")!;
  const status = str(fd, "status");
  if (!["ANNULEE", "TERMINEE"].includes(status)) return;
  const changed = await query(`UPDATE bookings SET status = $2, updated_at = now() WHERE id = $1 AND status IN ('EN_ATTENTE_PAIEMENT','CONFIRMEE','EXPIREE') RETURNING id`, [id, status]);
  if (changed.length && status === "ANNULEE") { await onBookingCancelled(pool, id, "equipe"); kickOutbox(); }
  await log(u.id, status === "ANNULEE" ? "réservation annulée" : "séjour terminé", "booking", id);
  revalidatePath("/admin", "layout");
}

export async function returnDepositAction(fd: FormData) {
  const u = await requirePerm("payments.confirm");
  const id = int(fd, "bookingId")!;
  await query(`UPDATE bookings SET deposit_status = 'RESTITUEE', updated_at = now() WHERE id = $1 AND deposit_status = 'DETENUE'`, [id]);
  await log(u.id, "caution restituée", "booking", id);
  revalidatePath("/admin", "layout");
}

// ---------- Appartements ----------

function slugify(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
}

export async function saveApartmentAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("apartments.manage");
  const id = int(fd, "id");
  const name = str(fd, "name"), code = str(fd, "code");
  if (!name || !code) return { error: "Le nom et le code sont obligatoires." };
  const buildingId = int(fd, "buildingId");
  if (!buildingId) return { error: "Choisissez le bâtiment." };
  const allowShort = bool(fd, "allow_short"), allowMonthly = bool(fd, "allow_monthly");
  const nightly = int(fd, "nightly_price"), monthly = int(fd, "monthly_price");
  if (!allowShort && !allowMonthly) return { error: "Activez au moins la location à la nuit ou au mois." };
  if (allowShort && !nightly) return { error: "Indiquez le prix par nuit (ou désactivez la location à la nuit)." };
  if (allowMonthly && !monthly) return { error: "Indiquez le loyer mensuel (ou désactivez la location au mois)." };

  const vals = [
    buildingId, code, name, str(fd, "type") || "Appartement", str(fd, "summary") || null, str(fd, "description") || null,
    int(fd, "surface"), int(fd, "bedrooms") ?? 1, int(fd, "bathrooms") ?? 1, int(fd, "capacity") ?? 2, int(fd, "floor"),
    str(fd, "status") || "DISPONIBLE", bool(fd, "published"), nightly, monthly, int(fd, "cleaning_fee") ?? 0,
    int(fd, "deposit") ?? 0, int(fd, "advance_months") ?? 1, int(fd, "min_nights") ?? 1, allowShort, allowMonthly,
    int(fd, "acquisition_cost"),
  ];
  const amenities = str(fd, "amenities").split(/\n|,/).map((x) => x.trim()).filter(Boolean);
  let aptId = id;
  try {
    await tx(async (c) => {
      if (id) {
        await c.query(`UPDATE apartments SET building_id=$1, code=$2, name=$3, type=$4, summary=$5, description=$6, surface=$7,
          bedrooms=$8, bathrooms=$9, capacity=$10, floor=$11, status=$12, published=$13, nightly_price=$14, monthly_price=$15,
          cleaning_fee=$16, deposit=$17, advance_months=$18, min_nights=$19, allow_short=$20, allow_monthly=$21,
          acquisition_cost=$22, updated_at=now() WHERE id=$23`, [...vals, id]);
      } else {
        let slug = slugify(`${name}-${code}`);
        const { rows } = await c.query(`SELECT 1 FROM apartments WHERE slug = $1`, [slug]);
        if (rows.length) slug = `${slug}-${randomBytes(2).toString("hex")}`;
        const { rows: [r] } = await c.query(`INSERT INTO apartments (building_id, code, name, type, summary, description, surface,
          bedrooms, bathrooms, capacity, floor, status, published, nightly_price, monthly_price, cleaning_fee, deposit,
          advance_months, min_nights, allow_short, allow_monthly, acquisition_cost, slug)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23) RETURNING id`, [...vals, slug]);
        aptId = r.id;
      }
      await c.query(`UPDATE apartments SET checkin_time = $2, checkout_time = $3, house_rules = $4,
          wifi_name = $5, wifi_password = $6, access_instructions = $7, arrival_guide = $8,
          summary_en = $9, description_en = $10, house_rules_en = $11 WHERE id = $1`,
        [aptId, str(fd, "checkin_time") || "14:00", str(fd, "checkout_time") || "11:00", str(fd, "house_rules") || null,
         str(fd, "wifi_name").slice(0, 100) || null, str(fd, "wifi_password").slice(0, 100) || null,
         str(fd, "access_instructions").slice(0, 1500) || null, str(fd, "arrival_guide").slice(0, 3000) || null,
         str(fd, "summary_en").slice(0, 160) || null, str(fd, "description_en").slice(0, 5000) || null, str(fd, "house_rules_en").slice(0, 2000) || null]);
      await c.query(`DELETE FROM amenities WHERE apartment_id = $1`, [aptId]);
      for (const a of amenities) await c.query(`INSERT INTO amenities (apartment_id, label) VALUES ($1,$2)`, [aptId, a]);
    });
  } catch (e: any) {
    if (e?.code === "23505") return { error: "Ce code d'appartement existe déjà." };
    throw e;
  }
  await log(u.id, id ? "appartement modifié" : "appartement créé", "apartment", aptId);
  revalidatePath("/", "layout");
  if (!id) redirect(`/admin/appartements/${aptId}?nouveau=1`);
  return { ok: "Modifications enregistrées." };
}

// On lit les premiers octets du fichier : un script renommé en .jpg est refusé.
function imageKind(buf: Buffer): ".jpg" | ".png" | ".webp" | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return ".jpg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return ".png";
  if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return ".webp";
  return null;
}
const MAX_PHOTOS = 30;

export async function uploadPhotosAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("apartments.manage");
  const aptId = int(fd, "apartmentId")!;
  const files = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return { error: "Choisissez au moins une photo." };
  const [{ count }] = await query<{ count: number }>(`SELECT count(*) FROM apartment_photos WHERE apartment_id = $1`, [aptId]);
  if (count + files.length > MAX_PHOTOS) return { error: `${MAX_PHOTOS} photos maximum par appartement.` };
  const dir = path.join(path.resolve(process.env.UPLOAD_DIR || "./uploads"), "apartments", String(aptId));
  await fs.mkdir(dir, { recursive: true });
  const [{ n }] = await query<{ n: number }>(`SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM apartment_photos WHERE apartment_id = $1`, [aptId]);
  let order = n;
  for (const f of files) {
    if (f.size > 8 * 1024 * 1024) return { error: `« ${f.name} » dépasse 8 Mo.` };
    const buf = Buffer.from(await f.arrayBuffer());
    const ext = imageKind(buf);
    if (!ext) return { error: `« ${f.name} » n'est pas une image JPG, PNG ou WebP.` };
    const name = `${Date.now()}-${randomBytes(6).toString("hex")}${ext}`;
    await fs.writeFile(path.join(dir, name), buf, { mode: 0o644 });
    await query(`INSERT INTO apartment_photos (apartment_id, url, sort_order) VALUES ($1,$2,$3)`, [aptId, `/uploads/apartments/${aptId}/${name}`, order++]);
  }
  await log(u.id, "photos ajoutées", "apartment", aptId, `${files.length} photo(s)`);
  revalidatePath("/", "layout");
  return { ok: `${files.length} photo(s) ajoutée(s).` };
}

export async function photoAction(fd: FormData) {
  await requirePerm("apartments.manage");
  const id = int(fd, "photoId")!;
  const op = str(fd, "op");
  const p = await one(`SELECT * FROM apartment_photos WHERE id = $1`, [id]);
  if (!p) return;
  if (op === "delete") {
    await query(`DELETE FROM apartment_photos WHERE id = $1`, [id]);
    if (p.url.startsWith("/uploads/apartments/")) {
      await fs.rm(path.join(path.resolve(process.env.UPLOAD_DIR || "./uploads"), p.url.replace("/uploads/", "")), { force: true });
    }
  } else if (op === "cover") {
    await query(`UPDATE apartment_photos SET sort_order = sort_order + 1 WHERE apartment_id = $1`, [p.apartment_id]);
    await query(`UPDATE apartment_photos SET sort_order = 0 WHERE id = $1`, [id]);
  } else if (op === "left" || op === "right") {
    const list = await query<{ id: number }>(`SELECT id FROM apartment_photos WHERE apartment_id = $1 ORDER BY sort_order, id`, [p.apartment_id]);
    const i = list.findIndex((x) => x.id === id);
    const j = op === "left" ? i - 1 : i + 1;
    if (i >= 0 && j >= 0 && j < list.length) {
      [list[i], list[j]] = [list[j], list[i]];
      for (let k = 0; k < list.length; k++) await query(`UPDATE apartment_photos SET sort_order = $2 WHERE id = $1`, [list[k].id, k]);
    }
  } else if (op === "caption") {
    await query(`UPDATE apartment_photos SET caption = $2 WHERE id = $1`, [id, str(fd, "caption").slice(0, 120) || null]);
  }
  revalidatePath("/", "layout");
}

// ---------- Résidences et immeubles ----------

export async function addPropertyAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("apartments.manage");
  const name = str(fd, "name");
  if (!name) return { error: "Indiquez le nom de la résidence." };
  const { id } = (await one(`INSERT INTO properties (name, type, address, city, neighborhood, description) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [name, str(fd, "type") || "RESIDENCE", str(fd, "address") || null, str(fd, "city") || "Cotonou", str(fd, "neighborhood") || null, str(fd, "description") || null]))!;
  await query(`INSERT INTO buildings (property_id, name) VALUES ($1, 'Bâtiment principal')`, [id]);
  await log(u.id, "résidence créée", "property", id);
  revalidatePath("/admin", "layout");
  return { ok: "Résidence ajoutée (avec un bâtiment principal)." };
}

export async function addBuildingAction(fd: FormData) {
  await requirePerm("apartments.manage");
  const name = str(fd, "name");
  if (!name) return;
  await query(`INSERT INTO buildings (property_id, name, floors) VALUES ($1,$2,$3)`, [int(fd, "propertyId"), name, int(fd, "floors")]);
  revalidatePath("/admin", "layout");
}

// ---------- Dépenses ----------

export async function addExpenseAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("expenses.manage");
  const amount = int(fd, "amount");
  if (!amount || amount <= 0) return { error: "Indiquez un montant." };
  const date = str(fd, "date") || todayISO();
  await query(`INSERT INTO transactions (direction, category_id, amount, date, label, apartment_id, created_by)
     VALUES ('DEPENSE', $1, $2, $3, $4, $5, $6)`,
    [int(fd, "categoryId"), amount, date, str(fd, "label") || "Dépense", int(fd, "apartmentId"), u.id]);
  await log(u.id, "dépense saisie", "transaction", null, `${amount} FCFA`);
  revalidatePath("/admin", "layout");
  return { ok: "Dépense enregistrée." };
}

// ---------- Paramètres ----------

export async function saveSettingsAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("settings.manage");
  if (!str(fd, "name")) return { error: "Le nom de l'entreprise est obligatoire." };
  await query(`UPDATE company_settings SET name=$1, tagline=$2, phone=$3, whatsapp=$4, email=$5, address=$6, hold_hours=$7,
      payment_note=$8, allocation_key=$9, tagline_en=$10, updated_at=now() WHERE id = 1`,
    [str(fd, "name"), str(fd, "tagline") || null, str(fd, "phone") || null, str(fd, "whatsapp").replace(/\D/g, "") || null,
     str(fd, "email") || null, str(fd, "address") || null, Math.max(1, int(fd, "hold_hours") ?? 24),
     str(fd, "payment_note") || null, str(fd, "allocation_key") || "AUCUNE", str(fd, "tagline_en").slice(0, 200) || null]);
  await log(u.id, "paramètres modifiés", "settings", 1);
  revalidatePath("/", "layout");
  return { ok: "Paramètres enregistrés." };
}

export async function savePaymentMethodAction(fd: FormData) {
  const u = await requirePerm("settings.manage");
  const id = int(fd, "id");
  const vals = [str(fd, "kind") || "MOBILE_MONEY", str(fd, "label") || "Mobile Money", str(fd, "account_name") || null,
    str(fd, "number") || null, str(fd, "instructions") || null, bool(fd, "active"), int(fd, "sort_order") ?? 0];
  if (id) await query(`UPDATE payment_methods SET kind=$1, label=$2, account_name=$3, number=$4, instructions=$5, active=$6, sort_order=$7 WHERE id=$8`, [...vals, id]);
  else await query(`INSERT INTO payment_methods (kind, label, account_name, number, instructions, active, sort_order) VALUES ($1,$2,$3,$4,$5,$6,$7)`, vals);
  await log(u.id, "moyen de paiement enregistré", "payment_method", id);
  revalidatePath("/", "layout");
}
