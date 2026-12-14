// Initialise la base : schéma + données de démonstration + compte propriétaire.
// Usage : node db/seed.mjs            (crée tout si la base est vide)
//         node db/seed.mjs --reset    (efface et recrée — ATTENTION en production)
import pg from "pg";
import bcrypt from "bcryptjs";
import { loadEnv, migrate } from "./migrate.mjs";
import { DEMO_PHOTOS, demoUrl } from "./demo-photos.mjs";

loadEnv();

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const q = (text, params) => client.query(text, params);

if (process.argv.includes("--reset")) {
  await q("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  console.log("Base effacée.");
}

await migrate(client);
console.log("Schéma et migrations appliqués.");

const { rows: existing } = await q("SELECT count(*)::int AS n FROM users");
if (existing[0].n > 0) {
  console.log("Des données existent déjà : rien d'autre à faire.");
  await client.end();
  process.exit(0);
}

// ---------- Entreprise et paiement ----------
await q(
  `INSERT INTO company_settings (id, name, tagline, phone, whatsapp, email, address, payment_note)
   VALUES (1, $1, $2, $3, $4, $5, $6, $7)`,
  [
    "Résidences Horizon",
    "Appartements meublés à Cotonou, à la nuit, au mois ou à l'année",
    "+229 01 00 00 00 00",
    "2290100000000",
    "contact@exemple.bj",
    "Fidjrossè, Cotonou",
    "Indiquez la référence de réservation dans le motif du paiement. Votre réservation est confirmée dès que nous avons vérifié le paiement.",
  ]
);
// SEED_DEMO=0 (production) : aucune donnée fictive publiée ; numéros de paiement à saisir dans Paramètres
const demo = process.env.SEED_DEMO !== "0";
if (process.env.COMPANY_NAME) await q(`UPDATE company_settings SET name = $1 WHERE id = 1`, [process.env.COMPANY_NAME]);
if (demo) await q(`UPDATE company_settings SET alert_whatsapp = '+229 01 90 00 00 00' WHERE id = 1`);

const methods = [
  ["MOBILE_MONEY", "MTN MoMo", "Résidences Horizon", "01 00 00 00 00", "Envoyez le montant exact puis notez l'ID de transaction reçu par SMS.", 1],
  ["MOBILE_MONEY", "Moov Money", "Résidences Horizon", "01 00 00 00 01", "Envoyez le montant exact puis notez l'ID de transaction reçu par SMS.", 2],
  ["MOBILE_MONEY", "Celtiis Cash", "Résidences Horizon", "01 00 00 00 02", "Envoyez le montant exact puis notez l'ID de transaction reçu par SMS.", 3],
  ["VIREMENT", "Virement bancaire", "Résidences Horizon SARL", "BJ00 0000 0000 0000 0000 0000", "Banque à renseigner. Indiquez la référence dans le libellé du virement.", 4],
  ["ESPECES", "Espèces à l'agence", null, null, "Payez à notre bureau de Fidjrossè, du lundi au samedi, de 9 h à 18 h.", 5],
];
for (const m of methods) {
  await q(`INSERT INTO payment_methods (kind, label, account_name, number, instructions, sort_order, active) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [...m, demo]);
}

// ---------- Rôles, permissions, propriétaire ----------
const perms = [
  ["apartments.view", "Voir les appartements"],
  ["apartments.manage", "Créer et modifier les appartements"],
  ["bookings.view", "Voir les réservations"],
  ["bookings.manage", "Créer et modifier les réservations"],
  ["payments.confirm", "Valider les paiements"],
  ["finance.view", "Voir les rapports financiers"],
  ["expenses.manage", "Saisir les dépenses"],
  ["clients.manage", "Gérer les clients"],
  ["employees.manage", "Gérer les employés et les rôles"],
  ["settings.manage", "Modifier les paramètres de l'entreprise"],
];
for (const [code, label] of perms) await q("INSERT INTO permissions (code, label) VALUES ($1,$2) ON CONFLICT (code) DO NOTHING", [code, label]);

const roles = [
  ["Administrateur", true, [...perms.map((p) => p[0]), "availability.manage", "maintenance.manage", "logs.view", "housekeeping.view", "housekeeping.manage", "pricing.manage", "reviews.manage"]],
  ["Gestionnaire", false, ["apartments.view", "apartments.manage", "bookings.view", "bookings.manage", "payments.confirm", "expenses.manage", "clients.manage", "availability.manage", "maintenance.manage", "housekeeping.view", "housekeeping.manage", "pricing.manage", "reviews.manage"]],
  ["Agent de réservation", false, ["apartments.view", "bookings.view", "bookings.manage", "payments.confirm", "clients.manage"]],
  ["Comptable", false, ["bookings.view", "finance.view", "expenses.manage"]],
  ["Agent d'entretien", false, ["housekeeping.view"]],
];
let ownerRoleId;
for (const [name, isOwner, codes] of roles) {
  const { rows } = await q("INSERT INTO roles (name, is_owner) VALUES ($1,$2) RETURNING id", [name, isOwner]);
  if (isOwner) ownerRoleId = rows[0].id;
  await q(
    `INSERT INTO role_permissions (role_id, permission_id) SELECT $1, id FROM permissions WHERE code = ANY($2)`,
    [rows[0].id, codes]
  );
}

const ownerEmail = process.env.OWNER_EMAIL || "admin@exemple.bj";
const ownerPassword = process.env.OWNER_PASSWORD || "ChangeMoi2026!";
if (process.env.NODE_ENV === "production" && !process.env.OWNER_PASSWORD) {
  throw new Error("En production, définissez OWNER_PASSWORD dans .env avant de lancer ce script.");
}
await q("INSERT INTO users (name, email, password_hash, role_id) VALUES ($1,$2,$3,$4)", [
  "Propriétaire",
  ownerEmail,
  await bcrypt.hash(ownerPassword, 10),
  ownerRoleId,
]);
console.log(process.env.NODE_ENV === "production" ? `Compte propriétaire : ${ownerEmail}` : `Compte propriétaire : ${ownerEmail} / ${ownerPassword}`);

// ---------- Catégories du grand livre ----------
const cats = [
  ["Nuitées", "REVENU"], ["Loyers", "REVENU"], ["Frais de ménage", "REVENU"], ["Autres revenus", "REVENU"],
  ["Entretien et réparations", "DEPENSE"], ["Électricité", "DEPENSE"], ["Eau", "DEPENSE"], ["Internet", "DEPENSE"],
  ["Ménage", "DEPENSE"], ["Salaires", "DEPENSE"], ["Marketing", "DEPENSE"], ["Frais généraux", "DEPENSE"],
];
for (const c of cats) await q("INSERT INTO categories (name, direction) VALUES ($1,$2) ON CONFLICT (name) DO NOTHING", c);

// ---------- Services en plus (prix à ajuster dans l'admin ; désactivés hors démonstration) ----------
const services = [
  ["Navette aéroport", "Airport transfer", "Un chauffeur vous attend à l'aéroport de Cotonou avec votre nom.", "A driver waits for you at Cotonou airport with your name.", "car", 15000, "SEJOUR", 1, 24, true, false],
  ["Courses avant l'arrivée", "Groceries before arrival", "Eau, pain, fruits, café et petit-déjeuner du premier matin déposés dans le frigo.", "Water, bread, fruit, coffee and first breakfast in the fridge.", "basket", 12000, "SEJOUR", 1, 24, true, false],
  ["Arrivée anticipée (dès 10 h)", "Early check-in (from 10 am)", "Entrez dans l'appartement dès 10 h au lieu de 14 h.", "Get in from 10 am instead of 2 pm.", "sunrise", 10000, "SEJOUR", 1, 24, true, false],
  ["Départ tardif (jusqu'à 16 h)", "Late check-out (until 4 pm)", "Gardez l'appartement jusqu'à 16 h le jour du départ.", "Keep the apartment until 4 pm on departure day.", "clock", 10000, "SEJOUR", 1, 24, true, true],
  ["Ménage supplémentaire", "Extra cleaning", "Ménage complet et draps changés pendant votre séjour.", "Full cleaning and fresh sheets during your stay.", "sparkles", 7500, "UNITE", 10, 24, true, true],
  ["Petit-déjeuner livré", "Breakfast delivered", "Petit-déjeuner local livré chaque matin à 8 h.", "Local breakfast delivered every morning at 8 am.", "coffee", 4000, "NUIT", 1, 24, true, true],
  ["Lit bébé et chaise haute", "Baby cot and high chair", "Installés avant votre arrivée.", "Set up before you arrive.", "baby", 5000, "SEJOUR", 1, 48, true, true],
];
let so = 0;
for (const sv of services) await q(`INSERT INTO services (name, name_en, description, description_en, icon, price, unit, max_qty, notice_hours, bookable, during_stay, active, sort_order)
  VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`, [...sv, demo, so++]);
await q(`UPDATE services SET is_cleaning = true WHERE icon = 'sparkles'`);

if (!demo) {
  console.log("Base prête, sans données de démonstration. Ajoutez vos résidences et appartements depuis l'administration.");
  await client.end();
  process.exit(0);
}

// ---------- Patrimoine de démonstration ----------
const prop = (await q(
  `INSERT INTO properties (name, type, address, city, neighborhood, description) VALUES ($1,'RESIDENCE',$2,'Cotonou',$3,$4) RETURNING id`,
  ["Résidence Les Cocotiers", "Rue des Cocotiers", "Fidjrossè", "Résidence sécurisée à 5 minutes de la plage de Fidjrossè."]
)).rows[0].id;
const bA = (await q(`INSERT INTO buildings (property_id, name, floors) VALUES ($1,'Bâtiment A',4) RETURNING id`, [prop])).rows[0].id;
const prop2 = (await q(
  `INSERT INTO properties (name, type, address, city, neighborhood, description) VALUES ($1,'IMMEUBLE',$2,'Cotonou',$3,$4) RETURNING id`,
  ["Immeuble Le Belvédère", "Boulevard de la Marina", "Haie Vive", "Immeuble récent dans le quartier des restaurants et des ambassades."]
)).rows[0].id;
const bB = (await q(`INSERT INTO buildings (property_id, name, floors) VALUES ($1,'Bâtiment principal',5) RETURNING id`, [prop2])).rows[0].id;

const apts = [
  {
    b: bA, slug: "studio-cocotiers-a101", code: "A-101", name: "Studio Cocotiers", type: "Studio", surface: 32, bedrooms: 1, bathrooms: 1, capacity: 2, floor: 1,
    summary: "Studio lumineux à deux pas de la plage, idéal pour un séjour court.",
    description: "Un studio entièrement meublé avec coin cuisine équipé, lit double et salle d'eau privative. La résidence est gardée jour et nuit, avec un groupe électrogène et un forage.\n\nParfait pour un voyage d'affaires ou une escapade à Cotonou.",
    nightly: 25000, monthly: 350000, cleaning: 5000, deposit: 100000, advance: 1, minNights: 1, palette: 1,
    amen: ["Climatisation", "Wi-Fi fibre", "Groupe électrogène", "Gardiennage 24 h/24", "Cuisine équipée", "Smart TV", "Eau chaude", "Parking"],
  },
  {
    b: bA, slug: "f2-cocotiers-a203", code: "A-203", name: "Appartement F2 Palmeraie", type: "F2", surface: 55, bedrooms: 1, bathrooms: 1, capacity: 3, floor: 2,
    summary: "Salon spacieux, chambre climatisée et balcon avec vue sur les palmiers.",
    description: "Un appartement deux pièces avec salon séparé, chambre avec placard, cuisine ouverte et balcon. Linge de maison fourni, ménage hebdomadaire pour les séjours au mois.",
    nightly: 35000, monthly: 450000, cleaning: 7500, deposit: 150000, advance: 1, minNights: 2, palette: 2,
    amen: ["Climatisation", "Wi-Fi fibre", "Balcon", "Groupe électrogène", "Gardiennage 24 h/24", "Machine à laver", "Cuisine équipée", "Parking"],
  },
  {
    b: bB, slug: "f3-belvedere-301", code: "B-301", name: "F3 Belvédère", type: "F3", surface: 85, bedrooms: 2, bathrooms: 2, capacity: 4, floor: 3,
    summary: "Deux chambres avec salle de bain, idéal pour une famille ou une mission longue.",
    description: "Grand appartement familial à Haie Vive : deux chambres climatisées avec salle de bain chacune, grand séjour, cuisine fermée et terrasse. Ascenseur, parking sécurisé.",
    nightly: 55000, monthly: 650000, cleaning: 10000, deposit: 300000, advance: 3, minNights: 2, palette: 3,
    amen: ["Climatisation", "Wi-Fi fibre", "Ascenseur", "Terrasse", "2 salles de bain", "Groupe électrogène", "Gardiennage 24 h/24", "Parking sécurisé"],
  },
  {
    b: bB, slug: "f2-belvedere-402", code: "B-402", name: "F2 Marina", type: "F2", surface: 60, bedrooms: 1, bathrooms: 1, capacity: 2, floor: 4,
    summary: "Appartement au calme pour un séjour de plusieurs mois ou une location à l'année.",
    description: "Appartement deux pièces au dernier étage, très calme, proposé uniquement au mois ou à l'année. Bureau aménagé dans le séjour.",
    nightly: null, monthly: 400000, cleaning: 0, deposit: 400000, advance: 3, minNights: 1, palette: 4, short: false,
    amen: ["Climatisation", "Wi-Fi fibre", "Espace bureau", "Ascenseur", "Groupe électrogène", "Gardiennage 24 h/24"],
  },
];

const captions = { facade: "La résidence", salon: "Le séjour", chambre: "La chambre", cuisine: "La cuisine", "salle-de-bain": "La salle de bain" };
const ids = [];
for (const a of apts) {
  const { rows } = await q(
    `INSERT INTO apartments (building_id, slug, code, name, type, summary, description, surface, bedrooms, bathrooms, capacity, floor,
       nightly_price, monthly_price, cleaning_fee, deposit, advance_months, min_nights, allow_short, allow_monthly, acquisition_cost)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,true,$20) RETURNING id`,
    [a.b, a.slug, a.code, a.name, a.type, a.summary, a.description, a.surface, a.bedrooms, a.bathrooms, a.capacity, a.floor,
     a.nightly, a.monthly, a.cleaning, a.deposit, a.advance, a.minNights, a.short !== false, a.monthly * 30]
  );
  const id = rows[0].id;
  ids.push(id);
  let i = 0;
  const real = DEMO_PHOTOS[a.slug];
  if (real) {
    for (const [f, room, caption, show] of real)
      await q(`INSERT INTO apartment_photos (apartment_id, url, caption, sort_order, room, showcase) VALUES ($1,$2,$3,$4,$5,$6)`,
        [id, demoUrl(f), caption, i++, room, show]);
  } else for (const s of ["salon", "chambre", "cuisine", "salle-de-bain", "facade"]) {
    const room = { salon: "salon", chambre: "chambre", cuisine: "cuisine", "salle-de-bain": "sdb", facade: "residence" }[s];
    await q(`INSERT INTO apartment_photos (apartment_id, url, caption, sort_order, room, showcase) VALUES ($1,$2,$3,$4,$5,$6)`, [
      id, `/uploads/demo/apt${a.palette}-${s}.jpg`, captions[s], i++, room, s === "salon",
    ]);
  }
  for (const label of a.amen) await q(`INSERT INTO amenities (apartment_id, label) VALUES ($1,$2)`, [id, label]);
}

// Quelques réservations confirmées pour remplir le calendrier
const today = new Date();
const d = (n) => { const x = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() + n)); return x.toISOString().slice(0, 10); };
const cl = (await q(`INSERT INTO clients (full_name, phone, email) VALUES ('Client démo','+229 01 11 11 11 11','demo@exemple.bj') RETURNING id`)).rows[0].id;
const demoBookings = [
  [ids[0], "COURT", d(3), d(7), 4, null, 25000],
  [ids[0], "COURT", d(12), d(15), 3, null, 25000],
  [ids[1], "COURT", d(5), d(9), 4, null, 35000],
  [ids[2], "MOYEN", d(20), d(50), null, 1, 650000],
];
let n = 1;
for (const [apt, type, s, e, nights, months, unit] of demoBookings) {
  const subtotal = nights ? nights * unit : months * unit;
  await q(
    `INSERT INTO bookings (reference, apartment_id, client_id, stay_type, start_date, end_date, nights, months, unit_price, subtotal, total, due_now, status, source)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10,$10,'CONFIRMEE','agence')`,
    [`DEMO-${n++}`, apt, cl, type, s, e, nights, months, unit, subtotal]
  );
}

await q(`INSERT INTO availability_blocks (apartment_id, start_date, end_date, reason, note) VALUES ($1,$2,$3,'TRAVAUX','Peinture du séjour')`, [ids[1], d(16), d(19)]);

// ---------- Phase 6 : carte, guide d'arrivée, avis, code promo ----------
await q(`UPDATE properties SET latitude = 6.354100, longitude = 2.356700 WHERE id = $1`, [prop]);
await q(`UPDATE properties SET latitude = 6.360600, longitude = 2.392400 WHERE id = $1`, [prop2]);
await q(`UPDATE apartments SET wifi_name = 'Horizon-' || code, wifi_password = 'cocotiers2026',
  access_instructions = 'Le gardien (Paul, +229 01 22 22 22 22) vous remet les clés à l''entrée de la résidence. Portail bleu, puis l''escalier de gauche.',
  arrival_guide = E'Supermarché Erevan à 5 minutes en voiture\nPharmacie à 300 m sur la route des pêches\nGroupe électrogène automatique en cas de coupure\nUrgences : 166 (police), 118 (pompiers)'`);
const past = [
  [ids[0], d(-60), d(-56), "Aïcha Dossou", 5, "Studio très propre, calme et bien placé. Le gardien est adorable. Je reviendrai !"],
  [ids[0], d(-40), d(-37), "Marc Leroy", 4, "Bon rapport qualité-prix. Le wifi était un peu lent le soir."],
  [ids[0], d(-25), d(-21), "Fatou Ndiaye", 5, "Parfait pour mon voyage d'affaires, tout était prêt à mon arrivée."],
  [ids[1], d(-50), d(-45), "Koffi Mensah", 5, "Appartement spacieux, idéal en famille. Quartier agréable."],
  [ids[1], d(-30), d(-26), "Sophie Martin", 4, "Très bien équipé. Petit bémol sur le bruit de la rue le matin."],
];
let k = 1;
for (const [apt, s1, e1, name, rating, comment] of past) {
  const c2 = (await q(`INSERT INTO clients (full_name, phone) VALUES ($1, $2) RETURNING id`, [name, `+229 01 30 00 00 ${String(k).padStart(2, "0")}`])).rows[0].id;
  const b = (await q(`INSERT INTO bookings (reference, apartment_id, client_id, stay_type, start_date, end_date, nights, unit_price, subtotal, total, due_now, status, source)
    VALUES ($1,$2,$3,'COURT',$4,$5,4,25000,100000,100000,100000,'TERMINEE','site') RETURNING id`, [`DEMO-P${k++}`, apt, c2, s1, e1])).rows[0].id;
  const parts = name.split(" ");
  await q(`INSERT INTO reviews (booking_id, apartment_id, rating, cleanliness, location, value, comment, author_name, created_at)
    VALUES ($1,$2,$3,$3,5,$4,$5,$6, $7::date + time '18:00')`, [b, apt, rating, Math.max(3, rating - 1), comment, `${parts[0]} ${parts[1][0]}.`, e1]);
}
await q(`UPDATE reviews SET reply = 'Merci Marc ! Nous avons depuis installé la fibre : le wifi est bien plus rapide.' WHERE author_name = 'Marc L.'`);
await q(`INSERT INTO promo_codes (code, pct, note) VALUES ('BIENVENUE10', 10, 'Code de démonstration')`);

// ---------- Quartier (démonstration) ----------
await q(`UPDATE properties SET airport_minutes = 15, area_intro = 'Fidjrossè, côté plage : on vit au rythme de la mer, entre maquis animés et couchers de soleil sur l''Atlantique.' WHERE id = $1`, [prop]);
await q(`UPDATE properties SET airport_minutes = 10, area_intro = 'Haie Vive, le quartier des ambassades : calme, sûr, et les meilleurs restaurants de Cotonou à pied.' WHERE id = $1`, [prop2]);
const places = [
  [prop, "Plage de Fidjrossè", "PLAGE", 6, null, "Coucher de soleil garanti"],
  [prop, "Supermarché Erevan", "SUPERMARCHE", null, 5, null],
  [prop, "Pharmacie de la Plage", "PHARMACIE", 4, null, "Garde le week-end"],
  [prop, "Maquis Chez Maman Bénin", "RESTAURANT", 8, null, "Cuisine béninoise"],
  [prop, "Ecobank (DAB)", "BANQUE", 7, null, null],
  [prop2, "Restaurants de Haie Vive", "RESTAURANT", 3, null, "Une vingtaine d'adresses"],
  [prop2, "Supermarché Mont Sinaï", "SUPERMARCHE", 6, null, null],
  [prop2, "Pharmacie Haie Vive", "PHARMACIE", 4, null, null],
  [prop2, "Café Vanilla", "CAFE", 5, null, "Wi-Fi rapide"],
  [prop2, "Clinique Mahouna", "SANTE", null, 6, null],
];
let po = 0;
for (const pl of places) await q(`INSERT INTO places (property_id, name, category, walk_minutes, drive_minutes, note, sort_order) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [...pl, po++]);
console.log("Données de démonstration créées.");
await client.end();
