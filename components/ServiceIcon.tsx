import { Car, ShoppingBasket, Clock, Sunrise, Sparkles, Coffee, Baby, Shirt, UtensilsCrossed, Flower2, Plane, KeyRound, type LucideIcon } from "lucide-react";

const MAP: Record<string, LucideIcon> = {
  car: Car, basket: ShoppingBasket, clock: Clock, sunrise: Sunrise, sparkles: Sparkles, coffee: Coffee,
  baby: Baby, shirt: Shirt, utensils: UtensilsCrossed, flower: Flower2, plane: Plane, key: KeyRound,
};

export default function ServiceIcon({ name, className }: { name: string; className?: string }) {
  const I = MAP[name] ?? Sparkles;
  return <I className={className} aria-hidden />;
}
