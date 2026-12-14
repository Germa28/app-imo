"use client";
// Manifeste : le texte s'éclaire mot à mot pendant le défilement (idée « Text Reveal », Magic UI, MIT, réécrite avec Motion),
// et à côté, une arche (la forme d'une porte) se dessine trait par trait puis laisse apparaître une vraie photo d'appartement.
// Un petit sceau au texte circulaire tourne lentement. Rien ne bouge si le visiteur demande moins d'animations.
import { useRef } from "react";
import { motion, useScroll, useTransform, useReducedMotion, type MotionValue } from "motion/react";

function Word({ children, progress, range }: { children: string; progress: MotionValue<number>; range: [number, number] }) {
  const opacity = useTransform(progress, range, [0.16, 1]);
  const y = useTransform(progress, range, [6, 0]);
  return <motion.span style={{ opacity, y }} className="tr-word">{children} </motion.span>;
}

// arche : demi-cercle posé sur un rectangle (viewBox 200 × 300)
const ARCH = "M10 300 L10 100 A90 90 0 0 1 190 100 L190 300 Z";
const ARCH_IN = "M24 300 L24 104 A76 76 0 0 1 176 104 L176 300";

export default function TextReveal({ text, kicker, photo, seal }: { text: string; kicker?: string; photo?: string | null; seal?: string }) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.5"] });
  const draw = useTransform(scrollYProgress, [0, 0.55], [0, 1]);
  const drawIn = useTransform(scrollYProgress, [0.15, 0.7], [0, 1]);
  const imgO = useTransform(scrollYProgress, [0.35, 0.75], [0, 1]);
  const imgS = useTransform(scrollYProgress, [0.35, 1], [1.25, 1]);
  const words = text.split(" ");
  return (
    <section className={`tr hz-dark${photo ? " has-arch" : ""}`} ref={ref} aria-label={kicker}>
      <div className="tr-in">
        <div className="tr-copy">
          {kicker && <p className="hz-kicker">{kicker}</p>}
          <p className="tr-text">
            {reduce ? text : words.map((w, i) => (
              <Word key={i} progress={scrollYProgress} range={[i / words.length * 0.8, Math.min(1, (i + 2) / words.length * 0.8)]}>{w}</Word>
            ))}
          </p>
        </div>
        {photo && (
          <div className="tr-arch" aria-hidden>
            <svg viewBox="0 0 200 300" className="tr-arch-svg">
              <defs><clipPath id="tr-arch-clip"><path d={ARCH} /></clipPath></defs>
              <g clipPath="url(#tr-arch-clip)">
                <motion.image href={photo} x="0" y="0" width="200" height="300" preserveAspectRatio="xMidYMid slice"
                  style={reduce ? undefined : { opacity: imgO, scale: imgS, transformOrigin: "100px 200px" }} />
                <rect x="0" y="0" width="200" height="300" fill="url(#tr-arch-fade)" />
              </g>
              <defs><linearGradient id="tr-arch-fade" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stopColor="#172B26" stopOpacity="0" /><stop offset="1" stopColor="#172B26" stopOpacity=".55" /></linearGradient></defs>
              <motion.path d={ARCH} fill="none" stroke="#B99A70" strokeWidth="1.2" style={reduce ? undefined : { pathLength: draw }} />
              <motion.path d={ARCH_IN} fill="none" stroke="rgba(244,240,232,.45)" strokeWidth=".6" style={reduce ? undefined : { pathLength: drawIn }} />
            </svg>
            {seal && (
              <svg viewBox="0 0 120 120" className="tr-seal">
                <defs><path id="tr-seal-c" d="M60 60 m-44 0 a44 44 0 1 1 88 0 a44 44 0 1 1 -88 0" /></defs>
                <circle cx="60" cy="60" r="58" fill="#172B26" stroke="rgba(185,154,112,.5)" strokeWidth=".8" />
                <text><textPath href="#tr-seal-c" textLength={272} lengthAdjust="spacingAndGlyphs">{seal}</textPath></text>
                <path d="M60 46 L67 60 L60 74 L53 60 Z" fill="#B99A70" />
              </svg>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
