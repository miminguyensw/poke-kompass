/* =====================================================================
   team.js – "Wer gegen den Gegner?": bewertet dein Team
   ---------------------------------------------------------------------
   Eingabe:  deine Team-Pokémon (Werte, Typen, Level, vermutete Attacken)
             + der Gegner, alles schon passend zum Spiel zugeschnitten
   Ausgabe:  sortierte Liste mit Marke (SICHER / RISKANT / LIEBER NICHT)
             und einem kurzen Satz pro Pokémon
   Alle Schwellenwerte stehen oben – zum Ausprobieren und Anpassen!
   ===================================================================== */
window.PK = window.PK || {};

PK.TEAM_RULES = {
  maxTeam: 6,
  movesKnown: 4,     // so viele Attacken kann ein Pokémon gleichzeitig
  stab: 1.5,         // Typ-Bonus: Attacke hat einen Typ des Anwenders
  robust: 85,        // ab diesem Durchschnitt aus KP und Verteidigungen "hält viel aus"
};

/* Welche Attacken kann es auf diesem Level vermutlich?
   Annahme: Es hat jede neue Level-Attacke gelernt und die älteste vergessen.
   Also: die letzten 4 verschiedenen Attacken bis zu seinem Level.         */
PK.knownMoves = function (learnList, level) {
  const lastSeen = new Map();
  for (const [lv, name] of learnList) {
    const at = Math.max(lv, 1);              // Level 0 = bei Entwicklung, zählt als früh
    if (at <= level) lastSeen.set(name, at);
  }
  return [...lastSeen.entries()]
    .sort((a, b) => a[1] - b[1])             // stabile Sortierung: Reihenfolge der Liste bleibt
    .slice(-PK.TEAM_RULES.movesKnown)
    .map(([name]) => name);
};

const FACTOR_WORD = { 4: "vierfach", 2: "doppelt", 1: "normal", 0.5: "nur halb", 0.25: "nur ein Viertel", 0: "gar nicht" };
const typeDe = t => PK.TYPE_INFO[t].de;
const joinUnd = list => list.length > 1 ? list.slice(0, -1).join(", ") + " und " + list[list.length - 1] : list[0];

/* Bewertet EIN Team-Pokémon gegen den Gegner.
   member = { name, level, mon, moves, hasLearnData }   (mon/moves schon fürs Spiel zugeschnitten) */
