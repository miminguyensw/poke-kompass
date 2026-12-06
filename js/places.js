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
/* Gilt ein Eintrag unter normalen Bedingungen (und zur gewählten Tageszeit)?
   Ab Gen 4 tragen Einträge Bedingungen: Standardwerte (swarm-no, radar-off, slot2-none …) sind „normal“,
   alles andere (Schwarm, Poké-Radar, GBA-Slot …) ist eine besondere Bedingung. */
function condState(conds, data, time) {
  const times = conds.filter(c => c.startsWith("time-")), other = conds.filter(c => !c.startsWith("time-"));
  if (time && times.length && !times.includes("time-" + time)) return "off";      // andere Tageszeit
  return other.every(c => (data.normalConds || []).includes(c)) ? "normal" : "special";
}

/* Einträge eines Bereichs für die Versionen des Spiels zusammenfassen.
   opts.time: "morning" | "day" | "night" (ab Gen 4); ohne: Einträge ohne Tageszeit-Bedingung.
   Chancen: innerhalb einer Version und Methode zusammengezählt (Teil-Plätze), über Angeln und Versionen die höchste.
   Ergebnis: [{ group, rows: [{ id, chance, min, max, rods: [..], only: [Versionen] | null }] }] */
PK.areaEncounters = function (areaId, data, versions, opts = {}) {
  const byVersion = data.enc[String(areaId)] || {};
  const sums = new Map();   // "version|method|id" -> { chance, min, max }
  for (const v of versions) {
    for (const [id, method, min, max, chance, conds = []] of byVersion[v] || []) {
      if (NOT_WILD.includes(method)) continue;
      if (!opts.time && conds.some(c => c.startsWith("time-")) && !conds.includes("time-day")) continue;   // ohne Uhr: Tag
      if (condState(conds, data, opts.time || "day") !== "normal") continue;
      const k = `${v}|${method}|${id}`, sm = sums.get(k) || { chance: 0, min: 999, max: 0 };
      sm.chance += chance; sm.min = Math.min(sm.min, min); sm.max = Math.max(sm.max, max);
      sums.set(k, sm);
    }
  }
  const merged = new Map();   // "group:id" -> Zeile
  for (const [k, sm] of sums) {
    const [v, method, idText] = k.split("|"), id = +idText, group = METHOD_GROUP[method] || "other", key = group + ":" + id;
    const row = merged.get(key) || { id, group, chance: 0, min: 999, max: 0, rods: [], versions: new Set() };
    row.min = Math.min(row.min, sm.min); row.max = Math.max(row.max, sm.max);
    row.chance = Math.max(row.chance, sm.chance);
    if (ROD_DE[method] && !row.rods.includes(ROD_DE[method])) row.rods.push(ROD_DE[method]);
    row.versions.add(v);
    merged.set(key, row);
  }
  const groups = {};
  for (const r of merged.values()) {
    r.rods.sort((a, b) => Object.values(ROD_DE).indexOf(a) - Object.values(ROD_DE).indexOf(b));
    r.only = versions.length > 1 && r.versions.size < versions.length ? [...r.versions] : null;
    delete r.versions;
    (groups[r.group] = groups[r.group] || []).push(r);
  }
  return GROUP_ORDER.filter(g => groups[g]).map(g => ({ group: g, rows: groups[g].sort((a, b) => b.chance - a.chance || a.id - b.id) }));
};

/* Marke für eine besondere Bedingung */
const COND_DE = { "swarm-yes": "SCHWARM", "radar-on": "POKÉ-RADAR", "slot2-ruby": "IM SLOT: RUBIN", "slot2-sapphire": "IM SLOT: SAPHIR",
  "slot2-emerald": "IM SLOT: SMARAGD", "slot2-firered": "IM SLOT: FEUERROT", "slot2-leafgreen": "IM SLOT: BLATTGRÜN",
  "story-progress-national-dex": "NATIONALDEX" };
const COND_GROUP_DE = { "honey-tree-group": "HONIGBAUM", "great-marsh-daily-slot": "GROSSMOOR, TÄGLICH", season: "JAHRESZEIT", radio: "RADIO" };
PK.condLabel = (c, data) => COND_DE[c] || COND_GROUP_DE[(data.condGroup || {})[c]] || "BESONDERS";

/* Pokémon, die nur mit besonderer Bedingung kommen (und sonst nicht in derselben Gruppe dort sind) */
PK.areaSpecial = function (areaId, data, versions, opts = {}) {
  const normal = new Set(PK.areaEncounters(areaId, data, versions, opts).flatMap(g => g.rows.map(r => g.group + ":" + r.id)));
  const byVersion = data.enc[String(areaId)] || {}, out = new Map();
  for (const v of versions) {
    for (const [id, method, min, max, , conds = []] of byVersion[v] || []) {
      if (NOT_WILD.includes(method) || condState(conds, data, opts.time || "day") !== "special") continue;
      const group = METHOD_GROUP[method] || "other";
      if (normal.has(group + ":" + id)) continue;
      const labels = [...new Set(conds.filter(c => !c.startsWith("time-") && !(data.normalConds || []).includes(c)).map(c => PK.condLabel(c, data)))];
      const key = id + ":" + labels.join("+");
      const row = out.get(key) || { id, group, labels, min: 999, max: 0 };
      row.min = Math.min(row.min, min); row.max = Math.max(row.max, max);
      out.set(key, row);
    }
  }
  return [...out.values()].sort((a, b) => a.labels.join().localeCompare(b.labels.join()) || a.id - b.id);
};


/* Wie viele verschiedene Pokémon gibt es an einem Ort (alle Bereiche)? */
PK.placeMonCount = function (place, data, versions, times = null) {
  const ids = new Set();
  for (const time of times || [null]) place.areas.forEach(a => PK.areaEncounters(a.id, data, versions, { time }).forEach(g => g.rows.forEach(r => ids.add(r.id))));
  return ids.size;
};

/* Wo fange ich ein Pokémon? -> [{ place, area, group, min, max, chance, rods }] (häufigste zuerst) */
/* times: Tageszeiten des Spiels (ab Gen 4) – dann steht bei jedem Fundort, wann es dort ist */
PK.whereToCatch = function (monId, region, data, versions, times = null) {
  const out = new Map();
  for (const place of data.regions[region].places) {
    for (const area of place.areas) {
      for (const time of times || [null]) {
        for (const g of PK.areaEncounters(area.id, data, versions, { time })) {
          const r = g.rows.find(x => x.id === monId);
          if (!r) continue;
          const key = area.id + ":" + g.group, w = out.get(key) || { place, area, group: g.group, min: r.min, max: r.max, chance: 0, rods: r.rods, only: r.only, times: [] };
          w.min = Math.min(w.min, r.min); w.max = Math.max(w.max, r.max); w.chance = Math.max(w.chance, r.chance);
          if (time) w.times.push(time);
          out.set(key, w);
        }
      }
    }
  }
  return [...out.values()].map(w => ({ ...w, times: times && w.times.length < times.length ? w.times : null })).sort((a, b) => b.chance - a.chance);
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
