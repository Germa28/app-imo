"use server";
import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { requirePerm, log } from "@/lib/auth";
import { PLACE_CATS } from "@/lib/places";

type State = { ok?: string; error?: string } | undefined;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const num = (fd: FormData, k: string) => { const v = Number(str(fd, k)); return str(fd, k) && Number.isFinite(v) && v >= 0 && v < 600 ? Math.round(v) : null; };
const done = () => { revalidatePath("/admin/residences"); revalidatePath("/", "layout"); };

export async function saveAreaAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("apartments.manage");
  const id = Number(fd.get("propertyId"));
  await query(`UPDATE properties SET airport_minutes = $2, area_intro = $3, area_intro_en = $4 WHERE id = $1`,
    [id, num(fd, "airport_minutes"), str(fd, "area_intro").slice(0, 600) || null, str(fd, "area_intro_en").slice(0, 600) || null]);
  await log(u.id, "quartier modifié", "property", id);
  done();
  return { ok: "Enregistré." };
}

export async function addPlaceAction(_p: State, fd: FormData): Promise<State> {
  const u = await requirePerm("apartments.manage");
  const id = Number(fd.get("propertyId"));
  const name = str(fd, "name").slice(0, 80);
  if (!name) return { error: "Indiquez le nom du lieu." };
  const walk = num(fd, "walk_minutes"), drive = num(fd, "drive_minutes");
  if (walk === null && drive === null) return { error: "Indiquez le temps à pied ou en voiture." };
  const cat = PLACE_CATS[str(fd, "category")] ? str(fd, "category") : "AUTRE";
  await query(`INSERT INTO places (property_id, name, category, walk_minutes, drive_minutes, note, note_en, sort_order)
    VALUES ($1,$2,$3,$4,$5,$6,$7, (SELECT COALESCE(MAX(sort_order),0)+1 FROM places WHERE property_id = $1))`,
    [id, name, cat, walk, drive, str(fd, "note").slice(0, 140) || null, str(fd, "note_en").slice(0, 140) || null]);
  await log(u.id, "lieu ajouté au quartier", "property", id, name);
  done();
  return { ok: `« ${name} » ajouté.` };
}

export async function deletePlaceAction(fd: FormData) {
  await requirePerm("apartments.manage");
  await query(`DELETE FROM places WHERE id = $1`, [Number(fd.get("id"))]);
  done();
}
