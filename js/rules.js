/* =====================================================================
   rules.js – Spiele, Regeln pro Generation und Typ-Tabelle
   ---------------------------------------------------------------------
   Prinzip "Regeln als Daten": Alles, was sich zwischen den Spielen
   unterscheidet, steht hier gesammelt. Der Rest der App fragt nur:
   "Was sagt das Regel-Profil des gewählten Spiels?"
   ===================================================================== */
window.PK = window.PK || {};

/* ---------- 1. Alle Spiele ----------
   gen     = Generation (bestimmt die Kampfregeln)
   sprite  = wo PokéAPI die Original-Sprites dieses Spiels ablegt
   dexMax  = höchste Pokédex-Nummer, die es im Spiel gibt
   color   = Editionsfarbe (Spiel-Chip, Spieleauswahl). Mit dunkler Schrift
             mindestens 4,5:1 Kontrast – siehe design/DESIGN-SYSTEM.md 2.5
   chip    = Kurzform für den Spiel-Chip, je Eintrag eine Zeile (nur wenn der Name
             neben dem Logo nicht passt; höchstens 10 Zeichen pro Zeile) */
PK.GAMES = [
  { id: "red-blue",   name: "Rot / Blau", color: "#e85850",              gen: 1, sprite: ["generation-i", "red-blue"] },
  { id: "yellow",     name: "Gelb", color: "#d8a830",                    gen: 1, sprite: ["generation-i", "yellow"] },
  { id: "gold-silver",name: "Gold / Silber", color: "#c89848",           gen: 2, sprite: ["generation-ii", "gold"] },
  { id: "crystal",    name: "Kristall", color: "#88c8e0",                gen: 2, sprite: ["generation-ii", "crystal"] },
  { id: "ruby-sapphire", name: "Rubin / Saphir", color: "#e05068",       gen: 3, sprite: ["generation-iii", "ruby-sapphire"] },
  { id: "emerald",    name: "Smaragd", color: "#30a068",                 gen: 3, sprite: ["generation-iii", "emerald"] },
  { id: "firered-leafgreen", name: "FeuerRot / BlattGrün", chip: ["FeuerRot/", "BlattGrün"], color: "#e86838", gen: 3, sprite: ["generation-iii", "firered-leafgreen"] },
  { id: "diamond-pearl", name: "Diamant / Perl", color: "#88a0e0",       gen: 4, sprite: ["generation-iv", "diamond-pearl"] },
  { id: "platinum",   name: "Platin", color: "#a0a0b8",                  gen: 4, sprite: ["generation-iv", "platinum"] },
  { id: "heartgold-soulsilver", name: "HeartGold / SoulSilver", chip: ["HG / SS"], color: "#c0a060", gen: 4, sprite: ["generation-iv", "heartgold-soulsilver"] },
  { id: "black-white", name: "Schwarz / Weiß", color: "#b8b8c8",         gen: 5, sprite: ["generation-v", "black-white"] },
  { id: "black-2-white-2", name: "Schwarz 2 / Weiß 2", chip: ["S2 / W2"], color: "#88a8c0", gen: 5, sprite: ["generation-v", "black-white"] },
  { id: "x-y",        name: "X / Y", color: "#4888e0",                   gen: 6, sprite: ["generation-vi", "x-y"] },
  { id: "omega-ruby-alpha-sapphire", name: "OmegaRubin / AlphaSaphir", chip: ["O.Rubin /", "A.Saphir"], color: "#e86070", gen: 6, sprite: ["generation-vi", "omega-ruby-alpha-sapphire"] },
  { id: "sun-moon",   name: "Sonne / Mond", color: "#e87850",            gen: 7, sprite: ["generation-vii", "ultra-sun-ultra-moon"] },
  { id: "ultra-sun-ultra-moon", name: "Ultrasonne / Ultramond", chip: ["U.Sonne /", "U.Mond"], color: "#d06890", gen: 7, sprite: ["generation-vii", "ultra-sun-ultra-moon"] },
  { id: "lets-go-pikachu-lets-go-eevee",    name: "Let's Go Pikachu / Evoli", chip: ["LG Pika /", "LG Evoli"], color: "#c89838", gen: 7, sprite: ["generation-vii", "lets-go-pikachu-lets-go-eevee"], dexMax: 151, noTraining: true },
  { id: "sword-shield", name: "Schwert / Schild", color: "#50a0e8",      gen: 8, sprite: null },
  { id: "brilliant-diamond-shining-pearl",       name: "Strahlender Diamant / Leuchtende Perle", chip: ["SD / LP"], color: "#8898e8", gen: 8, sprite: null, dexMax: 493, tmSingleUse: true },
  { id: "legends-arceus", name: "Legenden: Arceus", chip: ["Legenden:", "Arceus"], color: "#c0b088",    gen: 8, sprite: null, noTraining: true },
  { id: "scarlet-violet", name: "Karmesin / Purpur", color: "#d85060",   gen: 9, sprite: null },
  { id: "legends-za", name: "Legenden: Z-A", chip: ["Legenden:", "Z-A"], color: "#48b8a0",           gen: 9, sprite: null, noTraining: true },
];

