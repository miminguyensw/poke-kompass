/* =====================================================================
   profile.js – Kampfprofil: macht aus Zahlen verständliche Sätze
   ---------------------------------------------------------------------
   Eingabe:  Typen + Statuswerte des Gegners, Regeln des Spiels
   Ausgabe:  Liste von Aussagen { icon, text } + optional ein Gen-Hinweis
   Alle Schwellenwerte stehen oben – zum Ausprobieren und Anpassen!
   ===================================================================== */
window.PK = window.PK || {};

PK.PROFILE_RULES = {
  sameStrength: 15,        // so nah dürfen Angriff & Sp.-Ang. liegen, um "beides" zu sein
  speed:  [[100, "sehr schnell", "greift fast immer vor dir an"],
           [80,  "eher schnell", "vermutlich vor dir dran, außer du bist flinker"],
           [60,  "mittelschnell", "kommt drauf an, wer schneller ist"],
           [0,   "langsam", "du bist wahrscheinlich zuerst dran"]],
  bulkLow: 70,             // darunter: hält wenig aus
  bulkHigh: 95,            // darüber: sehr robust
  weakSideGap: 20,         // ab diesem Unterschied nennen wir eine Schwachstelle
};

PK.battleProfile = function (mon, rules) {
  const R = PK.PROFILE_RULES;
  const s = mon.stats;
  const atk = s.attack, spa = s["special-attack"];
  const def = s.defense, spd = s["special-defense"], hp = s.hp, spe = s.speed;
  // Abkürzungen nie in der Mitte umbrechen ("Sp.-" | "Ang.")
  const nb = text => `<span class="nb">${text}</span>`;
  const spaLabel = nb(rules.singleSpecial ? "Spezial" : "Sp.-Ang.");
  const spdLabel = nb(rules.singleSpecial ? "Spezial" : "Sp.-Vert.");
  const facts = [];

  // 0) Gen 1–3: Welche Kategorie haben die EIGENEN Typ-Attacken?
  //    Das muss VOR der Empfehlung feststehen, sonst widersprechen sich die Aussagen.
  const typeName = t => PK.TYPE_INFO[t].de;
  const ownPhys = mon.types.filter(t => PK.PHYSICAL_TYPES.includes(t));
  const ownSpec = mon.types.filter(t => !PK.PHYSICAL_TYPES.includes(t));

  // 1) Wie greift es an?
  let side;
  if (Math.abs(atk - spa) < R.sameStrength) side = "beides";
  else side = atk > spa ? "physisch" : "spezial";

  // Sonderfall: Stärke passt nicht zur Kategorie der eigenen Typen (z. B. Gengar in Gen 3)
  const mismatch = rules.splitByType &&
    ((side === "spezial" && ownSpec.length === 0) || (side === "physisch" && ownPhys.length === 0));

  if (mismatch && side === "spezial") {
    facts.push({ icon: "sword", text: `Stark mit <b>Spezial</b>-Attacken <b>fremder Typen</b> (${spaLabel} ${spa}). ` +
      `Eigene Typen treffen schwach (Angriff ${atk}).` });
  } else if (mismatch && side === "physisch") {
    facts.push({ icon: "sword", text: `Stark mit <b>physischen</b> Attacken <b>fremder Typen</b> (Angriff ${atk}). ` +
      `Eigene Typen treffen schwach (${spaLabel} ${spa}).` });
  } else if (side === "beides") {
    facts.push({ icon: "sword", text: `Trifft <b>physisch und spezial</b> ähnlich stark (Angriff ${atk}, ${spaLabel} ${spa}).` });
  } else if (side === "physisch") {
    facts.push({ icon: "sword", text: `Trifft vor allem <b>physisch</b> (Angriff ${atk} vs. ${spaLabel} ${spa}).` });
  } else {
    facts.push({ icon: "sword", text: `Trifft vor allem <b>spezial</b> (${spaLabel} ${spa} vs. Angriff ${atk}).` });
  }

  // 2) Wie schnell?
  const [, speedWord, speedText] = R.speed.find(([min]) => spe >= min);
  facts.push({ icon: "speed", text: `${cap(speedWord)} (${spe}). ${cap(speedText)}.` });

  // 3) Wie viel hält es aus?
  const physBulk = (hp + def) / 2, specBulk = (hp + spd) / 2;
  const avg = (physBulk + specBulk) / 2;
  let bulkText = avg < R.bulkLow ? "Hält wenig aus. Zwei harte Treffer reichen oft"
               : avg > R.bulkHigh ? "Sehr robust. Plane mehrere Treffer ein"
               : "Hält ordentlich was aus";
  if (Math.abs(physBulk - specBulk) >= R.weakSideGap) {
    bulkText += physBulk < specBulk
      ? `. Schwachstelle: <b>Verteidigung</b> (${def}). Greif physisch an`
      : `. Schwachstelle: <b>${spdLabel}</b> (${spd}). Greif spezial an`;
  }
  facts.push({ icon: "heart", text: bulkText + "." });
  // Kurzfassung für den Pokémon-Kopf (Design-System 6.4)
  const bulkWord = avg < R.bulkLow ? "hält wenig aus" : avg > R.bulkHigh ? "sehr robust" : "hält ordentlich was aus";
  const summary = `${cap(speedWord)}, ${bulkWord}.`;

  // 4) Was heißt das für dich?
  let counter = side === "physisch" ? "hoher <b>Verteidigung</b>"
              : side === "spezial" ? `hoher <b>${spdLabel}</b>`
              : "guten Werten in beiden Verteidigungen";
  const why = !mismatch ? "" : side === "spezial"
    ? " Seine stärksten Treffer sind Spezial-Attacken fremder Typen."
    : " Seine stärksten Treffer sind physische Attacken fremder Typen.";
  // "Sp.-Vert." endet schon mit Punkt – keinen zweiten anhängen
  const endsWithDot = /\.(<\/span>)?(<\/b>)?$/.test(counter);
  facts.push({ icon: "check", text: `Schick ein Pokémon mit ${counter}${endsWithDot ? "" : "."}${why}` });

  // 5) Gen 1–3: die Regel selbst als Hinweis
  let genNote = null;
  if (rules.splitByType) {
    const parts = [];
    if (ownSpec.length) parts.push(`${ownSpec.map(typeName).join("- und ")}-Attacken sind hier immer Spezial`);
    if (ownPhys.length) parts.push(`${ownPhys.map(typeName).join("- und ")}-Attacken ${ownSpec.length ? "" : "sind hier "}immer physisch`);
    genNote = parts.join(", ") + ".";
  }

  return { facts, genNote, summary };
};

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
