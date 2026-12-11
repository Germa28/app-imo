"use client";
// Photothèque de l'administration : glisser-déposer, envoi avec progression, pièces, ordre, vitrine, vidéo de visite.
import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImagePlus, Film, Star, Trash2, ArrowLeft, ArrowRight, GripVertical, UploadCloud, CheckCircle2, AlertCircle, Video } from "lucide-react";
import { updatePhotoAction, deletePhotoAction, reorderPhotosAction, deleteVideoAction } from "@/app/admin/actions-media";

type Photo = { id: number; url: string; thumb: string; room: string | null; caption: string | null; showcase: boolean };
type Apt = { id: number; name: string; code: string; property: string; n: number; cover: string | null; hasVideo: boolean };
type Job = { key: string; name: string; progress: number; status: "attente" | "envoi" | "ok" | "erreur"; error?: string; preview?: string };

/** Envoi d'un fichier avec suivi de progression (fetch ne donne pas la progression de l'envoi). */
function upload(fd: FormData, onProgress: (p: number) => void): Promise<any> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("POST", "/api/admin/media");
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    x.onload = () => {
      let body: any = null;
      try { body = JSON.parse(x.responseText); } catch { /* réponse non JSON */ }
      if (x.status >= 200 && x.status < 300 && body?.ok) resolve(body);
      else reject(new Error(body?.error ?? (x.status === 413 ? "Fichier trop lourd pour le serveur." : "Envoi impossible. Réessayez.")));
    };
    x.onerror = () => reject(new Error("Connexion interrompue. Réessayez."));
    x.send(fd);
  });
}

/** Allège une photo très lourde avant l'envoi (gain énorme en 3G/4G). Le serveur refait le travail proprement. */
async function shrink(file: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 3 * 1024 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
    const k = Math.min(1, 3200 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.9));
    return blob && blob.size < file.size ? blob : file;
  } catch { return file; }
}

/** Image d'aperçu de la vidéo, prise à 1 s. */
function posterFrom(file: File): Promise<Blob | null> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.preload = "auto";
    v.src = URL.createObjectURL(file);
    const fail = () => resolve(null);
    v.onerror = fail;
    v.onloadeddata = () => { v.currentTime = Math.min(1, (v.duration || 2) / 3); };
    v.onseeked = () => {
      const c = document.createElement("canvas");
      c.width = v.videoWidth; c.height = v.videoHeight;
      try { c.getContext("2d")!.drawImage(v, 0, 0); c.toBlob((b) => resolve(b), "image/jpeg", 0.88); } catch { fail(); }
      URL.revokeObjectURL(v.src);
    };
    setTimeout(fail, 15000);
  });
}