/* Typ als Wortanfang, z. B. „Pflanzen-Pokémon“, „Drachen-Pokémon“ (sonst wie der Typname) */
PK.TYPE_COMPOUND = { grass: "Pflanzen", dragon: "Drachen" };

/* Höchste Pokédex-Nummer pro Generation */
PK.DEX_MAX = { 1: 151, 2: 251, 3: 386, 4: 493, 5: 649, 6: 721, 7: 809, 8: 905, 9: 1025 };

/* ---------- 2. Regel-Profil eines Spiels ----------
   Liefert ein Objekt mit allen Regeln, die für dieses Spiel gelten. */
PK.rulesFor = function (game) {
  const g = game.gen;
  return {
    gen: g,
    dexMax: game.dexMax || PK.DEX_MAX[g],
    types: PK.typesForGen(g),
    splitByType: g <= 3,             // Gen 1–3: Physisch/Spezial hängt vom TYP ab
    singleSpecial: g === 1,          // Gen 1: nur EIN Wert "Spezial"
    tmSingleUse: game.tmSingleUse ?? g <= 4,
    // Vitamine: bis zu wie vielen Trainingspunkten sie wirken. Steht NICHT in PokéAPI, Quelle: Bulbapedia „Vitamin“.
    // Gen 1–2: eigenes System (höchstens 10 Stück pro Wert), Gen 3–7: 100 Punkte (10 Stück), ab Gen 8: 252 Punkte.
    vitaminCap: g <= 2 ? null : g >= 8 ? 252 : 100,
    training: !game.noTraining,      // Let's Go und Legenden trainieren anders: keine Vitamin-Tipps
    hasNatures: g >= 3,
    hasAbilities: g >= 3,
    hasMints: g >= 8,
    // Vergessene Attacken jederzeit wieder lernbar: ab Gen 8 (Attacken-Erinnerung kostenlos bzw. im Menü).
    // Steht NICHT in PokéAPI, Quelle: Bulbapedia „Move Reminder“. Dann gibt es keinen Warte-Hinweis (Stufe 4).
    relearnFree: g >= 8,
    // Tageszeiten bei wilden Pokémon (Stufe 5d). Steht NICHT in PokéAPI, Quelle: Bulbapedia „Time“.
    // Gen 4: morgens 4–9 Uhr, tags 10–19 Uhr, nachts 20–3 Uhr. Gen 3 kennt keine Tageszeit.
    dayTimes: g === 4 ? { morning: 4, day: 10, night: 20 } : null,
  };
};

/* Kurze Sätze für die Box "So tickt <Spiel>" */
PK.ruleSummary = function (game) {
  const r = PK.rulesFor(game);
  const out = [`${r.dexMax} Pokémon, ${r.types.length} Typen`];
  if (r.gen < 6) out.push(r.gen === 1
    ? "Kein Unlicht-, Stahl- oder Fee-Typ"
    : "Kein Fee-Typ. Stahl hält Geist und Unlicht aus");
  if (r.gen === 1) out.push("Geist-Attacken wirken nicht gegen Psycho (Fehler im Original)");
  if (r.splitByType) out.push("Physisch/Spezial hängt vom <b>Typ</b> ab, nicht von der Attacke");
  else out.push("Physisch/Spezial hängt von jeder <b>einzelnen Attacke</b> ab");
  if (r.singleSpecial) out.push("Nur ein Wert „Spezial“ für Angriff und Verteidigung");
  out.push(r.tmSingleUse ? "TMs sind <b>einmalig</b>. Überleg gut, wer sie bekommt" : "TMs sind beliebig oft nutzbar");
  if (!r.hasNatures) out.push("Noch keine Wesen und Fähigkeiten");
  if (r.hasMints) out.push("Wesen-Minzen verfügbar");
  return out;
};

