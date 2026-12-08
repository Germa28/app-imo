"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, X } from "lucide-react";
import Calendar from "./Calendar";
import { addDays, diffDays } from "@/lib/dates";
import { useI18n } from "./Prefs";

/**
 * Choix d'une période (arrivée → départ) avec un calendrier en français.
 * Envoie les champs `arrivee` et `depart` au formulaire qui l'entoure.
 */
export default function DateRangeField({
  today, maxDate, initialStart, initialEnd,
}: {
  today: string; maxDate: string; initialStart?: string; initialEnd?: string;
}) {
  const { t, date } = useI18n();
  const labels = { start: t.arrival, end: t.departure, pick: t.choose, nights: t.nights, night: t.night, clear: t.clear, done: t.validate };
  const short = (d: string) => date(d, { day: true, year: false });
  const formatDate = (d: string) => date(d);
  const [start, setStart] = useState<string | null>(initialStart ?? null);
  const [end, setEnd] = useState<string | null>(initialEnd && initialStart && initialEnd > initialStart ? initialEnd : null);
  const [open, setOpen] = useState(false);
  const [wide, setWide] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 760px)");
    const f = () => setWide(mq.matches); f(); mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      const n = e.target as Node;
      if (box.current?.contains(n) || pop.current?.contains(n)) return;
      setOpen(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  function pick(d: string) {
    if (!start || end || d <= start) { setStart(d); setEnd(null); return; }
    setEnd(d); setOpen(false);
  }
  const n = start && end ? diffDays(start, end) : 0;
  const sheet = (
        <div className="drp" ref={pop} role="dialog" aria-label={`${labels.start} – ${labels.end}`}>
          <div className="drp-head">
            <CalendarDays className="ico-sm" aria-hidden />
            <b>{start ? formatDate(start) : labels.start}{end ? ` → ${formatDate(end)}` : ""}</b>
            {n > 0 && <span className="drp-n">{n} {n > 1 ? labels.nights : labels.night}</span>}
            <button type="button" className="drp-x" onClick={() => setOpen(false)} aria-label={t.close}><X className="ico-sm" /></button>
          </div>
          <Calendar blocked={[]} today={today} maxDate={maxDate} months={wide ? 2 : 1} legend={false}
            selStart={start} selEnd={end} onPick={pick} />
          <div className="drp-foot">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setStart(null); setEnd(null); }}>{labels.clear}</button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => { if (start && !end) setEnd(addDays(start, 1)); setOpen(false); }}>{labels.done}</button>
          </div>
        </div>
  );

  return (
    <div className="sf-dates" ref={box}>
      <input type="hidden" name="arrivee" value={start ?? ""} />
      <input type="hidden" name="depart" value={end ?? ""} />
      <button type="button" className={`sf sf-btn ${open && (!start || end) ? "on" : ""}`} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}>
        <span className="sf-lab">{labels.start}</span>
        <span className={start ? "" : "ph"}>{start ? short(start) : labels.pick}</span>
      </button>
      <button type="button" className={`sf sf-btn ${open && start && !end ? "on" : ""}`} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}>
        <span className="sf-lab">{labels.end}</span>
        <span className={end ? "" : "ph"}>{end ? short(end) : labels.pick}</span>
      </button>
      {open && (wide ? sheet : createPortal(<><div className="drp-backdrop" onClick={() => setOpen(false)} />{sheet}</>, document.body))}
    </div>
  );
}
