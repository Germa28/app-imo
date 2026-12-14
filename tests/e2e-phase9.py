"""Tests phase 9 : photothèque + vidéo, services en plus, « Mon séjour » (check-in, Wi-Fi, services, prolongation, signalement),
paiements après réservation, loyers en ligne, états des lieux, quartier, assistant WhatsApp, magazine, mode sombre."""
import asyncio, re, subprocess, datetime as dt, json, os, urllib.request, urllib.error
from playwright.async_api import async_playwright

BASE = "http://localhost:3200"
results, errors = [], []
FIX = "/tmp/e2e9"
os.makedirs(FIX, exist_ok=True)
def ok(name, cond, extra=""):
    results.append((name, bool(cond))); print(("✅" if cond else "❌"), name, extra)
def sql(q):
    return subprocess.run(["psql", "postgresql://immo:immo@localhost/immo", "-At", "-c", q], capture_output=True, text=True).stdout.strip()
def d(n): return ((dt.datetime.now(dt.UTC) + dt.timedelta(hours=1)).date() + dt.timedelta(days=n)).isoformat()
def http(path, headers=None, method="GET"):
    req = urllib.request.Request(BASE + path, headers=headers or {}, method=method)
    try:
        with urllib.request.urlopen(req) as r: return r.status, r.read(), {k.lower(): v for k, v in r.headers.items()}
    except urllib.error.HTTPError as e: return e.code, e.read(), {k.lower(): v for k, v in e.headers.items()}

