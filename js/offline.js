/* =====================================================================
   offline.js – Stufe 6: ganzes Spiel vorladen und Team per Link mitnehmen
   ---------------------------------------------------------------------
   Vorladen: alle Pokémon des Spiels, dann alle Attacken, die sie dort
             lernen, dann die TM-Nummern. Was schon gespeichert ist, wird
             übersprungen, deshalb geht es nach einer Pause schnell weiter.
   Team-Link: das Team eines Spiels als Adresse, z. B.
             …/?spiel=emerald&team=260:40,277:34:surf+earthquake
   Alle Schwellenwerte stehen oben.
   ===================================================================== */
window.PK = window.PK || {};

PK.OFFLINE_RULES = {
  parallel: 4,          // so viele Abrufe gleichzeitig: schnell genug und schonend für PokéAPI
  guessPerMon: 1,       // Schätzung vor dem Laden: etwa eine Attacke pro Pokémon
};

/* Adresse der App im Netz (GitHub Pages). Team-Links zeigen immer dorthin,
   auch wenn man sie auf dem Mac in der Vorschau (localhost) erzeugt – sonst kann das iPhone sie nicht öffnen. */
PK.HOME_URL = "https://miminguyensw.github.io/poke-kompass/";
PK.SPRITE_CACHE = "pk-sprites-v1";   // muss zum Namen in sw.js passen (ein Test prüft das)
PK.offlineKey = gameId => "pk:offline:v3:" + gameId;   // v3: mit Entwicklungen (Stufe E) und Item-Steckbriefen (Stufe 5c)

/* Welche Pokémon gehören zum Spiel? Alle Nummern bis zum höchsten im Spiel */
PK.preloadIds = rules => Array.from({ length: rules.dexMax }, (_, i) => i + 1);

/* Welche Attacken lernen diese Pokémon im Spiel (per Level oder TM/VM)? */
PK.preloadMoveNames = function (mons, game) {
  const names = new Set();
  for (const m of mons) {
    ((m.learn || {})[game.id] || []).forEach(([, n]) => names.add(n));
    ((m.tm || {})[game.id] || []).forEach(n => names.add(n));
  }
  return [...names].sort();
};

/* Welche Maschinen-Einträge (TM-Nummern) braucht das Spiel? */
PK.preloadMachineIds = function (mons, moves, game) {
  const ids = new Set();
  for (const m of mons) for (const n of ((m.tm || {})[game.id] || [])) {
    const id = ((moves[n] || {}).machines || {})[game.id];
    if (id !== undefined) ids.add(id);
  }
  return [...ids].sort((a, b) => a - b);
};

/* Das Bild, das die App für dieses Spiel zeigt (ruhiges Sprite) */
PK.preloadSprite = (raw, game) => {
  const mon = PK.pokemonForGame(raw, game);
  return mon.spriteStill || mon.sprite || null;
};

/* Wie lange noch? Aus dem bisherigen Tempo geschätzt, in ganzen Minuten */
PK.preloadEta = function (p, elapsedMs) {
  const R = PK.OFFLINE_RULES;
  const evo = p.evo || [0, null], items = p.items || [0, null];
  const done = p.mons[0] + p.moves[0] + p.tms[0] + evo[0] + items[0];
  const total = p.mons[1] + (p.moves[1] ?? p.mons[1] * R.guessPerMon) + (p.tms[1] ?? 0) + (evo[1] ?? 0) + (items[1] ?? 0);
  if (done < 8 || elapsedMs <= 0) return null;            // noch zu früh für eine Schätzung
  const left = Math.max(0, total - done) * elapsedMs / done;
  return Math.max(1, Math.ceil(left / 60000));
};
PK.etaText = min => min === null ? "Schätze die Dauer…"
  : `Etwa ${min} ${min === 1 ? "Minute" : "Minuten"}. Lass die App so lange offen.`;

/* Arbeitet eine Liste mit wenigen gleichzeitigen Abrufen ab. Bricht beim ersten Fehler ab. */
async function runPool(items, work, stopped) {
  let next = 0, failure = null;
  const worker = async () => {
    while (next < items.length && !failure && !stopped()) {
      const item = items[next++];
      try { await work(item); } catch (err) { failure = failure || err; }
    }
  };
  await Promise.all(Array.from({ length: PK.OFFLINE_RULES.parallel }, worker));
  if (failure) throw failure;
}

/* Lädt ein ganzes Spiel vor.
   onProgress(p) mit p = { mons: [fertig, gesamt], moves: [fertig, gesamt|null], tms: [fertig, gesamt|null] }
   stopped()  -> true, wenn die Nutzerin PAUSE drückt
   saveSprite(url) -> legt ein Bild in den Offline-Speicher (fehlt ohne Service Worker)
   Ergebnis: { done: true } oder { done: false } bei Pause. Fehler (kein Netz) werden geworfen. */
