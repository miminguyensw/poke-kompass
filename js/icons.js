/* =====================================================================
   icons.js – eigenes Pixel-Icon-Set (design/DESIGN-SYSTEM.md 13.2)
   ---------------------------------------------------------------------
   Jedes Icon ist ein 8×8-Raster, gezeigt in 16×16 (doppelt, scharf).
   "#" = Pixel in Textfarbe (currentColor), "A" = Pixel in Akzent-Gelb, "." = leer.
   So nutzt man sie:
   1. In HTML:   <i class="icon" data-icon="cursor"></i>   (wird beim Laden gefüllt)
   2. In JS:     PK.icon("cursor")                          (fertiges SVG als Text)
   3. In CSS:    mask-image: var(--i-cursor)                (für ::before/::after)
   Icons sind Deko (aria-hidden); die Bedeutung steht immer im Text oder aria-label.
   Funktioniert per Doppelklick (file://), weil alles hier in der Datei steckt.
   ===================================================================== */
window.PK = window.PK || {};

PK.ICON = {
  cursor:  ["#.......", "##......", "###.....", "####....", "####....", "###.....", "##......", "#......."],
  open:    ["........", ".#......", ".##.....", ".###....", ".###....", ".##.....", ".#......", "........"],
  close:   ["........", "........", "#######.", ".#####..", "..###...", "...#....", "........", "........"],
  search:  [".####...", "#....#..", "#....#..", "#....#..", "#....#..", ".####...", ".....##.", "......##"],
  x:       ["##....##", "###..###", ".######.", "..####..", "..####..", ".######.", "###..###", "##....##"],
  chevron: ["........", "........", "##....##", ".##..##.", "..####..", "...##...", "........", "........"],
  star:    ["...##...", "...##...", "########", ".######.", "..####..", ".######.", ".##..##.", "##....##"],
  sword:   ["......##", ".....###", "....###.", "#..###..", ".####...", "..##....", ".#.##...", "#...#..."],
  speed:   ["........", "##..##..", ".##..##.", "..##..##", "..##..##", ".##..##.", "##..##..", "........"],
  heart:   ["........", ".##..##.", "########", "########", ".######.", "..####..", "...##...", "........"],
  warn:    ["...##...", "..####..", "..#..#..", ".##..##.", ".######.", "###..###", "########", "........"],
  check:   ["........", ".......#", "......##", "#....##.", "##..##..", ".####...", "..##....", "........"],
  plus:    ["...##...", "...##...", "...##...", "########", "########", "...##...", "...##...", "...##..."],
  minus:   ["........", "........", "........", "########", "########", "........", "........", "........"],
  lock:    ["..####..", ".#....#.", ".#....#.", "########", "########", "###..###", "########", "########"],
  dot:     ["........", "........", "........", "...##...", "...##...", "........", "........", "........"],
  share:   ["...##...", "..####..", ".#.##.#.", "...##...", "##.##.##", "#......#", "#......#", "########"],
  download:["...##...", "...##...", "...##...", ".######.", "..####..", "...##...", "#......#", "########"],
  arrow:   ["........", "....#...", "....##..", "#######.", "#######.", "....##..", "....#...", "........"],
  compass: ["..####..", ".#....#.", "#....AA#", "#...AA.#", "#..##..#", "#.##...#", ".#....#.", "..####.."],
};

(function () {
  // Raster -> SVG-Rechtecke (je Zeile zusammenhängende Pixel als ein Rechteck)
  function rects(rows, ch) {
    let out = "";
    rows.forEach((row, y) => {
      for (let x = 0; x < 8; x++) {
        if (row[x] !== ch) continue;
        let w = 1;
        while (row[x + w] === ch) w++;
        out += `<rect x="${x}" y="${y}" width="${w}" height="1"/>`;
        x += w - 1;
      }
    });
    return out;
  }

  PK.icon = function (name, cls = "") {
    const rows = PK.ICON[name];
    if (!rows) return "";
    const accent = rects(rows, "A");
    return `<svg class="icon ${cls}" viewBox="0 0 8 8" width="16" height="16" shape-rendering="crispEdges" aria-hidden="true" focusable="false">` +
      `<g fill="currentColor">${rects(rows, "#")}</g>` +
      (accent ? `<g fill="var(--accent)">${accent}</g>` : "") + `</svg>`;
  };

  // Für CSS: jedes Icon als Maske (--i-name), damit ::before/::after dieselben Pixel nutzen
  const vars = Object.keys(PK.ICON).map(name => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" shape-rendering="crispEdges"><g fill="#000">${rects(PK.ICON[name], "#")}${rects(PK.ICON[name], "A")}</g></svg>`;
    return `--i-${name}: url("data:image/svg+xml,${encodeURIComponent(svg)}");`;
  }).join("");
  const style = document.createElement("style");
  style.textContent = `:root{${vars}}`;
  document.head.appendChild(style);

  // <i class="icon" data-icon="name"> in fertiges SVG verwandeln
  PK.fillIcons = function (root = document) {
    root.querySelectorAll("i[data-icon]").forEach(el => { el.outerHTML = PK.icon(el.dataset.icon, el.className.replace("icon", "").trim()); });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => PK.fillIcons());
  else PK.fillIcons();
})();
