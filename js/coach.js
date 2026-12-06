/* =====================================================================
   coach.js – Pokémon-Coach: Lern-Fahrplan und bestes Moveset
   ---------------------------------------------------------------------
   Eingabe:  ein Team-Pokémon (schon fürs Spiel zugeschnitten), seine
             Lernliste und die Attacken, die es lernen kann
   Ausgabe:  Fahrplan (gelernt / du bist hier / kommt noch) und
             4 Attacken mit Grund
   Alle Schwellenwerte stehen oben – zum Ausprobieren und Anpassen!
   ===================================================================== */
window.PK = window.PK || {};

PK.COACH_RULES = {
  doneShown: 3,      // so viele schon gelernte Attacken zeigen, der Rest wird eingeklappt
  starPower: 70,     // ab dieser Stärke ist eine kommende Attacke mit Typ-Bonus eine Top-Attacke (Tag AUTO)
  movesetSize: 4,
  mixedShare: 0.3,   // ab diesem Schadensanteil gilt die zweite Angriffsart als "genutzt" (Wesen, Vitamine)
  fastSpeed: 80,     // ab dieser Init. lohnt Carbon
  slowSpeed: 60,     // bis zu dieser Init. bringt Carbon kaum etwas (Wesen: − Init.)
};

/* Lern-Fahrplan aus der Level-Lernliste eines Spiels.
   Kommt eine Attacke mehrfach vor, zählt das letzte Level bis jetzt
   (schon gelernt) bzw. das erste Level danach (kommt noch).            */
PK.learnPlan = function (learnList, level) {
  const done = new Map(), later = new Map();
  for (const [lv, name] of learnList) {
    const at = Math.max(lv, 1);              // Level 0 = bei Entwicklung, zählt als früh
    if (at <= level) done.set(name, Math.max(done.get(name) || 0, at));
    else if (!later.has(name)) later.set(name, at);
  }
  for (const name of done.keys()) later.delete(name);
  const byLevel = m => [...m.entries()].map(([name, lv]) => [lv, name]).sort((a, b) => a[0] - b[0]);
  const all = byLevel(done);
  const shown = all.slice(-PK.COACH_RULES.doneShown);
  return { earlier: all.length - shown.length, done: shown, allDone: all, upcoming: byLevel(later) };   // allDone: zum Aufklappen
};

/* Lohnt sich eine kommende Attacke besonders? (Tag AUTO im Fahrplan) */
PK.isHighlight = function (move, mon) {
  return move.cls !== "status" && !!move.power && mon.types.includes(move.type)
    && move.power >= PK.COACH_RULES.starPower && !PK.MOVESET_EXCLUDE.includes(move.name);
};

/* Alle Attacken, aus denen der Coach wählt:
   Level-Attacken bis zum aktuellen Level + alle TM/VM-Attacken.
   moves    = { name: Attacke aus PK.loadMove }
   machines = { maschinenNummer: "tm13" }
   known    = Namen der Attacken, die es gerade kann                     */
PK.coachPool = function (mon, level, moves, machines, known, game) {
  const plan = PK.learnPlan(mon.learn, level);
  const doneLv = new Map();
  for (const [lv, name] of mon.learn) if (Math.max(lv, 1) <= level) doneLv.set(name, Math.max(doneLv.get(name) || 0, Math.max(lv, 1)));
  const laterLv = new Map(plan.upcoming.map(([lv, name]) => [name, lv]));
  const names = [...new Set([...doneLv.keys(), ...mon.tm])];
  return names.filter(n => moves[n]).map(n => {
    const mv = PK.moveForGame(moves[n], game);
    const isTm = mon.tm.includes(n);
    return { ...mv, source: {
      known: known.includes(n),
      level: doneLv.get(n) ?? null,
      machine: isTm && mv.machine !== null ? PK.machineLabel(machines[mv.machine]) : null,
      later: laterLv.get(n) ?? null,
    } };
  });
};

/* Bestes Moveset: zuerst pro eigenem Typ die stärkste Attacke,
   dann die Attacken, die die meisten NEUEN Typen doppelt treffen.     */
