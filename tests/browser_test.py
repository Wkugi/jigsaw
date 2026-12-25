"""Bedienungstest der Web-App im echten Browser (benötigt playwright und Chrome).

Aufruf: python web/tests/browser_test.py [Pfad zu Chrome]
"""
import asyncio
import functools
import http.server
import sys
import tempfile
import threading
from pathlib import Path

from playwright.async_api import async_playwright

WEB = Path(__file__).resolve().parent.parent


class Still(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


async def main():
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Still, directory=str(WEB)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    adresse = f"http://localhost:{server.server_port}/"
    fehler = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=sys.argv[1] if len(sys.argv) > 1 else None, args=["--no-sandbox"])
        k = await browser.new_context(viewport={"width": 820, "height": 1100}, has_touch=True, is_mobile=True, device_scale_factor=2)
        s = await k.new_page()
        s.on("pageerror", lambda e: fehler.append(str(e)))
        s.on("console", lambda m: m.type == "error" and fehler.append(m.text))
        cdp = await k.new_cdp_session(s)
        js = s.evaluate

        async def oeffne():
            await s.goto(adresse)
            await s.wait_for_function("window.puzzle && (puzzle.tisch.spiel || puzzle.brett.spiel)")
            await s.wait_for_timeout(300)

        async def finger(art, *punkte):
            await cdp.send("Input.dispatchTouchEvent", {"type": art, "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in enumerate(punkte)]})

        async def ziehe(a, b):
            await finger("touchStart", a)
            for t in (.3, .7, 1):
                await finger("touchMove", (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
            await finger("touchEnd")

        # Mitte eines Teils auf dem Schirm; mit `wie` die Stelle, an der es neben jenem Teil richtig läge
        ort = lambda t, wie=None: js("""([t, w]) => { const T = puzzle.tisch, s = T.spiel, g = s.gruppe(w ?? t), [x, y] = s.schnitt.mitte(t),
            r = T.canvas.getBoundingClientRect(); return [r.left + (x + g.x) * T.sicht.f + T.sicht.x, r.top + (y + g.y) * T.sicht.f + T.sicht.y]; }""", [t, wie])

        await oeffne()
        n = await js("puzzle.tisch.spiel.anzahl")
        # Ziehen und Einrasten mit dem Finger
        await js("() => { const s = puzzle.tisch.spiel, g = s.gruppe(9); s.setzeZentrum(g, ...s.schnitt.mitte(9)); puzzle.tisch.neu(); }")
        a, b = await ort(8), await ort(8, 9)
        await ziehe(a, (b[0] + 4, b[1] - 3))
        assert await js("puzzle.tisch.spiel.gruppen.size") == n - 1, "Einrasten"
        # langer Druck zeigt den Prüfrahmen und bewegt nichts
        await finger("touchStart", await ort(20))
        await s.wait_for_timeout(700)
        await finger("touchEnd")
        assert await js("[...puzzle.tisch.geprueft]") == [[20, False]], "Prüfrahmen rot"
        await finger("touchStart", await ort(8))
        await s.wait_for_timeout(700)
        await finger("touchEnd")
        assert await js("[...puzzle.tisch.geprueft]") == [[8, True]], "Prüfrahmen grün"
        # zwei Finger zoomen
        f0 = await js("puzzle.tisch.sicht.f")
        await finger("touchStart", (300, 500), (400, 500))
        await finger("touchMove", (290, 500), (410, 500))
        await finger("touchMove", (250, 500), (450, 500))
        await finger("touchEnd")
        assert 1.4 < await js("puzzle.tisch.sicht.f") / f0 < 2.1, "Zoom"
        await js("puzzle.tisch.einpassen()")
        # Ablage
        r = await js("(() => { const r = document.querySelector('#ablagen button').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()")
        await ziehe(await ort(20), r)
        assert await js("puzzle.tisch.spiel.gruppe(20).ablage") == 1, "Ablage"
        await s.click("#ablagen button")
        assert await js("puzzle.tisch.spiel.gruppe(20).ablage") == 0, "Ablage leeren"
        # Speichern unter Namen
        await s.click("text=Menü")
        await s.click(".menue >> text='Speichern'")
        await s.fill("dialog input", "Probe")
        await s.click("dialog [data-wichtig]")
        await s.wait_for_function("puzzle.P.name === 'Probe' && !puzzle.P.geaendert")
        # Automatik bis zum Ende, dann Stand davor
        await js("puzzle.tisch.stopp()")
        await s.click("text=Menü") if not await s.is_visible("#leiste >> text=Automatik") else None
        await s.click("text=Automatik")
        await s.click("#autoStart")
        await s.wait_for_timeout(1200)
        await s.click("#autoStart")
        zwischen = await js("puzzle.tisch.spiel.gruppen.size")
        await js("() => { puzzle.tisch.tempo = 100; }")
        await s.click("#autoStart")
        await s.wait_for_function("puzzle.tisch.spiel.fertig", timeout=30000)
        await s.wait_for_timeout(300)
        await s.click("#autoZurueck")
        assert await js("puzzle.tisch.spiel.gruppen.size") == n - 1 >= zwischen, "Stand davor"
        # Herausnehmen
        await js("() => { const s = puzzle.tisch.spiel; puzzle.tisch.herausnehmen = true; }")
        a = await ort(8)
        await ziehe(a, (a[0] + 60, a[1] + 90))
        assert await js("puzzle.tisch.spiel.gruppen.size") == n, "Herausnehmen"
        await js("() => { puzzle.tisch.herausnehmen = false; }")
        # neues Puzzle aus eigenem Foto, vorher nicht speichern
        await s.wait_for_timeout(1100)
        foto = Path(tempfile.mkdtemp()) / "foto.png"
        await s.screenshot(path=str(foto))
        await s.click("text=Menü")
        await s.click("text=Neues Puzzle")
        await s.click("text='Nicht speichern'")
        await s.set_input_files("dialog input[type=file]", str(foto))
        await s.wait_for_timeout(500)
        await s.click("dialog >> text='24'")
        await s.click("dialog [data-wichtig]")
        await s.wait_for_function("puzzle.tisch.spiel.anzahl < 30 && !document.querySelector('dialog')")
        assert await js("puzzle.P.id") is None
        # geladen wird der gespeicherte Stand
        await s.click("text=Menü")
        await s.click("text=Laden")
        await s.click(".eintrag >> text=Laden")
        await s.wait_for_function(f"puzzle.tisch.spiel.anzahl === {n} && puzzle.P.name === 'Probe'")
        assert await js("puzzle.tisch.spiel.gruppen.size") == n - 1, "Laden"
        await s.wait_for_timeout(1200)

        # Neustart ohne Netz: Stand und Dateien kommen vom Gerät
        await js("navigator.serviceWorker.ready.then(() => 1)")
        await s.wait_for_function("navigator.serviceWorker.controller")
        await k.set_offline(True)
        await oeffne()
        assert await js("[puzzle.P.name, puzzle.tisch.spiel.gruppen.size]") == ["Probe", n - 1], "Neustart offline"

        # Bildertausch
        await s.click("text=Menü")
        await s.click("text=Bildertausch spielen")
        await s.wait_for_function("puzzle.brett.spiel")
        platz = lambda i: js("i => { const B = puzzle.brett, r = B.canvas.getBoundingClientRect(), [x, y] = B.ort(i); return [r.left + x + B.tb / 2, r.top + y + B.th / 2]; }", i)
        vor = await js("puzzle.brett.spiel.feld")
        await ziehe(await platz(0), await platz(13))
        nach = await js("puzzle.brett.spiel.feld")
        assert (nach[0], nach[13]) == (vor[13], vor[0]), "Tausch"
        await finger("touchStart", await platz(5))
        await s.wait_for_timeout(700)
        await finger("touchEnd")
        assert await js("puzzle.brett.geprueft.size") == 1 and await js("puzzle.brett.spiel.zuege") == 1, "Prüfrahmen Tausch"
        for _ in range(60):
            t = await js("(() => { const t = puzzle.brett.spiel.tipp(); if (!t) return null; const p = Math.min(...t[0]); return [p, p + t[2] * puzzle.brett.spiel.spalten + t[1]]; })()")
            if not t:
                break
            await ziehe(await platz(t[0]), await platz(t[1]))
        assert await js("puzzle.brett.spiel.fertig") and "Geschafft" in await s.inner_text("#meldung"), "von Hand gelöst"
        await s.click("text=Neu mischen")
        await s.click("text=Lösen")
        await s.wait_for_timeout(900)
        await finger("touchStart", await platz(2))
        await finger("touchEnd")
        assert not await js("puzzle.brett.loest") and await js("puzzle.brett.spiel.zuege") >= 1, "Lösen anhalten"
        await js("puzzle.brett.loeseVor(20)")
        await s.wait_for_function("puzzle.brett.spiel.fertig")
        assert "mit Hilfe" in await s.inner_text("#meldung")

        # Optionen: Start mit Bildertausch, Rahmen immer
        await s.click("text=Menü")
        await s.click("text=Optionen")
        w = s.locator("dialog select")
        await w.nth(0).select_option("tausch")
        await w.nth(3).select_option("immer")
        await s.click("dialog [data-wichtig]")
        await oeffne()
        assert await js("[!!puzzle.brett.spiel, puzzle.brett.pruefen, !puzzle.tisch.spiel]") == [True, "immer", True], "Optionen"
        await browser.close()
    assert not fehler, fehler
    print("Alle Bedienungstests bestanden")


asyncio.run(main())