PK.rateMember = function (member, opp, rules) {
  const R = PK.TEAM_RULES, gen = rules.gen;
  const { mon, level } = member;

  // 1) Beste eigene Attacke: grobe Schadensformel, nur zum Vergleichen im Team
  let best = null;
  for (const mv of member.moves) {
    if (mv.cls === "status" || !mv.power || PK.SELF_KO_MOVES.includes(mv.name)) continue;
    const eff = PK.effectiveness(mv.type, opp.types, gen);
    const phys = mv.cls === "physical";
    const atk = phys ? mon.stats.attack : mon.stats["special-attack"];
    const def = phys ? opp.stats.defense : opp.stats["special-defense"];
    const stab = mon.types.includes(mv.type) ? R.stab : 1;
    // gerundet, damit Gleichstände wirklich gleich sind (Kommazahlen-Rauschen)
    const dmg = Math.round((2 * level / 5 + 2) * mv.power * (atk / def) * stab * eff);
    if (!best || dmg > best.dmg) best = { de: mv.de, type: mv.type, eff, dmg };
  }

  // 2) Wie hart treffen die eigenen Typ-Attacken des Gegners zurück?
  const incoming = opp.types.map(t => ({ t, f: PK.effectiveness(t, mon.types, gen) }));
  const maxIn = Math.max(...incoming.map(x => x.f));
  const faster = mon.stats.speed > opp.stats.speed;
  const s = mon.stats;
  const robust = ((s.hp + s.defense) / 2 + (s.hp + s["special-defense"]) / 2) / 2 >= R.robust;

  // Ohne bekannte Schadensattacke können wir nicht "SICHER" sagen – nur warnen, falls er hart trifft
  const tag = maxIn >= 2 ? "no" : !best ? "unclear" : (maxIn <= 0.5 || faster || robust) ? "safe" : "risk";

  // 3) Ein Satz
  let attack;
  if (best) attack = `${best.de} trifft ${FACTOR_WORD[best.eff]}`;
  else attack = member.hasLearnData ? "Kennt vermutlich keine Schadensattacke" : "Keine Lerndaten für dieses Spiel";

  let text;
  if (tag === "no") {
    const groups = {};
    incoming.filter(x => x.f >= 2).forEach(x => (groups[x.f] = groups[x.f] || []).push(typeDe(x.t)));
    text = Object.keys(groups).sort((a, b) => b - a)
      .map(f => `${joinUnd(groups[f])} ${groups[f].length > 1 ? "treffen" : "trifft"} es ${FACTOR_WORD[f]}`).join(", ");
  } else if (tag === "unclear") {
    text = attack;
  } else if (tag === "risk") {
    text = `${attack}. Ist aber langsamer und hält wenig aus.`;
  } else {
    const resisted = incoming.filter(x => x.f < 1).map(x => typeDe(x.t));
    const why = resisted.length ? `${joinUnd(resisted)} ${resisted.length > 1 ? "machen" : "macht"} ihm wenig`
              : faster ? "Ist schneller" : "Hält viel aus";
    text = `${attack}. ${why}.`;
  }

  text = text.charAt(0).toUpperCase() + text.slice(1);   // Satz beginnt immer groß
  return { name: member.name, id: member.id, slot: member.slot, level, sprite: mon.spriteStill, tag, best, text };
};

/* Ganzes Team: sortiert, dazu die klare Empfehlung oben */
PK.rankTeam = function (members, opp, rules) {
  const tagOrder = { safe: 0, risk: 1, unclear: 2, no: 3 };
  const rated = members.map(m => PK.rateMember(m, opp, rules));
  rated.sort((a, b) =>
    (a.tag === "no") - (b.tag === "no") ||            // LIEBER NICHT immer unten
    (b.best ? b.best.dmg : -1) - (a.best ? a.best.dmg : -1) ||
    tagOrder[a.tag] - tagOrder[b.tag]);              // Gleichstand: SICHER vor RISKANT
  const pick = rated.find(r => r.tag !== "no" && r.best && r.best.eff > 0) || null;
  return { list: rated, pick };
};

/* Baut aus geladenen Daten ein Team-Mitglied fürs gewählte Spiel.
   raw   = Pokémon aus PK.loadPokemon
   moves = { attackenName: Attacke aus PK.loadMove }                    */
PK.moveNamesFor = function (raw, game, level) {
  return PK.knownMoves(((raw.learn || {})[game.id]) || [], level);
};
/* Attacken eines Team-Platzes: selbst eingetragen (Stufe 3) oder geschätzt */
PK.slotMoveNames = function (slot, raw, game) {
  // Nur Attacken, die es in diesem Spiel lernen kann – ein falscher Name darf nichts kaputt machen
  const learnable = new Set([...(((raw.learn || {})[game.id]) || []).map(x => x[1]), ...(((raw.tm || {})[game.id]) || [])]);
  const own = (slot.moves || []).filter(n => learnable.has(n));
  return own.length ? own : PK.moveNamesFor(raw, game, slot.level);
};
PK.buildMember = function (slot, name, raw, moves, game) {
  const mon = PK.pokemonForGame(raw, game);
  const names = PK.slotMoveNames(slot, raw, game);
  return {
    id: slot.id, name, level: slot.level, mon,
    moves: names.filter(n => moves[n]).map(n => PK.moveForGame(moves[n], game)),
    estimated: names !== slot.moves && !(slot.moves || []).some(n => names.includes(n)),
    hasLearnData: mon.learn.length > 0,
  };
};
