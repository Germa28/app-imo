"""Tests phase 2 : sécurité, planning, blocages, réservation équipe, employés, maintenance, fiche, paiement en ligne."""
import asyncio, re, subprocess, json, time, hmac, hashlib, urllib.request
from playwright.async_api import async_playwright, expect

import datetime as _dt
# Les dates de ces tests ont été écrites le 8 décembre 2026 ; les données de démonstration sont relatives à aujourd'hui.
def S(iso):
    today = (_dt.datetime.now(_dt.UTC) + _dt.timedelta(hours=1)).date()
    return (_dt.date.fromisoformat(iso) + (today - _dt.date(2026, 12, 8))).isoformat()


BASE = "http://localhost:3200"
SH = "/home/claude/shots/p2-"
OWNER = ("admin@exemple.bj", "ChangeMoi2026!")
results = []
errors = []

def ok(name, cond, extra=""):
    results.append((name, bool(cond), extra))
    print(("✅" if cond else "❌"), name, extra)

def sql(q):
    return subprocess.run(["psql", "postgresql://immo:immo@localhost/immo", "-At", "-c", q], capture_output=True, text=True).stdout.strip()

def post(url, body=b"", headers=None):
    req = urllib.request.Request(url, data=body, headers=headers or {}, method="POST")
    try:
        with urllib.request.urlopen(req) as r: return r.status, r.read().decode()
    except urllib.error.HTTPError as e: return e.code, e.read().decode()

def signed_webhook(payload: dict, secret: str):
    raw = json.dumps(payload)
    t = int(time.time())
    sig = hmac.new(secret.encode(), f"{t}.{raw}".encode(), hashlib.sha256).hexdigest()
    return post(f"{BASE}/api/paiements/fedapay", raw.encode(), {"Content-Type": "application/json", "X-FEDAPAY-SIGNATURE": f"t={t},s={sig}"})

async def login(page, email, pw):
    await page.goto(f"{BASE}/admin/login", wait_until="networkidle")
    await page.fill("input[name=email]", email)
    await page.fill("input[name=password]", pw)
    await page.get_by_role("button", name="Se connecter").click()

async def pick_day(page, n):
    await page.locator(".book-box .cal-grid button.cal-day:not([disabled])", has_text=re.compile(rf"^{n}$")).first.click()

