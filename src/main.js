// La Bottoneria — piccoli comportamenti del sito
(function () {
  // menu mobile
  var btn = document.querySelector(".menu-btn");
  var menu = document.getElementById("menu");
  if (btn && menu) {
    btn.addEventListener("click", function () {
      var aperto = menu.classList.toggle("aperto");
      btn.setAttribute("aria-expanded", aperto ? "true" : "false");
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && menu.classList.contains("aperto")) {
        menu.classList.remove("aperto");
        btn.setAttribute("aria-expanded", "false");
        btn.focus();
      }
    });
  }

  // anno nel piè di pagina
  document.querySelectorAll("[data-anno]").forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });

  // "Aperto ora" / "Chiuso ora" (ora di Brescia)
  function oraItalia() {
    try {
      var parti = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/Rome", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false
      }).formatToParts(new Date());
      var m = {};
      parti.forEach(function (p) { m[p.type] = p.value; });
      var giorni = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      return { giorno: giorni[m.weekday], minuti: (parseInt(m.hour, 10) % 24) * 60 + parseInt(m.minute, 10) };
    } catch (e) {
      var d = new Date();
      return { giorno: d.getDay(), minuti: d.getHours() * 60 + d.getMinutes() };
    }
  }
  function min(hhmm) { var p = hhmm.split(":"); return +p[0] * 60 + +p[1]; }
  function ora(hhmm) { return hhmm.replace(/^0/, ""); }

  function testoFasce(fasce) { // ["10:00-13:00"] -> "10–13"
    return fasce.length ? fasce.map(function (f) {
      return f.split("-").map(function (h) { return ora(h).replace(":00", ""); }).join("–");
    }).join(" e ") : "chiuso";
  }
  function dataDiOggi() { // "2027-01-06", ora italiana
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit"
    }).format(new Date());
  }

  // scrive lo stato di oggi e le variazioni; "giorni" = data -> fasce lette da Google
  function mostraOrari(giorni) {
    var adesso = oraItalia(), oggi = dataDiOggi();
    document.querySelectorAll(".stato-apertura").forEach(function (el) {
      var orari;
      try { orari = JSON.parse(el.getAttribute("data-orari")); } catch (e) { return; }
      var fasce = giorni[oggi] || orari[String(adesso.giorno)] || [];
      var aperto = false, prossima = null;
      fasce.forEach(function (f) {
        var ab = f.split("-"), a = min(ab[0]), b = min(ab[1]);
        if (adesso.minuti >= a && adesso.minuti < b) { aperto = true; prossima = ab[1]; }
        else if (!aperto && prossima === null && adesso.minuti < a) { prossima = ab[0]; }
      });
      el.classList.remove("aperto", "chiuso");
      if (aperto) { el.textContent = "Aperto ora · chiude alle " + ora(prossima); el.classList.add("aperto"); }
      else if (prossima) { el.textContent = "Chiuso ora · apre alle " + ora(prossima); el.classList.add("chiuso"); }
      else { el.textContent = "Chiuso ora"; el.classList.add("chiuso"); }
      el.hidden = false;
      var tab = el.nextElementSibling;
      if (!tab) return;
      function riga(giorno) { return tab.querySelector('tr[data-giorno="' + giorno + '"]'); }
      if (riga(adesso.giorno)) riga(adesso.giorno).classList.add("oggi");
      // variazioni di oggi e dei giorni seguenti, accanto all'orario normale: "10–18 (06-01 chiuso)"
      Object.keys(giorni).forEach(function (data) {
        var giorno = new Date(data + "T12:00:00Z").getUTCDay();
        var normali = orari[String(giorno)] || [], cella = riga(giorno) && riga(giorno).querySelector("td");
        if (!cella || giorni[data].join() === normali.join()) return;
        if (data === oggi && giorni[data].length) { // oggi aperti con orario diverso: si mostra solo quello
          cella.textContent = testoFasce(giorni[data]);
          return;
        }
        var nota = document.createElement("span");
        nota.className = "variazione";
        nota.textContent = "(" + data.slice(8) + "-" + data.slice(5, 7) + " " + testoFasce(giorni[data]) + ")";
        cella.append(" ", nota);
      });
    });
  }

  // orari/orari.json è scritto ogni giorno da orari/aggiorna.php (scheda Google);
  // se manca, è vecchio o non è valido restano gli orari normali
  function giorniValidi(dati) {
    var oggi = dataDiOggi(), fine = new Date(Date.parse(oggi + "T12:00:00Z") + 6 * 86400000).toISOString().slice(0, 10);
    var validi = {};
    Object.keys((dati && dati.giorni) || {}).forEach(function (data) {
      var fasce = dati.giorni[data];
      if (/^\d{4}-\d\d-\d\d$/.test(data) && data >= oggi && data <= fine && Array.isArray(fasce) &&
          fasce.every(function (f) { return /^\d\d:\d\d-\d\d:\d\d$/.test(f); })) validi[data] = fasce;
    });
    return validi;
  }
  if (document.querySelector(".stato-apertura")) {
    // se la risposta tarda si parte con gli orari normali, per non lasciare il vuoto
    var attesa = setTimeout(function () { mostraOrari({}); }, 1500);
    fetch("orari/orari.json", { cache: "no-cache" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(giorniValidi)
      .catch(function () { return {}; })
      .then(function (giorni) { clearTimeout(attesa); mostraOrari(giorni); });
  }

  // mappa caricata solo su richiesta (niente cookie di Google prima del clic)
  document.querySelectorAll("[data-mappa]").forEach(function (box) {
    var b = box.querySelector("button");
    if (!b) return;
    b.addEventListener("click", function () {
      var f = document.createElement("iframe");
      f.src = box.getAttribute("data-mappa");
      f.title = "Mappa: La Bottoneria, via Cremona 76, Brescia";
      f.loading = "lazy";
      f.referrerPolicy = "no-referrer-when-downgrade";
      box.innerHTML = "";
      box.appendChild(f);
      box.classList.add("caricata");
    });
  });
})();

