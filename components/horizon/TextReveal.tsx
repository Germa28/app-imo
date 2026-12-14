"use client";
// Texte qui s'éclaire mot à mot pendant le défilement.
// Idée reprise de « Text Reveal » (Magic UI, MIT), réécrite avec Motion et du CSS simple (le projet n'utilise pas Tailwind).
import { useRef } from "react";
import { motion, useScroll, useTransform, useReducedMotion, type MotionValue } from "motion/react";

function Word({ children, progress, range }: { children: string; progress: MotionValue<number>; range: [number, number] }) {
  const opacity = useTransform(progress, range, [0.14, 1]);
  return (
    <motion.span style={{ opacity }} className="tr-word">{children} </motion.span>
  );
}

export default function TextReveal({ text, kicker }: { text: string; kicker?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.8", "end 0.45"] });
  const words = text.split(" ");
  return (
    <section className="tr hz-dark" ref={ref} aria-label={kicker}>
      <div className="tr-in">
        {kicker && <p className="hz-kicker">{kicker}</p>}
        <p className="tr-text">
          {reduce ? text : words.map((w, i) => (
            <Word key={i} progress={scrollYProgress} range={[i / words.length, Math.min(1, (i + 1.5) / words.length)]}>{w}</Word>
          ))}
        </p>
      </div>
    </section>
  );
}
