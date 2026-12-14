"use client";
// Lien avec passage animé : la photo de la carte s'agrandit et devient la grande photo de la fiche
// (API View Transitions du navigateur, gratuite et native). Navigateurs sans cette API : navigation normale.
import Link from "next/link";
import { useRouter } from "next/navigation";

type Props = React.ComponentProps<typeof Link> & { href: string; photoSelector?: string };

export default function TransitionLink({ href, photoSelector = ".pc-media", onClick, children, ...rest }: Props) {
  const router = useRouter();
  return (
    <Link href={href} {...rest} onClick={(e) => {
      onClick?.(e);
      const doc = document as Document & { startViewTransition?: (cb: () => Promise<void>) => { finished: Promise<void>; ready: Promise<void> } };
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !doc.startViewTransition
        || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      e.preventDefault();
      const photo = (e.currentTarget as HTMLElement).querySelector<HTMLElement>(photoSelector);
      // une seule photo porte le nom partagé : on l'enlève de la grande photo de la page actuelle (fiche → autre fiche)
      const current = [...document.querySelectorAll<HTMLElement>(".mgal-cover")];
      current.forEach((el) => { el.style.viewTransitionName = "none"; });
      if (photo) photo.style.viewTransitionName = "apt-photo";
      const target = new URL(href, location.href).pathname;
      const t = doc.startViewTransition(() => new Promise<void>((resolve) => {
        router.push(href);
        const t0 = performance.now();
        // (le rendu est figé pendant la transition : on interroge avec setTimeout, pas requestAnimationFrame)
        // la transition se termine quand la nouvelle page (et sa grande photo) est affichée
        const wait = () => (location.pathname === target && document.querySelector(".mgal-cover")) || performance.now() - t0 > 3000
          ? resolve() : setTimeout(wait, 40);
        wait();
      }));
      t.ready.catch(() => {});
      t.finished.catch(() => {}).finally(() => {
        if (photo) photo.style.viewTransitionName = "";
        current.forEach((el) => { el.style.viewTransitionName = ""; });
      });
    }}>
      {children}
    </Link>
  );
}
