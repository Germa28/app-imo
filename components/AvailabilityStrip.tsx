// Barre des 14 prochains jours : on voit d'un coup d'œil quand l'appartement est libre, sans ouvrir la fiche.
import { addDays, parseISO } from "@/lib/dates";
import { DICT, fmtDate, type Lang } from "@/lib/i18n";

const DOW: Record<Lang, string[]> = { fr: ["D", "L", "M", "M", "J", "V", "S"], en: ["S", "M", "T", "W", "T", "F", "S"] };

export function availabilityLabel(busy: boolean[], today: string, lang: Lang = "fr", monthlyOnly = false): { text: string; free: boolean } {
  const t = DICT[lang];
  if (!busy[0]) return { text: monthlyOnly ? t.availableNow : t.freeTonight, free: true };
  const i = busy.findIndex((b) => !b);
  return i < 0 ? { text: t.fullFor14, free: false } : { text: t.freeFrom(fmtDate(addDays(today, i), lang, { year: false })), free: false };
}

export default function AvailabilityStrip({ busy, today, compact = false, lang = "fr" }: { busy: boolean[]; today: string; compact?: boolean; lang?: Lang }) {
  const t = DICT[lang];
  const free = busy.filter((b) => !b).length;
  return (
    <div className={`avail ${compact ? "compact" : ""}`} aria-label={t.freeNightsOf14(free)}>
      <div className="avail-bars">
        {busy.map((b, i) => {
          const d = addDays(today, i);
          const x = parseISO(d);
          return (
            <span key={d} className={`avail-day ${b ? "busy" : "free"} ${[0, 6].includes(x.getUTCDay()) ? "we" : ""}`} title={`${fmtDate(d, lang, { day: true })} : ${b ? t.legendBusy : t.legendFree}`}>
              {!compact && <small>{DOW[lang][x.getUTCDay()]}</small>}
            </span>
          );
        })}
      </div>
      {!compact && <div className="avail-legend"><span>{t.today}</span><span>{t.freeNightsOf14(free)}</span></div>}
    </div>
  );
}
