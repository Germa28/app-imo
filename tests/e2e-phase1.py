"""Parcours complet : réservation à la nuit, réservation au mois, paiement signalé, validation admin."""
import asyncio, re, sys, subprocess
from playwright.async_api import async_playwright

BASE = "http://localhost:3200"
SH = "/home/claude/shots/"
errors = []

def sql(q):
    return subprocess.run(["psql", "postgresql://immo:immo@localhost/immo", "-At", "-c", q], capture_output=True, text=True).stdout.strip()

async def pick_day(page, n):
    await page.locator(".book-box .cal-grid button.cal-day:not([disabled])", has_text=re.compile(rf"^{n}$")).first.click()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(locale="fr-FR", viewport={"width": 1280, "height": 900})
        page = await ctx.new_page()
        page.on("pageerror", lambda e: errors.append(f"pageerror {e}"))
        page.on("console", lambda m: errors.append(f"console {m.text}") if m.type == "error" else None)

        # ---- 1. Réservation à la nuit : Studio A-101, 16 → 19 décembre (3 nuits) ----
        await page.goto(f"{BASE}/appartements/studio-cocotiers-a101", wait_until="networkidle")
        await pick_day(page, 16); await pick_day(page, 19)
        bd = await page.locator(".breakdown").inner_text()
        print("Aperçu prix nuit :", bd.replace("\n", " | "))
        await page.locator(".book-box").screenshot(path=SH + "e2e-1-dates.png")
        await page.get_by_role("button", name="Réserver ces dates").click()
        await page.fill("input[name=fullName]", "Koffi Agossou")
        await page.fill("input[name=phone]", "+229 01 97 11 22 33")
        await page.fill("input[name=email]", "koffi@example.com")
        await page.locator(".book-box").screenshot(path=SH + "e2e-2-form.png")
        await page.get_by_role("button", name=re.compile("Continuer vers le paiement")).click()
        await page.wait_for_url(re.compile(r"/reservation/RES-"), timeout=30000, wait_until="commit"); await page.wait_for_load_state("networkidle")
        ref1 = page.url.rsplit("/", 1)[1]
        print("Réservation 1 :", ref1, "| montant affiché :", await page.locator(".pay-amount b").inner_text())
        await page.screenshot(path=SH + "e2e-3-paiement.png", full_page=True)

        # le client signale son paiement MoMo
        await page.fill("input[name=proof]", "8754120369")
        await page.get_by_role("button", name="Valider mon paiement").click()
        await page.wait_for_selector("text=votre paiement a bien été signalé", timeout=20000)
        await page.screenshot(path=SH + "e2e-4-signale.png", full_page=True)

        # ---- 2. Double réservation impossible : mêmes dates ----
        await page.goto(f"{BASE}/appartements/studio-cocotiers-a101", wait_until="networkidle")
        busy = await page.locator(".book-box .cal-day.busy").all_inner_texts()
        print("Jours barrés après réservation :", busy)


        # ---- 2b. Dates prises pendant que le client remplit le formulaire ----
        await page.goto(f"{BASE}/appartements/f2-cocotiers-a203", wait_until="networkidle")
        await pick_day(page, 28); await pick_day(page, 31)
        await page.get_by_role("button", name="Réserver ces dates").click()
        await page.fill("input[name=fullName]", "Client Pressé")
        await page.fill("input[name=phone]", "+229 01 22 22 22 22")
        sql("insert into bookings (reference, apartment_id, client_id, stay_type, start_date, end_date, nights, unit_price, subtotal, total, due_now, status) select 'CONFLIT', a.id, 1, 'COURT', '2026-12-29', '2026-12-30', 1, 35000, 35000, 35000, 35000, 'CONFIRMEE' from apartments a where a.code='A-203'")
        await page.get_by_role("button", name=re.compile("Continuer vers le paiement")).click()
        await page.wait_for_selector("text=ne sont plus disponibles", timeout=20000)
        print("Conflit détecté, nom conservé :", await page.input_value("input[name=fullName]"))

        # ---- 3. Réservation au mois : F2 Marina B-402, entrée le 15, 3 mois ----
        await page.goto(f"{BASE}/appartements/f2-belvedere-402", wait_until="networkidle")
        nuit_disabled = await page.get_by_role("button", name="À la nuit").is_disabled()
        print("Bouton « À la nuit » désactivé pour B-402 :", nuit_disabled)
        await page.select_option(".book-box select", "3")
        await pick_day(page, 15)
        print("Aperçu prix mois :", (await page.locator(".breakdown").inner_text()).replace("\n", " | "))
        await page.locator(".book-box").screenshot(path=SH + "e2e-5-mois.png")
        await page.get_by_role("button", name="Réserver ces dates").click()
        await page.fill("input[name=fullName]", "Mariam Sanni")
        await page.fill("input[name=phone]", "+229 01 66 55 44 33")
        await page.get_by_role("button", name=re.compile("Continuer vers le paiement")).click()
        await page.wait_for_url(re.compile(r"/reservation/RES-"), timeout=30000, wait_until="commit"); await page.wait_for_load_state("networkidle")
        ref2 = page.url.rsplit("/", 1)[1]
        print("Réservation 2 :", ref2, "| montant :", await page.locator(".pay-amount b").inner_text())

        # ---- 4. Administration ----
        await page.goto(f"{BASE}/admin", wait_until="networkidle")
        print("Redirection sans connexion :", page.url)
        await page.fill("input[name=email]", "admin@exemple.bj")
        await page.fill("input[name=password]", "mauvais")
        await page.get_by_role("button", name="Se connecter").click()
        await page.wait_for_selector("text=incorrect")
        await page.fill("input[name=password]", "ChangeMoi2026!")
        await page.get_by_role("button", name="Se connecter").click()
        await page.wait_for_url(f"{BASE}/admin", timeout=20000, wait_until="commit"); await page.wait_for_load_state("networkidle")
        await page.screenshot(path=SH + "e2e-6-dashboard-avant.png", full_page=True)

        id1 = sql(f"select id from bookings where reference='{ref1}'")
        await page.goto(f"{BASE}/admin/reservations/{id1}", wait_until="networkidle")
        await page.screenshot(path=SH + "e2e-7-resa-admin.png", full_page=True)
        await page.get_by_role("button", name="Confirmer la réservation").click()
        await page.wait_for_selector("text=Paiement enregistré", timeout=20000)

        id2 = sql(f"select id from bookings where reference='{ref2}'")
        await page.goto(f"{BASE}/admin/reservations/{id2}", wait_until="networkidle")
        await page.get_by_role("button", name="Confirmer la réservation").click()
        await page.wait_for_selector("text=Paiement enregistré", timeout=20000)
        await page.reload(wait_until="networkidle")
        await page.screenshot(path=SH + "e2e-8-resa-mois-confirmee.png", full_page=True)

        # dépense directe sur A-101 et charge générale
        await page.goto(f"{BASE}/admin/finances", wait_until="networkidle")
        await page.fill("input[name=label]", "Réparation climatiseur")
        await page.fill("input[name=amount]", "15000")
        apt_opt = await page.locator("select[name=apartmentId] option", has_text="A-101").get_attribute("value")
        await page.select_option("select[name=apartmentId]", apt_opt)
        await page.get_by_role("button", name="Enregistrer la dépense").click()
        await page.wait_for_selector("text=Dépense enregistrée", timeout=20000)

        # page client après confirmation
        await page.goto(f"{BASE}/reservation/{ref1}", wait_until="networkidle")
        print("Statut côté client :", await page.locator(".pay-amount small").inner_text())

        await page.goto(f"{BASE}/admin", wait_until="networkidle")
        await page.screenshot(path=SH + "e2e-9-dashboard-apres.png", full_page=True)

        # envoi d'une photo
        aid = sql("select id from apartments where code='A-101'")
        await page.goto(f"{BASE}/admin/appartements/{aid}", wait_until="networkidle")
        await page.set_input_files("input[name=photos]", "/home/claude/immo/uploads/demo/apt3-salon.jpg")
        await page.get_by_role("button", name="Ajouter les photos").click()
        await page.wait_for_selector("text=photo(s) ajoutée(s)", timeout=20000)
        await page.screenshot(path=SH + "e2e-10-admin-apt.png", full_page=True)

        for path in ["/admin/reservations?f=toutes", "/admin/appartements", "/admin/residences", "/admin/parametres", "/admin/appartements/nouveau"]:
            await page.goto(BASE + path, wait_until="networkidle")
            await page.screenshot(path=SH + "e2e-p" + path.replace("/", "_").replace("?", "_") + ".png", full_page=True)

        # ---- 5. Mobile ----
        m = await b.new_context(locale="fr-FR", viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        mp = await m.new_page()
        mp.on("pageerror", lambda e: errors.append(f"mobile pageerror {e}"))
        for name, path in [("home", "/"), ("apt", "/appartements/f2-cocotiers-a203"), ("pay", f"/reservation/{ref2}")]:
            await mp.goto(BASE + path, wait_until="networkidle")
            ow = await mp.evaluate("document.documentElement.scrollWidth")
            print(f"Mobile {name} : largeur de page {ow}px")
            await mp.screenshot(path=SH + f"m-{name}.png", full_page=True)
        await b.close()

    print("\nLedger :")
    print(sql("select t.direction, c.name, t.amount, t.date, coalesce(a.code,'général'), t.label from transactions t join categories c on c.id=t.category_id left join apartments a on a.id=t.apartment_id order by t.id"))
    print("Échéances :", sql(f"select string_agg(due_date||':'||paid, ' ') from rent_schedules s join bookings b on b.id=s.booking_id where b.reference='{ref2}'"))
    print("Caution :", sql(f"select deposit_status from bookings where reference='{ref2}'"))
    print("Erreurs navigateur :", [e for e in errors if "favicon" not in e])

asyncio.run(main())
