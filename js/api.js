/* =====================================================================
   api.js – Pokémon von PokéAPI laden, zwischenspeichern und
            passend zum gewählten Spiel "zurechtschneiden"
   ===================================================================== */
window.PK = window.PK || {};

const API = "https://pokeapi.co/api/v2";
const CACHE_PREFIX = "pk:mon:v3:";   // v3: Level- UND TM-Lernlisten
const MOVE_PREFIX = "pk:move:v2:";   // v2: mit Genauigkeit und TM-Nummern
const MACHINE_PREFIX = "pk:tm:v1:";
const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9 };
const genNumber = name => ROMAN[name.replace("generation-", "")];

/* Zwischenspeicher (Stufe 6): IndexedDB statt localStorage.
   localStorage fasst nur etwa 5 MB, ein ganzes vorgeladenes Spiel braucht mehr.
   Fehlt IndexedDB (privates Fenster, Tests), läuft alles nur im Arbeitsspeicher weiter. */
PK.store = (function () {
  const mem = new Map();          // schneller Zugriff auf alles, was schon einmal gelesen wurde
  let opening = null;
  function db() {
    if (!("indexedDB" in globalThis)) return Promise.resolve(null);
    if (!opening) opening = new Promise(done => {
      try {
        const req = indexedDB.open("pokekompass", 1);
        req.onupgradeneeded = () => req.result.createObjectStore("kv");
        req.onsuccess = () => done(req.result);
        req.onerror = req.onblocked = () => done(null);
      } catch { done(null); }
    });
    return opening;
  }
  async function get(key) {
    if (mem.has(key)) return mem.get(key);
    const d = await db();
    if (!d) return null;
    return new Promise(done => {
      try {
        const q = d.transaction("kv").objectStore("kv").get(key);
        q.onsuccess = () => { const v = q.result === undefined ? null : q.result; if (v !== null) mem.set(key, v); done(v); };
        q.onerror = () => done(null);
      } catch { done(null); }
    });
  }
  async function set(key, value) {
    mem.set(key, value);
    const d = await db();
    if (!d) return;
    return new Promise(done => {
      try {
        const t = d.transaction("kv", "readwrite");
        t.objectStore("kv").put(value, key);
        t.oncomplete = t.onerror = t.onabort = () => done();
      } catch { done(); }
    });
  }
  return { get, set, has: async key => (await get(key)) !== null };
})();
const cacheGet = key => PK.store.get(key);
const cacheSet = (key, value) => PK.store.set(key, value);

/* Alte Zwischenspeicher aus localStorage aufräumen (vor Stufe 6), damit dort Platz fürs Team bleibt */
try {
  Object.keys(localStorage).filter(k => /^pk:(mon|move|tm):/.test(k)).forEach(k => localStorage.removeItem(k));
} catch { /* egal */ }

async function getJSON(url) {
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`PokéAPI antwortet mit ${resp.status}`);
  return resp.json();
}

/* Die Rohantwort der API ist ~300 KB groß (alle Attacken aller Spiele).
   Wir behalten nur, was wir brauchen – so passt viel in den Cache.     */
function compact(raw) {
  const statMap = list => Object.fromEntries(list.map(s => [s.stat.name, s.base_stat]));
  const sprites = {};
  for (const [genKey, games] of Object.entries(raw.sprites.versions || {})) {
    for (const [gameKey, s] of Object.entries(games)) {
      const still = s.front_default;
      const animated = s.animated?.front_default;
      if (still || animated) sprites[`${genKey}/${gameKey}`] = { still, animated };
    }
  }
  return {
    id: raw.id,
    types: raw.types.map(t => t.type.name),
    pastTypes: (raw.past_types || []).map(p => ({ gen: genNumber(p.generation.name), types: p.types.map(t => t.type.name) })),
    stats: statMap(raw.stats),
    pastStats: (raw.past_stats || []).map(p => ({ gen: genNumber(p.generation.name), stats: statMap(p.stats) })),
    sprites,
    spriteDefault: raw.sprites.front_default,
    learn: learnsets(raw.moves || []),
    tm: machineSets(raw.moves || []),
  };
}

/* Lernlisten: pro Spiel nur die Level-Attacken, als [Level, Attacke].
   Level 0 heißt in neueren Spielen "lernt es bei der Entwicklung".   */
