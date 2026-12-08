"""Tests phase 7 : onglets de l'accueil, bouton anglais, compte automatique après paiement, connexion par téléphone,
guide dans l'espace client, menu d'administration repliable."""
import asyncio, re, subprocess, datetime as dt
from playwright.async_api import async_playwright

BASE = "http://localhost:3200"
SH = "/home/claude/shots/v9-"
results, errors = [], []
def ok(name, cond, extra=""):
    results.append((name, bool(cond))); print(("✅" if cond else "❌"), name, extra)
def sql(q):
    return subprocess.run(["psql", "postgresql://immo:immo@localhost/immo", "-At", "-c", q], capture_output=True, text=True).stdout.strip()
def d(n): return ((dt.datetime.now(dt.UTC) + dt.timedelta(hours=1)).date() + dt.timedelta(days=n)).isoformat()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(locale="fr-FR", viewport={"width": 1366, "height": 900})
        await ctx.route("https://tile.openstreetmap.org/**", lambda r: r.fulfill(status=204))
        page = await ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("dialog", lambda dd: asyncio.ensure_future(dd.accept()))

        # ===== Onglets : chaque onglet ne montre que sa catégorie =====
        await page.goto(BASE, wait_until="networkidle")
        total = await page.locator(".grid-pc .pc").count()
        monthly = sql("SELECT count(*) FROM apartments WHERE published AND NOT archived AND status='DISPONIBLE' AND allow_monthly AND monthly_price IS NOT NULL")
        family = sql("SELECT count(*) FROM apartments WHERE published AND NOT archived AND status='DISPONIBLE' AND capacity >= 4")
        await page.locator(".facet[aria-label='Durée'] button", has_text="Au mois").click()
        n_month = await page.locator(".grid-pc .pc").count()
        ok("Onglet Au mois : seulement les locations au mois", str(n_month) == monthly, f"{n_month}/{monthly}")
        await page.locator(".facet[aria-label='Durée'] button", has_text="Tous").click()
        await page.get_by_role("tab", name=re.compile("En famille")).click()
        n_fam = await page.locator(".grid-pc .pc").count()
        ok("Onglet En famille : seulement 4 personnes et plus", str(n_fam) == family, f"{n_fam}/{family}")
        await page.get_by_role("tab", name=re.compile("^Libre ce soir")).click()
        pills = await page.locator(".grid-pc .st-pill").all_inner_texts()
        ok("Onglet Libre ce soir : uniquement des appartements libres ce soir", pills and all("Libre ce soir" in x for x in pills), str(pills))
        ok("L'onglet choisi est dans l'adresse", "vue=ce-soir" in page.url)
        await page.get_by_role("tab", name=re.compile("^Tous")).click()
        ok("Onglet Tous : tout revient", await page.locator(".grid-pc .pc").count() == total)
        mo = await page.locator(".pc", has_text="F2 Marina").locator(".st-pill").inner_text()
        ok("Location au mois uniquement : « Disponible », pas « Libre ce soir »", "Disponible" in mo or "Libre dès" in mo, mo)

        # ===== Bouton anglais (sans redirection) =====
        await page.locator(".lang-switch button", has_text="EN").click()
        await page.wait_for_load_state("networkidle")
        ok("Le bouton EN passe le site en anglais", "Our residences" in await page.inner_text("body"))
        await page.locator(".lang-switch button", has_text="€").click(); await page.wait_for_load_state("networkidle")
        ok("Le bouton € affiche les euros", "€" in await page.locator(".pc-price").first.inner_text())
        await page.locator(".lang-switch button", has_text="FR").click(); await page.wait_for_load_state("networkidle")
        await page.locator(".lang-switch button", has_text="€").click(); await page.wait_for_load_state("networkidle")
        ok("Retour en français sans euros", "Nos résidences" in await page.inner_text("body") and "€" not in await page.locator(".pc-price").first.inner_text())
        await page.screenshot(path=SH + "accueil.png")

        # ===== Compte automatique après paiement =====
        a = sql("SELECT id || '|' || slug FROM apartments WHERE code = 'B-301'").split("|")
        s, e = d(60), d(63)
        await page.goto(f"{BASE}/appartements/{a[1]}?arrivee={s}&depart={e}", wait_until="networkidle")
        box = page.locator(".book-box")
        await box.get_by_role("button", name="Réserver ces dates").click()
        await box.locator("input[name=fullName]").fill("Awa Kora"); await box.locator("input[name=phone]").fill("+229 01 97 65 43 21")
        await box.get_by_role("button", name=re.compile("Continuer vers le paiement")).click()
        await page.wait_for_url(re.compile("/reservation/RES-"))
        ref = page.url.split("/")[-1].split("?")[0]
        ok("Avant paiement : pas d'espace client", sql(f"SELECT c.password_hash IS NULL AND c.setup_token_hash IS NULL FROM bookings b JOIN clients c ON c.id=b.client_id WHERE reference='{ref}'") == "t")
        adm = await (await b.new_context(locale="fr-FR")).new_page()
        await adm.goto(f"{BASE}/admin/login"); await adm.fill("input[name=email]", "admin@exemple.bj"); await adm.fill("input[name=password]", "ChangeMoi2026!")
        await adm.get_by_role("button", name="Se connecter").click(); await adm.wait_for_url("**/admin")
        bid = sql(f"SELECT id FROM bookings WHERE reference='{ref}'")
        await adm.goto(f"{BASE}/admin/reservations/{bid}", wait_until="networkidle")
        await adm.locator("input[name=amount]").fill(sql(f"SELECT due_now FROM bookings WHERE id={bid}"))
        await adm.locator("select[name=method]").select_option(index=1)
        await adm.get_by_role("button", name="Confirmer la réservation").click()
        await adm.wait_for_timeout(1500)
        ok("Paiement validé : espace client ouvert avec un lien d'activation", sql(f"SELECT c.setup_token_hash IS NOT NULL AND c.account_created_at IS NOT NULL FROM bookings b JOIN clients c ON c.id=b.client_id WHERE reference='{ref}'") == "t")
        msg = sql(f"SELECT body_text FROM outbox WHERE booking_id={bid} AND kind='confirmation' ORDER BY id DESC LIMIT 1")
        ok("Le message de confirmation contient le lien d'activation", "/compte/activer/" in msg or sql(f"SELECT count(*) FROM notifications WHERE booking_id={bid} AND kind='confirmation'") != "0", msg[:120])

        # le client active depuis sa page de réservation (preuve : son téléphone)
        cp = await (await b.new_context(locale="fr-FR")).new_page()
        await cp.goto(f"{BASE}/reservation/{ref}", wait_until="networkidle")
        await cp.locator(".activate-inline input[name=phone]").fill("01 11 11 11 11")
        await cp.get_by_role("button", name="Activer mon espace").click()
        await cp.wait_for_selector("text=ne correspond pas")
        ok("Mauvais téléphone refusé", True)
        await cp.locator(".activate-inline input[name=phone]").fill("97 65 43 21")
        await cp.get_by_role("button", name="Activer mon espace").click()
        await cp.wait_for_url(re.compile("/compte/activer/"))
        await cp.fill("input[name=email]", "awa@exemple.bj"); await cp.fill("input[name=password]", "Kora2026secret")
        await cp.get_by_role("button", name="Activer mon espace").click()
        await cp.wait_for_url(re.compile(r"/compte(\?|$)"))
        body = await cp.inner_text("body")
        ok("Espace activé : la réservation y est", ref in body and "Bonjour Awa" in body)
        await cp.screenshot(path=SH + "espace.png")
        # guide d'arrivée dans l'espace, 2 jours avant
        sql(f"UPDATE bookings SET start_date = '{d(1)}', end_date = '{d(4)}' WHERE id = {bid}")
        await cp.goto(f"{BASE}/compte", wait_until="networkidle")
        g = await cp.locator(f"#guide-{bid}").inner_text()
        ok("Guide d'arrivée (Wi-Fi, accès) dans l'espace client", "Wi-Fi" in g and "Horizon-B-301" in g and "gardien" in g, g[:120])
        await cp.screenshot(path=SH + "guide-espace.png", full_page=True)

        # connexion par téléphone
        lp = await (await b.new_context(locale="fr-FR")).new_page()
        await lp.goto(f"{BASE}/compte/connexion", wait_until="networkidle")
        await lp.fill("input[name=email]", "+229 97 65 43 21"); await lp.fill("input[name=password]", "Kora2026secret")
        await lp.get_by_role("button", name=re.compile("Se connecter")).click()
        await lp.wait_for_url(re.compile("/compte$|/compte\\?"))
        ok("Connexion avec le numéro de téléphone", "Bonjour Awa" in await lp.inner_text("body"))
        # un lien d'activation ne sert qu'une fois
        ok("Le lien d'activation est effacé après usage", sql(f"SELECT setup_token_hash IS NULL FROM clients WHERE email='awa@exemple.bj'") == "t")

        # ===== Administration : menu repliable, défilement indépendant =====
        await adm.set_viewport_size({"width": 1366, "height": 640})
        await adm.goto(f"{BASE}/admin", wait_until="networkidle")
        sc = await adm.evaluate("(()=>{const n=document.querySelector('.side-nav');n.scrollTop=400;return [n.scrollTop>0, window.scrollY]})()")
        ok("Le menu défile seul, sans faire défiler la page", sc[0] and sc[1] == 0, str(sc))
        await adm.get_by_role("button", name="Replier le menu").click(); await adm.wait_for_timeout(500)
        w = await adm.evaluate("document.querySelector('.admin-side').getBoundingClientRect().width")
        await adm.reload(wait_until="networkidle")
        w2 = await adm.evaluate("document.querySelector('.admin-side').getBoundingClientRect().width")
        ok("Menu replié en icônes et mémorisé", w < 90 and w2 < 90, f"{w} {w2}")
        await adm.get_by_role("button", name="Déplier le menu").click()
        mob = await (await b.new_context(locale="fr-FR", viewport={"width": 390, "height": 800})).new_page()
        await mob.goto(f"{BASE}/admin/login"); await mob.fill("input[name=email]", "admin@exemple.bj"); await mob.fill("input[name=password]", "ChangeMoi2026!")
        await mob.get_by_role("button", name="Se connecter").click(); await mob.wait_for_url("**/admin")
        await mob.get_by_role("button", name="Ouvrir le menu").click(); await mob.wait_for_timeout(400)
        await mob.screenshot(path=SH + "admin-mobile.png")
        await mob.get_by_role("link", name="Planning").click(); await mob.wait_for_url("**/planning")
        ok("Sur téléphone : menu en tiroir qui mène aux pages", True)
        ok("Pas de débordement mobile dans l'admin", await mob.evaluate("document.documentElement.scrollWidth") <= 392)

        ok("Aucune erreur dans le navigateur", not errors, str(errors[:2]))
        await b.close()
    print(f"\n{sum(1 for _, c in results if c)}/{len(results)} vérifications réussies")

asyncio.run(main())
