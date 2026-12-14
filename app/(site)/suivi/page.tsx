import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/lib/data";
import TrackForm from "@/components/TrackForm";

import { getI18n } from "@/lib/prefs";
import { hz } from "@/lib/i18n-hz";

export const metadata: Metadata = { title: "Suivre ma réservation" };

export default async function Suivi() {
  const [s, { t, lang }] = await Promise.all([getSettings(), getI18n()]);
  const h = hz(lang);
  return (
    <div className="hz-track">
      <div className="hz-track-copy">
        <p className="hz-kicker">{h.trackKicker}</p>
        <h1 className="hz-display">{t.trackTitle}</h1>
        <p className="hz-lead">{t.trackLead1} <b>RES-</b>{t.trackLead2}</p>
        <p className="small muted">{h.trackAside}</p>
      </div>
      <div className="hz-track-form">
      <div className="card pad"><TrackForm /></div>
      <p className="small muted" style={{ marginTop: 18 }}>
        {t.lostRef} {s.whatsapp ? <a href={`https://wa.me/${s.whatsapp}`} target="_blank" rel="noopener">{t.writeUsWa}</a> : t.contactUsLower}.
        {" "}{t.orCreate1} <Link href="/compte/inscription">{t.orCreate2}</Link> {t.orCreate3}
      </p>
      </div>
    </div>
  );
}
