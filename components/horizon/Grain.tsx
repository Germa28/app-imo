"use client";
// Grain de film très léger sur tout le site (React Bits « Noise »), pour un rendu de papier photo.
// Arrêté si le visiteur demande moins d'animations (le composant le gère), image fixe sur téléphone.
import { useEffect, useState } from "react";
import Noise from "@/components/reactbits/Noise";

export default function Grain() {
  const [fps, setFps] = useState(0);
  useEffect(() => { setFps(window.matchMedia("(pointer: fine)").matches ? 10 : 0); }, []);
  return <Noise fixed opacity={0.035} fps={fps} blendMode="overlay" contrast={0.5} zIndex={70} className="hz-grain" />;
}