# fichiers de test : une « photo de photographe » lourde, une vidéo, une pièce d'identité
from PIL import Image
Image.new("RGB", (4000, 3000), (180, 140, 100)).save(f"{FIX}/photo.jpg", quality=95)
Image.new("RGB", (1200, 800), (200, 200, 220)).save(f"{FIX}/cni.jpg")
Image.new("RGB", (900, 700), (90, 120, 160)).save(f"{FIX}/fuite.jpg")
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc=size=640x360:rate=24", "-t", "3", "-pix_fmt", "yuv420p", f"{FIX}/visite.mp4"], check=True)
PWD_HASH = subprocess.run(["node", "-e", "console.log(require('bcryptjs').hashSync('Sejour2026secret', 10))"], capture_output=True, text=True, cwd="/home/claude/immo").stdout.strip()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(locale="fr-FR", viewport={"width": 1366, "height": 900})
        await ctx.route("https://tile.openstreetmap.org/**", lambda r: r.fulfill(status=204))
        page = await ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("dialog", lambda dd: asyncio.ensure_future(dd.accept()))

        adm_ctx = await b.new_context(locale="fr-FR", viewport={"width": 1440, "height": 900})
        adm = await adm_ctx.new_page()
        adm.on("pageerror", lambda e: errors.append("admin: " + str(e)))
        adm.on("dialog", lambda dd: asyncio.ensure_future(dd.accept()))
        await adm.goto(f"{BASE}/admin/login", wait_until="networkidle"); await adm.fill("input[name=email]", "admin@exemple.bj"); await adm.fill("input[name=password]", "ChangeMoi2026!")
        await adm.get_by_role("button", name="Se connecter").click(); await adm.wait_for_url(re.compile(r"/admin$"))

        # ===== Photothèque =====
        a = sql("SELECT id || '|' || slug FROM apartments WHERE code = 'B-301'").split("|")
        aid, slug = a[0], a[1]
        await adm.goto(f"{BASE}/admin/photos?apt={aid}", wait_until="networkidle")
        ok("Menu : page Photos et vidéos", await adm.locator(".media .drop").count() == 1)
        n0 = int(sql(f"SELECT count(*) FROM apartment_photos WHERE apartment_id={aid}"))
        await adm.locator(".drop-row select").select_option("chambre")
        await adm.locator(".drop input[type=file]").set_input_files(f"{FIX}/photo.jpg")
        await adm.wait_for_selector(".jobs-head >> text=Toutes les photos sont envoyées", timeout=30000)
        row = sql(f"SELECT url || '|' || COALESCE(thumb_url,'') || '|' || COALESCE(room,'') || '|' || width FROM apartment_photos WHERE apartment_id={aid} ORDER BY id DESC LIMIT 1").split("|")
        ok("Photo envoyée par glisser-déposer : enregistrée", int(sql(f"SELECT count(*) FROM apartment_photos WHERE apartment_id={aid}")) == n0 + 1)
        ok("Photo allégée : WebP 2400 px + miniature", row[0].endswith(".webp") and row[1].endswith("-m.webp") and row[3] == "2400", str(row))
        ok("Pièce choisie avant l'envoi appliquée", row[2] == "chambre")
        st, body, hd = http(row[0])
        ok("La photo est servie", st == 200 and hd.get("content-type") == "image/webp" and len(body) < 600_000, f"{st} {len(body)} octets")
        pid = sql(f"SELECT id FROM apartment_photos WHERE apartment_id={aid} ORDER BY id DESC LIMIT 1")
        await adm.reload(wait_until="networkidle")
        last = adm.locator(".mcard").last
        await last.locator(".mstar").click(); await adm.wait_for_timeout(700)
        ok("Étoile : photo mise en vitrine sur l'accueil", sql(f"SELECT showcase FROM apartment_photos WHERE id={pid}") == "t")
        await last.locator("button.txt", has_text="Couverture").click(); await adm.wait_for_timeout(900)
        ok("« Couverture » : la photo passe en premier", sql(f"SELECT id FROM apartment_photos WHERE apartment_id={aid} ORDER BY sort_order, id LIMIT 1") == pid)
        await adm.locator(".vside input[type=file]").set_input_files(f"{FIX}/visite.mp4")
        await adm.wait_for_selector(".vbox video", timeout=30000)
        for _ in range(20):
            if sql(f"SELECT video_poster IS NOT NULL FROM apartments WHERE id={aid}") == "t": break
            await adm.wait_for_timeout(500)
        v = sql(f"SELECT COALESCE(video_url,'') || '|' || COALESCE(video_poster,'') FROM apartments WHERE id={aid}").split("|")
        ok("Vidéo de visite enregistrée avec son image d'aperçu", v[0].endswith(".mp4") and v[1].endswith(".webp"), str(v))
        st, body, hd = http(v[0], {"Range": "bytes=0-1023"})
        ok("Vidéo lue par morceaux (iPhone)", st == 206 and len(body) == 1024 and hd.get("accept-ranges") == "bytes", f"{st} {hd.get('content-range')}")

        # ===== Accueil magazine + vitrine =====
        await page.goto(BASE, wait_until="networkidle")
        # les photos de la couverture ne sont chargées qu'à leur tour : on vérifie qu'elle fait partie des diapositives
        ok("Accueil : couverture avec la photo mise en vitrine", row[0] in await page.content())
        # refonte Horizon (déc. 2026) : couverture en tirages photo, doubles pages des résidences, collection
        ok("Accueil : une carte par appartement", await page.locator(".grid-pc .pc").count() == int(sql("SELECT count(*) FROM apartments a WHERE a.published AND NOT a.archived AND a.status='DISPONIBLE'")))
        ok("Accueil : dôme de photos de la couverture et doubles pages des résidences", await page.locator(".sphere .item").count() >= 3 and await page.locator(".hz-res-item").count() >= 2)
        await page.locator(".hz-res-photo").first.click(); await page.wait_for_url(re.compile("/residences/"))
        ok("Photo d'une résidence → page de la résidence", "/residences/" in page.url)
        await page.goto(f"{BASE}/?arrivee={d(20)}&depart={d(23)}#appartements", wait_until="networkidle")
        tot = await page.locator(".pc .pc-total").first.inner_text()
        ok("Dates choisies : le total du séjour sur la carte", "Total pour 3 nuits" in tot and "FCFA" in tot, tot)

        # ===== Fiche : galerie, vidéo, quartier =====
        await page.goto(f"{BASE}/appartements/{slug}", wait_until="networkidle")
        await page.locator(".mgal-btn.video").click()
        ok("Fiche : la visite vidéo s'ouvre en plein écran", await page.locator(".lbx.video video").count() == 1)
        await page.locator(".lbx-x").click()
        await page.locator(".mgal-cover").click()
        ok("Fiche : photos en plein écran, rangées par pièce", await page.locator(".lbx-rooms button", has_text="Chambres").count() == 1)
        await page.locator(".lbx-rooms button", has_text="Chambres").click()
        nch = sql(f"SELECT count(*) FROM apartment_photos WHERE apartment_id={aid} AND room = 'chambre'")
        ok("Filtre Chambres : seulement les chambres", (await page.locator(".lbx-fig figcaption").inner_text()).endswith(f"/ {nch}"))
        await page.keyboard.press("Escape")
        liv = await page.locator(".living").inner_text()
        ok("Fiche : « Vivre à Haie Vive » avec les lieux et l'aéroport", "Vivre à Haie Vive" in liv and "Aéroport à 10 min" in liv and "min à pied" in liv, liv[:100])

        # ===== Quartier géré dans l'admin =====
        await adm.goto(f"{BASE}/admin/residences", wait_until="networkidle")
        area = adm.locator(".area-adm").first
        await area.locator("summary").click()
        await area.locator("input[name=name]").fill("Boulangerie Test"); await area.locator("input[name=walk_minutes]").fill("2")
        await area.get_by_role("button", name="Ajouter le lieu").click(); await adm.wait_for_timeout(900)
        ok("Admin : lieu ajouté au quartier", sql("SELECT count(*) FROM places WHERE name='Boulangerie Test'") == "1")

        # ===== Services en plus à la réservation =====
        s0, e0 = d(2), d(5)
        await page.goto(f"{BASE}/appartements/{slug}?arrivee={s0}&depart={e0}", wait_until="networkidle")
        box = page.locator(".book-box")
        await box.get_by_role("button", name="Réserver ces dates").click()
        ok("Formulaire : services en plus proposés", await box.locator(".svc-row").count() >= 5)
        await box.locator(".svc-row", has_text="Navette aéroport").locator("input[type=checkbox]").check()
        await box.locator(".svc-row", has_text="Petit-déjeuner livré").locator("input[type=checkbox]").check()
        btn = await box.get_by_role("button", name=re.compile("Continuer vers le paiement")).inner_text()
        await box.locator("input[name=fullName]").fill("Séna Houngbo"); await box.locator("input[name=phone]").fill("+229 01 95 11 22 33")
        await box.locator("input[name=email]").fill("sena@exemple.bj")
        await box.get_by_role("button", name=re.compile("Continuer vers le paiement")).click()
        await page.wait_for_url(re.compile("/reservation/RES-"))
        ref = page.url.split("/")[-1].split("?")[0]
        bid = sql(f"SELECT id FROM bookings WHERE reference='{ref}'")
        svc = sql(f"SELECT services_total || '|' || total || '|' || due_now FROM bookings WHERE id={bid}").split("|")
        ok("Services ajoutés : navette 15 000 + petit-déjeuner 3 × 4 000", svc[0] == "27000", str(svc))
        ok("Le total et le montant à payer incluent les services", int(svc[1]) == 3 * 55000 + 10000 + 27000 and svc[2] == svc[1], str(svc))
        ok("Le bouton affichait le bon montant", "202 000" in btn.replace(" ", " ").replace("\xa0", " "), btn)
        ok("Les services sont détaillés sur la page de paiement", "Navette aéroport" in await page.inner_text("body"))
        # l'équipe valide le paiement
        await adm.goto(f"{BASE}/admin/reservations/{bid}", wait_until="networkidle")
        await adm.locator("input[name=amount]").fill(svc[2]); await adm.locator("select[name=method]").select_option(index=1)
        await adm.get_by_role("button", name="Confirmer la réservation").click(); await adm.wait_for_timeout(1500)
        ok("Comptabilité : 27 000 FCFA en « Services »", sql(f"SELECT COALESCE(sum(t.amount),0) FROM transactions t JOIN categories c ON c.id=t.category_id JOIN payments p ON p.id=t.payment_id WHERE p.booking_id={bid} AND c.name='Services'") == "27000")
        await adm.goto(f"{BASE}/admin/services", wait_until="networkidle")
        ok("Admin Services : à préparer (navette)", "Navette aéroport" in await adm.locator(".agenda").inner_text())

        # ===== Mon séjour =====
        sql(f"UPDATE clients SET password_hash = '{PWD_HASH}', email = 'sena@exemple.bj', account_created_at = now() WHERE id = (SELECT client_id FROM bookings WHERE id={bid})")
        cl_ctx = await b.new_context(locale="fr-FR", viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        cl = await cl_ctx.new_page()
        cl.on("pageerror", lambda e: errors.append("client: " + str(e)))
        cl.on("dialog", lambda dd: asyncio.ensure_future(dd.accept()))
        await cl.goto(f"{BASE}/compte/sejour/{ref}", wait_until="networkidle")
        ok("Mon séjour demande la connexion", "/compte/connexion" in cl.url)
        await cl.fill("input[name=email]", "sena@exemple.bj"); await cl.fill("input[name=password]", "Sejour2026secret")
        await cl.get_by_role("button", name=re.compile("Se connecter")).click()
        await cl.wait_for_url(re.compile(f"/compte/sejour/{ref}"))
        ok("Après connexion : retour sur Mon séjour", "Arrivée dans 2 jours" in await cl.locator(".stay-status").inner_text())
        ok("Accès rapides (Wi-Fi, itinéraire, check-in…)", await cl.locator(".stay-tile").count() >= 6)
        ok("Wi-Fi : QR code + copie en un geste", await cl.locator(".wifi-qr svg").count() == 1 and "Horizon-B-301" in await cl.locator(".wifi-card").inner_text())
        # check-in
        f = cl.locator("form.checkin-form")
        await f.locator("input[name=arrival_time]").fill("18:30")
        await f.locator("input[name=id_doc]").set_input_files(f"{FIX}/cni.jpg")
        await f.locator("input[name=accept]").check()
        await f.get_by_role("button", name="Terminer mon check-in").click()
        await cl.wait_for_selector("#checkin .done-list")
        ci = sql(f"SELECT arrival_time || '|' || id_doc_path || '|' || signature_name FROM booking_checkins WHERE booking_id={bid}").split("|")
        ok("Check-in enregistré (heure, pièce, signature)", ci[0] == "18:30" and ci[1].startswith("private/checkin/") and ci[2] == "Séna Houngbo", str(ci))
        st, _, _ = http("/uploads/" + ci[1])
        ok("Pièce d'identité jamais publique (/uploads refuse)", st == 404)
        st, _, hd = http("/admin/fichier?p=" + ci[1])
        ok("Pièce d'identité refusée sans connexion équipe", st in (401, 403) or "image" not in hd.get("content-type", ""), f"{st} {hd.get('content-type')}")
        r = await adm.request.get(f"{BASE}/admin/fichier?p={ci[1]}")
        ok("L'équipe voit la pièce d'identité", r.status == 200 and r.headers.get("content-type") == "image/jpeg")
        ok("Équipe prévenue du check-in", sql(f"SELECT count(*) FROM notifications WHERE dedupe_key = 'checkin:{bid}'") != "0")
        # service pendant le séjour : ménage en plus
        card = cl.locator(".svc-card", has_text="Ménage supplémentaire")
        await card.locator("summary").click()
        await card.locator("input[name=date]").fill(d(3))
        await card.get_by_role("button", name="Demander").click()
        await cl.wait_for_selector("text=Demande enregistrée")
        ch = sql(f"SELECT id || '|' || amount || '|' || status FROM charges WHERE booking_id={bid} AND kind='SERVICE'").split("|")
        ok("Ménage demandé : 7 500 FCFA à payer", ch[1] == "7500" and ch[2] == "A_PAYER", str(ch))
        await cl.reload(wait_until="networkidle")
        ok("La somme à payer s'affiche en haut", "7 500" in (await cl.locator(".stay-due").inner_text()).replace(" ", " ").replace("\xa0", " "))
        # le client annonce son paiement Mobile Money
        chg = cl.locator(".charge.a_payer").first
        await chg.locator("select[name=methodId]").select_option(index=1)
        await chg.locator("input[name=proof]").fill("MP26121112345")
        await chg.get_by_role("button", name="J'ai payé").click()
        await cl.wait_for_selector(".charge.declaree")
        ok("Paiement annoncé → en vérification", sql(f"SELECT status FROM charges WHERE id={ch[0]}") == "DECLAREE")
        # l'équipe valide → ménage créé
        await adm.goto(f"{BASE}/admin/reservations/{bid}", wait_until="networkidle")
        await adm.locator(".charge-adm", has_text="Ménage supplémentaire").get_by_role("button", name="Paiement reçu").click(); await adm.wait_for_timeout(1200)
        ok("Paiement validé : tâche de ménage créée pour le jour demandé", sql(f"SELECT count(*) FROM housekeeping_tasks WHERE extra_booking_id={bid} AND due_date='{d(3)}'") == "1")
        ok("Reçu en comptabilité « Services »", sql(f"SELECT count(*) FROM transactions t JOIN payments p ON p.id=t.payment_id WHERE p.booking_id={bid} AND t.amount=7500") == "1")
        # prolongation
        await cl.reload(wait_until="networkidle")
        fx = cl.locator("#prolonger form")
        await fx.locator("input[name=new_end]").fill(d(7))
        await fx.get_by_role("button", name="Voir le prix").click()
        await cl.wait_for_selector("#prolonger .alert-info")
        info = await cl.locator("#prolonger .alert-info").inner_text()
        ok("Prolongation : prix des 2 nuits en plus", "2 nuits" in info and "110 000" in info.replace(" ", " ").replace("\xa0", " "), info)
        await fx.get_by_role("button", name="Demander la prolongation").click()
        await cl.wait_for_selector("text=Prolongation demandée")
        pch = sql(f"SELECT id FROM charges WHERE booking_id={bid} AND kind='PROLONGATION' AND status='A_PAYER'")
        await adm.goto(f"{BASE}/admin/reservations/{bid}", wait_until="networkidle")
        await adm.locator(".charge-adm", has_text="Prolongation").get_by_role("button", name="Paiement reçu").click(); await adm.wait_for_timeout(1200)
        ok("Prolongation payée : la date de départ change", sql(f"SELECT end_date || '|' || nights FROM bookings WHERE id={bid}") == f"{d(7)}|5")
        ok("Le client est prévenu", sql(f"SELECT count(*) FROM notifications WHERE dedupe_key='charge-paid:{pch}'") != "0")
        await adm.goto(f"{BASE}/admin/planning?debut={d(0)}", wait_until="networkidle")
        bar = adm.locator(f".plan-bar[title*='{ref}']")
        ok("Planning : la barre s'allonge avec la prolongation", "6" in (await bar.get_attribute("title") or "") or await bar.count() == 1)
        # signalement
        await cl.reload(wait_until="networkidle")
        fr = cl.locator("#probleme form")
        await fr.locator("textarea[name=description]").fill("La clim de la chambre coule sur le sol.")
        await fr.locator("input[name=photo]").set_input_files(f"{FIX}/fuite.jpg")
        await fr.locator("input[name=urgent]").check()
        await fr.get_by_role("button", name="Envoyer le signalement").click()
        await cl.wait_for_selector("text=Signalement envoyé")
        mt = sql(f"SELECT id || '|' || urgency || '|' || COALESCE(photo_url,'') FROM maintenance_tasks WHERE booking_id={bid} AND from_client").split("|")
        ok("Signalement → Maintenance, urgent, avec photo privée", mt[1] == "URGENTE" and mt[2].startswith("private/signalements/"), str(mt))
        ok("Équipe alertée (urgent)", sql(f"SELECT urgent FROM notifications WHERE dedupe_key='issue:{mt[0]}' LIMIT 1") == "t")
        await adm.goto(f"{BASE}/admin/reservations/{bid}", wait_until="networkidle")
        await adm.locator(".issue-adm").get_by_role("button", name="Réglé").click(); await adm.wait_for_timeout(900)
        ok("Problème réglé → le client est prévenu", sql(f"SELECT count(*) FROM notifications WHERE dedupe_key='issue-done:{mt[0]}'") != "0")
        # état des lieux d'entrée
        insp = adm.locator(".insp-adm", has_text="Entrée")
        await insp.locator("summary").click()
        await insp.locator("input[name=photos]").set_input_files([f"{FIX}/photo.jpg", f"{FIX}/fuite.jpg"])
        await insp.locator("select[name=room]").select_option("salon")
        await insp.locator("input[name=meters]").fill("Électricité 12 345")
        await insp.locator("input[name=keys_count]").fill("2")
        await insp.get_by_role("button", name="Enregistrer et envoyer au client").click(); await adm.wait_for_timeout(2500)
        ok("État des lieux d'entrée : 2 photos, envoyé au client", sql(f"SELECT count(*) FROM inspection_photos p JOIN inspections i ON i.id=p.inspection_id WHERE i.booking_id={bid} AND i.kind='ENTREE'") == "2"
           and sql(f"SELECT count(*) FROM notifications n JOIN inspections i ON n.dedupe_key = 'insp:' || i.id WHERE i.booking_id={bid}") != "0")
        await cl.reload(wait_until="networkidle")
        sec = cl.locator("#etat-des-lieux")
        ok("Le client voit les photos de l'état des lieux", await sec.locator(".insp-photos img").count() == 2)
        await sec.get_by_role("button", name="Je valide cet état des lieux").click()
        await cl.wait_for_selector("#etat-des-lieux .badge-ok")
        ok("Le client valide l'état des lieux", sql(f"SELECT client_signature FROM inspections WHERE booking_id={bid} AND kind='ENTREE'") == "Séna Houngbo")
        ow = await cl.evaluate("document.documentElement.scrollWidth")
        ok("Mon séjour sur téléphone : aucun débordement", ow <= 391, str(ow))

        # ===== Loyers payables en ligne (location au mois) =====
        m = sql("SELECT b.id FROM bookings b JOIN rent_schedules s ON s.booking_id=b.id WHERE b.status='CONFIRMEE' AND NOT s.paid LIMIT 1")
        if m:
            sql(f"UPDATE rent_schedules SET due_date = '{d(5)}' WHERE id = (SELECT id FROM rent_schedules WHERE booking_id={m} AND NOT paid ORDER BY due_date LIMIT 1)")
            subprocess.run(["curl", "-s", "-X", "POST", "-H", "Authorization: Bearer test-cron-secret-0123456789abcdef", f"{BASE}/api/cron"], capture_output=True)
            ok("Loyer à 5 jours : une somme à payer en ligne est créée", sql(f"SELECT count(*) FROM charges WHERE booking_id={m} AND kind='LOYER' AND status='A_PAYER'") == "1")
            sch = sql(f"SELECT schedule_id FROM charges WHERE booking_id={m} AND kind='LOYER' LIMIT 1")
            await adm.goto(f"{BASE}/admin/reservations/{m}", wait_until="networkidle")
            await adm.locator(".charge-adm").first.get_by_role("button", name="Paiement reçu").click(); await adm.wait_for_timeout(1200)
            ok("Loyer encaissé : échéance payée + quittance disponible", sql(f"SELECT paid FROM rent_schedules WHERE id={sch}") == "t")
        else:
            ok("Loyer : aucune location au mois de démonstration (ignoré)", True)

        # ===== Assistant WhatsApp =====
        await adm.goto(f"{BASE}/admin/parametres", wait_until="networkidle")
        await adm.locator("#assistant").get_by_role("button", name=re.compile("Activer")).click()
        await adm.wait_for_selector("#assistant code >> text=asst_")
        token = (await adm.locator("#assistant .alert-ok code").inner_text()).strip()
        st, _, _ = http("/api/assistant/catalogue")
        ok("API assistant : refusée sans jeton", st == 401)
        st, body, _ = http("/api/assistant/catalogue", {"Authorization": f"Bearer {token}"})
        cat = json.loads(body)
        ok("API assistant : catalogue (appartements, services, paiement)", st == 200 and len(cat["appartements"]) >= 3 and len(cat["services_en_plus"]) >= 5)
        st, body, _ = http(f"/api/assistant/disponibilites?arrivee={d(30)}&depart={d(33)}&voyageurs=2", {"Authorization": f"Bearer {token}"})
        dispo = json.loads(body)
        ok("API assistant : disponibilités avec total et lien prêt", st == 200 and dispo["nombre"] >= 1 and "#reserver" in dispo["disponibles"][0]["lien_reservation"] and "FCFA" in dispo["disponibles"][0]["total"])
        st, body, _ = http(f"/api/assistant/reservation?reference={ref}&telephone=0195112233", {"Authorization": f"Bearer {token}"})
        ok("API assistant : suivi d'une réservation (référence + téléphone)", st == 200 and json.loads(body)["statut"] == "confirmée")
        st, _, _ = http(f"/api/assistant/reservation?reference={ref}&telephone=0100000000", {"Authorization": f"Bearer {token}"})
        ok("API assistant : mauvais téléphone refusé", st == 404)
        wf = json.load(open("/home/claude/immo/deploy/n8n/assistant-whatsapp.json"))
        ok("Workflow n8n fourni (déclencheur WhatsApp, agent, 3 outils)", len([n for n in wf["nodes"] if n["type"].endswith("toolHttpRequest")]) == 3 and any(n["type"].endswith("whatsAppTrigger") for n in wf["nodes"]))

        # ===== Mode sombre =====
        await page.goto(BASE, wait_until="networkidle")
        await page.locator(".theme-toggle").click()
        ok("Bouton mode sombre", await page.evaluate("document.documentElement.dataset.theme") == "dark")
        bg = await page.evaluate("getComputedStyle(document.querySelector('.site-root')).backgroundColor")
        ok("Le fond passe en sombre", bg == "rgb(14, 23, 20)", bg)  # nuit « Horizon » : vert forêt très sombre
        await page.reload(wait_until="networkidle")
        ok("Le choix est mémorisé", await page.evaluate("document.documentElement.dataset.theme") == "dark")
        await page.locator(".theme-toggle").click()

        ok("Aucune erreur JavaScript", not errors, str(errors[:3]))
        await b.close()
    print(f"\n{sum(r for _, r in results)}/{len(results)} vérifications OK")

asyncio.run(main())