async def public_book(page, slug, d1, d2, name, phone):
    # d1, d2 : jours de décembre 2026 tels qu'écrits à l'origine, décalés à aujourd'hui
    a, b = S(f"2026-12-{d1:02d}"), S(f"2026-12-{d2:02d}")
    await page.goto(f"{BASE}/appartements/{slug}?arrivee={a}&depart={b}", wait_until="networkidle")
    await page.get_by_role("button", name="Réserver ces dates").click()
    await page.fill("input[name=fullName]", name)
    await page.fill("input[name=phone]", phone)
    await page.get_by_role("button", name=re.compile("Continuer vers le paiement")).click()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(locale="fr-FR", viewport={"width": 1366, "height": 900})
        page = await ctx.new_page()
        page.on("pageerror", lambda e: errors.append(f"pageerror {e}"))
        page.on("console", lambda m: errors.append(f"console {m.text}") if m.type == "error" else None)
        page.on("dialog", lambda d: asyncio.ensure_future(d.accept()))

        # ===== SÉCURITÉ =====
        for i in range(5):
            await login(page, "pirate@exemple.bj", f"faux{i}")
            await page.wait_for_selector("text=incorrect")
        await login(page, "pirate@exemple.bj", "encore")
        await page.wait_for_selector("text=Trop de tentatives", timeout=10000)
        ok("Connexion bloquée après 5 échecs", True)

        code, _ = post(f"{BASE}/api/paiements/fedapay", b'{"name":"transaction.approved","entity":{"id":1}}', {"X-FEDAPAY-SIGNATURE": "t=1,s=faux"})
        ok("Webhook à fausse signature rejeté", code == 400, f"HTTP {code}")

        await page.goto(f"{BASE}/admin/planning", wait_until="networkidle")
        ok("Administration inaccessible sans connexion", page.url.endswith("/admin/login"))

        # ===== PROPRIÉTAIRE =====
        await login(page, *OWNER)
        await page.wait_for_url(f"{BASE}/admin", wait_until="commit"); await page.wait_for_load_state("networkidle")

        # Planning + clic sur case libre -> réservation équipe payée sur place
        await page.goto(f"{BASE}/admin/planning", wait_until="networkidle")
        await page.screenshot(path=SH + "planning.png", full_page=True)
        b402 = sql("select id from apartments where code='B-402'")
        await page.locator(f'a[href="/admin/reservations/nouvelle?apt={b402}&debut={S('2026-12-10')}"]').click()
        await page.wait_for_url(re.compile("nouvelle"), wait_until="commit"); await page.wait_for_load_state("networkidle")
        ok("Clic sur le planning pré-remplit la réservation", await page.input_value("input[name=start]") == S('2026-12-10'))
        await page.get_by_role("button", name="Au mois / à l'année").click()
        await page.fill("input[name=months]", "2")
        await page.fill("input[name=fullName]", "Société Ambassade")
        await page.fill("input[name=phone]", "+229 01 50 50 50 50")
        await page.check("input[name=paid]")
        await page.screenshot(path=SH + "resa-equipe.png", full_page=True)
        await page.get_by_role("button", name="Créer la réservation").click()
        await page.wait_for_url(re.compile(r"/admin/reservations/\d+\?nouvelle=1"), wait_until="commit"); await page.wait_for_load_state("networkidle")
        ok("Réservation équipe payée → confirmée", "Confirmée" in await page.locator(".admin-top").inner_text())

        # Chevauchement refusé pour l'équipe
        await page.goto(f"{BASE}/admin/reservations/nouvelle?apt={b402}&debut={S('2026-12-20')}", wait_until="networkidle")
        await page.fill("input[name=end]", S('2026-12-22'))
        await page.fill("input[name=fullName]", "Doublon"); await page.fill("input[name=phone]", "+229 01 60 60 60 60")
        await page.get_by_role("button", name="Créer la réservation").click()
        await page.wait_for_selector("text=indiquez un prix", timeout=15000)
        ok("Message clair si l'appartement n'a pas de tarif à la nuit", True)
        await page.fill("input[name=unitPrice]", "30000")
        await page.get_by_role("button", name="Créer la réservation").click()
        await page.wait_for_selector("text=Dates indisponibles", timeout=15000)
        ok("Réservation équipe sur dates prises refusée", True, (await page.locator(".alert-bad").inner_text())[:110])
        ok("Formulaire conservé après refus", await page.input_value("input[name=fullName]") == "Doublon")

        # Blocage de dates
        a101 = sql("select id from apartments where code='A-101'")
        await page.goto(f"{BASE}/admin/planning", wait_until="networkidle")
        await page.select_option("select[name=apartmentId]", a101)
        await page.fill("input[name=start]", S('2026-12-16')); await page.fill("input[name=end]", S('2026-12-19'))
        await page.select_option("select[name=reason]", "USAGE_PERSONNEL")
        await page.get_by_role("button", name="Bloquer ces dates").click()
        await page.wait_for_selector("text=Dates bloquées. Elles", timeout=15000)
        ok("Blocage de dates enregistré", sql(f"select count(*) from availability_blocks where apartment_id={a101}") == "1")
        await page.select_option("select[name=apartmentId]", a101)
        await page.fill("input[name=start]", S('2026-12-12')); await page.fill("input[name=end]", S('2026-12-14'))
        await page.get_by_role("button", name="Bloquer ces dates").click()
        await page.wait_for_selector("text=Impossible", timeout=15000)
        ok("Blocage sur une réservation confirmée refusé", True, (await page.locator(".alert-bad").inner_text())[:100])

        # Le site public voit le blocage
        pub = await ctx.new_page()
        await pub.goto(f"{BASE}/appartements/studio-cocotiers-a101", wait_until="networkidle")
        busy = await pub.locator(".book-box .cal-day.busy").all_inner_texts()
        ok("Dates bloquées barrées sur le mini-site", all(str(int(S(x)[-2:])) in busy for x in ["2026-12-16", "2026-12-17", "2026-12-18"]), str(busy))
        await pub.screenshot(path=SH + "mini-site.png", full_page=True)

        # Archivage refusé si réservations à venir
        await page.goto(f"{BASE}/admin/appartements/{a101}", wait_until="networkidle")
        await page.get_by_role("button", name="Archiver l'appartement").click()
        await page.wait_for_selector("text=Impossible d'archiver", timeout=15000)
        ok("Archivage refusé avec réservations à venir", True)

        # Upload : faux fichier image refusé, vraie photo acceptée, réordonnancement
        open("/tmp/faux.jpg", "w").write("<script>alert(1)</script>")
        await page.goto(f"{BASE}/admin/photos?apt={a101}", wait_until="networkidle")
        await page.set_input_files(".drop input[type=file]", "/tmp/faux.jpg")
        await page.wait_for_selector("text=n'est pas une photo", timeout=15000)
        ok("Faux fichier image refusé", True)
        await page.set_input_files(".drop input[type=file]", "/home/claude/immo/uploads/demo/apt4-chambre.jpg")
        await page.wait_for_selector(".job.ok", timeout=15000); await asyncio.sleep(1)
        last = sql(f"select id from apartment_photos where apartment_id={a101} order by sort_order desc limit 1")
        await page.locator(".mcard").last.get_by_role("button", name="Avancer").click()
        await page.wait_for_load_state("networkidle"); await asyncio.sleep(1)
        order = sql(f"select string_agg(id::text, ',' order by sort_order) from apartment_photos where apartment_id={a101}").split(",")
        ok("Photo déplacée vers la gauche", order.index(last) == len(order) - 2, str(order))
        await page.screenshot(path=SH + "admin-apt.png", full_page=True)

        # Nouvelle résidence + modification
        await page.goto(f"{BASE}/admin/residences", wait_until="networkidle")
        side = page.locator(".split > .card.pad").last
        await side.locator("input[name=name]").fill("Villa Akpakpa")
        await side.locator("select[name=type]").select_option("VILLA")
        await side.locator("input[name=neighborhood]").fill("Akpakpa")
        await side.locator("textarea[name=description]").fill("Villa avec jardin et piscine.")
        await side.get_by_role("button", name="Créer").click()
        await page.wait_for_selector("text=Résidence ajoutée", timeout=15000)
        ok("Nouvelle résidence créée", sql("select count(*) from properties where name='Villa Akpakpa'") == "1")
        await page.reload(wait_until="networkidle")
        card = page.locator(".card.pad", has_text="Villa Akpakpa").first
        await card.locator("summary", has_text="Modifier la résidence").click()
        await card.locator("textarea[name=description]").fill("Villa avec jardin, piscine et parking pour 3 voitures.")
        await card.get_by_role("button", name="Enregistrer").click()
        await page.wait_for_selector("text=Résidence enregistrée", timeout=15000)
        ok("Description de résidence modifiée", "3 voitures" in sql("select description from properties where name='Villa Akpakpa'"))
        await page.screenshot(path=SH + "residences.png", full_page=True)

        # Fiche descriptive imprimable
        await pub.goto(f"{BASE}/fiche/f3-belvedere-301", wait_until="networkidle")
        ok("Fiche descriptive avec QR code", await pub.locator(".f-qr svg").count() == 1)
        await pub.screenshot(path=SH + "fiche.png", full_page=True)
        await pub.pdf(path="/home/claude/shots/fiche-F3-Belvedere.pdf", format="A4", print_background=True)

        # Maintenance avec blocage puis clôture -> dépense
        await page.goto(f"{BASE}/admin/maintenance", wait_until="networkidle")
        b301 = sql("select id from apartments where code='B-301'")
        await page.select_option("select[name=apartmentId]", b301)
        await page.fill("textarea[name=description]", "Remplacement du chauffe-eau")
        await page.fill("input[name=planned]", S('2027-02-10'))
        await page.fill("input[name=cost]", "85000")
        await page.select_option("select[name=blockDays]", "3")
        await page.get_by_role("button", name="Enregistrer").click()
        await page.wait_for_selector("text=Intervention enregistrée", timeout=15000)
        ok("Intervention avec blocage de 3 jours", sql(f"select end_date - start_date from availability_blocks where apartment_id={b301}") == "3")
        await page.reload(wait_until="networkidle")
        await page.fill("input[name=cost][aria-label]", "92000")
        await page.get_by_role("button", name="Terminée").click()
        await page.wait_for_load_state("networkidle"); await asyncio.sleep(1)
        ok("Clôture → dépense de l'appartement", sql(f"select amount from transactions where maintenance_id is not null and apartment_id={b301}") == "92000")

        # ===== EMPLOYÉ =====
        await page.goto(f"{BASE}/admin/employes", wait_until="networkidle")
        side = page.locator(".split > .card.pad").last
        await side.locator("input[name=name]").fill("Rachida Agent")
        await side.locator("input[name=email]").fill("rachida@exemple.bj")
        await side.locator("select[name=roleId]").select_option(label="Agent de réservation")
        await side.get_by_role("button", name="Créer le compte").click()
        await page.wait_for_selector(".alert-ok code", timeout=15000)
        temp = (await page.locator(".alert-ok code").inner_text()).strip()
        ok("Compte employé créé avec mot de passe provisoire", len(temp) >= 12, temp)
        owner_opts = await page.locator("select[name=roleId] option", has_text="Administrateur").count()
        ok("Rôle Administrateur non attribuable", owner_opts == 0)
        await page.screenshot(path=SH + "employes.png", full_page=True)

        emp = await b.new_context(locale="fr-FR", viewport={"width": 1366, "height": 900})
        ep = await emp.new_page()
        await login(ep, "rachida@exemple.bj", temp)
        await ep.wait_for_url(re.compile("/admin/compte"), wait_until="commit"); await ep.wait_for_load_state("networkidle")
        ok("Employé forcé à changer son mot de passe", "/admin/compte" in ep.url)
        await ep.goto(f"{BASE}/admin/planning", wait_until="networkidle")
        ok("Employé bloqué tant que le mot de passe n'est pas changé", "/admin/compte" in ep.url)
        await ep.evaluate("document.querySelector('input[name=next]').removeAttribute('minlength')")
        await ep.fill("input[name=current]", temp); await ep.fill("input[name=next]", "court"); await ep.fill("input[name=confirm]", "court")
        await ep.get_by_role("button", name="Changer le mot de passe").click()
        await ep.wait_for_selector(".alert-bad", timeout=10000)
        ok("Mot de passe trop court refusé par le serveur", "10 caractères" in await ep.locator(".alert-bad").inner_text())
        await ep.fill("input[name=current]", temp); await ep.fill("input[name=next]", "Rachida2026Cotonou"); await ep.fill("input[name=confirm]", "Rachida2026Cotonou")
        await ep.get_by_role("button", name="Changer le mot de passe").click()
        await ep.wait_for_url(f"{BASE}/admin", wait_until="commit"); await ep.wait_for_load_state("networkidle")
        nav = await ep.locator(".admin-side nav").inner_text()
        ok("Menu employé limité à ses droits", "Planning" in nav and "Finances" not in nav and "Employés" not in nav and "Paramètres" not in nav, nav.replace("\n", " | "))
        await ep.goto(f"{BASE}/admin/parametres", wait_until="networkidle")
        ok("Employé redirigé hors des paramètres", "refus=1" in ep.url)
        await ep.screenshot(path=SH + "employe-dashboard.png", full_page=True)

        # Le propriétaire désactive l'employé → session coupée immédiatement
        await page.reload(wait_until="networkidle")
        row = page.locator("tr", has_text="rachida@exemple.bj")
        await row.locator("summary").click()
        await row.locator("input[name=active]").uncheck()
        await row.get_by_role("button", name="Enregistrer").click()
        await page.wait_for_selector("text=doit se reconnecter", timeout=15000)
        await ep.goto(f"{BASE}/admin/planning", wait_until="networkidle")
        ok("Employé désactivé immédiatement déconnecté", "/admin/login" in ep.url)

        # ===== PAIEMENT EN LIGNE =====
        await page.goto(f"{BASE}/admin/parametres", wait_until="networkidle")
        await page.fill("input[name=secret_key]", "sk_sandbox_TESTKEY123456")
        await page.fill("input[name=webhook_secret]", "wh_sandbox_SECRET987")
        await page.check("input[name=enabled]")
        await page.locator(".card.pad", has_text="Paiement en ligne automatique").get_by_role("button", name="Enregistrer").click()
        await page.wait_for_selector("text=Paiement en ligne activé.", timeout=15000)
        enc = sql("select secret_key_enc from payment_gateway")
        ok("Clé API chiffrée en base", enc.startswith("v1:") and "TESTKEY" not in enc)
        await page.screenshot(path=SH + "parametres-paiement.png", full_page=True)

        # Anti-spam : 3e réservation en attente avec le même numéro refusée
        cl = await b.new_context(locale="fr-FR", viewport={"width": 1280, "height": 900})
        cp = await cl.new_page()
        await public_book(cp, "f3-belvedere-301", 9, 11, "Spam Test", "+229 01 77 77 77 77")
        await cp.wait_for_url(re.compile("/reservation/RES-"), wait_until="commit"); await cp.wait_for_load_state("networkidle")
        await public_book(cp, "f3-belvedere-301", 14, 16, "Spam Test", "+229 01 77 77 77 77")
        await cp.wait_for_url(re.compile("/reservation/RES-"), wait_until="commit"); await cp.wait_for_load_state("networkidle")
        await public_book(cp, "f3-belvedere-301", 18, 20, "Spam Test", "+229 01 77 77 77 77")
        await cp.wait_for_selector("text=déjà des réservations en attente", timeout=15000)
        ok("3e réservation non payée du même numéro refusée", True)

        # Paiement en ligne complet : réservation → FedaPay → retour vérifié
        await public_book(cp, "f2-cocotiers-a203", 9, 11, "Awa Hounkpè", "+229 01 88 88 88 88")
        await cp.wait_for_url(re.compile("/reservation/RES-"), wait_until="commit"); await cp.wait_for_load_state("networkidle")
        ref = cp.url.rsplit("/", 1)[1]
        await cp.screenshot(path=SH + "paiement-en-ligne.png", full_page=True)
        await cp.get_by_role("button", name=re.compile("en ligne")).click()
        await cp.wait_for_url(re.compile("localhost:3999/checkout"), wait_until="commit")
        ok("Redirection vers la page de paiement FedaPay", "3999/checkout" in cp.url)
        await cp.click("#ok")
        await cp.wait_for_url(re.compile(rf"/reservation/{ref}\?retour=1"), wait_until="commit"); await cp.wait_for_load_state("networkidle")
        status = await cp.locator(".pay-amount small").inner_text()
        ok("Retour de FedaPay vérifié → réservation confirmée", "confirmée" in status.lower(), status)
        tx = sql(f"select provider_tx_id from bookings where reference='{ref}'")
        ok("Paiement inscrit au grand livre", sql(f"select count(*) from transactions t join payments p on p.id=t.payment_id where p.provider_tx_id='{tx}'") != "0")

        code, _ = signed_webhook({"name": "transaction.approved", "entity": {"id": int(tx)}}, "wh_sandbox_SECRET987")
        ok("Webhook rejoué : pas de double encaissement", code == 200 and sql(f"select count(*) from payments where provider_tx_id='{tx}'") == "1",
           sql("select outcome from gateway_events order by id desc limit 1"))

        # Client qui ferme son navigateur après avoir payé : le webhook seul confirme
        await public_book(cp, "studio-cocotiers-a101", 24, 27, "Paul Dossa", "+229 01 99 99 99 99")
        await cp.wait_for_url(re.compile("/reservation/RES-"), wait_until="commit"); await cp.wait_for_load_state("networkidle")
        ref2 = cp.url.rsplit("/", 1)[1]
        await cp.get_by_role("button", name=re.compile("en ligne")).click()
        await cp.wait_for_url(re.compile("localhost:3999/checkout"), wait_until="commit")
        tx2 = sql(f"select provider_tx_id from bookings where reference='{ref2}'")
        code, _ = signed_webhook({"name": "transaction.approved", "entity": {"id": int(tx2)}}, "wh_sandbox_SECRET987")
        ok("Webhook avant paiement réel : rien n'est confirmé", sql(f"select status from bookings where reference='{ref2}'") == "EN_ATTENTE_PAIEMENT",
           sql("select outcome from gateway_events order by id desc limit 1"))
        post(f"http://localhost:3999/force/{tx2}/approved")
        code, _ = signed_webhook({"name": "transaction.approved", "entity": {"id": int(tx2)}}, "wh_sandbox_SECRET987")
        ok("Webhook après paiement → réservation confirmée", sql(f"select status from bookings where reference='{ref2}'") == "CONFIRMEE")

        # Mobile : planning
        m = await b.new_context(locale="fr-FR", viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        mp = await m.new_page()
        await login(mp, *OWNER)
        await mp.wait_for_url(f"{BASE}/admin", wait_until="commit"); await mp.wait_for_load_state("networkidle")
        await mp.goto(f"{BASE}/admin/planning", wait_until="networkidle")
        ow = await mp.evaluate("document.documentElement.scrollWidth")
        ok("Planning mobile sans débordement de page", ow <= 392, f"{ow}px")
        await mp.screenshot(path=SH + "planning-mobile.png")

        await page.goto(f"{BASE}/admin/journal", wait_until="networkidle")
        await page.screenshot(path=SH + "journal.png", full_page=True)
        await page.goto(f"{BASE}/admin/planning", wait_until="networkidle")
        await page.screenshot(path=SH + "planning-fin.png", full_page=True)
        await b.close()

    print("\nErreurs navigateur :", [e for e in errors if "favicon" not in e and "401" not in e])
    print(f"\n{sum(1 for r in results if r[1])}/{len(results)} vérifications réussies")

asyncio.run(main())
