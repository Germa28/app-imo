"""Tests phase 6 : calendrier FR, langue/euros, prix variables et promos, iCal, 2FA, ménage, documents, avis, guide, PWA, sauvegardes."""
import asyncio, re, subprocess, hmac, hashlib, struct, time, base64, threading, http.server, json, os, datetime as dt
from playwright.async_api import async_playwright

BASE = "http://localhost:3200"
SH = "/home/claude/shots/v6-"
DB = "postgresql://immo:immo@localhost/immo"
results, errors = [], []

def ok(name, cond, extra=""):
    results.append((name, bool(cond))); print(("✅" if cond else "❌"), name, extra)

def sql(q):
    return subprocess.run(["psql", DB, "-At", "-c", q], capture_output=True, text=True).stdout.strip()

def today():
    return (dt.datetime.utcnow() + dt.timedelta(hours=1)).date()

def d(n):
    return (today() + dt.timedelta(days=n)).isoformat()

def totp(secret, step=None):
    key = base64.b32decode(secret.replace(" ", "") + "=" * (-len(secret.replace(" ", "")) % 8))
    step = int(time.time() // 30) if step is None else step
    h = hmac.new(key, struct.pack(">Q", step), hashlib.sha1).digest()
    o = h[-1] & 15
    return str((struct.unpack(">I", h[o:o + 4])[0] & 0x7fffffff) % 1000000).zfill(6)

# ---------- faux calendrier Airbnb (port 3997) ----------
ICS = {"body": ""}
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200); self.send_header("Content-Type", "text/calendar"); self.end_headers()
        self.wfile.write(ICS["body"].encode())
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 3997), H)
threading.Thread(target=srv.serve_forever, daemon=True).start()

def ics(events):
    out = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Airbnb Inc//Hosting Calendar//EN"]
    for uid, s, e, summ in events:
        out += ["BEGIN:VEVENT", f"DTSTART;VALUE=DATE:{s.replace('-', '')}", f"DTEND;VALUE=DATE:{e.replace('-', '')}", f"UID:{uid}", f"SUMMARY:{summ}", "END:VEVENT"]
    out.append("END:VCALENDAR")
    return "\r\n".join(out)

async def settle(page, pattern):
    await page.wait_for_url(re.compile(pattern), wait_until="commit", timeout=20000); await page.wait_for_load_state("networkidle")

