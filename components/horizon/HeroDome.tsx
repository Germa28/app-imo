"use client";
// Couverture : le dôme de photos de React Bits (DomeGallery), aux couleurs Horizon.
// On le fait tourner à la souris ou au doigt ; un clic agrandit la photo. Il tourne seul, lentement, sinon.
import DomeGallery from "@/components/reactbits/DomeGallery";

export default function HeroDome({ images }: { images: { src: string; alt: string }[] }) {
  return (
    <DomeGallery images={images} fit={0.62} minRadius={520} maxVerticalRotationDeg={6} segments={30}
      dragDampening={1.6} overlayBlurColor="#172B26" grayscale={false} imageBorderRadius="2px" openedImageBorderRadius="2px"
      openedImageWidth="min(420px, 80vw)" openedImageHeight="min(560px, 70vh)" autoRotate={4} />
  );
}