/* ---------- 3. Typen ----------
   Typfarben stehen in css/tokens.css (Klassen .t-<schlüssel>), nicht hier. */
PK.TYPE_INFO = {
  normal:   { de: "Normal" },
  fire:     { de: "Feuer" },
  water:    { de: "Wasser" },
  electric: { de: "Elektro" },
  grass:    { de: "Pflanze" },
  ice:      { de: "Eis" },
  fighting: { de: "Kampf" },
  poison:   { de: "Gift" },
  ground:   { de: "Boden" },
  flying:   { de: "Flug" },
  psychic:  { de: "Psycho" },
  bug:      { de: "Käfer" },
  rock:     { de: "Gestein" },
  ghost:    { de: "Geist" },
  dragon:   { de: "Drache" },
  dark:     { de: "Unlicht" },
  steel:    { de: "Stahl" },
  fairy:    { de: "Fee" },
};

PK.typesForGen = function (gen) {
  let t = Object.keys(PK.TYPE_INFO);
  if (gen < 6) t = t.filter(x => x !== "fairy");
  if (gen < 2) t = t.filter(x => x !== "dark" && x !== "steel");
  return t;
};

/* Gen 1–3: Kategorie hängt am Typ */
PK.PHYSICAL_TYPES = ["normal", "fighting", "flying", "poison", "ground", "rock", "bug", "ghost", "steel"];

/* ---------- 4. Typ-Tabelle ----------
   Heutige Tabelle (ab Gen 6). Gelesen: ANGREIFER -> { VERTEIDIGER: Faktor }.
   Nur Abweichungen von 1× stehen drin.                                     */
const MODERN_CHART = {
  normal:   { rock: .5, ghost: 0, steel: .5 },
  fire:     { fire: .5, water: .5, grass: 2, ice: 2, bug: 2, rock: .5, dragon: .5, steel: 2 },
  water:    { fire: 2, water: .5, grass: .5, ground: 2, rock: 2, dragon: .5 },
  electric: { water: 2, electric: .5, grass: .5, ground: 0, flying: 2, dragon: .5 },
  grass:    { fire: .5, water: 2, grass: .5, poison: .5, ground: 2, flying: .5, bug: .5, rock: 2, dragon: .5, steel: .5 },
  ice:      { fire: .5, water: .5, grass: 2, ice: .5, ground: 2, flying: 2, dragon: 2, steel: .5 },
  fighting: { normal: 2, ice: 2, poison: .5, flying: .5, psychic: .5, bug: .5, rock: 2, ghost: 0, dark: 2, steel: 2, fairy: .5 },
  poison:   { grass: 2, poison: .5, ground: .5, rock: .5, ghost: .5, steel: 0, fairy: 2 },
  ground:   { fire: 2, electric: 2, grass: .5, poison: 2, flying: 0, bug: .5, rock: 2, steel: 2 },
  flying:   { electric: .5, grass: 2, fighting: 2, bug: 2, rock: .5, steel: .5 },
  psychic:  { fighting: 2, poison: 2, psychic: .5, dark: 0, steel: .5 },
  bug:      { fire: .5, grass: 2, fighting: .5, poison: .5, flying: .5, psychic: 2, ghost: .5, dark: 2, steel: .5, fairy: .5 },
  rock:     { fire: 2, ice: 2, fighting: .5, ground: .5, flying: 2, bug: 2, steel: .5 },
  ghost:    { normal: 0, psychic: 2, ghost: 2, dark: .5 },
  dragon:   { dragon: 2, steel: .5, fairy: 0 },
  dark:     { fighting: .5, psychic: 2, ghost: 2, dark: .5, fairy: .5 },
  steel:    { fire: .5, water: .5, electric: .5, ice: 2, rock: 2, steel: .5, fairy: 2 },
  fairy:    { fire: .5, fighting: 2, poison: .5, dragon: 2, dark: 2, steel: .5 },
};

