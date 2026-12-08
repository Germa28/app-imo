"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { one, query, tx, pool } from "@/lib/db";
import { requirePerm, can, log, type CurrentUser } from "@/lib/auth";
import { checklistFrom, notifyHousekeeper } from "@/lib/housekeeping";
import { saveImage, UploadError } from "@/lib/uploads";
import { notify } from "@/lib/notify";
import { kickOutbox } from "@/lib/notify/kick";

type State = { error?: string; ok?: string } | undefined;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/** Un agent d'entretien ne touche qu'aux tâches qui lui sont confiées ; un responsable, à toutes. */
async function loadTask(u: CurrentUser, id: number) {
  const t = await one(`SELECT * FROM housekeeping_tasks WHERE id = $1`, [id]);
  if (!t) return null;
  if (can(u, "housekeeping.manage") || t.assigned_to === u.id) return t;
  return null;
}
async function anyHk() {
  const u = await requirePerm();
  if (!can(u, "housekeeping.view") && !can(u, "housekeeping.manage")) redirect("/admin?refus=1");
  return u;
}
const refresh = (id: number) => { revalidatePath("/admin/menage"); revalidatePath(`/admin/menage/${id}`); };

export async function assignHkAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("housekeeping.manage");
  const id = Number(fd.get("id"));
  const who = Number(fd.get("assignedTo")) || null;
  await query(`UPDATE housekeeping_tasks SET assigned_to = $2 WHERE id = $1`, [id, who]);
  if (who) { await notifyHousekeeper(pool, id); kickOutbox(); }
  await log(u.id, "ménage confié", "housekeeping", id);
  refresh(id);
  return { ok: who ? "Confié. La personne est prévenue." : "Tâche non attribuée." };
}

export async function addHkAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("housekeeping.manage");
  const aptId = Number(fd.get("apartmentId"));
  const due = str(fd, "due");
  if (!aptId || !/^\d{4}-\d{2}-\d{2}$/.test(due)) return { error: "Choisissez l'appartement et la date." };
  const s = await one(`SELECT housekeeping_checklist FROM company_settings WHERE id = 1`);
  const t = await one(`INSERT INTO housekeeping_tasks (apartment_id, due_date, checklist, assigned_to, notes, created_by)
    VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [aptId, due, JSON.stringify(checklistFrom(s!.housekeeping_checklist)), Number(fd.get("assignedTo")) || null, str(fd, "notes").slice(0, 500) || null, u.id]);
  await notifyHousekeeper(pool, t!.id); kickOutbox();
  await log(u.id, "ménage ajouté", "housekeeping", t!.id);
  revalidatePath("/admin/menage");
  return { ok: "Ménage ajouté." };
}

/** Coche ou décoche une ligne de la liste (et démarre la tâche à la première coche). */
export async function toggleHkItemAction(fd: FormData) {
  const u = await anyHk();
  const id = Number(fd.get("id")); const i = Number(fd.get("i"));
  await tx(async (c) => {
    const { rows: [t] } = await c.query(`SELECT * FROM housekeeping_tasks WHERE id = $1 FOR UPDATE`, [id]);
    if (!t || !(can(u, "housekeeping.manage") || t.assigned_to === u.id) || t.status === "VERIFIEE") return;
    const list = t.checklist as { label: string; done: boolean }[];
    if (!list[i]) return;
    list[i].done = !list[i].done;
    await c.query(`UPDATE housekeeping_tasks SET checklist = $2,
        status = CASE WHEN status = 'A_FAIRE' THEN 'EN_COURS' ELSE status END,
        started_at = COALESCE(started_at, now()) WHERE id = $1`, [id, JSON.stringify(list)]);
  });
  refresh(id);
}

export async function hkPhotosAction(_p: State, fd: FormData): Promise<State> {
  const u = await anyHk();
  const id = Number(fd.get("id"));
  const t = await loadTask(u, id);
  if (!t) return { error: "Tâche introuvable." };
  const files = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return { error: "Prenez ou choisissez au moins une photo." };
  const [{ n }] = await query(`SELECT count(*)::int AS n FROM housekeeping_photos WHERE task_id = $1`, [id]);
  if (n + files.length > 12) return { error: "12 photos maximum par ménage." };
  try {
    for (const f of files) {
      const url = await saveImage(f, `menage/${id}`);
      await query(`INSERT INTO housekeeping_photos (task_id, url, uploaded_by) VALUES ($1,$2,$3)`, [id, url, u.id]);
    }
  } catch (e) { if (e instanceof UploadError) return { error: e.message }; throw e; }
  refresh(id);
  return { ok: `${files.length} photo(s) ajoutée(s).` };
}

export async function finishHkAction(_p: State, fd: FormData): Promise<State> {
  const u = await anyHk();
  const id = Number(fd.get("id"));
  const t = await loadTask(u, id);
  if (!t) return { error: "Tâche introuvable." };
  const missing = (t.checklist as { done: boolean }[]).filter((x) => !x.done).length;
  if (missing) return { error: `Il reste ${missing} point(s) à cocher.` };
  const issue = str(fd, "issue").slice(0, 1000) || null;
  await tx(async (c) => {
    await c.query(`UPDATE housekeeping_tasks SET status = 'TERMINEE', completed_at = now(), completed_by = $2, issue = $3,
      notes = COALESCE(NULLIF($4, ''), notes) WHERE id = $1`, [id, u.id, issue, str(fd, "notes").slice(0, 1000)]);
    const { rows: [a] } = await c.query(`SELECT code FROM apartments WHERE id = $1`, [t.apartment_id]);
    if (issue) {
      // un problème signalé devient une intervention de maintenance
      await c.query(`INSERT INTO maintenance_tasks (apartment_id, description) VALUES ($1, $2)`, [t.apartment_id, `Signalé au ménage : ${issue}`]);
    }
    await notify(c, { staffWithPerm: "housekeeping.manage" }, {
      kind: "menage", link: `/admin/menage/${id}`, dedupe: `hk-done:${id}`, urgent: !!issue,
      title: `Ménage terminé · ${a.code}${issue ? " · problème signalé" : ""}`,
      body: issue ?? `Terminé par ${u.name}. Vous pouvez vérifier les photos.`, email: null, whatsapp: null,
    });
  });
  await log(u.id, "ménage terminé", "housekeeping", id, issue ?? undefined);
  kickOutbox();
  refresh(id);
  return { ok: issue ? "Terminé. Le problème a été transmis à la maintenance." : "Terminé, merci !" };
}

export async function verifyHkAction(fd: FormData) {
  const u = await requirePerm("housekeeping.manage");
  const id = Number(fd.get("id"));
  const back = fd.get("back") === "1";
  await query(back
    ? `UPDATE housekeeping_tasks SET status = 'EN_COURS', completed_at = NULL WHERE id = $1`
    : `UPDATE housekeeping_tasks SET status = 'VERIFIEE', verified_by = $2 WHERE id = $1 AND status = 'TERMINEE'`, back ? [id] : [id, u.id]);
  await log(u.id, back ? "ménage à reprendre" : "ménage vérifié", "housekeeping", id);
  refresh(id);
}

export async function saveChecklistAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("housekeeping.manage");
  const text = String(fd.get("checklist") ?? "").slice(0, 3000);
  if (!checklistFrom(text).length) return { error: "La liste ne peut pas être vide." };
  await query(`UPDATE company_settings SET housekeeping_checklist = $1 WHERE id = 1`, [text]);
  await log(u.id, "liste de ménage modifiée", "settings", 1);
  revalidatePath("/admin/menage");
  return { ok: "Liste enregistrée. Elle s'applique aux prochains ménages." };
}
