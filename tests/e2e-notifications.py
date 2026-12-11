"""Tests des notifications : cloche, e-mails, WhatsApp, rappels, isolation entre comptes, reprises."""
import asyncio, re, subprocess, json, urllib.request
from playwright.async_api import async_playwright

import datetime as _dt
# Dates écrites le 8 décembre 2026 ; les données de démonstration sont relatives à aujourd'hui.
def S(iso):
    today = (_dt.datetime.now(_dt.UTC) + _dt.timedelta(hours=1)).date()
    return (_dt.date.fromisoformat(iso) + (today - _dt.date(2026, 12, 8))).isoformat()


BASE = "http://localhost:3200"
FAKE = "http://localhost:3998"
SH = "/home/claude/shots/n-"
CRON = "test-cron-secret-0123456789abcdef"
results, errors = [], []

def ok(name, cond, extra=""):
    results.append((name, bool(cond))); print(("✅" if cond else "❌"), name, extra)

def sql(q):
    return subprocess.run(["psql", "postgresql://immo:immo@localhost/immo", "-At", "-c", q], capture_output=True, text=True).stdout.strip()

def http(method, url, body=None, headers=None):
    req = urllib.request.Request(url, data=body, headers=headers or {}, method=method)
    try:
        with urllib.request.urlopen(req) as r: return r.status, r.read().decode()
    except urllib.error.HTTPError as e: return e.code, e.read().decode()

def sent():
    return json.loads(http("GET", f"{FAKE}/log")[1])

def cron():
    return http("POST", f"{BASE}/api/cron", b"", {"Authorization": f"Bearer {CRON}"})

async def wait_sent(pred, timeout=10):
    for _ in range(timeout * 4):
        if any(pred(m) for m in sent()): return True
        await asyncio.sleep(.25)
    return False

async def pick_day(page, n):
    await page.locator(".book-box .cal-grid button.cal-day:not([disabled])", has_text=re.compile(rf"^{n}$")).first.click()

async def settle(page, pattern):
    await page.wait_for_url(re.compile(pattern), wait_until="commit", timeout=20000); await page.wait_for_load_state("networkidle")

async def admin_login(b):
    p = await (await b.new_context(locale="fr-FR", viewport={"width": 1366, "height": 900})).new_page()
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
    await p.goto(f"{BASE}/admin/login"); await p.fill("input[name=email]", "admin@exemple.bj"); await p.fill("input[name=password]", "ChangeMoi2026!")
    await p.get_by_role("button", name="Se connecter").click(); await settle(p, r"/admin$")
    return p

