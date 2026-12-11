import { UtensilsCrossed, ShoppingCart, Pill, Waves, Landmark, Coffee, Cross, Dumbbell, Ticket, Bus, MapPin, type LucideIcon } from "lucide-react";
import { PLACE_CATS } from "@/lib/places";

const MAP: Record<string, LucideIcon> = { utensils: UtensilsCrossed, cart: ShoppingCart, pill: Pill, waves: Waves, bank: Landmark, coffee: Coffee, cross: Cross, dumbbell: Dumbbell, ticket: Ticket, bus: Bus, pin: MapPin };

export default function PlaceIcon({ category }: { category: string }) {
  const I = MAP[PLACE_CATS[category]?.icon ?? "pin"] ?? MapPin;
  return <I aria-hidden />;
}