PK.preloadGame = async function (game, rules, { onProgress = () => {}, stopped = () => false, saveSprite = null } = {}) {
  const ids = PK.preloadIds(rules);
  const ex = window.PK_EXTRAS && PK.extrasFor ? PK.extrasFor(game, window.PK_EXTRAS) : null;
  const p = { mons: [0, ids.length], moves: [0, null], tms: [0, null], evo: [0, null], items: ex ? [0, null] : null };
  onProgress(p);
  const mons = [], species = [];
  await runPool(ids, async id => {
    const raw = await PK.loadPokemon(id);
    species.push(await PK.loadSpecies(id));
    mons.push(raw);
    const url = saveSprite && PK.preloadSprite(raw, game);
    if (url) await saveSprite(url).catch(() => {});      // ohne Bild geht es auch
    p.mons[0]++; onProgress(p);
  }, stopped);
  if (stopped()) return { done: false };

  const names = PK.preloadMoveNames(mons, game);
  p.moves[1] = names.length; onProgress(p);
  const moves = {};
  await runPool(names, async n => { moves[n] = await PK.loadMove(n); p.moves[0]++; onProgress(p); }, stopped);
  if (stopped()) return { done: false };

  const machineIds = PK.preloadMachineIds(mons, moves, game);
  p.tms[1] = machineIds.length; onProgress(p);
  await runPool(machineIds, async id => { await PK.loadMachine(id); p.tms[0]++; onProgress(p); }, stopped);
  if (stopped()) return { done: false };

  // Entwicklungen: Ketten und die deutschen Namen der Items und Orte, die im Spiel vorkommen
  const chainIds = [...new Set(species.map(sp => sp.chain).filter(Boolean))].sort((a, b) => a - b);
  p.evo[1] = chainIds.length; onProgress(p);
  const needItems = new Set(), needPlaces = new Set();
  await runPool(chainIds, async cid => {
    const need = PK.evoNeeds(PK.evoTree(await PK.loadChain(cid), game, rules));
    need.item.forEach(n => needItems.add(n));
    need.location.forEach(n => needPlaces.add(n));
    p.evo[0]++; onProgress(p);
  }, stopped);
  if (stopped()) return { done: false };
  const nameJobs = [...[...needItems].map(n => ["item", n]), ...[...needPlaces].map(n => ["location", n])];
  await runPool(nameJobs, ([kind, n]) => PK.loadGermanName(kind, n), stopped);
  if (stopped()) return { done: false };

  // Item-Steckbriefe (Stufe 5c): Texte und Bilder aller Items an den Orten des Spiels
  let itemCount = 0;
  if (ex) {
    const slugs = [...new Set(Object.values(ex.places).flatMap(v => [...v.items, ...v.gifts, ...v.shops.flatMap(s => s.items), ...(v.gym && v.gym.reward ? [v.gym.reward] : [])].map(i => i.slug)))].sort();
    itemCount = slugs.length;
    p.items[1] = slugs.length; onProgress(p);
    await runPool(slugs, async slug => {
      await PK.loadItem(slug);
      if (saveSprite && !/^(tm|hm)\d+$/.test(slug)) await saveSprite(`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${slug}.png`).catch(() => {});
      p.items[0]++; onProgress(p);
    }, stopped);
    if (stopped()) return { done: false };
  }

  await PK.store.set(PK.offlineKey(game.id), { done: true, at: Date.now(), mons: ids.length, moves: names.length, tms: machineIds.length, chains: chainIds.length, items: itemCount });
  return { done: true };
};

PK.isPreloaded = async gameId => !!((await PK.store.get(PK.offlineKey(gameId))) || {}).done;

/* ---------- Team-Link ---------- */
PK.teamToParam = list => list
  .map(s => [s.id, s.level].concat(s.moves && s.moves.length ? [s.moves.join("+")] : []).join(":")).join(",");

/* Liest ein Team aus dem Text nach "team=". "+" kommt in Adressen oft als Leerzeichen an,
   deshalb ist beides als Trenner der Attacken erlaubt. isValidId prüft, ob es die Nummer gibt. */
PK.teamFromParam = (text, isValidId, max = PK.TEAM_RULES ? PK.TEAM_RULES.maxTeam : 6) => String(text).split(",")
  .map(x => x.trim().split(":"))
  .map(([id, lv, mv]) => ({ id: +id, level: +lv, moves: mv ? mv.split(/[+\s]+/).filter(Boolean).slice(0, 4) : null }))
  .filter(s => Number.isInteger(s.id) && isValidId(s.id) && Number.isInteger(s.level) && s.level >= 1 && s.level <= 100)
  .slice(0, max)
  .map(s => s.moves && s.moves.length ? s : { id: s.id, level: s.level });

PK.teamLink = (base, gameId, list) => `${base}?spiel=${encodeURIComponent(gameId)}&team=${PK.teamToParam(list)}`;

/* Eingefügter Link (auch ohne https:// davor) -> { gameId, team } oder null */
PK.teamFromLink = function (text, isValidId) {
  const q = String(text).trim().split("?")[1];
  if (!q) return null;
  // von Hand zerlegt (wie URLSearchParams), damit es auch in den Tests ohne Browser läuft
  const params = {};
  q.split("#")[0].split("&").forEach(pair => {
    const [k, v = ""] = pair.split("=");
    try { params[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, " ")); } catch { /* kaputtes Stück überspringen */ }
  });
  if (!("team" in params)) return null;
  const team = PK.teamFromParam(params.team, isValidId);
  return team.length ? { gameId: params.spiel || null, team } : null;
};

PK.sameTeam = (a, b) => PK.teamToParam(a || []) === PK.teamToParam(b || []);
