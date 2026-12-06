/* =====================================================================
   places.js – Stufe 5: Orte und Fundorte
   ---------------------------------------------------------------------
   Daten: data/places.js (aus PokéAPI, gebaut mit tools/build_places.py)
   - welche Pokémon an einem Ort vorkommen, nach Art des Treffens sortiert
   - wo man ein Pokémon im gewählten Spiel fängt ("Wo fangen?")
   Häufigkeit als Wort: häufig / ab und zu / selten (Schwellen oben).
   ===================================================================== */
window.PK = window.PK || {};

PK.PLACE_RULES = {
  often: 20,       // ab so viel % "häufig"
  sometimes: 5,    // ab so viel % "ab und zu", darunter "selten"
};

const METHOD_GROUP = { walk: "grass", horde: "grass", surf: "surf", "old-rod": "fish", "good-rod": "fish", "super-rod": "fish",
  "feebas-tile-fishing": "fish", "rock-smash": "rock", static: "special", "roaming-grass": "roam", "roaming-water": "roam" };
/* Keine wilden Pokémon: Geschenke, Eier, Tausch, Bonus-Discs. Sie stehen nicht bei den Fundorten
   (Fossilien aus Metarost City sind Geschenke). Alles Unbekannte landet unter „Sonstige“. */
const NOT_WILD = ["gift", "gift-egg", "npc-trade", "colosseum-bonus-disc-jpn", "colosseum-bonus-disc-us", "pokemon-channel-pal"];
const ROD_DE = { "old-rod": "Angel", "good-rod": "Profiangel", "super-rod": "Superangel" };
const GROUP_ORDER = ["grass", "surf", "fish", "rock", "special", "roam", "other"];
const CAVE_WORDS = /(cave|tunnel|falls|mt-|tower|cavern|path|hideout|ship|underpass|pillar|chamber|grotto|ruins)/;

/* In welcher Region spielt das Spiel? (nur Regionen, für die es schon eine Karte gibt) */
PK.regionFor = (game, data) => Object.keys(data.regions).find(r => data.regions[r].games.includes(game.id)) || null;

/* Titel einer Gruppe; "Laufen" heißt in Höhlen nicht "im Gras" */
PK.groupTitle = (group, placeId) => ({
  grass: CAVE_WORDS.test(placeId) ? "IN DER HÖHLE" : "IM GRAS", surf: "SURFEN", fish: "ANGELN", rock: "ZERTRÜMMERER",
  special: "EINMALIGE BEGEGNUNG", roam: "STREIFT UMHER", other: "SONSTIGE",
}[group]);
PK.groupWord = (group, placeId) => ({
  grass: CAVE_WORDS.test(placeId) ? "In der Höhle" : "Im Gras", surf: "Surfen", fish: "Angeln", rock: "Zertrümmerer",
  special: "Einmalige Begegnung", roam: "Streift umher", other: "Sonstige",
}[group]);

PK.freqWord = chance => chance >= PK.PLACE_RULES.often ? { word: "häufig", cls: "hi" }
  : chance >= PK.PLACE_RULES.sometimes ? { word: "ab und zu", cls: "mid" } : { word: "selten", cls: "lo" };

/* Einträge eines Bereichs für die Versionen des Spiels zusammenfassen.
   Ergebnis: [{ group, rows: [{ id, chance, min, max, rods: [..], only: [Versionen] | null }] }] */
PK.areaEncounters = function (areaId, data, versions) {
  const byVersion = data.enc[String(areaId)] || {};
  const merged = new Map();   // "group:id" -> Zeile
  for (const v of versions) {
    for (const [id, method, min, max, chance] of byVersion[v] || []) {
      if (NOT_WILD.includes(method)) continue;
      const group = METHOD_GROUP[method] || "other";
      const key = group + ":" + id;
      const row = merged.get(key) || { id, group, chance: 0, min: 999, max: 0, rods: [], versions: new Set(), perVersion: {} };
      row.min = Math.min(row.min, min);
      row.max = Math.max(row.max, max);
      // Pro Version: höchste Chance über die Angeln; über die Versionen: die höchste
      row.perVersion[v] = Math.max(row.perVersion[v] || 0, chance);
      row.chance = Math.max(row.chance, row.perVersion[v]);
      if (ROD_DE[method] && !row.rods.includes(ROD_DE[method])) row.rods.push(ROD_DE[method]);
      row.versions.add(v);
      merged.set(key, row);
    }
  }
  const groups = {};
  for (const r of merged.values()) {
    r.rods.sort((a, b) => Object.values(ROD_DE).indexOf(a) - Object.values(ROD_DE).indexOf(b));
    r.only = versions.length > 1 && r.versions.size < versions.length ? [...r.versions] : null;
    delete r.versions; delete r.perVersion;
    (groups[r.group] = groups[r.group] || []).push(r);
  }
  return GROUP_ORDER.filter(g => groups[g]).map(g => ({ group: g, rows: groups[g].sort((a, b) => b.chance - a.chance || a.id - b.id) }));
};