/* Baut die Tabelle für eine Generation: heutige Tabelle + Änderungen */
PK.chartForGen = function (gen) {
  const chart = JSON.parse(JSON.stringify(MODERN_CHART)); // tiefe Kopie
  if (gen < 6) {
    // Vor Gen 6: Stahl widersteht Geist und Unlicht
    chart.ghost.steel = .5;
    chart.dark.steel = .5;
  }
  if (gen === 1) {
    chart.ghost.psychic = 0;   // berühmter Fehler: Geist wirkungslos gegen Psycho
    chart.bug.poison = 2;
    chart.poison.bug = 2;
    delete chart.ice.fire;     // Eis gegen Feuer war neutral
  }
  return chart;
};

/* ---------- 5. Attacken pro Spiel ----------
   Die Spiel-IDs oben heißen genau wie die "version groups" in PokéAPI.
   Reihenfolge = Erscheinungsreihenfolge (Feld "order" in PokéAPI).
   Brauchen wir für "past_values": Dort steht das Spiel, in dem sich eine
   Attacke GEÄNDERT hat, mit dem alten Wert. Der alte Wert galt also in
   allen Spielen VOR diesem Spiel.
   Geprüft an Biss: "gold-silver: Normal" – Biss war nur in Gen 1 Normal.   */
PK.VERSION_GROUP_ORDER = [
  "red-green-japan", "blue-japan", "red-blue", "yellow", "gold-silver", "crystal",
  "ruby-sapphire", "emerald", "colosseum", "xd", "firered-leafgreen",
  "diamond-pearl", "platinum", "heartgold-soulsilver", "black-white", "black-2-white-2",
  "x-y", "omega-ruby-alpha-sapphire", "sun-moon", "ultra-sun-ultra-moon", "lets-go-pikachu-lets-go-eevee",
  "sword-shield", "the-isle-of-armor", "the-crown-tundra", "brilliant-diamond-shining-pearl", "legends-arceus",
  "scarlet-violet", "the-teal-mask", "the-indigo-disk", "legends-za", "mega-dimension", "champions",
];

/* Attacken, die wir bei der Empfehlung NICHT als "beste Attacke" nehmen:
   Der Anwender wird selbst kampfunfähig.                              */
/* ---------- Training (Stufe 3b) ----------
   Vitamine: deutsche Namen und Wert aus PokéAPI /item/{name} (Zink erst ab Gen 3).
   Wesen: deutsche Namen und +/− aus PokéAPI /nature/{name}; neutrale Wesen fehlen, der Tipp braucht sie nicht. */
PK.VITAMINS = [
  { item: "hp-up",   de: "KP-Plus", stat: "hp" },
  { item: "protein", de: "Protein", stat: "attack" },
  { item: "iron",    de: "Eisen",   stat: "defense" },
  { item: "calcium", de: "Kalzium", stat: "special-attack" },
  { item: "zinc",    de: "Zink",    stat: "special-defense", fromGen: 3 },
  { item: "carbos",  de: "Carbon",  stat: "speed" },
];
PK.NATURES = [
  { name: "lonely", de: "Solo", up: "attack", down: "defense" },
  { name: "adamant", de: "Hart", up: "attack", down: "special-attack" },
  { name: "naughty", de: "Frech", up: "attack", down: "special-defense" },
  { name: "brave", de: "Mutig", up: "attack", down: "speed" },
  { name: "bold", de: "Kühn", up: "defense", down: "attack" },
  { name: "impish", de: "Pfiffig", up: "defense", down: "special-attack" },
  { name: "lax", de: "Lasch", up: "defense", down: "special-defense" },
  { name: "relaxed", de: "Locker", up: "defense", down: "speed" },
  { name: "modest", de: "Mäßig", up: "special-attack", down: "attack" },
  { name: "mild", de: "Mild", up: "special-attack", down: "defense" },
  { name: "rash", de: "Hitzig", up: "special-attack", down: "special-defense" },
  { name: "quiet", de: "Ruhig", up: "special-attack", down: "speed" },
  { name: "calm", de: "Still", up: "special-defense", down: "attack" },
  { name: "gentle", de: "Zart", up: "special-defense", down: "defense" },
  { name: "careful", de: "Sacht", up: "special-defense", down: "special-attack" },
  { name: "sassy", de: "Forsch", up: "special-defense", down: "speed" },
  { name: "timid", de: "Scheu", up: "speed", down: "attack" },
  { name: "hasty", de: "Hastig", up: "speed", down: "defense" },
  { name: "jolly", de: "Froh", up: "speed", down: "special-attack" },
  { name: "naive", de: "Naiv", up: "speed", down: "special-defense" },
];
PK.STAT_DE = { hp: "KP", attack: "Angriff", defense: "Vert.", "special-attack": "Sp.-Ang.", "special-defense": "Sp.-Vert.", speed: "Init." };