async def login(page, code=None):
    await page.goto(f"{BASE}/admin/login", wait_until="networkidle")
    await page.fill("input[name=email]", "admin@exemple.bj"); await page.fill("input[name=password]", "ChangeMoi2026!")
    await page.get_by_role("button", name="Se connecter").click()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(locale="fr-FR", viewport={"width": 1366, "height": 900})
        # les tuiles de la carte ne sont pas joignables depuis le bac à sable : on sert une tuile neutre
        tile = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP89+7dfwAJxQPq3bHl5gAAAABJRU5ErkJggg==")
        await ctx.route("https://tile.openstreetmap.org/**", lambda r: r.fulfill(status=200, content_type="image/png", body=tile))
        page = await ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("dialog", lambda dd: asyncio.ensure_future(dd.accept()))

        # ===== 1. Calendrier de recherche en français =====
        await page.goto(BASE, wait_until="networkidle")
        await page.locator(".sf-btn").first.click()
        pop = page.locator(".drp")
        ok("Le calendrier de recherche s'ouvre en français", await pop.is_visible() and re.search(r"(Janvier|Février|Mars|Avril|Mai|Juin|Juillet|Août|Septembre|Octobre|Novembre|Décembre) 20\d\d", await pop.inner_text()))
        t = today()
        days = pop.locator(".cal-grid button.cal-day:not([disabled])")
        await days.nth(2).click(); await days.nth(5).click()
        txt = (await page.locator(".sf-dates").inner_text()).lower()
        ok("Les dates choisies s'affichent en clair", "choisir" not in txt and re.search(r"(lun|mar|mer|jeu|ven|sam|dim)\.", txt), txt.replace("\n", " "))
        await page.screenshot(path=SH + "calendrier.png")
        await page.get_by_role("button", name="Rechercher").click()
        await page.wait_for_load_state("networkidle")
        ok("La recherche transmet arrivée et départ", "arrivee=" in page.url and "depart=" in page.url, page.url)

        # ===== 2. Langue et euros =====
        await page.goto(f"{BASE}/prefs?lang=en&eur=1&retour=/", wait_until="networkidle")
        body = await page.inner_text("body")
        ok("Le site passe en anglais", "Our residences" in body and "How it works" in body and "The apartments" in body)  # refonte Horizon : titres de sections
        ok("Les prix s'affichent aussi en euros", re.search(r"≈\s?€\s?\d", body) is not None)
        ok("La langue de la page est déclarée", await page.get_attribute("html", "lang") == "en")
        await page.screenshot(path=SH + "anglais.png")
        await page.goto(f"{BASE}/appartements/studio-cocotiers-a101", wait_until="networkidle")
        body = await page.inner_text("body")
        ok("Fiche appartement en anglais", "Guest reviews" in body and "Amenities" in body and "Check-in from" in body)
        await page.goto(f"{BASE}/prefs?lang=fr&eur=0&retour=/", wait_until="networkidle")
        ok("Retour au français", "Nos résidences" in await page.inner_text("body"))

        # ===== 3. Prix variables et code promo =====
        await login(page); await settle(page, r"/admin$")
        await page.goto(f"{BASE}/admin/tarifs", wait_until="networkidle")
        await page.fill("input[name=weekend]", "20"); await page.fill("input[name=week]", "10"); await page.fill("input[name=month]", "0")
        await page.get_by_role("button", name="Enregistrer").first.click()
        await page.wait_for_selector("text=Les nouveaux prix s'appliquent")
        # code limité à 1 utilisation
        await page.get_by_text("+ Créer un code").click()
        await page.fill("input[name=code]", "UNEFOIS"); await page.fill("input[name=value]", "5000")
        await page.select_option("select[name=kind]", "amount"); await page.fill("input[name=max]", "1")
        await page.get_by_role("button", name="Créer").click()
        await page.wait_for_selector("text=Code UNEFOIS créé")
        ok("Règles et code promo enregistrés", sql("SELECT weekend_pct || '/' || week_discount_pct FROM company_settings") == "20/10" and sql("SELECT amount FROM promo_codes WHERE code='UNEFOIS'") == "5000")

        # séjour de 8 nuits sur le F2 (35 000/nuit, ménage selon la fiche) qui contient 2 vendredis/samedis
        apt = sql("SELECT id || '|' || slug || '|' || nightly_price || '|' || cleaning_fee FROM apartments WHERE code = 'A-203'")
        aid, slug, price, fee = apt.split("|"); price, fee = int(price), int(fee)
        start = today() + dt.timedelta(days=30)
        while sql(f"SELECT count(*) FROM bookings WHERE apartment_id={aid} AND status IN ('CONFIRMEE','EN_ATTENTE_PAIEMENT') AND start_date < '{(start + dt.timedelta(days=8)).isoformat()}' AND end_date > '{start.isoformat()}'") != "0":
            start += dt.timedelta(days=9)
        end = start + dt.timedelta(days=8)
        gross = sum(round(price * 1.2 / 100) * 100 if (start + dt.timedelta(days=i)).weekday() in (4, 5) else price for i in range(8))
        long_d = round(gross * 0.10)
        promo_d = round((gross - long_d) * 0.10)
        expected = gross - long_d - promo_d + fee
        await page.goto(f"{BASE}/appartements/{slug}?arrivee={start.isoformat()}&depart={end.isoformat()}", wait_until="networkidle")
        box = page.locator(".book-box")
        txt = await box.inner_text()
        ok("Le détail montre les nuits de week-end et la remise 7 nuits", "(week-end)" in txt and "Remise 7 nuits et plus" in txt, txt[:300].replace("\n", " | "))
        await box.get_by_text("Vous avez un code promo ?").click()
        await box.locator(".promo-in input").fill("bienvenue10")
        await box.get_by_role("button", name="Appliquer").click()
        await page.wait_for_selector("text=Code BIENVENUE10 appliqué")
        total_txt = await box.locator(".breakdown .total").inner_text()
        ok("Total avec week-end, remise et code promo", str(expected) == re.sub(r"\D", "", total_txt), f"{total_txt} / attendu {expected}")
        await page.screenshot(path=SH + "prix.png")
        await box.get_by_role("button", name="Réserver ces dates").click()
        await box.locator("input[name=fullName]").fill("Test Promo"); await box.locator("input[name=phone]").fill("+229 01 55 66 77 88")
        await box.get_by_role("button", name=re.compile("Continuer vers le paiement")).click()
        await settle(page, r"/reservation/RES-")
        ref = page.url.split("/")[-1].split("?")[0]
        row = sql(f"SELECT total || '|' || discount || '|' || (promo_code_id IS NOT NULL) || '|' || subtotal FROM bookings WHERE reference='{ref}'")
        ok("Réservation enregistrée au bon prix", row.split("|")[0] == str(expected) and row.split("|")[2] in ("t", "true"), row)
        ok("Le code compte une utilisation", sql("SELECT used_count FROM promo_codes WHERE code='BIENVENUE10'") == "1")
        ok("Le détail du prix est affiché au client", "Code BIENVENUE10" in await page.inner_text("body"))
        # code à usage unique : deuxième utilisation refusée côté serveur
        sql("UPDATE promo_codes SET used_count = 1 WHERE code = 'UNEFOIS'")
        await page.goto(f"{BASE}/appartements/{slug}?arrivee={(end + dt.timedelta(days=20)).isoformat()}&depart={(end + dt.timedelta(days=22)).isoformat()}", wait_until="networkidle")
        await box.get_by_text("Vous avez un code promo ?").click()
        await box.locator(".promo-in input").fill("UNEFOIS"); await box.get_by_role("button", name="Appliquer").click()
        await page.wait_for_selector("text=déjà été utilisé")
        ok("Un code épuisé est refusé", True)
        sql("UPDATE company_settings SET weekend_pct = 0, week_discount_pct = 0")

        # ===== 4. Synchronisation iCal =====
        a1 = sql("SELECT id FROM apartments WHERE code='A-101'")
        tok = sql(f"SELECT ical_token FROM apartments WHERE id={a1}")
        exp = await page.request.get(f"{BASE}/api/ical/{tok}.ics")
        body = await exp.text()
        ok("Export iCal : calendrier valide, sans données client", exp.status == 200 and "BEGIN:VCALENDAR" in body and "VEVENT" in body and "Client démo" not in body and "+229" not in body)
        ok("Export iCal refusé avec un mauvais jeton", (await page.request.get(f"{BASE}/api/ical/{'0' * 32}.ics")).status == 404)
        free_s, free_e = d(40), d(43)
        busy = sql(f"SELECT start_date || '|' || end_date FROM bookings WHERE apartment_id={a1} AND status='CONFIRMEE' ORDER BY start_date LIMIT 1").split("|")
        ICS["body"] = ics([("abnb-1", free_s, free_e, "Reserved"), ("abnb-echo", busy[0], busy[1], "Airbnb (Not available)")])
        await page.goto(f"{BASE}/admin/appartements/{a1}", wait_until="networkidle")
        await page.get_by_text("+ Ajouter un calendrier").click()
        await page.fill("input[name=url]", "http://127.0.0.1:3997/airbnb.ics")
        await page.get_by_role("button", name="Ajouter et synchroniser").click()
        await page.wait_for_selector("text=Calendrier ajouté et synchronisé")
        ok("Import Airbnb : les dates prises là-bas sont bloquées ici", sql(f"SELECT count(*) FROM availability_blocks WHERE apartment_id={a1} AND reason='EXTERNE' AND start_date='{free_s}'") == "1")
        ok("L'écho de nos propres réservations n'est pas une double réservation", sql("SELECT count(*) FROM ical_conflicts") == "0")
        await page.screenshot(path=SH + "ical.png", full_page=True)
        # le site refuse maintenant ces dates
        await page.goto(f"{BASE}/?arrivee={free_s}&depart={free_e}#appartements", wait_until="networkidle")
        ok("Le site ne propose plus ces dates", "Studio Cocotiers" not in await page.locator(".grid-pc").inner_text())
        # annulation sur Airbnb + vraie double réservation
        ICS["body"] = ics([("abnb-2", busy[0], busy[1], "Reserved")])
        await page.goto(f"{BASE}/admin/appartements/{a1}", wait_until="networkidle")
        await page.get_by_role("button", name="Synchroniser").first.click()
        await page.wait_for_selector("text=Synchronisé")
        ok("Annulé sur Airbnb : dates libérées ici", sql(f"SELECT count(*) FROM availability_blocks WHERE apartment_id={a1} AND reason='EXTERNE'") == "0")
        ok("Double réservation signalée", sql("SELECT count(*) FROM ical_conflicts WHERE NOT resolved") == "1")
        await page.goto(f"{BASE}/admin/planning", wait_until="networkidle")
        ok("Alerte visible sur le planning", "Double réservation possible" in await page.inner_text("body"))
        await page.screenshot(path=SH + "conflit.png")

        # ===== 5. Ménage =====
        cl = sql("SELECT id FROM clients LIMIT 1")
        a2 = sql("SELECT id FROM apartments WHERE code<>'A-101' ORDER BY id LIMIT 1")
        sql(f"INSERT INTO bookings (reference, apartment_id, client_id, stay_type, start_date, end_date, nights, unit_price, subtotal, total, due_now, status, source) VALUES ('DEMO-HK', {a2}, {cl}, 'COURT', '{d(-2)}', '{d(1)}', 3, 1, 3, 3, 3, 'CONFIRMEE', 'agence')")
        await page.goto(f"{BASE}/admin/menage", wait_until="networkidle")
        hk = sql("SELECT h.id FROM housekeeping_tasks h JOIN bookings b ON b.id = h.booking_id WHERE b.reference = 'DEMO-HK'")
        ok("Ménage créé automatiquement au départ", hk != "")
        await page.locator(".hk-assign select").first.select_option(label="Propriétaire")
        await page.locator(".hk-assign").first.get_by_role("button", name="Confier").click()
        await page.wait_for_selector("text=Confié")
        await page.goto(f"{BASE}/admin/menage/{hk}", wait_until="networkidle")
        await page.get_by_role("button", name="Ménage terminé").click()
        await page.wait_for_selector("text=point(s) à cocher")
        ok("Impossible de terminer sans cocher la liste", True)
        n = await page.locator(".hk-check button").count()
        for i in range(n):
            await page.locator(".hk-check button").nth(i).click(); await page.wait_for_load_state("networkidle")
        photo = sorted(os.path.join(r, x) for r, _, fs in os.walk("/home/claude/immo/uploads") for x in fs if x.endswith(".jpg"))[0]
        await page.locator("input[name=photos]").set_input_files(photo)
        await page.get_by_role("button", name="Envoyer").click(); await page.wait_for_selector("text=photo(s) ajoutée(s)")
        await page.fill("textarea[name=issue]", "La chasse d'eau fuit.")
        await page.get_by_role("button", name="Ménage terminé").click()
        await page.wait_for_selector("text=transmis à la maintenance")
        ok("Ménage terminé, problème transmis à la maintenance", sql(f"SELECT status FROM housekeeping_tasks WHERE id={hk}") == "TERMINEE" and sql("SELECT count(*) FROM maintenance_tasks WHERE description LIKE 'Signalé au ménage%'") == "1")
        await page.screenshot(path=SH + "menage.png", full_page=True)

        # ===== 6. Documents =====
        mon = sql("SELECT id || '|' || reference FROM bookings WHERE stay_type <> 'COURT' AND status = 'CONFIRMEE' LIMIT 1").split("|")
        sql(f"INSERT INTO rent_schedules (booking_id, due_date, amount, label) SELECT id, start_date, unit_price, 'Loyer mois 1' FROM bookings WHERE id = {mon[0]} AND NOT EXISTS (SELECT 1 FROM rent_schedules WHERE booking_id = {mon[0]})")
        sch = sql(f"SELECT id FROM rent_schedules WHERE booking_id={mon[0]} ORDER BY due_date LIMIT 1")
        sql(f"INSERT INTO payments (booking_id, schedule_id, amount, method) SELECT {mon[0]}, id, amount, 'MTN MoMo' FROM rent_schedules WHERE id = {sch} AND NOT EXISTS (SELECT 1 FROM payments WHERE schedule_id = {sch})")
        sql(f"UPDATE rent_schedules SET paid = true WHERE id = {sch}")
        r = await page.request.get(f"{BASE}/documents/{mon[1]}/quittance/{sch}")
        qt = await r.text()
        ok("Quittance de loyer avec montant en lettres", r.status == 200 and "Quittance de loyer" in qt and "francs CFA" in qt and "six cent cinquante mille" in qt.lower())
        await page.goto(f"{BASE}/documents/{mon[1]}/contrat", wait_until="networkidle")
        ok("Contrat de location meublée", "Contrat de location meublée" in await page.inner_text("body") and "préavis" in await page.inner_text("body"))
        await page.screenshot(path=SH + "contrat.png", full_page=True)
        pay = sql(f"SELECT id FROM payments WHERE booking_id={mon[0]} LIMIT 1")
        await page.goto(f"{BASE}/documents/{mon[1]}/recu/{pay}", wait_until="networkidle")
        ok("Reçu de paiement", "Reçu de paiement" in await page.inner_text("body") and "PAYÉ" in await page.inner_text("body"))
        await page.screenshot(path=SH + "recu.png")
        ok("Document introuvable pour une autre réservation", (await page.request.get(f"{BASE}/documents/DEMO-1/recu/{pay}")).status == 404)

        # ===== 7. Avis vérifiés =====
        sql(f"UPDATE bookings SET status='TERMINEE' WHERE reference='DEMO-HK'")
        cp = await ctx.new_page()
        await cp.goto(f"{BASE}/reservation/DEMO-HK", wait_until="networkidle")
        await cp.get_by_role("link", name="Donner mon avis").click()
        await settle(cp, r"/avis/")
        await cp.locator(".stars-in.big button").nth(4).click()
        await cp.fill("textarea[name=comment]", "Séjour parfait, accueil chaleureux.")
        await cp.get_by_role("button", name="Publier mon avis").click()
        await cp.wait_for_selector("text=Merci pour votre avis")
        await cp.screenshot(path=SH + "avis.png")
        slug2 = sql(f"SELECT slug FROM apartments WHERE id={a2}")
        await cp.goto(f"{BASE}/appartements/{slug2}#avis", wait_until="networkidle")
        ok("L'avis apparaît sur la fiche", "Séjour parfait, accueil chaleureux." in await cp.inner_text("body"))
        tokn = sql("SELECT review_token FROM bookings WHERE reference='DEMO-HK'")
        await cp.goto(f"{BASE}/avis/{tokn}", wait_until="networkidle")
        ok("Un seul avis par séjour", "déjà donné votre avis" in await cp.inner_text("body"))
        ok("Un lien d'avis inventé est refusé", (await cp.request.get(f"{BASE}/avis/{'x' * 24}")).status == 404)
        await page.goto(f"{BASE}/admin/avis", wait_until="networkidle")
        await page.locator(".card", has_text="Séjour parfait").get_by_role("button", name="Masquer").click()
        await page.wait_for_load_state("networkidle")
        await cp.goto(f"{BASE}/appartements/{slug2}", wait_until="networkidle")
        ok("Un avis masqué disparaît du site", "Séjour parfait" not in await cp.inner_text("body"))

        # ===== 8. Guide d'arrivée =====
        sql(f"INSERT INTO bookings (reference, apartment_id, client_id, stay_type, start_date, end_date, nights, unit_price, subtotal, total, due_now, status, source) VALUES ('DEMO-G', {a2}, {cl}, 'COURT', '{d(1)}', '{d(3)}', 2, 1, 2, 2, 2, 'CONFIRMEE', 'agence')")
        await cp.goto(f"{BASE}/reservation/DEMO-G", wait_until="networkidle")
        txt = await cp.inner_text("body")
        ok("Guide d'arrivée visible la veille : Wi-Fi et accès", "Guide d'arrivée" in txt and "cocotiers2026" in txt and "gardien" in txt)
        await cp.screenshot(path=SH + "guide.png", full_page=True)
        await cp.goto(f"{BASE}/reservation/DEMO-2", wait_until="networkidle")
        ok("Guide caché trop longtemps avant l'arrivée", "cocotiers2026" not in await cp.inner_text("body"))

        # ===== 9. PWA, SEO =====
        man = await (await page.request.get(f"{BASE}/manifest.webmanifest")).json()
        ok("Application installable (manifeste + icônes)", man.get("display") == "standalone" and len(man.get("icons", [])) >= 2)
        ico = await page.request.get(f"{BASE}/app-icon/512")
        ok("Icône PNG générée", ico.status == 200 and ico.headers.get("content-type") == "image/png")
        ok("Service worker servi", (await page.request.get(f"{BASE}/sw.js")).status == 200)
        sm = await (await page.request.get(f"{BASE}/sitemap.xml")).text()
        ok("Plan du site avec les appartements", "/appartements/studio-cocotiers-a101" in sm)
        await page.goto(f"{BASE}/appartements/studio-cocotiers-a101", wait_until="networkidle")
        og = await page.get_attribute('meta[property="og:image"]', "content")
        ogd = await page.get_attribute('meta[property="og:description"]', "content")
        ok("Aperçu WhatsApp : image absolue et prix", og and og.startswith("http") and "FCFA" in (ogd or ""), f"{og} | {ogd}")

        # ===== 10. Double authentification =====
        await page.goto(f"{BASE}/admin/compte", wait_until="networkidle")
        await page.get_by_role("button", name="Activer la double authentification").click()
        await page.wait_for_selector("[data-testid=totp-secret]")
        secret = (await page.locator("[data-testid=totp-secret]").inner_text()).replace(" ", "")
        await page.fill("input[name=code]", totp(secret))
        await page.get_by_role("button", name="Activer").click()
        await page.wait_for_selector("text=Double authentification activée")
        codes = await page.locator(".recovery-grid span").all_inner_texts()
        ok("2FA activée avec 8 codes de secours", len(codes) == 8 and sql("SELECT totp_enabled FROM users WHERE email='admin@exemple.bj'") == "t")
        await page.screenshot(path=SH + "2fa.png")
        lp = await (await b.new_context(locale="fr-FR")).new_page()
        await login(lp)
        await lp.wait_for_selector("text=Vérification")
        ok("Après le mot de passe, un code est demandé", "/admin/login" in lp.url and sql("SELECT 1") == "1")
        await lp.fill("input[name=code]", "000000"); await lp.get_by_role("button", name="Valider").click()
        await lp.wait_for_selector("text=Code incorrect")
        ok("Mauvais code refusé", True)
        # attendre un nouveau pas pour ne pas réutiliser le code de l'activation
        last = int(sql("SELECT totp_last_step FROM users WHERE email='admin@exemple.bj'"))
        while int(time.time() // 30) <= last: await asyncio.sleep(1)
        code = totp(secret)
        await lp.fill("input[name=code]", code); await lp.get_by_role("button", name="Valider").click()
        await settle(lp, r"/admin$")
        ok("Bon code : accès à l'administration", lp.url.endswith("/admin"))
        lp2 = await (await b.new_context(locale="fr-FR")).new_page()
        await login(lp2); await lp2.wait_for_selector("text=Vérification")
        await lp2.fill("input[name=code]", code); await lp2.get_by_role("button", name="Valider").click()
        await lp2.wait_for_selector("text=Code incorrect")
        ok("Le même code ne sert pas deux fois", True)
        await lp2.get_by_role("button", name=re.compile("code de secours")).click()
        await lp2.fill("input[name=code]", codes[0].lower()); await lp2.get_by_role("button", name="Valider").click()
        await settle(lp2, r"/admin$")
        ok("Code de secours accepté une fois", sql("SELECT array_length(totp_recovery, 1) FROM users WHERE email='admin@exemple.bj'") == "7")
        # imposer à l'équipe → un employé sans 2FA est redirigé
        await page.goto(f"{BASE}/admin/parametres", wait_until="networkidle")
        await page.check("input[name=require]"); await page.locator("#securite").get_by_role("button", name="Enregistrer").click()
        await page.wait_for_selector("text=Chaque employé devra")
        hashpw = sql("SELECT password_hash FROM users WHERE email='admin@exemple.bj'")
        sql(f"INSERT INTO users (name, email, password_hash, role_id) SELECT 'Agent Test', 'agent@exemple.bj', '{hashpw}', id FROM roles WHERE name = 'Agent de réservation'")
        ap = await (await b.new_context(locale="fr-FR")).new_page()
        await ap.goto(f"{BASE}/admin/login"); await ap.fill("input[name=email]", "agent@exemple.bj"); await ap.fill("input[name=password]", "ChangeMoi2026!")
        await ap.get_by_role("button", name="Se connecter").click(); await ap.wait_for_load_state("networkidle")
        await ap.goto(f"{BASE}/admin/reservations", wait_until="networkidle")
        ok("2FA imposée : l'employé doit d'abord l'activer", "securite=1" in ap.url and "Le propriétaire impose" in await ap.inner_text("body"), ap.url)

        # ===== 11. Sauvegarde =====
        env = dict(os.environ, BACKUP_DIR="/tmp/immo-bk")
        r = subprocess.run(["bash", "/home/claude/immo/scripts/backup.sh"], capture_output=True, text=True, env=env, cwd="/home/claude/immo")
        ok("Script de sauvegarde : fichier vérifié et enregistré", r.returncode == 0 and "sauvegarde OK" in r.stdout and sql("SELECT count(*) FROM backup_runs") == "1", r.stderr[-200:])
        await page.goto(f"{BASE}/admin/parametres", wait_until="networkidle")
        ok("Dernière sauvegarde visible dans Paramètres", ".dump" in await page.locator("#securite").inner_text())

        # ===== 12. Mobile =====
        mp = await (await b.new_context(locale="fr-FR", viewport={"width": 390, "height": 844}, is_mobile=True)).new_page()
        await mp.route("https://tile.openstreetmap.org/**", lambda r: r.fulfill(status=200, content_type="image/png", body=tile))
        for path in ["/", f"/appartements/{slug}", "/reservation/DEMO-G", "/suivi", f"/avis/{tokn}"]:
            await mp.goto(BASE + path, wait_until="networkidle")
            w = await mp.evaluate("document.documentElement.scrollWidth")
            ok(f"Pas de débordement mobile {path}", w <= 392, str(w))
        await mp.goto(BASE, wait_until="networkidle")
        await mp.locator(".sf-btn").first.click()
        await mp.screenshot(path=SH + "mobile-calendrier.png")

        real = [e for e in errors if "ERR_TUNNEL" not in e and "favicon" not in e]
        ok("Aucune erreur dans le navigateur", not real, str(real[:3]))
        await b.close()
    srv.shutdown()
    print(f"\n{sum(1 for _, c in results if c)}/{len(results)} vérifications réussies")

asyncio.run(main())
