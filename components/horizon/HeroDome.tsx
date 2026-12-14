"use client";
// Galerie : sur ordinateur, le dôme de photos de React Bits (DomeGallery) ; sur téléphone et tablette,
// une grille légère + une visionneuse plein écran (le dôme 3D avec des dizaines de photos est trop lourd
// pour un téléphone et pouvait le faire planter).
import { useEffect, useState } from "react";
import DomeGallery from "@/components/reactbits/DomeGallery";
import MobileGallery from "./MobileGallery";

type Img = { src: string; full?: string; alt: string };

export default function HeroDome({ images, labels }: { images: Img[]; labels?: { close: string; prev: string; next: string } }) {
  const [mode, setMode] = useState<"wait" | "dome" | "grid">("wait");
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 900px), (pointer: coarse)");
    const set = () => setMode(mq.matches ? "grid" : "dome");
    set(); mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);
  if (mode === "wait") return <div className="hz-gal-wait" aria-hidden />;
  if (mode === "grid") return <MobileGallery images={images} labels={labels ?? { close: "Fermer", prev: "Photo précédente", next: "Photo suivante" }} />;
  return (
    <DomeGallery images={images.map(({ src, alt }) => ({ src, alt }))} fit={0.62} minRadius={520} maxVerticalRotationDeg={6} segments={30}
      dragDampening={1.6} overlayBlurColor="#172B26" grayscale={false} imageBorderRadius="18px" openedImageBorderRadius="22px"
      openedImageWidth="min(420px, 80vw)" openedImageHeight="min(560px, 70vh)" autoRotate={4} />
  );
}
