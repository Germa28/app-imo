// Galerie en 3D : toutes les vraies photos des appartements sur un dôme (React Bits DomeGallery).
// On le fait tourner à la souris ou au doigt ; un clic agrandit la photo.
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getHomePhotos, searchApartments } from "@/lib/data";
import { getI18n } from "@/lib/prefs";
import { variant } from "@/lib/img";
import HeroDome from "@/components/horizon/HeroDome";
import BlurText from "@/components/reactbits/BlurText";

export async function generateMetadata(): Promise<Metadata> {
  const { lang } = await getI18n();
  return { title: lang === "en" ? "Gallery" : "Galerie", alternates: { canonical: "/galerie" } };
}

export default async function Galerie() {
  const [{ lang }, photos, apts] = await Promise.all([getI18n(), getHomePhotos(80), searchApartments({})]);
  const en = lang === "en";
  const names = new Map(apts.map((a) => [a.id, a.name]));
  const images = photos.filter((p) => names.has(p.apartment_id)).map((p) => ({ src: variant(p.url, "m"), full: variant(p.url, "l"), alt: p.caption ?? names.get(p.apartment_id)! }));
  return (
    <section className="hz-gal hz-dark" aria-labelledby="gal-t">
      <header className="hz-gal-head">
        <p className="hz-kicker">{en ? "Visit in pictures" : "Visite en images"}</p>
        <h1 id="gal-t" className="hz-display"><BlurText as="span" text={en ? "The gallery" : "La galerie"} animateBy="letters" direction="bottom" delay={50} trigger="load" className="hz-bt" /></h1>
        <p className="hz-lead">{en ? "Every room of our apartments, as it is. Turn the dome or tap a photo to open it." : "Chaque pièce de nos appartements, telle qu'elle est. Faites tourner le dôme ou touchez une photo pour l'ouvrir."}</p>
      </header>
      <div className="hz-gal-dome">
        {images.length > 0 ? <HeroDome images={images} labels={{ close: en ? "Close" : "Fermer", prev: en ? "Previous photo" : "Photo précédente", next: en ? "Next photo" : "Photo suivante" }} /> : null}
      </div>
      <p className="hz-gal-cta"><Link className="hz-btn hz-btn-solid" href="/appartements">{en ? "See the apartments" : "Voir les appartements"}<ArrowRight aria-hidden /></Link></p>
    </section>
  );
}