PK.bestMoveset = function (mon, pool, rules) {
  const gen = rules.gen;
  const atk = mon.stats.attack, spa = mon.stats["special-attack"];
  const value = mv => {
    const phys = mv.cls === "physical";
    return mv.power * (mv.accuracy ?? 100) / 100 * (phys ? atk : spa) * (mon.types.includes(mv.type) ? PK.TEAM_RULES.stab : 1);
  };
  const types = PK.typesForGen(gen);
  const hits = mv => types.filter(t => PK.effectiveness(mv.type, [t], gen) >= 2);
  const cands = pool
    .filter(mv => mv.cls !== "status" && mv.power && !PK.MOVESET_EXCLUDE.includes(mv.name))
    .map(mv => ({ ...mv, value: value(mv), hits: hits(mv) }))
    .sort((a, b) => b.value - a.value);

  const chosen = [];
  // 1) Typ-Bonus: je eigenem Typ die stärkste
  for (const t of mon.types) {
    const best = cands.find(c => c.type === t);
    if (best) chosen.push({ ...best, why: "stab" });
  }
  chosen.sort((a, b) => b.value - a.value);
  // 2) Abdeckung: meiste neue Typen, bei Gleichstand die stärkere; jeder Typ nur einmal
  const covered = new Set(chosen.flatMap(c => c.hits));
  while (chosen.length < PK.COACH_RULES.movesetSize) {
    const usedTypes = new Set(chosen.map(c => c.type));
    let best = null, bestNew = [];
    for (const c of cands) {
      if (usedTypes.has(c.type)) continue;
      const fresh = c.hits.filter(t => !covered.has(t));
      if (!best || fresh.length > bestNew.length) { best = c; bestNew = fresh; }   // cands sind schon nach Stärke sortiert
    }
    if (!best) break;
    if (!bestNew.length && chosen.length) break;   // kein Lückenfüller: der Platz bleibt frei für eine Status-Attacke
    chosen.push({ ...best, why: "cover", newTypes: bestNew });
    bestNew.forEach(t => covered.add(t));
  }

  const statLabel = mv => mv.cls === "physical" ? "Angriff" : rules.singleSpecial ? "Spezial" : "Sp.-Ang.";
  return chosen.map(c => {
    let reason;
    if (c.why === "stab") {
      const usesStrong = (c.cls === "physical" ? atk : spa) >= (c.cls === "physical" ? spa : atk);
      reason = usesStrong ? `Typ-Bonus, hoher ${statLabel(c)}` : `Typ-Bonus, Stärke ${c.power}`;
    } else if (c.newTypes.length) {
      const names = c.newTypes.map(t => PK.TYPE_INFO[t].de);
      // nur die NEU abgedeckten Typen – deshalb "zusätzlich", sonst wirkt die Liste unvollständig
      reason = `Trifft zusätzlich ${names.length > 1 ? names.slice(0, -1).join(", ") + ", " + names[names.length - 1] : names[0]} doppelt`;
    } else {
      reason = "Starker Angriff eines weiteren Typs";
    }
    // newTypes: neu abgedeckte Typen, die Oberfläche zeigt sie als Mini-Abzeichen
    return { name: c.name, de: c.de, type: c.type, power: c.power, cls: c.cls, value: c.value, reason, newTypes: c.why === "cover" ? c.newTypes : [], source: c.source };
  });
};

/* =====================================================================
   Stufe 3b: Training und TM-Merkliste
   ===================================================================== */

/* Womit greift es an? Nach Schadensanteil im besten Moveset, nicht nach Anzahl.
   Eine einzelne schwache Abdeckungs-Attacke macht es also nicht zum "gemischten" Angreifer. */
PK.attackSide = function (mon, moveset) {
  const sum = cls => moveset.filter(m => m.cls === cls).reduce((a, m) => a + m.value, 0);
  const phys = sum("physical"), spec = sum("special");
  const main = phys > spec ? "attack" : spec > phys ? "special-attack"
             : mon.stats.attack >= mon.stats["special-attack"] ? "attack" : "special-attack";
  const other = main === "attack" ? "special-attack" : "attack";
  const share = (other === "attack" ? phys : spec) / ((phys + spec) || 1);
  return { main, other, otherUsed: share >= PK.COACH_RULES.mixedShare };
};

/* Vitamine: lohnt (yes) / geht (ok) / kaum (meh) */
PK.vitaminAdvice = function (mon, moveset, rules) {
  const side = PK.attackSide(mon, moveset), spe = mon.stats.speed, R = PK.COACH_RULES;
  return PK.VITAMINS.filter(v => !v.fromGen || rules.gen >= v.fromGen).map(v => {
    let rating = "ok";
    if (v.stat === "hp" || v.stat === side.main) rating = "yes";
    else if (v.stat === side.other) rating = side.otherUsed ? "ok" : "meh";
    else if (v.stat === "speed") rating = spe >= R.fastSpeed ? "yes" : spe <= R.slowSpeed ? "meh" : "ok";
    // Gen 1: Kalzium hebt den einen Wert "Spezial"
    const de = v.item === "calcium" && rules.singleSpecial ? "Kalzium (Spezial)" : v.de;
    return { item: v.item, de, rating };
  });
};