/* Ein Satz zur Vitamin-Grenze, passend zum Spiel */
PK.vitaminNote = function (rules) {
  if (!rules.vitaminCap) return "Vitamine wirken bis 10 Stück pro Wert.";
  if (rules.vitaminCap === 100) return "Vitamine wirken bis 100 Punkte pro Wert, also 10 Stück.";
  return `Vitamine wirken bis ${rules.vitaminCap} Punkte pro Wert.`;
};

/* Attacken, deren Schaden NICHT vom Typ abhängt (fester Schaden, K.-o.-Attacken) oder deren Typ wechselt.
   Sie zählen nicht als „trifft doppelt“ (Team-Berater, Stufe 4). Attacken mit wechselnder Stärke
   wie Intensität oder Rückkehr zählen dagegen mit: ihr Typ wirkt ganz normal. */
PK.NO_TYPE_DAMAGE_MOVES = ["sonic-boom", "dragon-rage", "night-shade", "seismic-toss", "super-fang", "endeavor", "psywave",
  "counter", "mirror-coat", "bide", "metal-burst", "final-gambit", "natures-madness", "ruination", "comeuppance",
  "fissure", "guillotine", "horn-drill", "sheer-cold", "hidden-power"];
PK.SELF_KO_MOVES = ["self-destruct", "explosion", "misty-explosion"];

/* Attacken, die der Coach nie ins "beste Moveset" packt – stark auf dem
   Papier, im Spiel aber Fallen:                                         */
PK.MOVESET_EXCLUDE = [
  ...PK.SELF_KO_MOVES,
  "hidden-power",                         // Typ hängt von versteckten Werten ab
  "focus-punch",                          // scheitert, wenn man vorher getroffen wird
  "hyper-beam", "giga-impact", "blast-burn", "hydro-cannon", "frenzy-plant", "rock-wrecker", "roar-of-time", "prismatic-laser", "eternabeam", "meteor-assault", // danach eine Runde aussetzen
  "solar-beam", "sky-attack", "razor-wind", "skull-bash", "meteor-beam", "solar-blade", // erst eine Runde aufladen
  "dream-eater", "snore",                 // nur wenn jemand schläft
  "future-sight", "doom-desire",          // trifft erst zwei Runden später
];

/* TM-Bezeichnung auf Deutsch: tm13 -> TM13, hm03 -> VM03 (Versteckte Maschine), tr01 -> TR01 */
PK.machineLabel = function (itemName) {
  const m = /^(tm|hm|tr)(\d+)$/.exec(itemName || "");
  if (!m) return null;
  return ({ tm: "TM", hm: "VM", tr: "TR" })[m[1]] + m[2];
};

/* Eine Attacke so, wie sie in DIESEM Spiel war:
   Typ und Stärke aus past_values, Kategorie nach den Regeln der Generation. */
