"""Tests phase 3 : comptes clients, recherche, refonte (mobile)."""
import asyncio, re, subprocess
from playwright.async_api import async_playwright

import datetime as _dt
# Les dates de ces tests ont été écrites le 8 décembre 2026 ; les données de démonstration sont relatives à aujourd'hui.
def S(iso):
    today = (_dt.datetime.now(_dt.UTC) + _dt.timedelta(hours=1)).date()
    return (_dt.date.fromisoformat(iso) + (today - _dt.date(2026, 12, 8))).isoformat()


BASE = "http://localhost:3200"
SH = "/home/claude/shots/v3-"
results, errors = [], []

def ok(name, cond, extra=""):
    results.append((name, bool(cond))); print(("✅" if cond else "❌"), name, extra)

def sql(q):
    return subprocess.run(["psql", "postgresql://immo:immo@localhost/immo", "-At", "-c", q], capture_output=True, text=True).stdout.strip()

async def pick_day(page, n):
    await page.locator(".book-box .cal-grid button.cal-day:not([disabled])", has_text=re.compile(rf"^{n}$")).first.click()

async def settle(page, pattern):
    await page.wait_for_url(re.compile(pattern), wait_until="commit", timeout=20000); await page.wait_for_load_state("networkidle")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(locale="fr-FR", viewport={"width": 1366, "height": 900})
        page = await ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("dialog", lambda d: asyncio.ensure_future(d.accept()))

        # --- Recherche par dates : A-101 est pris du 11 au 15 décembre ---
        await page.goto(f"{BASE}/?arrivee={S('2026-12-12')}&depart={S('2026-12-14')}#appartements", wait_until="networkidle")
        names = await page.locator(".pc h3").all_inner_texts()
        ok("Recherche par dates exclut les appartements occupés", "Studio Cocotiers" not in names and len(names) >= 1, str(names))
        await page.goto(f"{BASE}/?sejour=mois&voyageurs=4#appartements", wait_until="networkidle")
        names = await page.locator(".pc h3").all_inner_texts()
        ok("Filtre au mois + 4 voyageurs", names == ["F3 Belvédère"], str(names))
        await page.screenshot(path=SH + "recherche.png", full_page=True)

        # --- Inscription ---
        await page.goto(f"{BASE}/compte", wait_until="networkidle")
        ok("Espace client protégé", "/compte/connexion" in page.url)
        await page.goto(f"{BASE}/compte/inscription", wait_until="networkidle")
        await page.fill("input[name=fullName]", "Aïcha Dossou")
        await page.fill("input[name=phone]", "+229 01 61 61 61 61")
        await page.fill("input[name=email]", "aicha@exemple.bj")
        await page.fill("input[name=password]", "Aicha2026Cotonou")
        await page.get_by_role("button", name="Créer mon compte").click()
        await settle(page, r"/compte\?bienvenue=1")
        ok("Inscription → espace client", "Bonjour Aïcha" in await page.inner_text("h1"))
        ok("Mot de passe haché en base", sql("select password_hash from clients where email='aicha@exemple.bj'").startswith("$2"))

        # --- Réservation sous compte ---
        await page.goto(f"{BASE}/appartements/f3-belvedere-301?arrivee={S('2026-12-16')}&depart={S('2026-12-19')}", wait_until="networkidle")
        bd = await page.locator(".breakdown").inner_text()
        ok("Dates de la recherche reprises dans le calendrier", "3 nuits" in bd, bd.replace("\n", " | ")[:80])
        await page.get_by_role("button", name="Réserver ces dates").click()
        ok("Nom prérempli depuis le compte", await page.input_value("input[name=fullName]") == "Aïcha Dossou")
        await page.get_by_role("button", name=re.compile("Continuer vers le paiement")).click()
        await settle(page, r"/reservation/RES-")
        ref1 = page.url.rsplit("/", 1)[1]
        ok("Réservation rattachée au compte", "dans votre espace client" in await page.inner_text("body"))
        n_clients = sql("select count(*) from clients where email='aicha@exemple.bj'")
        ok("Pas de doublon de fiche client", n_clients == "1", n_clients)

        await page.goto(f"{BASE}/compte", wait_until="networkidle")
        ok("Réservation visible dans « À payer »", ref1 in await page.inner_text(".acct-layout"))
        await page.screenshot(path=SH + "compte.png", full_page=True)

        # Annulation par le client
        await page.locator("article.pass", has_text=ref1).get_by_role("button", name="Annuler").click()
        await page.wait_for_load_state("networkidle"); await asyncio.sleep(1)
        ok("Annulation par le client libère les dates", sql(f"select status from bookings where reference='{ref1}'") == "ANNULEE")

        # Nouvelle réservation pour l'onglet « à payer »
        await page.goto(f"{BASE}/appartements/f3-belvedere-301?arrivee={S('2026-12-16')}&depart={S('2026-12-19')}", wait_until="networkidle")
        await page.get_by_role("button", name="Réserver ces dates").click()
        await page.get_by_role("button", name=re.compile("Continuer vers le paiement")).click()
        await settle(page, r"/reservation/RES-")
        ok("Dates libérées → nouvelle réservation possible", True)

        # --- Profil ---
        await page.goto(f"{BASE}/compte/profil", wait_until="networkidle")
        await page.fill("input[name=fullName]", "Aïcha D. Dossou")
        await page.locator(".settings-row", has_text="Informations personnelles").get_by_role("button", name="Enregistrer").click()
        await page.wait_for_selector("text=Profil enregistré", timeout=10000)
        ok("Profil modifié", sql("select full_name from clients where email='aicha@exemple.bj'") == "Aïcha D. Dossou")
        await page.screenshot(path=SH + "profil.png", full_page=True)

        # --- Séparation des sessions : un client n'entre pas dans l'administration ---
        await page.goto(f"{BASE}/admin", wait_until="networkidle")
        ok("Session client refusée dans l'administration", "/admin/login" in page.url)

        # --- Réservation anonyme puis création de compte depuis la page de paiement ---
        anon = await b.new_context(locale="fr-FR", viewport={"width": 1366, "height": 900})
        ap = await anon.new_page()
        await ap.goto(f"{BASE}/appartements/f2-cocotiers-a203?arrivee={S('2026-12-09')}&depart={S('2026-12-11')}", wait_until="networkidle")
        await ap.get_by_role("button", name="Réserver ces dates").click()
        await ap.fill("input[name=fullName]", "Koffi Agbo"); await ap.fill("input[name=phone]", "+229 01 62 62 62 62")
        await ap.get_by_role("button", name=re.compile("Continuer vers le paiement")).click()
        await settle(ap, r"/reservation/RES-")
        ref2 = ap.url.rsplit("/", 1)[1]
        await ap.get_by_role("link", name="Créer mon compte").last.click()
        await settle(ap, r"/compte/inscription\?ref=")
        ok("Inscription préremplie (nom seulement)", await ap.input_value("input[name=fullName]") == "Koffi Agbo" and await ap.input_value("input[name=phone]") == "")
        await ap.fill("input[name=phone]", "01 62 62 62 62")
        await ap.fill("input[name=email]", "koffi@exemple.bj"); await ap.fill("input[name=password]", "Koffi2026Cotonou")
        await ap.get_by_role("button", name="Créer mon compte").click()
        await settle(ap, rf"/reservation/{ref2}")
        ok("Réservation rattachée à l'inscription (même téléphone)", "dans votre espace client" in await ap.inner_text("body"))

        # Rattachement avec un mauvais téléphone refusé
        anon2 = await b.new_context(locale="fr-FR"); bp = await anon2.new_page()
        await bp.goto(f"{BASE}/appartements/f3-belvedere-301?arrivee={S('2026-12-09')}&depart={S('2026-12-11')}", wait_until="networkidle")
        await bp.get_by_role("button", name="Réserver ces dates").click()
        await bp.fill("input[name=fullName]", "Autre Personne"); await bp.fill("input[name=phone]", "+229 01 63 63 63 63")
        await bp.get_by_role("button", name=re.compile("Continuer vers le paiement")).click()
        await settle(bp, r"/reservation/RES-")
        ref3 = bp.url.rsplit("/", 1)[1]
        await page.goto(f"{BASE}/compte", wait_until="networkidle")
        await page.fill("aside input[name=reference]", ref3); await page.fill("aside input[name=phone]", "+229 01 61 61 61 61")
        await page.get_by_role("button", name="Ajouter").click()
        await page.wait_for_selector(".alert-bad", timeout=10000)
        ok("Rattachement avec un autre téléphone refusé", "ne correspond pas" in await page.locator(".alert-bad").inner_text())
        ok("La réservation d'autrui n'a pas changé de compte", sql(f"select c.email is null from bookings b join clients c on c.id=b.client_id where b.reference='{ref3}'") == "t")

        # --- Connexion : erreurs, limitation, mot de passe oublié via l'équipe ---
        await page.locator("form", has=page.get_by_role("button", name="Déconnexion")).get_by_role("button").click()
        await settle(page, r"localhost:3200/$")
        for i in range(5):
            await page.goto(f"{BASE}/compte/connexion", wait_until="networkidle")
            await page.fill("input[name=email]", "aicha@exemple.bj"); await page.fill("input[name=password]", f"faux{i}")
            await page.get_by_role("button", name="Se connecter").click()
            await page.wait_for_selector(".alert-bad", timeout=10000)
        await page.fill("input[name=password]", "Aicha2026Cotonou")
        await page.get_by_role("button", name="Se connecter").click()
        await page.wait_for_selector("text=Trop de tentatives", timeout=10000)
        ok("Connexion client bloquée après 5 échecs", True)
        sql("delete from login_attempts")

        adm = await (await b.new_context(locale="fr-FR", viewport={"width": 1366, "height": 900})).new_page()
        await adm.goto(f"{BASE}/admin/login"); await adm.fill("input[name=email]", "admin@exemple.bj"); await adm.fill("input[name=password]", "ChangeMoi2026!")
        await adm.get_by_role("button", name="Se connecter").click(); await settle(adm, r"/admin$")
        await adm.goto(f"{BASE}/admin/clients?comptes=on", wait_until="networkidle")
        await adm.screenshot(path=SH + "admin-clients.png", full_page=True)
        row = adm.locator("tr", has_text="aicha@exemple.bj")
        await row.locator("summary").click()
        await row.get_by_role("button", name="Mot de passe oublié").click()
        await adm.wait_for_selector(".alert-ok code", timeout=10000)
        temp = (await adm.locator(".alert-ok code").inner_text()).strip()
        ok("Équipe : mot de passe provisoire client", len(temp) >= 12, temp)
        await page.goto(f"{BASE}/compte/connexion", wait_until="networkidle")
        await page.fill("input[name=email]", "aicha@exemple.bj"); await page.fill("input[name=password]", temp)
        await page.get_by_role("button", name="Se connecter").click()
        await settle(page, r"/compte$")
        ok("Connexion avec le mot de passe provisoire", "Bonjour" in await page.inner_text("h1"))

        # --- Mobile ---
        m = await b.new_context(locale="fr-FR", viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        mp = await m.new_page()
        await mp.goto(f"{BASE}/compte/connexion"); await mp.fill("input[name=email]", "koffi@exemple.bj"); await mp.fill("input[name=password]", "Koffi2026Cotonou")
        await mp.get_by_role("button", name="Se connecter").click(); await settle(mp, r"/compte$")
        bad = []
        for path in ["/", "/?arrivee=2026-12-12&depart=2026-12-14", "/compte", "/compte/profil", "/appartements/f3-belvedere-301", f"/reservation/{ref2}", "/compte/inscription"]:
            await mp.goto(BASE + path, wait_until="networkidle")
            w = await mp.evaluate("document.documentElement.scrollWidth")
            if w > 391: bad.append((path, w))
        ok("Aucun débordement sur mobile", not bad, str(bad))
        await mp.goto(f"{BASE}/", wait_until="networkidle"); await mp.screenshot(path=SH + "m-home.png", full_page=True)
        await mp.goto(f"{BASE}/compte", wait_until="networkidle"); await mp.screenshot(path=SH + "m-compte.png", full_page=True)
        await b.close()

    print("\nErreurs navigateur :", [e for e in errors if "favicon" not in e])
    print(f"{sum(1 for r in results if r[1])}/{len(results)} vérifications réussies")

asyncio.run(main())