function learnsets(moves) {
  const out = {};
  for (const m of moves) {
    for (const v of m.version_group_details) {
      if (v.move_learn_method.name !== "level-up") continue;
      (out[v.version_group.name] = out[v.version_group.name] || []).push([v.level_learned_at, m.move.name]);
    }
  }
  for (const list of Object.values(out)) list.sort((a, b) => a[0] - b[0]);
  return out;
}

/* TM/VM-Lernlisten: pro Spiel die Namen der Attacken */
function machineSets(moves) {
  const out = {};
  for (const m of moves) {
    for (const v of m.version_group_details) {
      if (v.move_learn_method.name !== "machine") continue;
      const list = (out[v.version_group.name] = out[v.version_group.name] || []);
      if (!list.includes(m.move.name)) list.push(m.move.name);
    }
  }
  return out;
}

PK.compactPokemon = compact; // für die Tests sichtbar machen

/* Eine Attacke: nur Typ, Stärke, Kategorie, deutscher Name und alte Werte */
function compactMove(raw) {
  const de = raw.names.find(n => n.language.name === "de");
  return {
    name: raw.name,
    de: de ? de.name : raw.name,
    type: raw.type.name,
    power: raw.power,
    accuracy: raw.accuracy,
    cls: raw.damage_class.name,
    past: (raw.past_values || []).map(p => ({ vg: p.version_group.name, power: p.power, accuracy: p.accuracy, type: p.type ? p.type.name : null })),
    // pro Spiel die Nummer des Maschinen-Eintrags in PokéAPI (daraus wird z. B. "TM13")
    machines: Object.fromEntries((raw.machines || []).map(m => [m.version_group.name, +m.machine.url.replace(/\/$/, "").split("/").pop()])),
  };
}
PK.compactMove = compactMove;

/* TM-Bezeichnung zu einer Maschinen-Nummer, z. B. 271 -> "tm13" */
PK.loadMachine = async function (id) {
  const key = MACHINE_PREFIX + id;
  const cached = await cacheGet(key);
  if (cached) return cached;
  const item = (await getJSON(`${API}/machine/${id}`)).item.name;
  await cacheSet(key, item);
  return item;
};

PK.loadMove = async function (name) {
  const key = MOVE_PREFIX + name;
  const cached = await cacheGet(key);
  if (cached) return cached;
  const data = compactMove(await getJSON(`${API}/move/${name}`));
  await cacheSet(key, data);
  return data;
};

/* Lädt ein Pokémon (aus dem Cache oder von der API) */
PK.loadPokemon = async function (id) {
  const key = CACHE_PREFIX + id;
  const cached = await cacheGet(key);
  if (cached) return cached;
  const data = compact(await getJSON(`${API}/pokemon/${id}`));
  await cacheSet(key, data);
  return data;
};

/* ---------- Entwicklungen (Stufe E) ---------- */
const SPECIES_PREFIX = "pk:species:v1:", CHAIN_PREFIX = "pk:chain:v1:", NAME_PREFIX = "pk:name:v1:";
const idFromUrl = url => +url.replace(/\/$/, "").split("/").pop();
const nameOf = x => (x && x.name) || null;

/* Art: nur die Nummer der Entwicklungskette */
PK.loadSpecies = async function (id) {
  const key = SPECIES_PREFIX + id;
  const cached = await cacheGet(key);
  if (cached) return cached;
  const raw = await getJSON(`${API}/pokemon-species/${id}`);
  const data = { id: raw.id, chain: raw.evolution_chain ? idFromUrl(raw.evolution_chain.url) : null };
  await cacheSet(key, data);
  return data;
};

/* Eine Entwicklungsbedingung, so knapp wie möglich. Alles, was wir nicht kennen,
   landet in "other" – dann zeigt die App UNKLAR statt zu raten. */
const KNOWN_DETAIL = new Set(["version_group", "is_default", "item", "trigger", "gender", "held_item", "known_move", "known_move_type",
  "location", "min_level", "min_happiness", "min_beauty", "min_affection", "near_special_rock", "needs_overworld_rain",
  "party_species", "party_type", "relative_physical_stats", "time_of_day", "trade_species", "turn_upside_down",
  "required_pokemon_form", "evolved_pokemon_form"]);