/* Wesen-Tipp: + auf den Angriffswert, den es nutzt; − auf das, was es am wenigsten braucht */
PK.natureTip = function (mon, moveset, rules) {
  if (!rules.hasNatures || !moveset.length) return null;
  const side = PK.attackSide(mon, moveset), s = mon.stats;
  let down, why;
  if (!side.otherUsed) {
    down = side.other;
    why = side.main === "attack" ? "Greift fast nur physisch an." : "Greift fast nur spezial an.";
  } else if (s.speed <= PK.COACH_RULES.slowSpeed) {
    down = "speed"; why = "Greift gemischt an und ist eh langsam.";
  } else {
    down = s.defense <= s["special-defense"] ? "defense" : "special-defense";
    why = `Greift gemischt an. ${PK.STAT_DE[down]} ist eh die Schwachstelle.`;
  }
  const n = PK.NATURES.find(x => x.up === side.main && x.down === down);
  return n ? { name: n.name, de: n.de, up: side.main, down, why } : null;
};

/* TM-Merkliste fürs Team. team = [{ name, moveset }] (bestes Moveset je Pokémon).
   VMs fehlen: die kann man immer beliebig oft benutzen.
   status: give (GEBEN) / wait (WARTEN: lernt es selbst per Level) / no (NICHT: kann es schon) */
PK.tmList = function (team) {
  const byTm = new Map();
  for (const m of team) for (const mv of m.moveset) {
    const src = mv.source;
    if (!src.machine || !src.machine.startsWith("TM")) continue;
    const e = byTm.get(src.machine) || { tm: src.machine, de: mv.de, want: [] };
    e.want.push({ name: m.name, value: mv.value, status: src.known ? "no" : src.later ? "wait" : "give", later: src.later });
    byTm.set(src.machine, e);
  }
  return [...byTm.values()].map(e => {
    const give = e.want.filter(w => w.status === "give").sort((a, b) => b.value - a.value);   // stabil: bei Gleichstand Team-Reihenfolge
    const status = give.length ? "give" : e.want.some(w => w.status === "wait") ? "wait" : "no";
    return { tm: e.tm, de: e.de, status, give, wait: e.want.filter(w => w.status === "wait"), no: e.want.filter(w => w.status === "no") };
  }).sort((a, b) => parseInt(a.tm.slice(2), 10) - parseInt(b.tm.slice(2), 10));
};

/* Ein Satz unter der TM-Zeile (leer = kein Satz) */
PK.tmNote = function (e, rules) {
  const lv = w => `${w.name} (Lv\u00a0${w.later})`;
  const und = a => a.length > 1 ? a.slice(0, -1).join(", ") + " und " + a[a.length - 1] : a[0];
  if (e.status === "wait") return `${und(e.wait.map(lv))} ${e.wait.length > 1 ? "lernen" : "lernt"} es selbst.`;
  if (e.status === "no") return `${und(e.no.map(w => w.name))} ${e.no.length > 1 ? "können" : "kann"} sie schon.`;
  if (e.give.length < 2) return "";
  const [first, ...rest] = e.give;
  if (!rules.tmSingleUse) return `Auch ${und(rest.map(w => w.name))} ${rest.length > 1 ? "können" : "kann"} sie brauchen.`;
  if (rest.every(w => w.value === first.value)) return `${und(rest.map(w => w.name))} ${rest.length > 1 ? "können" : "kann"} sie genauso gut brauchen.`;
  return `Auch ${und(rest.map(w => w.name))} ${rest.length > 1 ? "können" : "kann"} sie brauchen. Bei ${first.name} bringt sie mehr.`;
};

/* Woher bekommt man die Attacke? Kurz für die Kachel. */
PK.sourceLabel = function (src) {
  if (src.known) return "kann es schon";   // Häkchen-Icon setzt die Oberfläche davor
  if (src.machine) return src.machine + (src.later ? `\noder Lv\u00a0${src.later}` : "")   // \n = eigene Zeile, geschütztes Leerzeichen: „Lv“ und Zahl nie getrennt
  if (src.level) return `Lv\u00a0${src.level}`;
  return "";
};
