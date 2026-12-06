/* =====================================================================
   sprites.js – Pokémon-Bilder scharf und ganz zeigen (design/DESIGN-SYSTEM.md 6.5)
   ---------------------------------------------------------------------
   Regeln:
   1. Nur ganzzahlig vergrößern (1×, 2×, 3×), nie krumm – sonst werden Pixel verwaschen.
   2. Am Umriss des Pokémon ausrichten, nicht am Bildrand: Viele Sprites haben
      ungleich viel leeren Rand (96er-Bilder ab Gen 8 sogar sehr viel).
      Das Pokémon steht deshalb immer mittig im Rahmen.
   3. Ist das Pokémon größer als der Rahmen, wird nur der Rest gleichmäßig abgeschnitten.
   4. Ausnahme: große Bilder (ab 200 px, z. B. Let's Go mit 384 px) sind keine Pixel-Sprites,
      sondern fertige Grafiken. Sie werden weich so weit verkleinert, dass das Pokémon ganz passt.
   Gilt für jedes <img> in einem Rahmen mit der Klasse .thumb. App und Mockup nutzen diese Datei.
   ===================================================================== */
window.PK = window.PK || {};

(function () {
  const HOP = 2;
  const BIG = 200;           // ab dieser Bildbreite kein Pixel-Sprite mehr (Pixel-Sprites sind höchstens 96 px)             // Hüpfhöhe in px (Design-System 7), oben möglichst freigehalten
  const boxes = new Map();   // Bildadresse -> Umriss {x, y, w, h}, damit jedes Bild nur einmal vermessen wird

  // Umriss = kleinstes Rechteck um alle nicht durchsichtigen Pixel
  function outline(img) {
    if (boxes.has(img.src)) return boxes.get(img.src);
    const w = img.naturalWidth, h = img.naturalHeight;
    let box = { x: 0, y: 0, w, h };   // Notfall: ganzes Bild (falls das Bild nicht lesbar ist)
    try {
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0);
      const px = ctx.getImageData(0, 0, w, h).data;
      let x0 = w, y0 = h, x1 = -1, y1 = -1;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (px[(y * w + x) * 4 + 3]) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
      }
      if (x1 >= 0) box = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    } catch { /* Bild ohne Freigabe zum Auslesen: ganzes Bild nehmen */ }
    boxes.set(img.src, box);
    return box;
  }

  // Vergrößerungsfaktor: Pixel-Sprite größter ganzzahliger Faktor (mind. 1×); große Grafik nur verkleinern
  PK.spriteScale = function (naturalWidth, o, W, H) {
    const big = naturalWidth >= BIG, fit = Math.min(W / o.w, H / o.h);
    return { big, k: big ? Math.min(1, fit) : Math.max(1, Math.floor(fit)) };
  };

  PK.fitSprite = function (img) {
    const frame = img.parentElement, W = frame.clientWidth, H = frame.clientHeight;
    if (!img.naturalWidth || !W || !H) return;
    const o = outline(img);
    const { k, big } = PK.spriteScale(img.naturalWidth, o, W, H);
    img.classList.toggle("smooth", big);
    const free = H - o.h * k;   // freie Höhe im Rahmen
    img.width = Math.round(img.naturalWidth * k);
    img.height = Math.round(img.naturalHeight * k);
    img.style.left = Math.round(W / 2 - (o.x + o.w / 2) * k) + "px";  // Umriss-Mitte = Rahmen-Mitte
    img.style.top = Math.round(Math.max(free / 2, Math.min(free, HOP)) - o.y * k) + "px";   // oben mindestens HOP Luft, sonst mittig
    img.classList.toggle("no-hop", free < HOP);   // füllt das Pokémon den Rahmen ganz aus, hüpft es nicht (sonst würde oben etwas abgeschnitten)
  };

  // Jedes Bild in einem .thumb-Rahmen anpassen, sobald es geladen ist (auch später nachgeladene)
  document.addEventListener("load", e => { if (e.target.matches?.(".thumb img")) PK.fitSprite(e.target); }, true);
  // Bilder, die schon geladen waren, bevor diese Datei lief (z. B. im Mockup)
  const catchUp = () => document.querySelectorAll(".thumb img").forEach(img => img.complete && PK.fitSprite(img));
  catchUp();
  window.addEventListener("load", catchUp);
})();