export default function MediaManager({ apartments, current, photos: initial, rooms, vitrine }: {
  apartments: Apt[]; current: { id: number; name: string; videoUrl: string | null; videoPoster: string | null };
  photos: Photo[]; rooms: { v: string; label: string }[]; vitrine: number;
}) {
  const router = useRouter();
  const [photos, setPhotos] = useState(initial);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [batchRoom, setBatchRoom] = useState("");
  const [over, setOver] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const [video, setVideo] = useState<{ url: string | null; poster: string | null }>({ url: current.videoUrl, poster: current.videoPoster });
  const [vJob, setVJob] = useState<Job | null>(null);
  const [, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const vInput = useRef<HTMLInputElement>(null);

  // données rafraîchies par le serveur : on garde la file d'envoi affichée
  useEffect(() => { setPhotos(initial); }, [initial]);
  useEffect(() => { setVideo({ url: current.videoUrl, poster: current.videoPoster }); }, [current.videoUrl, current.videoPoster]);
  // autre appartement : on repart de zéro
  useEffect(() => { setJobs([]); setVJob(null); }, [current.id]);

  const patchJob = (key: string, p: Partial<Job>) => setJobs((js) => js.map((j) => (j.key === key ? { ...j, ...p } : j)));

  async function addFiles(list: FileList | File[]) {
    const files = [...list].filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    if (!files.length) return;
    const queue: Job[] = files.map((f, i) => ({ key: `${Date.now()}-${i}`, name: f.name, progress: 0, status: "attente", preview: URL.createObjectURL(f) }));
    setJobs((js) => [...js.filter((j) => j.status !== "ok"), ...queue]);
    // deux envois à la fois : rapide sans saturer une connexion mobile
    let next = 0;
    const worker = async () => {
      while (next < files.length) {
        const k = next++;
        const job = queue[k];
        patchJob(job.key, { status: "envoi" });
        try {
          const blob = await shrink(files[k]);
          const fd = new FormData();
          fd.set("op", "photo"); fd.set("apartmentId", String(current.id)); fd.set("room", batchRoom);
          fd.set("file", blob, files[k].name.replace(/\.(png|webp|jpe?g|heic|heif)$/i, "") + (blob === files[k] ? "" : ".jpg"));
          const r = await upload(fd, (p) => patchJob(job.key, { progress: p }));
          patchJob(job.key, { status: "ok", progress: 1 });
          setPhotos((ps) => [...ps, { id: r.photo.id, url: r.photo.url, thumb: r.photo.thumb_url ?? r.photo.url, room: r.photo.room, caption: null, showcase: false }]);
        } catch (e) {
          patchJob(job.key, { status: "erreur", error: (e as Error).message });
        }
      }
    };
    await Promise.all([worker(), worker()]);
    router.refresh();
  }

  async function addVideo(f: File) {
    if (!f.type.startsWith("video/") && !/\.(mp4|mov|webm)$/i.test(f.name)) return;
    const job: Job = { key: "v", name: f.name, progress: 0, status: "envoi" };
    setVJob(job);
    try {
      const fd = new FormData();
      fd.set("op", "video"); fd.set("apartmentId", String(current.id)); fd.set("file", f);
      const r = await upload(fd, (p) => setVJob((j) => j && { ...j, progress: p * 0.95 }));
      let poster: string | null = null;
      const pb = await posterFrom(f);
      if (pb) {
        const pf = new FormData();
        pf.set("op", "poster"); pf.set("apartmentId", String(current.id)); pf.set("file", pb, "apercu.jpg");
        poster = (await upload(pf, () => {}).catch(() => null))?.url ?? null;
      }
      setVideo({ url: r.url, poster });
      setVJob({ ...job, status: "ok", progress: 1 });
      router.refresh();
    } catch (e) {
      setVJob({ ...job, status: "erreur", error: (e as Error).message });
    }
  }

  const save = (id: number, patch: Parameters<typeof updatePhotoAction>[1]) => {
    setPhotos((ps) => ps.map((p) => (p.id === id ? { ...p, ...patch } as Photo : p)));
    start(async () => { await updatePhotoAction(id, patch); });
  };
  const remove = (id: number) => {
    if (!confirm("Supprimer cette photo ?")) return;
    setPhotos((ps) => ps.filter((p) => p.id !== id));
    start(async () => { await deletePhotoAction(id); router.refresh(); });
  };
  const reorder = (list: Photo[]) => {
    setPhotos(list);
    start(async () => { await reorderPhotosAction(current.id, list.map((p) => p.id)); router.refresh(); });
  };
  const move = (from: number, to: number) => {
    if (to < 0 || to >= photos.length || from === to) return;
    const list = [...photos];
    const [x] = list.splice(from, 1);
    list.splice(to, 0, x);
    reorder(list);
  };

  const sending = jobs.some((j) => j.status === "envoi" || j.status === "attente");
  const failed = jobs.filter((j) => j.status === "erreur");

  return (
    <div className="media">
      <aside className="media-apts" aria-label="Appartements">
        <label className="media-apts-select">
          <span>Appartement</span>
          <select value={current.id} onChange={(e) => router.push(`/admin/photos?apt=${e.target.value}`)}>
            {apartments.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.n} photo{a.n > 1 ? "s" : ""}</option>)}
          </select>
        </label>
        <nav>
          {apartments.map((a) => (
            <Link key={a.id} href={`/admin/photos?apt=${a.id}`} className={a.id === current.id ? "on" : ""} scroll={false}>
              {a.cover ? <img src={a.cover} alt="" /> : <span className="ph" aria-hidden><ImagePlus /></span>}
              <span className="tx"><b>{a.name}</b><small>{a.property}</small></span>
              <span className="cnt">{a.n}{a.hasVideo && <Video aria-label="vidéo" />}</span>
            </Link>
          ))}
        </nav>
        <p className="media-tip"><Star aria-hidden /> {vitrine} photo{vitrine > 1 ? "s" : ""} en vitrine sur la page d'accueil. Utilisez l'étoile sur vos plus belles photos.</p>
      </aside>

      <section className="media-main">
        <div
          className={`drop ${over ? "over" : ""}`}
          onDragOver={(e) => { if (drag === null) { e.preventDefault(); setOver(true); } }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { if (drag !== null) return; e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files); }}
        >
          <UploadCloud className="drop-ico" aria-hidden />
          <b>Glissez les photos de « {current.name} » ici</b>
          <span>ou</span>
          <div className="drop-row">
            <button type="button" className="btn btn-primary" onClick={() => input.current?.click()}><ImagePlus className="ico-sm" aria-hidden />Choisir des photos</button>
            <select value={batchRoom} onChange={(e) => setBatchRoom(e.target.value)} aria-label="Pièce de ces photos">
              <option value="">Pièce : à préciser ensuite</option>
              {rooms.map((r) => <option key={r.v} value={r.v}>Ce sont des photos de : {r.label}</option>)}
            </select>
          </div>
          <small>JPG, PNG ou WebP, même très lourdes : elles sont allégées automatiquement. 40 photos maximum.</small>
          <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />
        </div>

        {jobs.length > 0 && (
          <div className="jobs" aria-live="polite">
            <div className="jobs-head">
              <b>{sending ? "Envoi en cours…" : failed.length ? `${failed.length} photo(s) non envoyée(s)` : "Toutes les photos sont envoyées"}</b>
              {!sending && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setJobs([])}>Masquer</button>}
            </div>
            {jobs.map((j) => (
              <div key={j.key} className={`job ${j.status}`}>
                {j.preview && <img src={j.preview} alt="" />}
                <span className="job-name">{j.name}{j.error && <small>{j.error}</small>}</span>
                {j.status === "ok" ? <CheckCircle2 className="ok" aria-label="envoyée" /> : j.status === "erreur" ? <AlertCircle className="err" aria-label="erreur" /> : (
                  <span className="bar"><i style={{ width: `${Math.round(j.progress * 100)}%` }} /></span>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="media-head">
          <h2>{photos.length} photo{photos.length > 1 ? "s" : ""}</h2>
          <span className="tiny">Glissez une photo pour changer l'ordre. La première est la couverture.</span>
        </div>
        {photos.length === 0 ? (
          <p className="muted small">Aucune photo pour l'instant.</p>
        ) : (
          <div className="mgrid">
            {photos.map((p, i) => (
              <figure key={p.id} className={`mcard ${drag === i ? "dragging" : ""}`} draggable
                onDragStart={(e) => { setDrag(i); e.dataTransfer.effectAllowed = "move"; }}
                onDragEnd={() => setDrag(null)}
                onDragOver={(e) => { if (drag !== null) e.preventDefault(); }}
                onDrop={(e) => { e.preventDefault(); if (drag !== null) move(drag, i); setDrag(null); }}>
                <div className="mimg">
                  <img src={p.thumb} alt={p.caption ?? ""} loading="lazy" />
                  {i === 0 && <span className="mcover">Couverture</span>}
                  <GripVertical className="mgrip" aria-hidden />
                  <button type="button" className={`mstar ${p.showcase ? "on" : ""}`} aria-pressed={p.showcase} title={p.showcase ? "Retirer de la vitrine" : "Mettre en vitrine sur l'accueil"}
                    onClick={() => save(p.id, { showcase: !p.showcase })}><Star aria-hidden /></button>
                </div>
                <figcaption>
                  <select value={p.room ?? ""} onChange={(e) => save(p.id, { room: e.target.value || null })} aria-label="Pièce">
                    <option value="">Pièce…</option>
                    {rooms.map((r) => <option key={r.v} value={r.v}>{r.label}</option>)}
                  </select>
                  <input type="text" defaultValue={p.caption ?? ""} placeholder="Légende (facultatif)" maxLength={120}
                    onBlur={(e) => e.target.value !== (p.caption ?? "") && save(p.id, { caption: e.target.value })} aria-label="Légende" />
                  <div className="macts">
                    <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label="Avancer"><ArrowLeft /></button>
                    <button type="button" onClick={() => move(i, 0)} disabled={i === 0} className="txt">Couverture</button>
                    <button type="button" onClick={() => move(i, i + 1)} disabled={i === photos.length - 1} aria-label="Reculer"><ArrowRight /></button>
                    <button type="button" onClick={() => remove(p.id)} className="del" aria-label="Supprimer"><Trash2 /></button>
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
        )}

        <div className="media-head" style={{ marginTop: 34 }}>
          <h2>Vidéo de visite</h2>
          <span className="tiny">20 à 40 secondes, filmée à l'horizontale. Elle se lance sur la fiche de l'appartement.</span>
        </div>
        <div className="vbox">
          {video.url ? (
            <video src={video.url} poster={video.poster ?? undefined} controls playsInline preload="metadata" />
          ) : (
            <div className="vempty"><Film aria-hidden /><span>Pas encore de vidéo</span></div>
          )}
          <div className="vside">
            <button type="button" className="btn btn-primary" onClick={() => vInput.current?.click()} disabled={vJob?.status === "envoi"}>
              <Film className="ico-sm" aria-hidden />{video.url ? "Remplacer la vidéo" : "Ajouter une vidéo"}
            </button>
            {video.url && <button type="button" className="btn btn-ghost" onClick={() => { if (confirm("Supprimer la vidéo ?")) { setVideo({ url: null, poster: null }); start(async () => { await deleteVideoAction(current.id); router.refresh(); }); } }}><Trash2 className="ico-sm" aria-hidden />Supprimer</button>}
            <small>MP4, MOV ou WebM, 250 Mo maximum. L'image d'aperçu est prise automatiquement.</small>
            {vJob && (
              <div className={`job ${vJob.status}`}>
                <span className="job-name">{vJob.name}{vJob.error && <small>{vJob.error}</small>}</span>
                {vJob.status === "ok" ? <CheckCircle2 className="ok" /> : vJob.status === "erreur" ? <AlertCircle className="err" /> : <span className="bar"><i style={{ width: `${Math.round(vJob.progress * 100)}%` }} /></span>}
              </div>
            )}
            <input ref={vInput} type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) addVideo(f); e.target.value = ""; }} />
          </div>
        </div>
      </section>
    </div>
  );
}
