/* Seitenübergänge: Umblättern wie im Buch, in Richtung der Menü-Reihenfolge.
   - Zielseite RECHTS im Menü (vorwärts): Die neue Seite wird hingeblättert. Sie kommt von links und legt sich nach rechts über die alte Seite (Falz links).
   - Zielseite LINKS im Menü (zurück): Die alte Seite wird weggeblättert. Sie klappt nach links weg, darunter liegt schon die neue Seite (Falz links).
   - Browser mit Seitenwechsel-Übergängen (@view-transition in style.css): Der Browser macht die Animation selbst,
     dieses Skript liefert nur die Richtung (Klasse "pt-r" auf <html> = Zielseite links).
   - Alle anderen Browser: Vorwärts wird die alte Seite abgedunkelt und die neue blättert herein, zurück blättert die alte Seite weg.
     Merkt sich den Wechsel über sessionStorage bzw. window.name. */
(function () {
  var html = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var phone = window.matchMedia("(max-width: 620px)").matches;
  var nativeFlip = typeof window.CSSViewTransitionRule !== "undefined";   // Browser blättert selbst
  var COVER_MS = phone ? 400 : 520;   // Dauer bis zur Navigation (passt zu pt-leaving in style.css)

  // --- Blätterrichtung: Reihenfolge wie im Menü. Liegt die Zielseite rechts von der aktuellen, blättert das Blatt nach links (wie beim Vorwärtsblättern im Buch), sonst nach rechts.
  var ORDER = ["index", "leistungen", "ueber-uns", "kontakt", "faq", "impressum"];   // ohne ".html", falls der Server die Endung weglässt
  function pageIndex(href) {
    try {
      var name = new URL(href, location.href).pathname.split("/").pop().replace(/\.html$/, "") || "index";
      return ORDER.indexOf(name);
    } catch (e) { return -1; }
  }
  function flipsRight(fromHref, toHref) {
    var a = pageIndex(fromHref), b = pageIndex(toHref);
    return a !== -1 && b !== -1 && b < a;   // Zielseite links im Menü = Blatt nach rechts; Zielseite rechts im Menü = Blatt nach links
  }

  // Gleiche Seite wie die aktuelle? (index.html, "/" und "/index" zählen als dieselbe Seite)
  function samePage(aHref, bHref) {
    var a = pageIndex(aHref), b = pageIndex(bHref);
    if (a !== -1 && b !== -1) return a === b;
    try { return new URL(aHref, location.href).pathname === new URL(bHref, location.href).pathname; } catch (e) { return false; }
  }

  // Klick auf den Menüpunkt der Seite, auf der man schon ist: nichts tun (kein Neuladen, keine Animation)
  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button !== 0) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
    var url = new URL(a.href, location.href);
    if (url.protocol !== location.protocol || url.host !== location.host) return;
    if (url.hash) return;   // Sprung innerhalb der Seite bleibt erlaubt
    if (samePage(location.href, url.href)) e.preventDefault();
  }, true);

  // Richtung für die nächste Seite merken. Die neue Seite liest sie im <head> (vor dem ersten Rendern) und setzt die Klasse "pt-r".
  function saveDir(from, to) {
    try { sessionStorage.setItem("ptd", flipsRight(from, to) ? "r" : "l"); } catch (e) {}
  }
  // Browser mit eigenem Seitenwechsel-Übergang: gilt auch für Zurück-/Vor-Button und Tastatur
  window.addEventListener("pageswap", function (e) {
    if (!(e.activation && e.activation.from && e.activation.entry)) return;
    // Gleiche Seite (z. B. Adresse neu eingegeben): keine Animation
    if (samePage(e.activation.from.url, e.activation.entry.url)) { if (e.viewTransition) e.viewTransition.skipTransition(); return; }
    saveDir(e.activation.from.url, e.activation.entry.url);
  });
  // Sicherheitsnetz (Browser ohne pageswap): Klick auf einen Seitenlink
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]");
    if (a && !e.defaultPrevented) saveDir(location.href, a.href);
  }, true);

  // Klasse "pt-r" nach dem Übergang wieder entfernen (der Wisch-Ersatz macht das selbst)
  if (!html.classList.contains("pt-cover")) setTimeout(function () { html.classList.remove("pt-r"); }, 2000);

  // --- Neue Seite: aufdecken, falls wir per Wisch gekommen sind
  if (html.classList.contains("pt-cover")) {
    var started = false;
    var reveal = function () {
      if (started) return;
      started = true;
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          html.classList.add("pt-reveal");
          setTimeout(function () { html.classList.remove("pt-cover", "pt-reveal", "pt-r"); }, 1000);
        });
      });
    };
    if (document.readyState === "complete") {
      setTimeout(reveal, 120);
    } else {
      window.addEventListener("load", function () { setTimeout(reveal, 120); });
      setTimeout(reveal, 1000); // Sicherheitsnetz, falls ein Bild hängt
    }
  }

  // --- Alte Seite: Wisch starten und danach navigieren
  document.addEventListener("click", function (e) {
    if (reduce || nativeFlip) return;
    if (e.defaultPrevented || e.button !== 0) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

    var a = e.target.closest("a[href]");
    if (!a) return;
    if (a.target && a.target !== "_self") return;
    if (a.hasAttribute("download")) return;

    var url = new URL(a.href, location.href);
    // Nur interne Seiten (kein mailto:, tel: oder externe Links)
    if (url.protocol !== location.protocol || url.host !== location.host) return;
    // Gleiche Seite: kein Wisch
    if (samePage(location.href, url.href)) return;

    e.preventDefault();
    if (html.classList.contains("pt-leaving")) return; // Doppeltipp: nur einmal wechseln
    // Zielseite links im Menü: das alte Blatt blättert weg, die neue Seite liegt schon da (kein Aufdecken nötig).
    // Zielseite rechts im Menü: die alte Seite wird abgedunkelt, die neue Seite blättert herein.
    var weg = flipsRight(location.href, url.href);
    try {
      sessionStorage.setItem("ptd", weg ? "r" : "l");
      if (!weg) sessionStorage.setItem("pt", "1");
    } catch (err) {}
    if (!weg) window.name = "pt";
    html.classList.toggle("pt-r", weg);
    html.classList.add("pt-leaving");
    setTimeout(function () { location.href = url.href; }, COVER_MS);
    // Notausgang: klappt der Seitenwechsel nicht (z. B. kein Netz), Wisch wieder wegnehmen
    setTimeout(function () { html.classList.remove("pt-leaving", "pt-r"); }, COVER_MS + 4000);
  });

  // Zurück-Button (Seite aus dem Cache): Wisch nicht stehen lassen
  window.addEventListener("pageshow", function (e) {
    if (e.persisted) html.classList.remove("pt-leaving", "pt-cover", "pt-reveal", "pt-r");
  });
})();