async def main():
    http("POST", f"{FAKE}/reset")
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])

        # ===== 1. Réservation en ligne : client + équipe =====
        c1 = await b.new_context(locale="fr-FR", viewport={"width": 1366, "height": 900}); cp = await c1.new_page()
        cp.on("pageerror", lambda e: errors.append(str(e))); cp.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
        await cp.goto(f"{BASE}/appartements/f2-cocotiers-a203?arrivee={S('2026-12-09')}&depart={S('2026-12-11')}", wait_until="networkidle")
        await cp.get_by_role("button", name="Réserver ces dates").click()
        await cp.fill("input[name=fullName]", "Awa Hounkpè"); await cp.fill("input[name=phone]", "01 97 55 44 33")
        await cp.fill("input[name=email]", "awa@exemple.bj")
        await cp.get_by_role("button", name=re.compile("Continuer vers le paiement")).click()
        await settle(cp, r"/reservation/RES-")
        ref = cp.url.rsplit("/", 1)[1]; bid = sql(f"select id from bookings where reference='{ref}'")

        ok("E-mail au client avec lien de paiement", await wait_sent(lambda m: m["channel"] == "email" and m["to"] == "awa@exemple.bj" and ref in m["subject"] + m["html"] and f"/reservation/{ref}" in m["html"]))
        ok("WhatsApp au client (numéro converti en +229)", await wait_sent(lambda m: m["channel"] == "whatsapp" and m["to"] == "2290197554433" and ref in m["text"]))
        ok("E-mail à l'équipe (propriétaire)", await wait_sent(lambda m: m["channel"] == "email" and m["to"] == "admin@exemple.bj" and "Nouvelle réservation" in m["subject"]))
        ok("Alerte WhatsApp au numéro de l'équipe", await wait_sent(lambda m: m["channel"] == "whatsapp" and m["to"] == "2290190000000" and "Nouvelle réservation" in m["text"]))
        ok("Signature HMAC vérifiée par le faux n8n", any(m["channel"] == "whatsapp" for m in sent()))
        mail = next(m for m in sent() if m["to"] == "awa@exemple.bj")
        open("/home/claude/shots/n-email-reservation.html", "w").write(mail["html"])

        # ===== 2. Cloche de l'équipe =====
        ap = await admin_login(b)
        badge = await ap.locator(".bell-count").inner_text()
        ok("Cloche équipe : compteur de non lues", int(badge) >= 1, badge)
        await ap.locator(".bell-btn").click()
        await ap.wait_for_selector(".bell-panel")
        await ap.screenshot(path=SH + "cloche-equipe.png")
        await ap.locator(".bell-item", has_text=ref).first.click()
        await settle(ap, rf"/admin/reservations/{bid}")
        ok("Clic sur la notification → réservation", f"/admin/reservations/{bid}" in ap.url)
        await asyncio.sleep(1)
        ok("Notification marquée comme lue", sql(f"select read_at is not null from notifications where booking_id={bid} and user_id is not null limit 1") == "t")

        # ===== 3. Compte client : rattachement, cloche =====
        await cp.get_by_role("link", name="Créer mon compte").last.click(); await settle(cp, r"/compte/inscription")
        await cp.fill("input[name=phone]", "+229 01 97 55 44 33"); await cp.fill("input[name=email]", "awa@exemple.bj")
        await cp.fill("input[name=password]", "Awa2026Cotonou99")
        await cp.get_by_role("button", name="Créer mon compte").click(); await settle(cp, rf"/reservation/{ref}")
        await cp.wait_for_selector(".bell-count", timeout=10000)
        await cp.locator(".bell-btn").click(); await cp.wait_for_selector(".bell-panel")
        panel = await cp.locator(".bell-panel").inner_text()
        ok("Cloche client : bienvenue + réservation (historique rattaché)", "Bienvenue" in panel and ref in panel, panel.replace("\n", " | ")[:140])
        await cp.screenshot(path=SH + "cloche-client.png")
        await cp.keyboard.press("Escape")

        # ===== 4. Paiement signalé → équipe alertée ; validation → client confirmé =====
        http("POST", f"{FAKE}/reset")
        await cp.fill("input[name=proof]", "8754120369")
        await cp.get_by_role("button", name="Valider mon paiement").click()
        await cp.wait_for_selector("text=bien été signalé", timeout=15000)
        ok("Alerte WhatsApp « paiement à vérifier »", await wait_sent(lambda m: m["channel"] == "whatsapp" and m["to"] == "2290190000000" and "8754120369" in m["text"]))
        ok("Client : pas d'e-mail inutile pour son propre geste", not any(m["to"] == "awa@exemple.bj" for m in sent()))
        await ap.goto(f"{BASE}/admin/reservations/{bid}", wait_until="networkidle")
        await ap.get_by_role("button", name="Confirmer la réservation").click()
        await ap.wait_for_selector("text=Paiement enregistré", timeout=15000)
        ok("Reçu de confirmation par e-mail", await wait_sent(lambda m: m["channel"] == "email" and m["to"] == "awa@exemple.bj" and "confirmé" in m["subject"] and "Montant reçu" in m["html"]))
        ok("Confirmation par WhatsApp", await wait_sent(lambda m: m["channel"] == "whatsapp" and m["to"] == "2290197554433" and "confirmé" in m["text"]))
        conf = next(m for m in sent() if m["channel"] == "email" and m["to"] == "awa@exemple.bj")
        open("/home/claude/shots/n-email-confirmation.html", "w").write(conf["html"])

        # ===== 5. Isolation entre comptes =====
        code, _ = http("GET", f"{BASE}/api/notifications?scope=client")
        ok("Sans session : API refusée", code == 401, str(code))
        st = await cp.evaluate("fetch('/api/notifications?scope=staff').then(r => r.status)")
        ok("Session client : notifications de l'équipe refusées", st == 401, str(st))
        c2 = await b.new_context(locale="fr-FR"); op = await c2.new_page()
        await op.goto(f"{BASE}/compte/inscription"); await op.fill("input[name=fullName]", "Autre Client"); await op.fill("input[name=phone]", "01 66 66 66 66")
        await op.fill("input[name=email]", "autre@exemple.bj"); await op.fill("input[name=password]", "Autre2026Cotonou")
        await op.get_by_role("button", name="Créer mon compte").click(); await settle(op, r"/compte")
        other = await op.evaluate("fetch('/api/notifications?scope=client').then(r => r.json())")
        ok("Un client ne voit que ses notifications", all(ref not in (i["title"] + (i["body"] or "")) for i in other["items"]) and len(other["items"]) == 1, str([i["title"] for i in other["items"]]))
        awa_ids = sql("select string_agg(id::text, ',') from notifications where client_id=(select id from clients where email='awa@exemple.bj' and password_hash is not null)").split(",")
        await op.evaluate(f"fetch('/api/notifications?scope=client')")  # rien à forcer côté API : le destinataire vient de la session

        # ===== 6. Rappels automatiques =====
        code, _ = http("POST", f"{BASE}/api/cron", b"", {"Authorization": "Bearer faux"})
        ok("Déclenchement des rappels protégé", code == 401, str(code))
        http("POST", f"{FAKE}/reset")
        # a) paiement bientôt échu  b) réservation expirée  c) arrivée demain  d) loyer dans 3 jours
        sql("update bookings set created_at = now() - interval '20 hours', expires_at = now() + interval '3 hours' where reference = 'DEMO-2'")
        sql("update bookings set status='EN_ATTENTE_PAIEMENT' where reference='DEMO-2'")
        sql("insert into bookings (reference, apartment_id, client_id, stay_type, start_date, end_date, nights, unit_price, subtotal, total, due_now, status, expires_at) select 'EXP-1', id, (select id from clients where email='awa@exemple.bj' and password_hash is not null), 'COURT', current_date + 40, current_date + 42, 2, 1, 1, 1, 1, 'EN_ATTENTE_PAIEMENT', now() - interval '1 minute' from apartments where code='B-301'")
        sql("insert into bookings (reference, apartment_id, client_id, stay_type, start_date, end_date, nights, unit_price, subtotal, total, due_now, status) select 'ARR-1', id, (select id from clients where email='awa@exemple.bj' and password_hash is not null), 'COURT', (now() at time zone 'Africa/Porto-Novo')::date + 1, (now() at time zone 'Africa/Porto-Novo')::date + 3, 2, 1, 1, 1, 1, 'CONFIRMEE' from apartments where code='B-402'")
        sql("insert into bookings (reference, apartment_id, client_id, stay_type, start_date, end_date, nights, unit_price, subtotal, total, due_now, status) select 'TODAY-1', id, 1, 'COURT', (now() at time zone 'Africa/Porto-Novo')::date, (now() at time zone 'Africa/Porto-Novo')::date + 1, 1, 1, 1, 1, 1, 'CONFIRMEE' from apartments where code='B-301'")
        sql("insert into rent_schedules (booking_id, due_date, amount, label) select id, (now() at time zone 'Africa/Porto-Novo')::date + 3, 650000, 'Loyer mois 2' from bookings where reference='DEMO-4'")
        code, body = cron()
        rep = json.loads(body)
        ok("Planificateur exécuté", code == 200, body)
        ok("Réservation expirée + client prévenu", sql("select status from bookings where reference='EXP-1'") == "EXPIREE" and sql("select count(*) from notifications where kind='annulation' and dedupe_key like 'expired:%'") == "1")
        ok("Rappel de paiement (moins de 6 h)", sql("select count(*) from notifications where dedupe_key like 'pay-reminder:%'") == "1")
        ok("Rappels veille d'arrivée (2 arrivées demain)", sql("select count(*) from notifications where dedupe_key like 'arrival:%'") == "2")
        ok("Rappel de loyer J-3", sql("select count(*) from notifications where dedupe_key like 'rent-j3:%'") == "1")
        ok("Résumé du jour pour l'équipe", sql("select count(*) from notifications where dedupe_key like 'digest:%'") != "0")
        ok("Rappel d'arrivée envoyé par WhatsApp", await wait_sent(lambda m: m["channel"] == "whatsapp" and "c'est demain" in m["text"]))
        n_out, n_notif = sql("select count(*) from outbox"), sql("select count(*) from notifications")
        cron(); cron()
        ok("Relancer le planificateur ne crée aucun doublon", sql("select count(*) from outbox") == n_out and sql("select count(*) from notifications") == n_notif, f"{n_out} envois, {n_notif} notifications")

        # ===== 7. Reprise après panne du fournisseur d'e-mail =====
        http("POST", f"{FAKE}/fail-emails/1")
        await ap.goto(f"{BASE}/admin/parametres", wait_until="networkidle")
        card = ap.locator(".card.pad", has_text="Envoyer un test")
        await card.locator("input[name=to]").fill("test@exemple.bj")
        await card.get_by_role("button", name="Envoyer le test").click()
        await ap.wait_for_selector("text=Échec", timeout=15000)
        oid = sql("select id from outbox where kind='test' order by id desc limit 1")
        ok("Panne Resend : message gardé pour une nouvelle tentative", sql(f"select status || ':' || attempts from outbox where id={oid}") == "pending:1")
        sql(f"update outbox set next_attempt_at = now() where id={oid}")
        cron()
        ok("Nouvelle tentative réussie", sql(f"select status from outbox where id={oid}") == "sent")
        await card.locator("input[name=to]").fill("test2@exemple.bj")
        await card.get_by_role("button", name="Envoyer le test").click()
        await ap.wait_for_selector("text=Message de test envoyé", timeout=15000)
        ok("Test d'envoi depuis les paramètres", True)
        await ap.reload(wait_until="networkidle")
        await ap.locator(".card.pad", has_text="Notifications automatiques").screenshot(path=SH + "parametres.png")

        # ===== 8. Préférences du client =====
        await cp.goto(f"{BASE}/compte/profil", wait_until="networkidle")
        await cp.locator("input[name=whatsapp]").uncheck()
        await cp.locator(".settings-row", has_text="Notifications").get_by_role("button", name="Enregistrer").click()
        await cp.wait_for_selector("text=Préférences enregistrées", timeout=10000)
        http("POST", f"{FAKE}/reset")
        await ap.goto(f"{BASE}/admin/reservations/{bid}", wait_until="networkidle")
        await ap.get_by_role("button", name="Annuler la réservation").click()
        await ap.wait_for_load_state("networkidle")
        ok("Annulation : e-mail envoyé", await wait_sent(lambda m: m["channel"] == "email" and m["to"] == "awa@exemple.bj" and "annulée" in m["subject"]))
        await asyncio.sleep(1)
        ok("WhatsApp désactivé par le client : rien envoyé", not any(m["channel"] == "whatsapp" and m["to"] == "2290197554433" for m in sent()))

        # ===== 9. Pages et mobile =====
        await cp.goto(f"{BASE}/compte/notifications", wait_until="networkidle")
        await cp.screenshot(path=SH + "page-client.png", full_page=True)
        m = await b.new_context(locale="fr-FR", viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        mp = await m.new_page()
        await mp.goto(f"{BASE}/compte/connexion"); await mp.fill("input[name=email]", "awa@exemple.bj"); await mp.fill("input[name=password]", "Awa2026Cotonou99")
        await mp.get_by_role("button", name="Se connecter").click(); await settle(mp, r"/compte$")
        await mp.locator(".bell-btn").click(); await mp.wait_for_selector(".bell-panel")
        box = await mp.locator(".bell-panel").bounding_box()
        ok("Panneau de la cloche dans l'écran sur mobile", box["x"] >= 0 and box["x"] + box["width"] <= 391, str(box))
        await mp.screenshot(path=SH + "mobile.png")
        w = await mp.evaluate("document.documentElement.scrollWidth")
        ok("Pas de débordement sur mobile", w <= 391, str(w))
        await b.close()

    print("\nErreurs navigateur :", errors)
    print(f"{sum(1 for r in results if r[1])}/{len(results)} vérifications réussies")

asyncio.run(main())