PK.moveForGame = function (move, game) {
  const order = PK.VERSION_GROUP_ORDER;
  const here = order.indexOf(game.id);
  // Nur Änderungen, die NACH unserem Spiel kamen, betreffen uns
  const past = move.past
    .filter(p => order.indexOf(p.vg) > here)
    .sort((a, b) => order.indexOf(a.vg) - order.indexOf(b.vg));
  let type = move.type, power = move.power, accuracy = move.accuracy;
  // Von neu nach alt drüberlegen: die nächste Änderung nach unserem Spiel gewinnt
  for (const p of [...past].reverse()) {
    if (p.type) type = p.type;
    if (p.power !== null && p.power !== undefined) power = p.power;
    if (p.accuracy !== null && p.accuracy !== undefined) accuracy = p.accuracy;
  }
  const r = PK.rulesFor(game);
  let cls = move.cls;
  if (cls !== "status" && r.splitByType) cls = PK.PHYSICAL_TYPES.includes(type) ? "physical" : "special";
  return { name: move.name, de: move.de, type, power, accuracy, cls,
           machine: (move.machines || {})[game.id] ?? null };   // Nummer der Maschine in PokéAPI, falls TM/VM
};

/* Wie stark trifft ein Angriffstyp ein Pokémon mit diesen Typen? */
PK.effectiveness = function (attackType, defenderTypes, gen) {
  const chart = PK.chartForGen(gen);
  return defenderTypes.reduce((factor, def) => factor * (chart[attackType]?.[def] ?? 1), 1);
};

/* Alle Angriffstypen nach Wirkung gruppiert: { 4: [...], 2: [...], 1: [...], 0.5: [...], 0.25: [...], 0: [...] } */
PK.matchups = function (defenderTypes, gen) {
  const groups = {};
  for (const atk of PK.typesForGen(gen)) {
    const f = PK.effectiveness(atk, defenderTypes, gen);
    (groups[f] = groups[f] || []).push(atk);
  }
  return groups;
};

/* ---------- Entwicklungen (Stufe E) ----------
   PokéAPI nennt bei jeder Entwicklungsbedingung das Spiel (version_group), ab dem sie gilt.
   Regel für ein Spiel:
   1. Gibt es Einträge genau für dieses Spiel, gelten die.
   2. Sonst die Einträge der „Schwester-Edition“ mit derselben Spielwelt (EVO_SAME_WORLD,
      z. B. Platin = Diamant/Perl), auch mit Orten.
   3. Sonst gilt der neueste frühere Eintrag. Ausnahmen, die nur im genannten Spiel gelten:
      Orte (gibt es nur dort) und Sonderspiele mit eigenen Regeln (EVO_EXACT_ONLY).
   4. Passt nichts, ist der Weg unklar (null) – die App zeigt dann UNKLAR, statt zu raten.
   Regionalformen (z. B. Alola-Kleinstein) zählen nicht zur normalen Form.            */
PK.EVO_EXACT_ONLY = ["legends-arceus", "legends-za", "lets-go-pikachu-lets-go-eevee"];
PK.EVO_SAME_WORLD = { yellow: "red-blue", crystal: "gold-silver", emerald: "ruby-sapphire", platinum: "diamond-pearl",
  "black-2-white-2": "black-white", "ultra-sun-ultra-moon": "sun-moon" };
PK.evoDetailsFor = function (details, game, preName) {
  const order = PK.VERSION_GROUP_ORDER, here = order.indexOf(game.id);
  const own = details.filter(d => !d.form || d.form === preName);
  const exact = own.filter(d => d.vg === game.id);
  if (exact.length) return exact;
  const sister = own.filter(d => d.vg === PK.EVO_SAME_WORLD[game.id]);
  if (sister.length) return sister;
  const earlier = own.filter(d => !d.location && !PK.EVO_EXACT_ONLY.includes(d.vg) &&
    order.indexOf(d.vg) >= 0 && order.indexOf(d.vg) < here);
  if (!earlier.length) return null;
  const newest = Math.max(...earlier.map(d => order.indexOf(d.vg)));
  return earlier.filter(d => order.indexOf(d.vg) === newest);
};

/* Welche Tageszeit ist gerade? (Stufe 5d) – nach den Startstunden im Regel-Profil */
PK.timeOfDay = function (rules, date = new Date()) {
  const t = rules.dayTimes;
  if (!t) return null;
  const h = date.getHours();
  return h >= t.night || h < t.morning ? "night" : h >= t.day ? "day" : "morning";
};
PK.TIME_DE = { morning: "morgens", day: "tags", night: "nachts" };
