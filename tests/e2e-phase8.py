"""Tests phase 8 : catégories de l'accueil (type, résidence, durée) et branchement réservation → planning."""
import asyncio, re, subprocess, datetime as dt
from playwright.async_api import async_playwright

BASE = "http://localhost:3200"
results, errors = [], []
def ok(name, cond, extra=""):
    results.append((name, bool(cond))); print(("✅" if cond else "❌"), name, extra)
def sql(q):
    return subprocess.run(["psql", "postgresql://immo:immo@localhost/immo", "-At", "-c", q], capture_output=True, text=True).stdout.strip()
def d(n): return ((dt.datetime.now(dt.UTC) + dt.timedelta(hours=1)).date() + dt.timedelta(days=n)).isoformat()
PUB = "a.published AND NOT a.archived AND a.status='DISPONIBLE'"
J = "FROM apartments a JOIN buildings b ON b.id=a.building_id JOIN properties p ON p.id=b.property_id"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(locale="fr-FR", viewport={"width": 1366, "height": 900})
        await ctx.route("https://tile.openstreetmap.org/**", lambda r: r.fulfill(status=204))
        page = await ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        cards = lambda: page.locator(".grid-pc .pc").count()

        # ===== Catégories =====
        await page.goto(BASE, wait_until="networkidle")
        total = await cards()
        # refonte Horizon (déc. 2026) : la collection montre une carte par appartement publié, et chaque résidence a sa double page
        ok("Accueil : une carte par appartement et une double page par résidence",
           total == int(sql(f"SELECT count(*) {J} WHERE {PUB}")) and await page.locator(".hz-res-item").count() == int(sql(f"SELECT count(DISTINCT p.id) {J} WHERE {PUB}")))
        await page.locator(".facet[aria-label='Type'] button", has_text="F2").click()
        n = await cards(); exp = sql(f"SELECT count(*) {J} WHERE {PUB} AND a.type='F2'")
        names = await page.locator(".grid-pc .pc h3").all_inner_texts()
        ok("Type F2 : seulement les F2", str(n) == exp, f"{n}/{exp} {names}")
        ok("Le type est dans l'adresse", "type=F2" in page.url)
        res = sql(f"SELECT p.name {J} WHERE {PUB} AND a.type='F2' ORDER BY p.name LIMIT 1")
        await page.locator(".facet[aria-label='Résidence'] button", has_text=res).click()
        n = await cards(); exp = sql(f"SELECT count(*) {J} WHERE {PUB} AND a.type='F2' AND p.name='{res}'")
        ok("Type + résidence se cumulent", str(n) == exp, f"{n}/{exp}")
        await page.locator(".facet-reset").click()
        ok("Effacer les filtres : tout revient", await cards() == total)
        await page.goto(f"{BASE}/?lieu={res}#appartements", wait_until="networkidle"); await page.wait_for_timeout(600)
        n = await cards(); exp = sql(f"SELECT count(*) {J} WHERE {PUB} AND p.name='{res}'")
        ok("Lien d'une résidence (?lieu=) : filtre la grille", str(n) == exp, f"{n}/{exp}")
        await page.locator(".facet-reset").click()
        await page.locator(".facet[aria-label='Durée'] button", has_text="À la nuit").click()
        n = await cards(); exp = sql(f"SELECT count(*) {J} WHERE {PUB} AND a.allow_short AND a.nightly_price IS NOT NULL")
        ok("Durée À la nuit : seulement la courte durée", str(n) == exp, f"{n}/{exp}")
        await page.get_by_role("tab", name=re.compile("^Libre ce soir")).click()
        pills = await page.locator(".grid-pc .st-pill").all_inner_texts()
        ok("À la nuit + Libre ce soir : tous libres ce soir", all("Libre ce soir" in x for x in pills), str(pills))
        await page.goto(BASE + "/?type=F3&duree=mois", wait_until="networkidle")
        ok("Lien partagé : les filtres sont rétablis", (await page.locator(".facet[aria-label='Type'] button.on").inner_text()).startswith("F3")
           and "Au mois" in await page.locator(".facet[aria-label='Durée'] button.on").inner_text())
        await page.goto(BASE + "/?vue=au-mois", wait_until="networkidle")
        ok("Ancien lien ?vue=au-mois toujours compris", "Au mois" in await page.locator(".facet[aria-label='Durée'] button.on").inner_text())
        # mise en page éditoriale : titres et onglets alignés sur la même marge gauche que la grille
        al = await page.evaluate("getComputedStyle(document.querySelector('.results-head')).textAlign")
        bx = await page.locator(".tabs-bar").bounding_box(); gx = await page.locator(".grid-pc").bounding_box()
        ok("Titre des résultats et onglets alignés sur la grille", al in ("left", "start") and abs(bx["x"] - gx["x"]) < 4, f"{al} {bx['x']} {gx['x']}")

        # ===== Réservation sur le site → planning =====
        a = sql("SELECT id || '|' || slug FROM apartments WHERE code = 'A-101'").split("|")
        s, e = d(45), d(47)
        await page.goto(f"{BASE}/appartements/{a[1]}?arrivee={s}&depart={e}", wait_until="networkidle")
        box = page.locator(".book-box")
        await box.get_by_role("button", name="Réserver ces dates").click()
        await box.locator("input[name=fullName]").fill("Koffi Planning"); await box.locator("input[name=phone]").fill("+229 01 96 00 11 22")
        await box.get_by_role("button", name=re.compile("Continuer vers le paiement")).click()
        await page.wait_for_url(re.compile("/reservation/RES-"))
        ref = page.url.split("/")[-1].split("?")[0]
        bid = sql(f"SELECT id FROM bookings WHERE reference='{ref}'")

        adm = await (await b.new_context(locale="fr-FR", viewport={"width": 1440, "height": 900})).new_page()
        await adm.goto(f"{BASE}/admin/login", wait_until="networkidle"); await adm.fill("input[name=email]", "admin@exemple.bj"); await adm.fill("input[name=password]", "ChangeMoi2026!")
        await adm.get_by_role("button", name="Se connecter").click(); await adm.wait_for_url(re.compile(r"/admin$"))
        await adm.goto(f"{BASE}/admin/planning?debut={d(43)}", wait_until="networkidle")
        bar = adm.locator(f".plan-bar[title*='{ref}']")
        ok("Réservation du site visible tout de suite dans le planning (en attente)", await bar.count() == 1 and "bar-wait" in (await bar.get_attribute("class")))
        await adm.goto(f"{BASE}/admin", wait_until="networkidle")
        ok("Tableau de bord : la réservation apparaît dans « Réservations à traiter »", ref in await adm.inner_text("body"))
        # les dates sont bloquées côté site pendant l'attente
        await page.goto(f"{BASE}/?arrivee={s}&depart={e}", wait_until="networkidle")
        grid = await page.locator(".grid-pc").inner_text() if await page.locator(".grid-pc").count() else ""
        ok("Pendant l'attente : l'appartement n'est plus proposé sur ces dates", "Studio Cocotiers" not in grid)

        await adm.goto(f"{BASE}/admin/reservations/{bid}", wait_until="networkidle")
        await adm.locator("input[name=amount]").fill(sql(f"SELECT due_now FROM bookings WHERE id={bid}"))
        await adm.locator("select[name=method]").select_option(index=1)
        await adm.get_by_role("button", name="Confirmer la réservation").click()
        await adm.wait_for_timeout(1500)
        await adm.goto(f"{BASE}/admin/planning?debut={d(43)}", wait_until="networkidle")
        bar = adm.locator(f".plan-bar[title*='{ref}']")
        ok("Après paiement : la barre passe en confirmée", await bar.count() == 1 and "bar-ok" in (await bar.get_attribute("class")))
        await adm.goto(f"{BASE}/admin", wait_until="networkidle")
        ok("Tableau de bord : 4 cartes séparées, sans arc de couleur", await adm.locator(".kpis > .kpi").count() == 4
           and await adm.evaluate("getComputedStyle(document.querySelector('.kpi'), '::after').content") in ("none", "normal"))

        # un blocage fait dans l'admin apparaît dans le planning et ferme le site
        aid = a[0]
        sql(f"INSERT INTO availability_blocks (apartment_id, start_date, end_date, reason) VALUES ({aid}, '{d(50)}', '{d(52)}', 'TRAVAUX')")
        await adm.goto(f"{BASE}/admin/planning?debut={d(48)}", wait_until="networkidle")
        ok("Blocage visible dans le planning", await adm.locator(".plan-bar.bar-block").count() >= 1)
        sql(f"DELETE FROM availability_blocks WHERE apartment_id={aid} AND start_date='{d(50)}'")

        ok("Aucune erreur JavaScript", not errors, str(errors[:3]))
        await b.close()
    print(f"\n{sum(r for _, r in results)}/{len(results)} vérifications OK")

asyncio.run(main())
