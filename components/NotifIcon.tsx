import { CalendarPlus, Wallet, CheckCircle2, AlarmClock, Receipt, XCircle, Heart, UserRound, ShieldAlert, Bell, Wrench, Sun, Sparkles, CalendarX2, Star, type LucideIcon } from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  reservation: CalendarPlus, paiement: Wallet, confirmation: CheckCircle2, rappel: AlarmClock, loyer: Receipt,
  annulation: XCircle, sejour: Heart, compte: UserRound, securite: ShieldAlert, equipe: Bell, maintenance: Wrench, resume: Sun, menage: Sparkles, alerte: CalendarX2, avis: Star,
};

export default function NotifIcon({ kind, urgent }: { kind: string; urgent?: boolean }) {
  const I = ICONS[kind] ?? Bell;
  return <span className={`notif-ico k-${kind}${urgent ? " urgent" : ""}`}><I width={17} height={17} strokeWidth={1.9} aria-hidden /></span>;
}

export function timeAgo(iso: string | Date, lang: "fr" | "en" = "fr"): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (lang === "en") {
    if (s < 60) return "just now";
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
    if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
    return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  }
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  if (s < 7 * 86400) return `il y a ${Math.floor(s / 86400)} j`;
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}