/* Wie viele verschiedene Pokémon gibt es an einem Ort (alle Bereiche)? */
PK.placeMonCount = function (place, data, versions) {
  const ids = new Set();
  place.areas.forEach(a => PK.areaEncounters(a.id, data, versions).forEach(g => g.rows.forEach(r => ids.add(r.id))));
  return ids.size;
};

/* Wo fange ich ein Pokémon? -> [{ place, area, group, min, max, chance, rods }] (häufigste zuerst) */
PK.whereToCatch = function (monId, region, data, versions) {
  const out = [];
  for (const place of data.regions[region].places) {
    for (const area of place.areas) {
      for (const g of PK.areaEncounters(area.id, data, versions)) {
        const r = g.rows.find(x => x.id === monId);
        if (r) out.push({ place, area, group: g.group, min: r.min, max: r.max, chance: r.chance, rods: r.rods, only: r.only });
      }
    }
  }
  return out.sort((a, b) => b.chance - a.chance);
};

/* Level als Text: "Lv 4" oder "Lv 3–4" */
PK.levelText = (min, max) => min === max ? `Lv\u00a0${min}` : `Lv\u00a0${min}\u2060–\u2060${max}`;   // nie umbrechen (geschützt)   // „Lv“ nie allein am Zeilenende

/* Name eines Bereichs: bei mehreren Bereichen der deutsche Bereichsname, sonst der Ort */
PK.areaName = (place, area) => place.areas.length > 1 && area.de ? area.de : place.de;

/* ---------- Stufe 5b: Orts-Extras (nur Smaragd, data/extras.js) ---------- */
PK.extrasFor = (game, ex) => ex && ex.game === game.id ? ex : null;

/* Hinweis zu einem Item: wo und wie */
PK.itemNote = function (it) {
  if (it.kind === "ball") return it.where ? `im Pokéball · ${it.where}` : "im Pokéball";
  if (it.kind === "tree") return "am Beerenbaum";
  if (it.kind === "reward") return it.where || "";                // Arena-Belohnung: Satz steht schon fertig da
  if (it.kind === "prize") return `${it.where || "Preis"} · ${it.coins} Münzen`;
  return it.where ? `im ${it.where}` : "";   // Geschenk: „im Blumenladen“; ohne Angabe im Spielcode keine Zeile
};

/* Personen als Name + ein Satz */
PK.personText = function (p) {
  if (p.kind === "deleter") return { name: "Attacken-Verlerner", text: "Dein Pokémon vergisst eine Attacke, auch eine VM." };
  if (p.kind === "relearner") return { name: "Attacken-Erinnerer", text: p.pays === "heart-scale" ? "Bringt eine vergessene Attacke zurück, für eine Herzschuppe." : "Bringt eine vergessene Attacke zurück." };
  return { name: "Attacken-Lehrer", text: `Lehrt ${p.moveDe}.${p.once ? " Nur ein einziges Mal." : ""}` };
};

/* Wo gibt es eine TM? -> kurze Texte, höchstens zwei */
PK.tmWhere = function (label, ex, places) {
  const list = (ex && ex.tms[label]) || [];
  const placeDe = id => (places.find(p => p.id === id) || { de: id }).de;
  const how = { gift: "Geschenk", shop: "kaufen", hidden: "versteckt", gym: "Arena-Belohnung", ball: "", prize: "" };
  const seen = new Set();
  return list.map(w => {
    const pd = placeDe(w.place);
    const at = w.where ? (w.where.includes(pd) ? w.where : `${w.where} ${pd}`) : pd;
    const extra = w.how === "prize" ? `${w.coins} Münzen` : how[w.how];
    return extra ? `${at} · ${extra}` : at;
  }).filter(t => !seen.has(t) && seen.add(t)).slice(0, 2);
};

