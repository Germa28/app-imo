// Icônes (lucide-react) et correspondance automatique équipement → icône.
import {
  Wifi, Snowflake, Car, ShieldCheck, Zap, Tv, WashingMachine, ChefHat, Droplets, Building2, Trees, Waves,
  Laptop, Bath, Sun, Sparkles, Check, ArrowUpDown, Dumbbell, Fan, Lock, Clock, CigaretteOff, PartyPopper, PawPrint,
  type LucideIcon,
} from "lucide-react";

const MAP: [RegExp, LucideIcon][] = [
  [/wi-?fi|internet|fibre/i, Wifi],
  [/clim/i, Snowflake],
  [/parking|garage|voiture/i, Car],
  [/gardien|sécur|securi|vigile/i, ShieldCheck],
  [/groupe|électrogène|electrogene|courant/i, Zap],
  [/tv|télé|canal/i, Tv],
  [/lav(e|er)|lessive/i, WashingMachine],
  [/cuisine|frigo|four/i, ChefHat],
  [/eau chaude|forage|eau/i, Droplets],
  [/ascenseur/i, ArrowUpDown],
  [/jardin|terrasse|balcon/i, Trees],
  [/piscine|plage|mer/i, Waves],
  [/bureau|travail/i, Laptop],
  [/salle.* bain|douche/i, Bath],
  [/vue|soleil|lumineux/i, Sun],
  [/ménage|linge/i, Sparkles],
  [/sport|fitness/i, Dumbbell],
  [/ventil/i, Fan],
  [/coffre/i, Lock],
  [/arrivée|départ|heure/i, Clock],
  [/fum/i, CigaretteOff],
  [/fête|bruit/i, PartyPopper],
  [/animau/i, PawPrint],
  [/immeuble|résidence/i, Building2],
];

export function iconFor(label: string): LucideIcon {
  return MAP.find(([re]) => re.test(label))?.[1] ?? Check;
}

export function AmenityIcon({ label }: { label: string }) {
  const I = iconFor(label);
  return <I className="ico" aria-hidden />;
}
