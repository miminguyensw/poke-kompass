/* =====================================================================
   evolution.js – Stufe E: Entwicklungen
   ---------------------------------------------------------------------
   Eingabe:  Entwicklungskette aus PokéAPI (PK.loadChain), gewähltes Spiel
   Ausgabe:  Kette nur mit Pokémon, die es im Spiel gibt, je mit Weg
             ("ab Lv 16", "Wasserstein", "per Tausch") oder UNKLAR,
             dazu ein Satz für den Coach.
   Den Weg pro Spiel wählt PK.evoDetailsFor (js/rules.js).
   ===================================================================== */
window.PK = window.PK || {};

PK.EVO_RULES = {
  statsShown: 2,      // so viele verbesserte Werte nennt der Coach
};

const EVO_TRIGGERS = ["level-up", "trade", "use-item", "shed"];

/* Kette fürs Spiel: Pokémon über dexMax gibt es dort noch nicht.
   Fehlt die Vorstufe (z. B. Pichu in Rot/Blau), beginnt die Kette beim Nachfolger.
   Ergebnis: Liste von Wurzeln { id, name, details|null, unclear, to: [...] } */
PK.evoTree = function (chain, game, rules) {
  function build(node, parent) {
    const details = parent ? PK.evoDetailsFor(node.details, game, parent.name) : null;
    const unclear = !!parent && (!details || details.some(d => d.other.length || !EVO_TRIGGERS.includes(d.trigger)));
    return { id: node.id, name: node.name, details: unclear ? null : details, unclear, to: [] };
  }
  function walk(node, parent) {
    if (node.id > rules.dexMax) {
      // Später eingeführt: als Nachfolger weglassen; als Vorstufe überspringen (Nachfolger werden Wurzeln)
      return parent ? [] : node.to.flatMap(c => walk(c, null));
    }
    const me = build(node, parent);
    me.to = node.to.flatMap(c => walk(c, node));
    return [me];
  }
  return walk(chain, null);
};

/* Alle Pokémon der Kette als Zeilen von oben nach unten: [{ id, depth, node }] */
PK.evoRows = function (roots) {
  const rows = [];
  const add = (n, depth) => { rows.push({ id: n.id, depth, node: n }); n.to.forEach(c => add(c, depth + 1)); };
  roots.forEach(r => add(r, 0));
  return rows;
};

/* Welche deutschen Namen braucht die Kette? (Items, Orte, Attacken) */
PK.evoNeeds = function (roots) {
  const need = { item: new Set(), location: new Set(), move: new Set() };
  PK.evoRows(roots).forEach(({ node }) => (node.details || []).forEach(d => {
    [d.item, d.heldItem].filter(Boolean).forEach(x => need.item.add(x));
    if (d.location) need.location.add(d.location);
    if (d.knownMove) need.move.add(d.knownMove);
  }));
  return { item: [...need.item], location: [...need.location], move: [...need.move] };
};

/* Eine Bedingung als kurzer Text. N = { item(n), location(n), move(n), mon(id), parent } */
function oneHow(d, N) {
  const parts = [];
  if (d.trigger === "level-up") {
    if (d.minLevel) parts.push(`ab Lv ${d.minLevel}`);
    if (d.happiness) parts.push("Hohe Freundschaft");
    if (d.affection) parts.push("Hohe Zuneigung");
    if (d.beauty) parts.push("Hohe Schönheit");
    if (d.knownMove) parts.push(`kennt ${N.move(d.knownMove)}`);
    if (d.knownMoveType) parts.push(`mit einer ${PK.TYPE_INFO[d.knownMoveType].de}-Attacke`);
    if (d.location) parts.push(`Level-Aufstieg: ${N.location(d.location)}`);
    if (d.heldItem) parts.push(`trägt ${N.item(d.heldItem)}`);
    if (!parts.length) parts.push("Level-Aufstieg");
  } else if (d.trigger === "trade") {
    parts.push(d.heldItem ? `Tausch mit ${N.item(d.heldItem)}` : d.tradeSpecies ? `Tausch gegen ${N.mon(d.tradeSpecies)}` : "per Tausch");
  } else if (d.trigger === "use-item") {
    parts.push(N.item(d.item));
  } else if (d.trigger === "shed") {
    parts.push(`nebenbei, wenn ${N.parent} sich entwickelt`);
  }
  if (d.timeOfDay === "day") parts.push("am Tag");
  if (d.timeOfDay === "night") parts.push("nachts");
  if (d.timeOfDay === "dusk") parts.push("in der Abenddämmerung");
  if (d.gender === 1) parts.push("nur weiblich");
  if (d.gender === 2) parts.push("nur männlich");
  if (d.rain) parts.push("bei Regen");
  if (d.upsideDown) parts.push("Konsole umgedreht");
  if (d.partySpecies) parts.push(`mit ${N.mon(d.partySpecies)} im Team`);
  if (d.partyType) parts.push(`mit ${PK.TYPE_INFO[d.partyType].de}-Pokémon im Team`);
  if (d.relStats === 1) parts.push("Angriff größer als Vert.");
  if (d.relStats === -1) parts.push("Vert. größer als Angriff");
  if (d.relStats === 0) parts.push("Angriff gleich Vert.");
  return parts.join(", ");
}