function compactDetail(d) {
  const other = Object.keys(d).filter(k => !KNOWN_DETAIL.has(k) && d[k] !== null && d[k] !== false && d[k] !== "");
  return {
    vg: nameOf(d.version_group), trigger: nameOf(d.trigger), minLevel: d.min_level || null,
    item: nameOf(d.item), heldItem: nameOf(d.held_item), knownMove: nameOf(d.known_move), knownMoveType: nameOf(d.known_move_type),
    location: nameOf(d.location), happiness: !!d.min_happiness, beauty: !!d.min_beauty, affection: !!d.min_affection,
    rain: !!d.needs_overworld_rain, upsideDown: !!d.turn_upside_down, gender: d.gender || null,
    partySpecies: d.party_species ? idFromUrl(d.party_species.url) : null, partyType: nameOf(d.party_type),
    tradeSpecies: d.trade_species ? idFromUrl(d.trade_species.url) : null,
    relStats: d.relative_physical_stats === null || d.relative_physical_stats === undefined ? null : d.relative_physical_stats,
    timeOfDay: d.time_of_day || null, form: nameOf(d.required_pokemon_form),
    other,
  };
}
function compactNode(n) {
  return { id: idFromUrl(n.species.url), name: n.species.name, details: (n.evolution_details || []).map(compactDetail), to: n.evolves_to.map(compactNode) };
}
PK.compactChain = raw => compactNode(raw.chain);

PK.loadChain = async function (id) {
  const key = CHAIN_PREFIX + id;
  const cached = await cacheGet(key);
  if (cached) return cached;
  const data = PK.compactChain(await getJSON(`${API}/evolution-chain/${id}`));
  await cacheSet(key, data);
  return data;
};

/* Deutscher Name eines Items oder Orts (z. B. "water-stone" -> "Wasserstein") */
PK.loadGermanName = async function (kind, name) {
  const key = NAME_PREFIX + kind + ":" + name;
  const cached = await cacheGet(key);
  if (cached) return cached;
  const raw = await getJSON(`${API}/${kind}/${name}`);
  const de = (raw.names || []).find(n => n.language.name === "de");
  const out = de ? de.name : name;
  await cacheSet(key, out);
  return out;
};

/* ---------- Item-Steckbrief (Stufe 5c) ---------- */
const ITEM_PREFIX = "pk:item:v1:";
/* Ein Item: deutscher Name und die deutsche Beschreibung pro Spiel */
PK.compactItem = raw => ({
  name: raw.name,
  de: ((raw.names || []).find(n => n.language.name === "de") || { name: raw.name }).name,
  flavor: Object.fromEntries((raw.flavor_text_entries || []).filter(f => f.language.name === "de" && f.version_group)
    .map(f => [f.version_group.name, f.text])),
});
PK.loadItem = async function (slug) {
  const key = ITEM_PREFIX + slug;
  const cached = await cacheGet(key);
  if (cached) return cached;
  const data = PK.compactItem(await getJSON(`${API}/item/${slug}`));
  await cacheSet(key, data);
  return data;
};

/* Schneidet die Daten auf ein bestimmtes Spiel zu:
   - Typen, wie sie DAMALS waren (z. B. Pixi bis Gen 5 = Normal)
   - Statuswerte, wie sie damals waren (Gen 1: ein Wert "Spezial")
   - Sprite aus genau diesem Spiel, wenn vorhanden                       */
PK.pokemonForGame = function (mon, game) {
  const gen = game.gen;

  // past_types gilt "bis einschließlich Generation X". Wir nehmen den
  // Eintrag mit der kleinsten Generation, die noch >= unserer ist.
  const olderTypes = mon.pastTypes.filter(p => p.gen >= gen).sort((a, b) => a.gen - b.gen)[0];
  const types = olderTypes ? olderTypes.types : mon.types;

  // Statuswerte: heutige Werte, dann alte Werte drüberlegen
  // (von der neuesten zur ältesten passenden Generation).
  const stats = { ...mon.stats };
  mon.pastStats.filter(p => p.gen >= gen).sort((a, b) => b.gen - a.gen)
    .forEach(p => Object.assign(stats, p.stats));
  if (stats.special !== undefined) {       // Gen 1
    stats["special-attack"] = stats.special;
    stats["special-defense"] = stats.special;
  }

  const s = game.sprite && mon.sprites[game.sprite.join("/")];
  const sprite = s?.animated || s?.still || mon.spriteDefault;
  const spriteStill = s?.still || mon.spriteDefault;   // ruhiges Bild für kleine Listen

  return { id: mon.id, types, stats, sprite, spriteStill,
           learn: (mon.learn || {})[game.id] || [], tm: (mon.tm || {})[game.id] || [] };
};
