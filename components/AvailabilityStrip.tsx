// Barre des 14 prochains jours : on voit d'un coup d'œil quand l'appartement est libre, sans ouvrir la fiche.
import { addDays, parseISO } from "@/lib/dates";
import { DICT, fmtDate, type Lang } from "@/lib/i18n";


export function availabilityLabel(busy: boolean[], today: string, lang: Lang = "fr", monthlyOnly = false): { text: string; free: boolean } {
  const t = DICT[lang];
  if (!busy[0]) return { text: monthlyOnly ? t.availableNow : t.freeTonight, free: true };
  const i = busy.findIndex((b) => !b);
  return i < 0 ? { text: t.fullFor14, free: false } : { text: t.freeFrom(fmtDate(addDays(today, i), lang, { year: false })), free: false };
}

const DOW3: Record<Lang, string[]> = { fr: ["dim", "lun", "mar", "mer", "jeu", "ven", "sam"], en: ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] };

/** Les 7 prochains jours en petites dates : libre = date nette avec un point vert, réservé = date barrée. */
export default function AvailabilityStrip({ busy, today, lang = "fr", days = 7 }: { busy: boolean[]; today: string; compact?: boolean; lang?: Lang; days?: number }) {
  const t = DICT[lang];
  const week = busy.slice(0, days);
  const free = week.filter((b) => !b).length;
  return (
    <div className="wk" aria-label={t.freeWeek(free)}>
      <div className="wk-days">
        {week.map((b, i) => {
          const d = addDays(today, i);
          const x = parseISO(d);
          return (
            <span key={d} className={`wk-d ${b ? "busy" : "free"}${i === 0 ? " now" : ""}`} title={`${fmtDate(d, lang, { day: true })} : ${b ? t.legendBusy : t.legendFree}`}>
              <small>{i === 0 ? (lang === "en" ? "tod." : "auj.") : DOW3[lang][x.getUTCDay()]}</small>
              <b>{x.getUTCDate()}</b>
            </span>
          );
        })}
      </div>
      <div className={`wk-sum ${free === 0 ? "none" : free === days ? "all" : ""}`}>{t.freeWeek(free)}</div>
    </div>
  );
}
