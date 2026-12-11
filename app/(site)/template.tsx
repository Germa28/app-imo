// Chaque changement de page arrive en douceur (fondu léger).
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