/* Weg eines Kettenglieds als Text; mehrere gültige Wege mit "oder" */
PK.evoHow = function (node, N) {
  if (!node.details) return null;
  return [...new Set(node.details.map(d => oneHow(d, N)))].join(" oder ");
};

/* Reiner Level-Weg? Dann kann der Coach "Noch N Lv." sagen */
const levelOnly = node => node.details && node.details.length === 1 && node.details[0].trigger === "level-up" &&
  node.details[0].minLevel && oneHow(node.details[0], { item: x => x, location: x => x, move: x => x, mon: x => x, parent: "" }) === `ab Lv ${node.details[0].minLevel}`;

/* Satz für den Coach. de(id) = deutscher Name. Ergebnis { text, next (Name oder null), unclear, nextId } */
PK.evoCoach = function (roots, myId, level, de, N, gameName) {
  const me = PK.evoRows(roots).find(r => r.id === myId);
  const name = de(myId);
  if (!me || !me.node.to.length) return { text: `${name} ist fertig entwickelt.`, next: null, unclear: false, nextId: null };
  const kids = me.node.to;
  if (kids.length > 1) return { text: `${name} kann sich auf ${kids.length} Wege entwickeln.`, next: null, unclear: kids.some(k => k.unclear), nextId: null };
  const k = kids[0], kName = de(k.id);
  if (k.unclear) return { text: `${name} wird zu ${kName}. Wie, ist für ${gameName} nicht sicher.`, next: kName, unclear: true, nextId: k.id };
  if (levelOnly(k)) {
    const L = k.details[0].minLevel;
    return level < L
      ? { text: `${name} wird ab Lv ${L} zu ${kName}. Noch ${L - level} Lv.`, next: kName, unclear: false, nextId: k.id }
      : { text: `${name} kann sich schon zu ${kName} entwickeln (ab Lv ${L}).`, next: kName, unclear: false, nextId: k.id };
  }
  return { text: `${name} wird zu ${kName}: ${PK.evoHow(k, N)}.`, next: kName, unclear: false, nextId: k.id };
};

/* Was wird besser? Die größten Zuwächse (Werte fürs Spiel), dazu ein neuer Typ */
PK.evoGain = function (now, next, nextName, rules) {
  const keys = ["hp", "attack", "defense", "special-attack", "special-defense", "speed"]
    .filter(k => !(rules.singleSpecial && k === "special-defense"));
  const label = k => rules.singleSpecial && k === "special-attack" ? "Spezial" : PK.STAT_DE[k];
  const ups = keys.map(k => ({ k, from: now.stats[k], to: next.stats[k] })).filter(x => x.to > x.from)
    .sort((a, b) => (b.to - b.from) - (a.to - a.from)).slice(0, PK.EVO_RULES.statsShown);
  const newTypes = next.types.filter(t => !now.types.includes(t)).map(t => PK.TYPE_INFO[t].de);
  if (!ups.length && !newTypes.length) return null;
  const statText = ups.map(x => `${label(x.k)} ${x.to} statt ${x.from}`);
  const typeText = newTypes.length ? `Neuer Typ: ${newTypes.join(", ")}.` : "";
  const text = statText.length ? `${nextName}: ${statText.join(", ")}.${typeText ? " " + typeText : ""}`
    : `${nextName} bekommt den Typ ${newTypes.join(" und ")}.`;
  return { stats: statText, text };
};