// apertura a scorrimento
(function () {
  var box = document.querySelector(".slider");
  if (!box) return;
  var slides = box.querySelectorAll(".slide");
  var punti = box.querySelectorAll(".punti button");
  var i = 0, timer = null;
  var ridotto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function vai(n) {
    slides[i].classList.remove("attiva");
    slides[i].setAttribute("aria-hidden", "true");
    slides[i].querySelectorAll("a").forEach(function (a) { a.tabIndex = -1; });
    punti[i].removeAttribute("aria-current");
    i = (n + slides.length) % slides.length;
    var s = slides[i];
    // riavvia le animazioni (ricciolo che si disegna)
    s.classList.remove("attiva"); void s.offsetWidth; s.classList.add("attiva");
    s.removeAttribute("aria-hidden");
    s.querySelectorAll("a").forEach(function (a) { a.removeAttribute("tabindex"); });
    punti[i].setAttribute("aria-current", "true");
  }
  function avvia() { if (!ridotto) { ferma(); timer = setInterval(function () { vai(i + 1); }, 6500); } }
  function ferma() { if (timer) clearInterval(timer); timer = null; }
  box.querySelector(".freccia-sx").addEventListener("click", function () { vai(i - 1); avvia(); });
  box.querySelector(".freccia-dx").addEventListener("click", function () { vai(i + 1); avvia(); });
  punti.forEach(function (p, n) { p.addEventListener("click", function () { vai(n); avvia(); }); });
  box.addEventListener("mouseenter", ferma);
  box.addEventListener("mouseleave", avvia);
  box.addEventListener("focusin", ferma);
  // scorrimento col dito
  var x0 = null;
  box.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  box.addEventListener("touchend", function (e) {
    if (x0 === null) return;
    var dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 40) { vai(dx < 0 ? i + 1 : i - 1); avvia(); }
    x0 = null;
  });
  avvia();
})();

