// Prépare les polices du site : copie seulement les fichiers latins (français, anglais) dans public/fonts
// et écrit lib/font-faces.json. Le site n'envoie ensuite que la police choisie dans la charte.
import fs from "node:fs";
import path from "node:path";

const SOURCES = [
  "@fontsource-variable/plus-jakarta-sans/index.css",
  "@fontsource-variable/bricolage-grotesque/index.css",
  "@fontsource-variable/inter/index.css",
  "@fontsource/poppins/400.css", "@fontsource/poppins/500.css", "@fontsource/poppins/600.css", "@fontsource/poppins/700.css",
  "@fontsource-variable/sora/index.css",
  "@fontsource-variable/outfit/index.css",
  "@fontsource-variable/urbanist/index.css",
  "@fontsource-variable/dm-sans/index.css",
  "@fontsource-variable/fraunces/index.css",
  "@fontsource-variable/playfair-display/index.css",
  "@fontsource-variable/manrope/index.css",
  "@fontsource-variable/bodoni-moda/index.css",
  "@fontsource-variable/syne/index.css",
  "@fontsource-variable/cormorant-garamond/index.css",
  "@fontsource-variable/jost/index.css",
  "@fontsource-variable/bodoni-moda/wght-italic.css",
];

const out = path.join("public", "fonts");
fs.mkdirSync(out, { recursive: true });
const faces = {};
for (const src of SOURCES) {
  const file = path.join("node_modules", src);
  const css = fs.readFileSync(file, "utf8");
  for (const block of css.match(/@font-face\s*{[^}]*}/g) ?? []) {
    const m = block.match(/url\(\.\/files\/([^)]+?\.woff2)\)/);
    // italique gardée seulement pour Bodoni Moda (titres de la charte Horizon)
    if (!m || !/-latin-(ext-)?/.test(m[1]) || (/italic/.test(m[1]) && !/bodoni/.test(m[1]))) continue;
    const fam = block.match(/font-family:\s*'([^']+)'/)[1];
    fs.copyFileSync(path.join(path.dirname(file), "files", m[1]), path.join(out, m[1]));
    const clean = block
      .replace(/src:[^;]+;/, `src: url(/fonts/${m[1]}) format('woff2');`)
      .replace(/\s+/g, " ");
    (faces[fam] ??= []).push(clean);
  }
}
const res = Object.fromEntries(Object.entries(faces).map(([k, v]) => [k, v.join("")]));
fs.writeFileSync(path.join("lib", "font-faces.json"), JSON.stringify(res));
console.log(`Polices prêtes : ${Object.keys(res).length} familles, ${fs.readdirSync(out).length} fichiers.`);
