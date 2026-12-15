// Stellt sicher, dass „GoBD-Readiness“ in keinem sichtbaren Text mehr steht
// (alter Branchen-Leitfaden heißt jetzt „GoBD-Leitfaden“).
// Geprüft werden content/readiness/*.md (ohne README.md), die PDF-Metadaten in
// lib/readiness.ts sowie app/, components/, lib/ und content/ ohne content/legal/**.
// Bezeichner, Dateinamen und Routen (readiness-…, lib/readiness.ts) bleiben erlaubt.
// Liest nur Dateien im Repo: kein Netz, kein Blob.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const hits = [];

function collect(dir, out) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collect(full, out);
    else if (/\.(tsx|ts|md)$/.test(entry.name)) out.push(full);
  }
}

const files = [];
for (const dir of ["app", "components", "lib", "content"]) collect(path.join(root, dir), files);

for (const file of files) {
  const rel = path.relative(root, file);
  if (rel.startsWith(path.join("content", "legal") + path.sep)) continue;
  if (rel === path.join("content", "readiness", "README.md")) continue;
  readFileSync(file, "utf8").split("\n").forEach((line, i) => {
    if (/GoBD-Readiness/i.test(line)) hits.push(rel + ":" + (i + 1) + ": " + line.trim().slice(0, 120));
  });
}

// Der alte Leitfaden selbst darf auch kein alleinstehendes „Readiness“ mehr zeigen.
for (const name of readdirSync(path.join(root, "content", "readiness"))) {
  if (!name.endsWith(".md") || name === "README.md") continue;
  const rel = path.join("content", "readiness", name);
  readFileSync(path.join(root, rel), "utf8").split("\n").forEach((line, i) => {
    if (/^id:\s/.test(line)) return; // Frontmatter-Schlüssel, nicht sichtbar
    const rest = line.replace(/\/readiness[\w\/-]*/g, "").replace(/[\w-]*readiness[\w-]*\.(ts|md)/gi, "");
    if (/readiness/i.test(rest)) hits.push(rel + ":" + (i + 1) + ": " + line.trim().slice(0, 120));
  });
}

const pdf = readFileSync(path.join(root, "lib", "readiness.ts"), "utf8");
for (const m of pdf.matchAll(/^\s*(Title|Subject|Author|Keywords|Creator):.*$/gm)) {
  if (/readiness/i.test(m[0])) hits.push("lib/readiness.ts PDF-Metadaten: " + m[0].trim());
}


// CoS-Nachtrag zu #471: zwei Sätze in content/readiness/allgemein.md.
{
  const text = readFileSync(path.join(root, "content", "readiness", "allgemein.md"), "utf8");
  const wanted = [
    "Für den Leitfaden genügt zunächst eine ehrliche Inventarliste mit offenen Punkten. Einen ausformulierten Text aller vier Teile brauchen Sie dafür noch nicht.",
    "Hinweis: Der branchenneutrale Leitfaden ist ein guter Einstieg. Die Tiefe kommt später in Ihrer Verfahrensdokumentation, nicht allein durch längere Checklisten.",
  ];
  for (const s of wanted) if (!text.includes(s)) hits.push("content/readiness/allgemein.md: fehlt: " + s);
  if (text.includes("reicht oft")) hits.push("content/readiness/allgemein.md: alter Satz mit „reicht oft“ noch vorhanden");
}

if (hits.length) {
  console.error("Readiness noch sichtbar:\n" + hits.join("\n"));
  process.exit(1);
}
console.log("check-leitfaden-statt-readiness ok");
