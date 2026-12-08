// Applique le schéma de base puis les migrations non encore passées.
// Usage : node db/migrate.mjs   (sans risque : peut être relancé à chaque mise à jour)
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

export function loadEnv() {
  const env = fs.existsSync(".env") ? fs.readFileSync(".env", "utf8") : "";
  for (const line of env.split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)="?(.*?)"?$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

export async function migrate(client) {
  await client.query(fs.readFileSync(path.join("db", "schema.sql"), "utf8"));
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  const dir = path.join("db", "migrations");
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort() : [];
  for (const f of files) {
    const { rows } = await client.query(`SELECT 1 FROM schema_migrations WHERE name = $1`, [f]);
    if (rows.length) continue;
    await client.query("BEGIN");
    try {
      await client.query(fs.readFileSync(path.join(dir, f), "utf8"));
      await client.query(`INSERT INTO schema_migrations (name) VALUES ($1)`, [f]);
      await client.query("COMMIT");
      console.log(`Migration appliquée : ${f}`);
    } catch (e) {
      await client.query("ROLLBACK");
      throw new Error(`Échec de la migration ${f} : ${e.message}`);
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  loadEnv();
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  await migrate(client);
  console.log("Base à jour.");
  await client.end();
}