// caroselli con frecce
document.querySelectorAll("[data-carosello]").forEach(function (box) {
  var pista = box.querySelector(".car-pista");
  var prec = box.querySelector(".car-prec");
  var succ = box.querySelector(".car-succ");
  if (!pista || !prec || !succ) return;
  function passo() {
    var li = pista.querySelector("li");
    if (!li) return pista.clientWidth;
    var gap = parseFloat(getComputedStyle(pista).columnGap) || 0;
    return li.offsetWidth + gap; // una foto alla volta
  }
  function aggiorna() {
    var max = pista.scrollWidth - pista.clientWidth - 2;
    prec.disabled = pista.scrollLeft <= 2;
    succ.disabled = pista.scrollLeft >= max;
    box.querySelector(".car-frecce").hidden = max <= 0;
  }
  prec.addEventListener("click", function () { pista.scrollBy({ left: -passo(), behavior: "smooth" }); });
  succ.addEventListener("click", function () { pista.scrollBy({ left: passo(), behavior: "smooth" }); });
  pista.addEventListener("scroll", function () { window.requestAnimationFrame(aggiorna); }, { passive: true });
  window.addEventListener("resize", aggiorna);
  aggiorna();
});

// lightbox delle gallerie: clic sulla foto, frecce o dito per scorrere
(function () {
  var link = document.querySelectorAll("a[data-lb]");
  if (!link.length) return;
  var box = document.createElement("div");
  box.className = "lightbox";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", "Foto ingrandita");
  box.innerHTML =
    '<button type="button" class="lb-chiudi" aria-label="Chiudi"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
    '<button type="button" class="lb-prec" aria-label="Foto precedente"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>' +
    '<img alt="">' +
    '<button type="button" class="lb-succ" aria-label="Foto successiva"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>' +
    '<p class="lb-conta" aria-live="polite"></p>';
  document.body.appendChild(box);
  var foto = box.querySelector("img");
  var conta = box.querySelector(".lb-conta");
  var gruppo = [], i = 0, origine = null;
  function mostra(n) {
    i = (n + gruppo.length) % gruppo.length;
    foto.src = gruppo[i].href;
    conta.textContent = (i + 1) + " / " + gruppo.length;
    var pre = new Image(); pre.src = gruppo[(i + 1) % gruppo.length].href; // precarica la successiva
  }
  function apri(a) {
    var contenitore = a.closest("[data-carosello]") || document;
    gruppo = Array.prototype.slice.call(contenitore.querySelectorAll("a[data-lb]"));
    origine = a;
    box.classList.add("aperto");
    document.body.classList.add("lb-blocco");
    mostra(gruppo.indexOf(a));
    box.querySelector(".lb-chiudi").focus();
  }
  function chiudi() {
    box.classList.remove("aperto");
    document.body.classList.remove("lb-blocco");
    foto.removeAttribute("src");
    if (origine) origine.focus();
  }
  link.forEach(function (a) {
    a.addEventListener("click", function (e) { e.preventDefault(); apri(a); });
  });
  box.querySelector(".lb-chiudi").addEventListener("click", chiudi);
  box.querySelector(".lb-prec").addEventListener("click", function () { mostra(i - 1); });
  box.querySelector(".lb-succ").addEventListener("click", function () { mostra(i + 1); });
  box.addEventListener("click", function (e) { if (e.target === box) chiudi(); });
  document.addEventListener("keydown", function (e) {
    if (!box.classList.contains("aperto")) return;
    if (e.key === "Escape") chiudi();
    else if (e.key === "ArrowLeft") mostra(i - 1);
    else if (e.key === "ArrowRight") mostra(i + 1);
    else if (e.key === "Tab") { // tieni il focus dentro il lightbox
      var b = box.querySelectorAll("button"), primo = b[0], ultimo = b[b.length - 1];
      if (e.shiftKey && document.activeElement === primo) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primo.focus(); }
    }
  });
  var x0 = null;
  box.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  box.addEventListener("touchend", function (e) {
    if (x0 === null) return;
    var dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 40) mostra(dx < 0 ? i + 1 : i - 1);
    x0 = null;
  });
})();
