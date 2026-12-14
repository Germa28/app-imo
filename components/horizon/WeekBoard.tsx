// Les sept prochains jours, logement par logement : un tableau éditorial (jours en colonnes).
// Libre, réservé et indisponible se distinguent par la forme (vide, plein, hachuré) ET par le texte,
// pas seulement par la couleur. Données réelles : lib/residences.ts → getWeekBoard().
import Link from "next/link";
import { addDays, parseISO } from "@/lib/dates";
import type { DayState } from "@/lib/residences";
import { fmtDate, type Lang } from "@/lib/i18n";
import { hz } from "@/lib/i18n-hz";

const DOW: Record<Lang, string[]> = { fr: ["dim", "lun", "mar", "mer", "jeu", "ven", "sam"], en: ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] };

export default function WeekBoard({ rows, today, lang }: {
  rows: { id: number; slug: string; name: string; where: string; days: DayState[] }[]; today: string; lang: Lang;
}) {
  const h = hz(lang);
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const word = { free: h.stFree, booked: h.stBooked, blocked: h.stBlocked };
  return (
    <div className="wb" role="region" aria-label={h.weekTitle} tabIndex={0}>
      <table className="wb-t">
        <caption className="sr">{h.weekTitle}</caption>
        <thead>
          <tr>
            <th scope="col" className="wb-apt"><span className="sr">{h.colTitle}</span></th>
            {days.map((d, i) => {
              const x = parseISO(d);
              return <th key={d} scope="col" className={i === 0 ? "now" : ""}><small>{i === 0 ? (lang === "en" ? "today" : "auj.") : DOW[lang][x.getUTCDay()]}</small><b>{x.getUTCDate()}</b></th>;
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <th scope="row" className="wb-apt"><Link href={`/appartements/${r.slug}`}><b>{r.name}</b><small>{r.where}</small></Link></th>
              {r.days.map((s, i) => (
                <td key={i} className={`wb-c ${s}`} title={`${fmtDate(days[i], lang, { day: true, year: false })} — ${word[s]}`}>
                  <span className="wb-cell" aria-hidden /><span className="sr">{fmtDate(days[i], lang, { day: true, year: false })} : {word[s]}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="wb-legend">
        <li><span className="wb-cell free" aria-hidden />{h.stFree}</li>
        <li><span className="wb-cell booked" aria-hidden />{h.stBooked}</li>
        <li><span className="wb-cell blocked" aria-hidden />{h.stBlocked}</li>
      </ul>
    </div>
  );
}
