/* =====================================================================
   maps.js – eigene, vereinfachte Pixel-Karten (Stufe 5)
   ---------------------------------------------------------------------
   Von Hand gezeichnet. Die offizielle Karte (Bulbapedia „Hoenn“) diente nur
   als Vorlage für Lage und Verbindungen – nichts ist abgepaust.
   Die Lage steht NICHT in PokéAPI; die Namen und Fundorte kommen aus
   data/places.js (PokéAPI). Raster: 352 × 264, Punkte in Vielfachen von 8.
   towns:  Ort -> [x, y]
   routes: Ort -> Linienzug [[x, y], …]; water = Seeweg (gestrichelt)
   land:   Umriss der Landflächen (vereinfacht)
   ===================================================================== */
window.PK_MAPS = {
  hoenn: {
    size: [352, 264],
    land: [
      "M8 16 H320 V112 H256 V168 H200 V232 H72 V200 H8 Z",     // Festland (vereinfacht)
      "M20 236 H44 V260 H20 Z",                                 // Faustauhaven
      "M324 116 H348 V140 H324 Z",                              // Moosbach
      "M276 164 H300 V188 H276 Z",                              // Xeneroville
      "M324 212 H348 V236 H324 Z",                              // Prachtpolis
      "M228 228 H252 V252 H228 Z",                              // Floßbrunn
    ],
    towns: {
      "littleroot-town": [96, 216], "oldale-town": [96, 168], "petalburg-city": [32, 168], "rustboro-city": [32, 96],
      "dewford-town": [32, 248], "slateport-city": [176, 224], "mauville-city": [176, 152], "verdanturf-town": [112, 152],
      "fallarbor-town": [96, 32], "lavaridge-town": [136, 88], "fortree-city": [240, 32], "lilycove-city": [304, 96],
      "mossdeep-city": [336, 128], "sootopolis-city": [288, 176], "ever-grande-city": [336, 224], "pacifidlog-town": [240, 240],
    },
    routes: {
      "hoenn-route-101": { line: [[96, 216], [96, 168]] },
      "hoenn-route-102": { line: [[96, 168], [32, 168]] },
      "hoenn-route-103": { line: [[96, 168], [96, 128], [144, 128]] },
      "hoenn-route-104": { line: [[32, 168], [32, 96]] },
      "hoenn-route-105": { line: [[32, 176], [16, 176], [16, 216]], water: true },
      "hoenn-route-106": { line: [[16, 216], [16, 248], [26, 248]], water: true },
      "hoenn-route-107": { line: [[38, 248], [80, 248]], water: true },
      "hoenn-route-108": { line: [[80, 248], [128, 248]], water: true },
      "hoenn-route-109": { line: [[128, 248], [176, 248], [176, 230]], water: true },
      "hoenn-route-110": { line: [[176, 224], [176, 152]] },
      "hoenn-route-111": { line: [[176, 152], [176, 56]] },
      "hoenn-route-112": { line: [[176, 88], [136, 88]] },
      "hoenn-route-113": { line: [[176, 56], [96, 56], [96, 32]] },
      "hoenn-route-114": { line: [[96, 32], [48, 32], [48, 64]] },
      "hoenn-route-115": { line: [[48, 64], [32, 64], [32, 96]] },
      "hoenn-route-116": { line: [[32, 96], [80, 96]] },
      "rusturf-tunnel":  { line: [[80, 96], [112, 96], [112, 152]], tunnel: true },
      "hoenn-route-117": { line: [[112, 152], [176, 152]] },
      "hoenn-route-118": { line: [[176, 152], [240, 152]] },
      "hoenn-route-119": { line: [[240, 152], [240, 32]] },
      "hoenn-route-120": { line: [[240, 32], [272, 32], [272, 80]] },
      "hoenn-route-121": { line: [[272, 80], [272, 96], [304, 96]] },
      "hoenn-route-122": { line: [[272, 96], [272, 128]], water: true },
      "hoenn-route-123": { line: [[272, 128], [272, 152], [240, 152]] },
      "hoenn-route-124": { line: [[304, 96], [336, 96], [336, 122]], water: true },
      "hoenn-route-125": { line: [[342, 128], [344, 128], [344, 104]], water: true },
      "hoenn-route-126": { line: [[330, 128], [288, 128], [288, 170]], water: true },
      "hoenn-route-127": { line: [[336, 134], [336, 184]], water: true },
      "hoenn-route-128": { line: [[336, 184], [336, 218]], water: true },
      "hoenn-route-129": { line: [[336, 200], [304, 200]], water: true },
      "hoenn-route-130": { line: [[304, 200], [272, 200]], water: true },
      "hoenn-route-131": { line: [[272, 200], [240, 200], [240, 234]], water: true },
      "hoenn-route-132": { line: [[234, 240], [224, 240]], water: true },
      "hoenn-route-133": { line: [[224, 240], [200, 240]], water: true },
      "hoenn-route-134": { line: [[200, 240], [200, 224], [182, 224]], water: true },
    },
  },
};
