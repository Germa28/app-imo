import { requirePerm, currentUser, can } from "@/lib/auth";
import { query } from "@/lib/db";
import { redirect } from "next/navigation";
import MediaManager from "@/components/admin/MediaManager";
import { ROOMS } from "@/lib/media";

export const metadata = { title: "Photos et vidéos" };

export default async function PhotosPage({ searchParams }: { searchParams: Promise<{ apt?: string }> }) {
  const u = await currentUser();
  if (!u || !(can(u, "media.manage") || can(u, "apartments.manage"))) await requirePerm("media.manage");
  const sp = await searchParams;
  const apts = await query<{ id: number; name: string; code: string; property: string; video_url: string | null; video_poster: string | null; n: number; cover: string | null }>(`
    SELECT a.id, a.name, a.code, p.name AS property, a.video_url, a.video_poster,
      (SELECT count(*)::int FROM apartment_photos x WHERE x.apartment_id = a.id) AS n,
      (SELECT COALESCE(thumb_url, url) FROM apartment_photos x WHERE x.apartment_id = a.id ORDER BY sort_order, id LIMIT 1) AS cover
    FROM apartments a JOIN buildings b ON b.id = a.building_id JOIN properties p ON p.id = b.property_id
    WHERE NOT a.archived ORDER BY p.name, a.name`);
  if (!apts.length) redirect("/admin/appartements");
  const current = apts.find((a) => a.id === Number(sp.apt)) ?? apts[0];
  const photos = await query(`SELECT id, url, thumb_url, room, caption, showcase FROM apartment_photos WHERE apartment_id = $1 ORDER BY sort_order, id`, [current.id]);
  const [{ vitrine }] = await query<{ vitrine: number }>(`SELECT count(*)::int AS vitrine FROM apartment_photos WHERE showcase`);

  return (
    <div>
      <div className="admin-top">
        <div>
          <h1>Photos et vidéos</h1>
          <p className="page-sub">Les photos sont allégées automatiquement : envoyez-les telles que le photographe les livre.</p>
        </div>
      </div>
      <MediaManager
        apartments={apts.map((a) => ({ id: a.id, name: a.name, code: a.code, property: a.property, n: a.n, cover: a.cover, hasVideo: !!a.video_url }))}
        current={{ id: current.id, name: current.name, videoUrl: current.video_url, videoPoster: current.video_poster }}
        photos={photos.map((p) => ({ id: p.id, url: p.url, thumb: p.thumb_url ?? p.url, room: p.room, caption: p.caption, showcase: p.showcase }))}
        rooms={Object.entries(ROOMS).map(([v, l]) => ({ v, label: l.fr }))}
        vitrine={vitrine}
      />
    </div>
  );
}
