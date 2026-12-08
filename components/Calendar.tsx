"use client";
import { useMemo, useState } from "react";
import { addDays, parseISO, toISO } from "@/lib/dates";
import { monthTitle, DOW_SHORT } from "@/lib/i18n";
import { useI18n } from "./Prefs";

type Range = { start: string; end: string };

/**
 * Calendrier de disponibilité.
 * - Une nuit est occupée si une réservation couvre [start, end[.
 * - Le jour de départ d'un client peut être le jour d'arrivée d'un autre.
 */
export default function Calendar({
  blocked, today, maxDate, selStart, selEnd, onPick, months = 2, legend = true,
}: {
  blocked: Range[]; today: string; maxDate: string;
  selStart?: string | null; selEnd?: string | null;
  onPick?: (d: string) => void; months?: 1 | 2; legend?: boolean;
}) {
  const { lang, t: tr } = useI18n();
  const t = parseISO(today);
  const [offset, setOffset] = useState(0);
  const busy = useMemo(() => {
    const set = new Set<string>();
    for (const r of blocked) for (let d = r.start; d < r.end; d = addDays(d, 1)) set.add(d);
    return set;
  }, [blocked]);

  const maxOffset = (() => {
    const m = parseISO(maxDate);
    return (m.getUTCFullYear() - t.getUTCFullYear()) * 12 + m.getUTCMonth() - t.getUTCMonth() - (months - 1);
  })();

  const grids = Array.from({ length: months }, (_, k) => {
    const y = t.getUTCFullYear(), m = t.getUTCMonth() + offset + k;
    const first = new Date(Date.UTC(y, m, 1));
    const lead = (first.getUTCDay() + 6) % 7; // lundi en premier
    const daysIn = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    const cells: (string | null)[] = Array(lead).fill(null);
    for (let d = 1; d <= daysIn; d++) cells.push(toISO(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), d))));
    return { title: monthTitle(first.getUTCFullYear(), first.getUTCMonth(), lang), cells };
  });

  return (
    <div className="cal">
      <div className="cal-head">
        <button type="button" onClick={() => setOffset((o) => Math.max(0, o - 1))} disabled={offset === 0} aria-label={tr.calPrev}>‹</button>
        <b>{months === 1 ? grids[0].title : `${grids[0].title} – ${grids[months - 1].title}`}</b>
        <button type="button" onClick={() => setOffset((o) => Math.min(maxOffset, o + 1))} disabled={offset >= maxOffset} aria-label={tr.calNext}>›</button>
      </div>
      <div className={`cal-months ${months === 2 ? "two" : ""}`}>
        {grids.map((g) => (
          <div key={g.title}>
            {months === 2 && <div className="cal-month-title">{g.title}</div>}
            <div className="cal-grid">
              {DOW_SHORT[lang].map((d, i) => <div key={i} className="cal-dow">{d}</div>)}
              {g.cells.map((d, i) => {
                if (!d) return <div key={i} />;
                const past = d < today || d > maxDate;
                const isBusy = busy.has(d);
                const edge = d === selStart || d === selEnd;
                const inRange = selStart && selEnd && d > selStart && d < selEnd;
                const cls = ["cal-day", isBusy && "busy", !isBusy && !past && "free", past && "past", d === today && "today", inRange && "in-range", edge && "edge"].filter(Boolean).join(" ");
                // un jour occupé reste cliquable comme date de départ
                const canBeCheckout = !!(selStart && !selEnd && d > selStart);
                return (
                  <button key={d} type="button" className={cls}
                    disabled={past || (isBusy && !canBeCheckout) || !onPick}
                    onClick={() => onPick?.(d)} title={isBusy ? tr.alreadyBooked : undefined}>
                    {parseISO(d).getUTCDate()}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {legend && <div className="cal-legend">
        <span><i style={{ background: "#fff", border: "1px solid var(--line)", boxShadow: "inset 0 -3px 0 var(--free)" }} />{tr.calFree}</span>
        <span><i style={{ background: "var(--busy-soft)", border: "1px solid var(--busy)" }} />{tr.calBooked}</span>
        <span><i style={{ background: "var(--brand)" }} />{tr.calSelection}</span>
      </div>}
    </div>
  );
}
