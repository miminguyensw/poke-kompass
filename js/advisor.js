/* =====================================================================
   advisor.js – Stufe 4: Team-Berater
   ---------------------------------------------------------------------
   1. Gefahren fürs Team: Typen, die mehrere deiner Pokémon doppelt
      oder eines vierfach treffen, dazu wer sie aushält
   2. Ein Typ-Tipp: welcher Typ die meisten Gefahren abfangen würde
   3. Lücken im Angriff: Typen, die mit den aktuellen Attacken keiner doppelt trifft
   4. Warten mit der Entwicklung: kommt eine Attacke danach später?
   Alle Schwellenwerte stehen oben.
   ===================================================================== */
window.PK = window.PK || {};

PK.ADVISOR_RULES = {
  maxRisks: 3,       // höchstens so viele Gefahren zeigen
  minHits: 2,        // eine Gefahr trifft mindestens so viele doppelt (oder eines vierfach)
  waitLevels: 15,    // Warte-Hinweis: Attacken der nächsten 15 Level ansehen
  waitShown: 2,      // höchstens so viele Attacken nennen
  waitSmall: 5,      // höchstens so viele Level später = „lohnt kaum“
};

const listDe = list => list.length > 1 ? list.slice(0, -1).join(", ") + " und " + list[list.length - 1] : list[0];
const compoundDe = t => PK.TYPE_COMPOUND[t] || PK.TYPE_INFO[t].de;

/* members = [{ name, mon: { types } }] (Typen schon fürs Spiel) */
PK.teamRisks = function (members, gen) {
  const R = PK.ADVISOR_RULES;
  const out = [];
  for (const t of PK.typesForGen(gen)) {
    const hits = members.map(m => ({ name: m.name, f: PK.effectiveness(t, m.mon.types, gen) })).filter(x => x.f >= 2);
    const resist = members.filter(m => PK.effectiveness(t, m.mon.types, gen) < 1).map(m => m.name);
    const weight = hits.reduce((a, x) => a + (x.f >= 4 ? 2 : 1), 0);
    if (hits.length >= R.minHits || hits.some(x => x.f >= 4)) out.push({ type: t, hits, resist, weight });
  }
  // Keiner hält es aus → zuerst; dann wie hart es trifft
  out.sort((a, b) => (a.resist.length > 0) - (b.resist.length > 0) || b.weight - a.weight);
  return out.slice(0, R.maxRisks);
};

/* Zwei kurze Sätze pro Gefahr: wen es trifft, wer es aushält */
PK.riskText = function (r) {
  const four = r.hits.filter(x => x.f >= 4).map(x => x.name), two = r.hits.filter(x => x.f < 4).map(x => x.name);
  const parts = [];
  if (four.length) parts.push(`${listDe(four)} vierfach`);
  if (two.length) parts.push(`${listDe(two)} doppelt`);
  const main = `Trifft ${parts.join(", ")}.`;
  const sub = !r.resist.length ? "Keiner hält es aus." : `${listDe(r.resist)} ${r.resist.length > 1 ? "halten" : "hält"} es aus.`;
  return { main, sub };
};

/* Welcher Typ fängt die meisten Gefahren ab (nimmt höchstens halben Schaden)? */
PK.riskTip = function (risks, gen) {
  if (!risks.length) return null;
  let best = null;
  for (const t of PK.typesForGen(gen)) {
    const covers = risks.filter(r => PK.effectiveness(r.type, [t], gen) < 1).map(r => r.type);
    if (covers.length && (!best || covers.length > best.covers.length)) best = { type: t, covers };
  }
  if (!best) return null;
  const n = best.covers.length, all = n === risks.length;
  const what = all && n === 3 ? "alle drei" : all && n === 2 ? "beide" : listDe(best.covers.map(t => PK.TYPE_INFO[t].de));
  return { type: best.type, covers: best.covers, word: compoundDe(best.type), text: `Ein ${compoundDe(best.type)}-Pokémon würde ${what} abfangen.` };
};

/* Typen, die mit den aktuellen Attacken keiner doppelt trifft.
   members = [{ moves: [Attacke fürs Spiel] }] */
PK.attackGaps = function (members, gen) {
  // Jede Schadensattacke zählt, auch ohne feste Stärke (Intensität) – außer Selbst-K.o. und Attacken ohne Typ-Wirkung
  const hitsDouble = (mv, t) => mv.cls !== "status" && !PK.SELF_KO_MOVES.includes(mv.name) && !PK.NO_TYPE_DAMAGE_MOVES.includes(mv.name)
    && PK.effectiveness(mv.type, [t], gen) >= 2;
  return PK.typesForGen(gen).filter(t => !members.some(m => m.moves.some(mv => hitsDouble(mv, t))));
};

/* Warten mit der Entwicklung?
   now/next = Level-Lernlisten [[Level, Attacke], …] fürs Spiel, level = aktuelles Level.
   Ergebnis null (kein Hinweis) oder { verdict: "no"|"small"|"worth", late: [{ move, before, after|null }] } */
PK.waitAdvice = function (now, next, level, rules) {
  const R = PK.ADVISOR_RULES;
  if (rules.relearnFree) return null;                       // ab Gen 8 jederzeit wieder lernbar
  const first = (list, move) => { const hit = list.find(([lv, n]) => n === move && lv > level); return hit ? hit[0] : null; };
  const window = now.filter(([lv]) => lv > level && lv <= level + R.waitLevels);
  const seen = new Set(), late = [];
  for (const [lv, move] of window) {
    if (seen.has(move)) continue;
    seen.add(move);
    const after = first(next, move);
    if (after === null || after > lv) late.push({ move, before: lv, after });
  }
  if (!late.length) return { verdict: "no", late: [] };
  const worst = Math.max(...late.map(x => x.after === null ? Infinity : x.after - x.before));
  return { verdict: worst <= R.waitSmall ? "small" : "worth", late: late.slice(0, R.waitShown) };
};

/* Satz zum Warte-Hinweis. de(move) = deutscher Attackenname */
PK.waitText = function (w, nextName, de) {
  if (!w) return null;
  if (w.verdict === "no") return { lead: "Warten lohnt nicht:", text: `${nextName} lernt in den nächsten Leveln nichts später.` };
  const one = (x, k) => x.after === null ? `${de(x.move)} lernt ${nextName} per Level gar nicht`
    : k === 0 ? `${de(x.move)} kommt als ${nextName} auf Lv ${x.after} statt ${x.before}` : `${de(x.move)} auf Lv ${x.after} statt ${x.before}`;
  return { lead: w.verdict === "small" ? "Warten lohnt kaum:" : "Warten kann sich lohnen:", text: w.late.map(one).join(", ") + "." };
};