/* Hat ein Ort etwas zu bieten außer wilden Pokémon? */
PK.extrasSummary = function (e) {
  if (!e) return [];
  const out = [];
  if (e.gym) out.push("Arena");
  if (e.items.length || e.gifts.length) out.push("Items");
  if (e.people.length) out.push("Personen");
  if (e.shops.length) out.push("Shop");
  return out;
};

/* ---------- Stufe 5c: Item-Steckbrief ---------- */
/* Schreibweise der alten Texte glätten, Inhalt bleibt gleich:
   Zeilenumbrüche -> Leerzeichen, Trennstriche zusammenziehen („Pflan- zen“ -> „Pflanzen“),
   Großbuchstaben-Wörter normal schreiben („POKéMON“ -> „Pokémon“, „GENAUIGKEIT“ -> „Genauigkeit“, „BEEREn“ -> „Beeren“).
   Kurze Kürzel (KP, AP, TM, VM) bleiben groß. */
PK.cleanFlavor = function (text) {
  let t = String(text).replace(/[\n\f\r]+/g, " ").replace(/\s{2,}/g, " ").trim();
  t = t.replace(/([a-zäöüß])-\s+([a-zäöüß])/g, "$1$2");
  t = t.replace(/POKéMON/g, "Pokémon").replace(/POKé/g, "Poké");
  t = t.replace(/\b([A-ZÄÖÜ]{3,})([a-zäöüß]*)\b/g, (m, caps, tail) => caps[0] + caps.slice(1).toLowerCase() + tail);
  return t;
};

/* Beschreibung fürs Spiel: genau dieses Spiel, sonst die Schwester-Edition, sonst die neueste ältere, sonst die älteste neuere */
PK.flavorFor = function (item, game) {
  const f = item.flavor || {}, order = PK.VERSION_GROUP_ORDER, here = order.indexOf(game.id);
  const pick = f[game.id] || f[PK.EVO_SAME_WORLD[game.id]] ||
    (Object.keys(f).filter(v => order.indexOf(v) >= 0 && order.indexOf(v) < here).sort((a, b) => order.indexOf(b) - order.indexOf(a)).map(v => f[v])[0]) ||
    (Object.keys(f).filter(v => order.indexOf(v) > here).sort((a, b) => order.indexOf(a) - order.indexOf(b)).map(v => f[v])[0]);
  return pick ? PK.cleanFlavor(pick) : null;
};

/* Wo gibt es das Item im Spiel? -> { places: [Ortsnamen], text } */
PK.itemPlaces = function (slug, ex, places) {
  if (!ex) return null;
  const KIND = { ball: "im Pokéball", tree: "am Beerenbaum", hidden: "versteckt", gift: "Geschenk", prize: "Spielhallen-Preis", shop: "zu kaufen", reward: "Arena-Belohnung" };
  const hits = [];
  for (const [pid, v] of Object.entries(ex.places)) {
    for (const it of [...v.items, ...v.gifts]) if (it.slug === slug) hits.push({ pid, kind: it.kind });
    for (const sh of v.shops) if (sh.items.some(x => x.slug === slug)) hits.push({ pid, kind: "shop" });
    if (v.gym && v.gym.reward && v.gym.reward.slug === slug) hits.push({ pid, kind: "reward" });
  }
  if (!hits.length) return { places: [], text: "Kein fester Fundort in diesem Spiel." };
  const de = id => (places.find(p => p.id === id) || { de: id }).de;
  const names = [...new Set(hits.map(h => de(h.pid)))];
  const kinds = [...new Set(hits.map(h => h.kind))];
  if (names.length === 1) return { places: names, text: `Nur hier: ${KIND[kinds[0]].replace(/^./, c => c.toUpperCase())} (${names[0]}).` };
  const tail = kinds.length === 1 ? ` Überall ${KIND[kinds[0]]}.` : "";
  return { places: names, text: names.join("\u00a0· ") + "." + tail };   // Punkt hängt am vorigen Wort
};
