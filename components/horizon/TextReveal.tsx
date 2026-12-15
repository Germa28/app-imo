"use client";
// Manifeste : le texte s'éclaire mot à mot pendant le défilement (idée « Text Reveal », Magic UI, MIT, réécrite avec Motion).
// Sobre : un seul bloc de texte centré, un fin trait bronze qui se dessine au-dessus.
import { useRef } from "react";
import { motion, useScroll, useTransform, type MotionValue } from "motion/react";

function Word({ children, progress, range }: { children: string; progress: MotionValue<number>; range: [number, number] }) {
  const opacity = useTransform(progress, range, [0.16, 1]);
  return <motion.span style={{ opacity }} className="tr-word">{children} </motion.span>;
}

export default function TextReveal({ text, kicker }: { text: string; kicker?: string }) {
  const ref = useRef<HTMLElement>(null);
  // l'éclairage des mots ne déplace rien : il reste actif même en mode « moins d'animations »
  const reduce = false;
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.55"] });
  const line = useTransform(scrollYProgress, [0, 0.6], [0, 1]);
  const words = text.split(" ");
  return (
    <section className="tr hz-dark" ref={ref} aria-label={kicker}>
      <div className="tr-in">
        <motion.span className="tr-line" aria-hidden style={reduce ? undefined : { scaleX: line }} />
        {kicker && <p className="hz-kicker">{kicker}</p>}
        <p className="tr-text">
          {reduce ? text : words.map((w, i) => (
            <Word key={i} progress={scrollYProgress} range={[i / words.length * 0.85, Math.min(1, (i + 2) / words.length * 0.85)]}>{w}</Word>
          ))}
        </p>
      </div>
    </section>
  );
}
