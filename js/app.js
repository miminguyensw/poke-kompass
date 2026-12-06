/* =====================================================================
   app.js – das Verhalten: Spiel wählen, suchen, Gegner anzeigen,
            Team pflegen und "Wer gegen den Gegner?" zeigen
   ---------------------------------------------------------------------
   Ablauf:  Eingabe -> Vorschläge -> Auswahl -> Laden -> Anzeigen
   ===================================================================== */
(function () {
  const $ = sel => document.querySelector(sel);
  const els = {
    chip: $("#gameChip"), dialog: $("#gameDialog"), gameList: $("#gameList"), close: $("#closeDialog"),
    search: $("#search"), suggestions: $("#suggestions"), content: $("#content"),
    tabs: $(".tabs"), searchWrap: $("#searchWrap"),
    teamDialog: $("#teamDialog"), teamTitle: $("#teamDialogTitle"), teamBody: $("#teamDialogBody"), teamClose: $("#closeTeamDialog"),
    moveDialog: $("#moveDialog"), moveTitle: $("#moveDialogTitle"), moveBody: $("#moveDialogBody"), moveClose: $("#closeMoveDialog"),
    shareDialog: $("#shareDialog"), shareBody: $("#shareDialogBody"), shareClose: $("#closeShareDialog"),
    importDialog: $("#importDialog"), importBody: $("#importDialogBody"), importClose: $("#closeImportDialog"),
    itemDialog: $("#itemDialog"), itemTitle: $("#itemDialogTitle"), itemBody: $("#itemDialogBody"), itemClose: $("#closeItemDialog"),
  };

  /* ---------- Zustand (was sich die App merkt) ---------- */
  const STORE = "pk:state:v1";
  // teams: ein Team pro Spiel, z. B. { emerald: [{ id: 260, level: 40, moves: ["surf", …] }, …] }
  //        "moves" gibt es nur, wenn die Nutzerin die Attacken selbst eingetragen hat
  const state = Object.assign({ gameId: "emerald", opponentId: null, view: "gegner", teams: {}, coachSlot: 0 }, read());
  function read() { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* egal */ } }

  const game = () => PK.GAMES.find(g => g.id === state.gameId) || PK.GAMES.find(g => g.id === "emerald");
  const rules = () => PK.rulesFor(game());
  const team = () => state.teams[state.gameId] || [];
  const setTeam = list => { state.teams[state.gameId] = list; save(); };

  /* ---------- Kleine Helfer ---------- */
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = n => "#" + String(n).padStart(3, "0");
  const typeBadge = t => `<span class="type t-${t}">${PK.TYPE_INFO[t].de}</span>`;   // Farben: css/tokens.css

  // Sprites: Skalierung und Ausrichtung macht js/sprites.js für jedes Bild in einem .thumb-Rahmen
  // Brüche gestapelt, damit „1/2×“ so groß wirkt wie „2×“ (Design-System 6.9)
  const frac = (a, b) => `<span class="frac" aria-hidden="true"><i>${a}</i><i>${b}</i></span><span class="sr">${a}/${b}</span>`;
  const byId = id => PK_LIST.find(p => p.id === id);
  const PK_LIST = window.POKEMON_LIST;

  /* Für die Suche: "Pokémon", "pokemon" und "POKEMON" sollen gleich sein */
  const norm = s => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
  PK_LIST.forEach(p => { p._de = norm(p.de); p._en = norm(p.en); });

  /* =================== Spielauswahl =================== */
  function renderGameChip() {
    // Lange Namen („Karmesin / Purpur“) zweizeilig, getrennt am „/“; sehr lange haben eine Kurzform (chip in PK.GAMES)
    const parts = game().chip || game().name.split(" / ").map((p, i, all) => i < all.length - 1 ? p + " /" : p);
    els.chip.innerHTML = parts.map(p => `<span class="l">${esc(p)}</span>`).join("") + PK.icon("chevron", "chev");
    els.chip.setAttribute("aria-label", `Spiel: ${game().name}. Ändern`);
    document.documentElement.style.setProperty("--edition", game().color);   // Editionsfarbe des Spiels
  }

  function renderGameList() {
    const byGen = {};
    PK.GAMES.forEach(g => (byGen[g.gen] = byGen[g.gen] || []).push(g));
    els.gameList.innerHTML = Object.entries(byGen).map(([gen, games]) => `
      <div class="gen">
        <div class="g">GEN ${gen}</div>
        ${games.map(g => `<button class="game" data-id="${g.id}" aria-pressed="${g.id === state.gameId}">${esc(g.name)}</button>`).join("")}
      </div>`).join("");
  }

  els.chip.addEventListener("click", () => { renderGameList(); els.dialog.showModal(); });
  els.close.addEventListener("click", () => els.dialog.close());
  els.dialog.addEventListener("click", e => { if (e.target === els.dialog) els.dialog.close(); }); // Klick neben den Dialog
  els.gameList.addEventListener("click", e => {
    const btn = e.target.closest(".game");
    if (!btn) return;
    state.gameId = btn.dataset.id;
    save();
    els.dialog.close();
    renderGameChip();
    render();
  });

  /* =================== Suche =================== */
  let results = [], active = -1;

  function findMatches(query) {
    const q = norm(query.trim().replace(/^#/, ""));
    if (!q) return [];
    const max = rules().dexMax;
    const pool = PK_LIST.filter(p => p.id <= max);
    if (/^\d+$/.test(q)) return pool.filter(p => String(p.id).startsWith(String(+q))).slice(0, 8);
    const starts = pool.filter(p => p._de.startsWith(q) || p._en.startsWith(q));
    const contains = pool.filter(p => !starts.includes(p) && (p._de.includes(q) || p._en.includes(q)));
    return [...starts, ...contains].slice(0, 8);
  }

  function showSuggestions() {
    results = findMatches(els.search.value);
    active = results.length ? 0 : -1;
    if (!els.search.value.trim()) return hideSuggestions();
    els.suggestions.innerHTML = results.length
      ? results.map((p, i) => `<li role="option" id="opt-${p.id}" data-id="${p.id}" aria-selected="${i === active}">
          <span>${esc(p.de)}${p.en !== p.de ? ` <span class="nr">· ${esc(p.en)}</span>` : ""}</span><span class="nr">${pad(p.id)}</span></li>`).join("")
      : `<li class="empty">Nichts gefunden in ${esc(game().name)}</li>`;
    els.suggestions.hidden = false;
    els.search.setAttribute("aria-expanded", "true");
  }

  function hideSuggestions() {
    els.suggestions.hidden = true;
    els.search.setAttribute("aria-expanded", "false");
  }

  function highlight(i) {
    active = i;
    [...els.suggestions.querySelectorAll("li[data-id]")].forEach((li, n) => {
      li.setAttribute("aria-selected", n === i);
      if (n === i) li.scrollIntoView({ block: "nearest" });
    });
  }

  els.search.addEventListener("input", showSuggestions);
  els.search.addEventListener("focus", () => { if (els.search.value.trim()) showSuggestions(); });
  els.search.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" && results.length) { e.preventDefault(); highlight((active + 1) % results.length); }
    else if (e.key === "ArrowUp" && results.length) { e.preventDefault(); highlight((active - 1 + results.length) % results.length); }
    else if (e.key === "Enter" && active >= 0) { e.preventDefault(); choose(results[active].id); }
    else if (e.key === "Escape") hideSuggestions();
  });
  // mousedown statt click: passiert VOR dem "blur" des Suchfelds
  els.suggestions.addEventListener("mousedown", e => {
    const li = e.target.closest("li[data-id]");
    if (li) { e.preventDefault(); choose(+li.dataset.id); }
  });
  els.search.addEventListener("blur", () => setTimeout(hideSuggestions, 100));

  function choose(id) {
    state.opponentId = id;
    state.view = "gegner";
    save();
    els.search.value = "";
    hideSuggestions();
    els.search.blur();
    render();
  }

  /* =================== Zustände (Design-System 6.19) =================== */
  // Laden: Kopf in Endgröße mit Platzhaltern, damit nichts springt
  const skeletonHead = () => `<div class="box" aria-busy="true"><h3 class="mon-title"><span class="loading">LÄDT…</span></h3>
    <div class="mon"><div class="sprite thumb skel"></div><div class="mon-info" style="flex:1">
    <div class="skel-line" style="width:60%"></div><div class="skel-line" style="width:80%;height:28px"></div><div class="skel-line" style="width:90%"></div></div></div></div>`;
  const skeletonLines = n => `<p class="loading">LÄDT…</p>` + Array.from({ length: n }, (_, k) => `<div class="skel-line" style="width:${[70, 55, 80, 60][k % 4]}%"></div>`).join("");
  // Fehler: roter Rahmen, ein Satz, Knopf NOCHMAL (technische Meldung nur in der Konsole)
  // Ohne Netz (Stufe 6): sagen, dass es nicht gespeichert ist, und zu einem vorgeladenen Spiel zurückführen
  const errorBox = (sentence, err, title = "KEIN NETZ") => {
    if (err) console.warn(err);
    if (!navigator.onLine) {
      const back = PK.GAMES.find(g => g.id !== state.gameId && preloaded.has(g.id));
      const text = preloaded.has(state.gameId) ? "Das ist noch nicht gespeichert. Dafür brauchst du Netz."
        : `${esc(game().name)} ist noch nicht vorgeladen. Dafür brauchst du Netz.`;
      return `<div class="box error"><h3>NICHT GESPEICHERT</h3><p class="state-p">${text}</p>
        <div class="actions" style="margin-top:0">${back
          ? `<button class="btn pressable" data-back-game="${back.id}">ZURÜCK ZU ${esc((back.chip ? back.chip.join(" ") : back.name).toUpperCase())}</button>`
          : `<button class="btn pressable" id="retry">NOCHMAL</button>`}</div></div>`;
    }
    return `<div class="box error"><h3>${title}</h3><p class="state-p">${sentence}</p>
      <div class="actions" style="margin-top:0"><button class="btn pressable" id="retry">NOCHMAL</button></div></div>`;
  };
  els.content.addEventListener("click", e => {
    const b = e.target.closest("[data-back-game]");
    if (!b) return;
    state.gameId = b.dataset.backGame; save(); renderGameChip(); render();
  });

  /* =================== Bewegung (Design-System 7) =================== */
  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Neue Boxen wischen in 3 Takten auf: nur Boxen, die kurz nach einem Wechsel erscheinen
  let enterTimer = 0;
  function markEnter() {
    els.content.classList.add("enter");
    clearTimeout(enterTimer);
    enterTimer = setTimeout(() => els.content.classList.remove("enter"), 300);
  }
  // Name tippt sich ein (wie Textboxen im Spiel), etwa eine halbe Sekunde; Screenreader hören nur den ganzen Namen
  function typeIn(el) {
    if (!el) return;
    const text = el.textContent;
    if (still()) return;
    // Getippt wird in einem für Screenreader versteckten Teil; vorgelesen wird nur der ganze Name daneben
    el.innerHTML = `<span class="typing" aria-hidden="true"></span><span class="sr">${esc(text)}</span>`;
    const shown = el.firstChild;
    let i = 0;
    const t = setInterval(() => {
      if (!el.isConnected) return clearInterval(t);
      shown.textContent = text.slice(0, ++i);
      if (i >= text.length) { clearInterval(t); shown.classList.remove("typing"); }
    }, 60);
  }

  /* =================== Anzeige =================== */
  let renderToken = 0; // verhindert, dass eine langsame alte Antwort eine neue überschreibt

  async function render() {
    const token = ++renderToken;
    renderTabs();
    markEnter();
    if (state.view === "team") return renderTeam(token);
    if (state.view === "coach") return renderCoach(token);
    if (state.view === "karte") return state.mapOpen ? renderPlace(token) : renderMap(token);
    if (!state.opponentId) return renderStart();

    const entry = byId(state.opponentId);
    els.content.innerHTML = skeletonHead();
    try {
      const raw = await PK.loadPokemon(state.opponentId);
      if (token !== renderToken) return;
      renderOpponent(entry, PK.pokemonForGame(raw, game()));
    } catch (err) {
      if (token !== renderToken) return;
      els.content.innerHTML = errorBox(`Konnte ${esc(entry.de)} nicht laden. Bist du online?`, err);
      $("#retry").addEventListener("click", render);
    }
  }

  function renderStart() {
    const g = game();
    const examples = { 1: [6, 94, 65], 2: [248, 181, 230], 3: [257, 373, 384], 4: [445, 448, 392] }[g.gen] || [6, 445, 448];
    els.content.innerHTML = topBoxes() + `
      <div class="box">
        <h3>WILLKOMMEN</h3>
        <p>Tippe oben deinen Gegner ein. Name auf Deutsch oder Englisch, oder die Nummer.</p>
        <div class="quick">${examples.map(id => `<button class="pressable" data-id="${id}">${esc(byId(id).de)}</button>`).join("")}</div>
      </div>
      <div class="box">
        <h3>SO TICKT ${esc(g.name.toUpperCase())}</h3>
        ${PK.ruleSummary(g).map(r => `<div class="rule"><span>${r}</span></div>`).join("")}
      </div>`;
    wireTopBoxes();
    els.content.querySelectorAll(".quick button").forEach(b => b.addEventListener("click", () => choose(+b.dataset.id)));
  }

  function renderOpponent(entry, mon) {
    const r = rules();
    const groups = PK.matchups(mon.types, r.gen);
    const row = (factor, label, cls) => groups[factor]
      ? `<div class="row"><span class="mult ${cls}">${label}</span><div>${groups[factor].map(typeBadge).join("")}</div></div>` : "";

    const strong = row(4, "4×", "g") + row(2, "2×", "g");
    const weak = row(0.5, frac(1, 2) + "×", "w") + row(0.25, frac(1, 4) + "×", "w") + row(0, "0×", "z");


    const profile = PK.battleProfile(mon, r);
    const outOfGame = entry.id > r.dexMax
      ? `<div class="box note-out"><p>${PK.icon("warn")} ${esc(entry.de)} gibt es in ${esc(game().name)} noch nicht. Gerechnet nach Gen-${r.gen}-Regeln.</p></div>` : "";

    const statRows = [["KP", "hp"], ["ANG", "attack"], ["VERT", "defense"],
      [r.singleSpecial ? "SPEZ" : "SP.A", "special-attack"], ...(r.singleSpecial ? [] : [["SP.V", "special-defense"]]), ["INIT", "speed"]]
      .map(([label, key]) => {
        const v = mon.stats[key];
        return `<div class="stat"><span>${label}</span><span>${v}</span><div class="bar"><i style="width:${Math.min(100, v / 1.8)}%"></i></div></div>`;
      }).join("");

    els.content.innerHTML = topBoxes() + `
      ${outOfGame}
      <div class="box">
        <h3 class="mon-title">${esc(entry.de.toUpperCase())}</h3>
        <div class="mon">
          <div class="sprite thumb"><img crossorigin="anonymous" src="${esc(mon.spriteStill || mon.sprite || "")}" alt="${esc(entry.de)}"></div>
          <div class="mon-info">
            <div class="nr">${pad(entry.id)}${entry.en !== entry.de ? ` · ${esc(entry.en)}` : ""}</div>
            ${mon.types.map(typeBadge).join("")}
            <div class="line">${profile.summary}</div>
          </div>
        </div>
      </div>

      <div id="teamPick"></div>

      <div class="box">
        <h3>GREIF AN MIT</h3>
        ${strong || `<p>Keine Schwäche. Greif mit deinen stärksten Attacken an.</p>`}
      </div>

      <div id="evoBox"></div>
      <div id="catchBox"></div>

      ${weak ? `<div class="box"><h3>BRINGT WENIG</h3>${weak}</div>` : ""}

      <div class="box">
        <h3>KAMPFPROFIL</h3>
        ${profile.facts.map(f => `<div class="fact"><span class="ic">${PK.icon(f.icon)}</span><span>${f.text}</span></div>`).join("")}
        ${profile.genNote ? `<p class="gen-note"><span class="tag">GEN ${r.gen}</span>${profile.genNote}</p>` : ""}
      </div>

      <details>
        <summary>ROHWERTE ANZEIGEN</summary>
        ${statRows}
      </details>`;
    wireTopBoxes();
    typeIn(els.content.querySelector(".mon-title"));
    renderTeamPick(entry, mon, renderToken);
    fillEvoBox($("#evoBox"), entry.id, renderToken);
    fillCatchBox($("#catchBox"), entry, renderToken);
  }


  /* =================== Reiter =================== */
  function renderTabs() {
    els.tabs.querySelectorAll("button[data-view]").forEach(b => {
      const on = b.dataset.view === state.view;
      b.classList.toggle("on", on);
      on ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current");
    });
    els.searchWrap.hidden = state.view !== "gegner";   // die Suche ist für Gegner
  }
  els.tabs.addEventListener("click", e => {
    const b = e.target.closest("button[data-view]");
    if (!b) return;
    if (b.dataset.view === "karte" && state.view === "karte" && state.mapOpen) { state.mapOpen = false; save(); render(); return; }
    if (b.dataset.view === state.view) return;
    state.view = b.dataset.view;
    save();
    render();
  });

  /* =================== Team laden (Daten + Attacken) =================== */
  async function loadMember(slot) {
    const raw = await PK.loadPokemon(slot.id);
    const names = PK.slotMoveNames(slot, raw, game());
    const moves = {};
    await Promise.all(names.map(async n => { moves[n] = await PK.loadMove(n); }));
    return PK.buildMember(slot, byId(slot.id).de, raw, moves, game());
  }

  /* =================== Wer gegen den Gegner? =================== */
  const TAG = { safe: ["safe", "SICHER"], risk: ["risk", "RISKANT"], unclear: ["unclear", "UNKLAR"], no: ["no", "LIEBER NICHT"] };

  async function renderTeamPick(entry, opp, token) {
    const box = $("#teamPick");
    const title = `<h3>WER GEGEN ${esc(entry.de.toUpperCase())}?</h3>`;
    if (!team().length) {
      box.innerHTML = `<div class="box">${title}
        <p>Trag dein Team ein, dann sage ich dir, wen du schickst.</p>
        <div class="actions"><button class="btn go pressable" id="toTeam">TEAM EINTRAGEN</button></div></div>`;
      $("#toTeam").addEventListener("click", () => { state.view = "team"; save(); render(); });
      return;
    }
    box.innerHTML = `<div class="box">${title}${skeletonLines(3)}</div>`;
    try {
      const members = await Promise.all(team().map(async (slot, i) => ({ ...(await loadMember(slot)), slot: i })));
      if (token !== renderToken) return;
      const { list, pick } = PK.rankTeam(members, opp, rules());
      box.innerHTML = `<div class="box">${title}
        <div class="send">${pick ? `SCHICK <b class="you">${esc(pick.name.toUpperCase())}</b>` : "KEINER PASST GUT"}</div>
        ${list.map(r => `<button class="pick pressable${pick && r === pick ? " first" : ""}" data-coach-slot="${r.slot}" aria-label="${esc(r.name)}, ${TAG[r.tag][1]}. Zum Coach">
          <span class="thumb"><img crossorigin="anonymous" src="${esc(r.sprite || "")}" alt=""></span>
          <div><div class="pn">${esc(r.name)} <span class="tag ${TAG[r.tag][0]}">${TAG[r.tag][1]}</span></div>
          <div class="pm">${esc(r.text)}</div></div>${PK.icon("open", "go")}</button>`).join("")}</div>`;
      // Antippen öffnet den Coach für dieses Team-Pokémon; "Zurück" führt wieder zum Gegner
      box.querySelectorAll("[data-coach-slot]").forEach(b => b.addEventListener("click", () => {
        state.view = "coach"; state.coachSlot = +b.dataset.coachSlot; save();
        try { history.pushState(null, "", `#coach/${state.coachSlot + 1}`); } catch { /* egal */ }
        render(); window.scrollTo(0, 0);
      }));
    } catch (err) {
      if (token !== renderToken) return;
      box.innerHTML = errorBox("Konnte dein Team nicht laden. Bist du online?", err);
      box.querySelector("#retry").addEventListener("click", render);
    }
  }

  /* =================== Reiter TEAM =================== */
  function renderTeam(token) {
    const list = team(), max = PK.TEAM_RULES.maxTeam;
    els.content.innerHTML = `
      <div class="box">
        <h3>MEIN TEAM · ${list.length} / ${max}</h3>
        <div class="boxgrid">
          ${list.map((slot, i) => `<button class="cell" data-slot="${i}" aria-label="${esc(byId(slot.id).de)}, Lv ${slot.level}, ändern">
            <span class="thumb"><img crossorigin="anonymous" alt="" data-sprite="${i}"></span><span class="cn">${esc(byId(slot.id).de)}</span><span class="lv">Lv ${slot.level}</span></button>`).join("")}
          ${list.length < max ? `<button class="cell add" id="addMon" aria-label="Pokémon dazufügen">${PK.icon("plus", "big")}</button>` : ""}
        </div>
        ${list.length ? "" : `<p class="hint">Noch leer. Tippe auf +, um dein erstes Pokémon einzutragen.</p>`}
      </div>
      <div id="teamCheck"></div>
      <div class="box" id="offlineBox">${offlineBoxInner()}</div>
      <div class="box">
        <h3>TEAM MITNEHMEN</h3>
        <p class="state-p">${list.length ? "Aufs iPhone holen und sichern." : "Hast du schon einen Team-Link? Hier einfügen."}</p>
        <div class="actions" style="margin-top:0"><button class="btn go pressable" id="openShare">${list.length ? "TEAM MITNEHMEN" : "LINK EINFÜGEN"}</button></div>
      </div>`;
    wireOfflineBox();
    $("#openShare").addEventListener("click", openShareDialog);
    if (list.length) fillTeamCheck(token);
    els.content.querySelectorAll(".cell[data-slot]").forEach(b => b.addEventListener("click", () => openTeamDialog(+b.dataset.slot)));
    $("#addMon")?.addEventListener("click", () => openTeamDialog(null));
    // Bilder nachladen, ohne auf alle zu warten
    list.forEach(async (slot, i) => {
      try {
        const mon = PK.pokemonForGame(await PK.loadPokemon(slot.id), game());
        const img = token === renderToken && els.content.querySelector(`img[data-sprite="${i}"]`);
        if (img && mon.spriteStill) img.src = mon.spriteStill;
      } catch { /* ohne Bild geht es auch */ }
    });
  }

  /* =================== Dialog: Pokémon dazu / ändern =================== */
  let draft = null;   // { index (null = neu), id, level }
  let draftToken = 0;

  function openTeamDialog(index) {
    const list = team();
    if (index === null) {
      const avg = list.length ? Math.round(list.reduce((a, s) => a + s.level, 0) / list.length) : 20;
      draft = { index: null, id: null, level: avg };
    } else {
      draft = { index, ...list[index] };
    }
    renderDraft();
    if (!els.teamDialog.open) els.teamDialog.showModal();
    if (draft.id === null) $("#teamSearch").focus();
  }

  function renderDraft() {
    const isNew = draft.index === null;
    els.teamTitle.textContent = isNew ? "NEU IM TEAM" : `${byId(draft.id).de.toUpperCase()} ÄNDERN`;
    const chosen = draft.id !== null ? byId(draft.id) : null;
    els.teamBody.innerHTML = `
      ${isNew ? `<label class="search">${PK.icon("search")}
        <input id="teamSearch" type="search" autocomplete="off" spellcheck="false" placeholder="Pokémon suchen…"
               aria-label="Pokémon fürs Team suchen" value="${chosen ? esc(chosen.de) : ""}"></label>
        <ul id="teamSuggestions" class="suggestions inline" role="listbox" hidden></ul>` : ""}
      ${chosen ? `
        <div class="mon" id="draftMon"><div class="sprite thumb"><img crossorigin="anonymous" alt="${esc(chosen.de)}"></div>
          <div class="mon-info"><div class="nr">${pad(chosen.id)}</div><div class="name">${esc(chosen.de.toUpperCase())}</div><div id="draftTypes"></div></div></div>
        <div class="stepper">
          <label class="lbl" for="draftLevel">LEVEL</label>
          <button class="st pressable" data-step="-1" aria-label="Level runter">${PK.icon("minus")}</button>
          <input id="draftLevel" class="val" type="number" inputmode="numeric" min="1" max="100" value="${draft.level}">
          <button class="st pressable" data-step="1" aria-label="Level hoch">${PK.icon("plus")}</button>
        </div>
        <h3 class="sub">KANN VERMUTLICH</h3>
        <div id="draftMoves"><p class="hint">Lade Attacken…</p></div>
        <div class="actions">
          <button class="btn go pressable" id="draftSave">${isNew ? "INS TEAM" : "SPEICHERN"}</button>
          <button class="btn pressable" id="${isNew ? "draftCancel" : "draftRemove"}">${isNew ? "ABBRECHEN" : "ENTFERNEN"}</button>
        </div>` : `<p class="hint">Deutsch oder englisch, oder die Nummer.</p>`}`;

    if (isNew) wireTeamSearch();
    if (!chosen) return;
    els.teamBody.querySelectorAll("[data-step]").forEach(b => b.addEventListener("click", () => setLevel(draft.level + +b.dataset.step)));
    $("#draftLevel").addEventListener("change", e => setLevel(+e.target.value));
    $("#draftSave").addEventListener("click", saveDraft);
    $("#draftCancel")?.addEventListener("click", () => els.teamDialog.close());
    $("#draftRemove")?.addEventListener("click", removeDraft);
    fillDraftDetails();
  }

  function setLevel(lv) {
    draft.level = Math.min(100, Math.max(1, Math.round(lv) || 1));
    $("#draftLevel").value = draft.level;
    fillDraftMoves();
  }

  async function fillDraftDetails() {
    try {
      const mon = PK.pokemonForGame(await PK.loadPokemon(draft.id), game());
      const img = $("#draftMon img");
      if (img && (mon.spriteStill || mon.sprite)) img.src = mon.spriteStill || mon.sprite;
      const types = $("#draftTypes");
      if (types) types.innerHTML = mon.types.map(typeBadge).join("");
    } catch { /* Fehler zeigt fillDraftMoves */ }
    fillDraftMoves();
  }

  async function fillDraftMoves() {
    const token = ++draftToken, { id, level } = draft;
    const box = $("#draftMoves");
    try {
      const m = await loadMember({ id, level, moves: draft.moves });
      if (token !== draftToken || !$("#draftMoves")) return;
      box.innerHTML = m.moves.length
        ? m.moves.map(mv => `<div class="mv"><span>${esc(mv.de)}</span>${typeBadge(mv.type)}</div>`).join("") +
          `<p class="hint">${m.estimated
            ? `Die ${m.moves.length} zuletzt gelernten Attacken. Eigene trägst du im Reiter COACH ein.`
            : "Von dir eingetragen. Ändern im Reiter COACH."}</p>`
        : `<p class="hint">${m.hasLearnData ? `Lernt bis Lv ${level} noch keine Attacke.` : `Keine Lerndaten für ${esc(game().name)}.`}</p>`;
    } catch (err) {
      if (token !== draftToken) return;
      console.warn(err);
      box.innerHTML = `<p class="hint">Attacken nicht geladen. Bist du online?</p>`;
    }
  }

  function wireTeamSearch() {
    const input = $("#teamSearch"), ul = $("#teamSuggestions");
    let found = [];
    const show = () => {
      found = findMatches(input.value).slice(0, 6);
      if (!input.value.trim()) { ul.hidden = true; return; }
      ul.innerHTML = found.length
        ? found.map(p => `<li role="option" data-id="${p.id}"><span>${esc(p.de)}</span><span class="nr">${pad(p.id)}</span></li>`).join("")
        : `<li class="empty">Nichts gefunden in ${esc(game().name)}</li>`;
      ul.hidden = false;
    };
    input.addEventListener("input", () => {
      if (draft.id !== null) {               // weitergetippt: Auswahl aufheben, Getipptes behalten
        const typed = input.value;
        draft.id = null;
        renderDraft();
        const fresh = $("#teamSearch");
        fresh.value = typed;
        fresh.focus();
        fresh.dispatchEvent(new Event("input"));
        return;
      }
      show();
    });
    input.addEventListener("keydown", e => { if (e.key === "Enter" && found.length) { e.preventDefault(); pickDraft(found[0].id); } });
    ul.addEventListener("click", e => { const li = e.target.closest("li[data-id]"); if (li) pickDraft(+li.dataset.id); });
  }

  function pickDraft(id) {
    draft.id = id;
    renderDraft();
  }

  function saveDraft() {
    // Getipptes Level übernehmen, auch wenn das Feld noch nicht verlassen wurde
    draft.level = Math.min(100, Math.max(1, Math.round(+$("#draftLevel").value) || draft.level));
    const list = [...team()];
    const slot = { id: draft.id, level: draft.level };
    if (draft.moves && draft.moves.length) slot.moves = draft.moves;   // eigene Attacken behalten
    if (draft.index === null) list.push(slot); else list[draft.index] = slot;
    setTeam(list.slice(0, PK.TEAM_RULES.maxTeam));
    els.teamDialog.close();
    render();
  }

  function removeDraft() {
    setTeam(team().filter((_, i) => i !== draft.index));
    els.teamDialog.close();
    render();
  }

  els.teamClose.addEventListener("click", () => els.teamDialog.close());
  els.teamDialog.addEventListener("click", e => { if (e.target === els.teamDialog) els.teamDialog.close(); });


  /* =================== Coach: Daten laden =================== */
  // Alles, was der Coach für ein Team-Pokémon braucht (aus dem Zwischenspeicher oder von PokéAPI)
  async function loadCoachData(slot) {
    const g = game();
    const raw = await PK.loadPokemon(slot.id);
    const mon = PK.pokemonForGame(raw, g);
    const known = PK.slotMoveNames(slot, raw, g);
    const plan = PK.learnPlan(mon.learn, slot.level);
    const names = new Set([...mon.learn.map(x => x[1]), ...mon.tm, ...known]);
    const moves = {};
    await Promise.all([...names].map(async n => { moves[n] = await PK.loadMove(n); }));
    const machines = {};
    await Promise.all(mon.tm.map(async n => {
      const id = (moves[n].machines || {})[g.id];
      if (id !== undefined) machines[id] = await PK.loadMachine(id);
    }));
    const pool = PK.coachPool(mon, slot.level, moves, machines, known, g);
    return { mon, known, plan, moves, pool };
  }

  /* =================== Reiter COACH =================== */
  function renderCoach(token) {
    const list = team();
    if (!list.length) {
      els.content.innerHTML = `<div class="box"><h3>COACH</h3>
        <p>Trag zuerst dein Team ein. Dann zeige ich dir für jedes Pokémon, was es lernt und welche Attacken am besten passen.</p>
        <div class="actions"><button class="btn go pressable" id="toTeam">TEAM EINTRAGEN</button></div></div>`;
      $("#toTeam").addEventListener("click", () => { state.view = "team"; save(); render(); });
      return;
    }
    if (!(state.coachSlot >= 0 && state.coachSlot < list.length)) state.coachSlot = 0;
    const i = state.coachSlot, slot = list[i], entry = byId(slot.id), g = game();
    els.content.innerHTML = `
      <div class="switch" aria-label="Team-Pokémon wählen">
        ${list.map((s, n) => `<button class="pressable${n === i ? " on" : ""}" data-coach="${n}" aria-label="${esc(byId(s.id).de)}" aria-pressed="${n === i}">
          <span class="thumb"><img crossorigin="anonymous" alt="" data-cs="${n}"></span></button>`).join("")}
      </div>
      <div class="box"><h3 class="mon-title">${esc(entry.de.toUpperCase())}</h3><div class="mon">
        <div class="sprite thumb"><img crossorigin="anonymous" id="coachSprite" alt="${esc(entry.de)}"></div>
        <div class="mon-info"><div class="nr">${pad(entry.id)} · Lv ${slot.level}</div><div id="coachTypes"></div><div id="coachLine"></div></div>
      </div></div>
      <div id="coachEvo"></div>
      <div class="box"><h3 id="planHead">LERN-FAHRPLAN</h3><div id="coachPlan">${skeletonLines(4)}</div></div>
      <div class="box"><h3>KANN JETZT <span class="tag est" id="coachTag" hidden></span></h3><div id="coachKnown"></div>
        <div class="actions"><button class="btn pressable" id="editMoves">ATTACKEN ÄNDERN</button></div></div>
      <div class="box"><h3>BESTES MOVESET</h3><div id="coachBest">${skeletonLines(2)}</div></div>
      ${rules().training ? `<div class="box" id="trainBox" hidden><h3>TRAINING</h3><div id="coachTrain"></div></div>` : ""}
      <div class="box" id="tmBox" hidden><h3>TM-MERKLISTE · TEAM${rules().tmSingleUse ? ` <span class="tag once">EINMALIG</span>` : ""}</h3><div id="coachTm"></div></div>`;
    typeIn(els.content.querySelector(".mon-title"));
    els.content.querySelectorAll("[data-coach]").forEach(b => b.addEventListener("click", () => { state.coachSlot = +b.dataset.coach; save(); render(); }));
    $("#editMoves").addEventListener("click", () => openMoveDialog(i));
    list.forEach(async (s, n) => {
      try {
        const m = PK.pokemonForGame(await PK.loadPokemon(s.id), g);
        const img = token === renderToken && els.content.querySelector(`img[data-cs="${n}"]`);
        if (img && m.spriteStill) img.src = m.spriteStill;
      } catch { /* ohne Bild geht es auch */ }
    });
    fillCoach(slot, entry, token);
    fillEvoBox($("#coachEvo"), slot.id, token, slot.level);
  }

  async function fillCoach(slot, entry, token) {
    try {
      const d = await loadCoachData(slot);
      if (token !== renderToken) return;
      const g = game(), r = rules(), gm = n => PK.moveForGame(d.moves[n], g);
      // Ruhiges Sprite (64 px) lässt sich sauber verdoppeln; animierte sind 75 px breit (Design-System 6.5)
      const headSprite = d.mon.spriteStill || d.mon.sprite;
      if (headSprite) $("#coachSprite").src = headSprite;
      $("#coachTypes").innerHTML = d.mon.types.map(typeBadge).join("");
      // Nützliche Zeile im Kopf: nächste Level-Attacke und wie weit es noch ist
      const nextUp = d.plan.upcoming[0], lastDone = d.plan.done[d.plan.done.length - 1];
      if (nextUp) {
        const [lv, n] = nextUp, from = lastDone ? lastDone[0] : 1;
        const pct = Math.round(100 * Math.max(0, slot.level - from) / Math.max(1, lv - from));
        $("#coachLine").innerHTML = `<div class="line">In ${lv - slot.level}\u00a0Lv:<br><b>${esc(gm(n).de)}</b></div><div class="lvbar" aria-hidden="true"><i style="width:${pct}%"></i></div>`;
      } else if (d.mon.learn.length) {
        $("#coachLine").innerHTML = `<div class="line">Lernt per Level nichts Neues mehr.</div>`;
      }

      // Fahrplan
      const p = d.plan;
      const li = (cls, lv, html) => `<li class="${cls}"><span class="lvl">Lv\u00a0${lv}</span><span>${html}</span></li>`;
      if (!d.mon.learn.length) {
        $("#planHead").innerHTML = `LERN-FAHRPLAN <span class="tag unclear">UNKLAR</span>`;
        $("#coachPlan").innerHTML = `<p class="state-p" style="margin:0">Für ${esc(entry.de)} gibt es in ${esc(g.name)} keine Lernliste.</p>`;
      } else {
        const earlier = p.allDone.slice(0, p.earlier);
        $("#coachPlan").innerHTML = `
          ${p.earlier ? `<button class="expand" type="button" id="earlierBtn" aria-expanded="false" aria-controls="earlierList">${p.earlier} frühere Attacke${p.earlier > 1 ? "n" : ""}</button>
            <ul class="timeline" id="earlierList" hidden>${earlier.map(([lv, n]) => li("done", lv, esc(gm(n).de))).join("")}</ul>` : ""}
          <ul class="timeline">${p.done.map(([lv, n]) => li("done", lv, esc(gm(n).de))).join("")}</ul>
          <div class="now"><span class="blink">${PK.icon("cursor")}</span>DU BIST HIER · LV\u00a0${slot.level}</div>
          ${p.upcoming.length ? `<ul class="timeline">${p.upcoming.map(([lv, n], k) => {
            const mv = gm(n);
            return PK.isHighlight(mv, d.mon) ? li("star", lv, `${esc(mv.de)} <span class="tag auto">AUTO</span>`) : li(k === 0 ? "next" : "", lv, esc(mv.de));
          }).join("")}</ul>` : `<p class="hint">Lernt per Level nichts Neues mehr.</p>`}`;
        const eb = $("#earlierBtn");
        if (eb) eb.addEventListener("click", () => {
          const open = eb.getAttribute("aria-expanded") !== "true";
          eb.setAttribute("aria-expanded", open);
          $("#earlierList").hidden = !open;
        });
      }

      // Kann jetzt
      const est = !(slot.moves || []).some(n => d.known.includes(n));
      const tag = $("#coachTag");
      tag.textContent = est ? "GESCHÄTZT" : "VON DIR";
      tag.className = `tag ${est ? "est" : "own"}`;
      tag.hidden = false;
      const noData = !d.mon.learn.length && !d.mon.tm.length;
      if (noData) {
        // Ein Satz genügt (im Fahrplan); die anderen Boxen hätten nichts zu zeigen
        $("#coachKnown").closest(".box").hidden = true;
        $("#coachBest").closest(".box").hidden = true;
        tag.hidden = true;   // Training und TM-Merkliste bleiben ohnehin versteckt
        $("#editMoves").hidden = true;
        return;
      }
      $("#coachKnown").innerHTML = d.known.length
        ? d.known.filter(n => d.moves[n]).map(n => `<div class="mv"><span>${esc(gm(n).de)}</span>${typeBadge(gm(n).type)}</div>`).join("")
        : `<p class="hint">Noch keine Attacke bekannt.</p>`;

      // Bestes Moveset
      const best = PK.bestMoveset(d.mon, d.pool, r);
      $("#coachBest").innerHTML = best.length ? `<div class="moveset">${best.map(m => `
        <div class="ms"><i class="stripe t-${m.type}" aria-hidden="true"></i><div class="mn">${esc(m.de)}</div>
          ${m.newTypes.length ? `<div class="why"><span aria-hidden="true">neu 2× gegen</span><span class="sr">${esc(m.reason)}</span></div><div class="hits" aria-hidden="true">${m.newTypes.map(typeBadge).join("")}</div>`
            : `<div class="why">${esc(m.reason)}</div>`}
          <div class="src${m.source.known ? " ok" : ""}">${m.source.known ? PK.icon("check") + " " : ""}${esc(PK.sourceLabel(m.source))}</div></div>`).join("")}
        ${freeSlots(best.length)}</div>`
        : `<p class="hint">Keine passenden Angriffe gefunden.</p>`;

      // Training (Stufe 3b): Vitamine und Wesen-Tipp
      if (r.training && best.length) {
        const vit = PK.vitaminAdvice(d.mon, best, r), nat = PK.natureTip(d.mon, best, r);
        const word = { yes: "lohnt", ok: "geht", meh: "kaum" };
        $("#coachTrain").innerHTML = `
          <div class="vit-key" aria-hidden="true"><span><i class="k-yes"></i>lohnt</span><span><i></i>geht</span><span><i class="k-meh"></i>kaum</span></div>
          <ul class="vit">${vit.map(v => `<li class="${v.rating}">${esc(v.de)}<span class="sr">: ${word[v.rating]}</span></li>`).join("")}</ul>
          <p class="hint">${esc(PK.vitaminNote(r))}</p>
          ${nat ? `<div class="kv"><span>Wesen</span><span><b>${esc(nat.de)}</b> <span class="tag est">TIPP</span><br>+${PK.STAT_DE[nat.up]}, −${PK.STAT_DE[nat.down]}<br><span class="off">${esc(nat.why)}</span></span></div>` : ""}`;
        $("#trainBox").hidden = false;
      }
      fillTmList(token);
    } catch (err) {
      if (token !== renderToken) return;
      $("#coachPlan").innerHTML = "";
      $("#coachBest").innerHTML = "";
      $("#coachPlan").closest(".box").outerHTML = errorBox("Konnte die Daten nicht laden. Bist du online?", err);
      $("#retry").addEventListener("click", render);
    }
  }

  // Freie Plätze im Moveset (kein Lückenfüller, Stufe 3b)
  function freeSlots(n) {
    const free = PK.COACH_RULES.movesetSize - n;
    if (free <= 0) return "";
    const text = free === 1 ? "Frei für eine Status-Attacke." : `${free} Plätze frei für Status-Attacken.`;
    return `<div class="ms free"><div class="why">${text} Kein weiterer Angriff bringt neue Typen.</div></div>`;
  }

  // TM-Merkliste: braucht das beste Moveset JEDES Team-Pokémon
  async function fillTmList(token) {
    try {
      const r = rules();
      const data = await Promise.all(team().map(async s => {
        const d = await loadCoachData(s);
        return { name: byId(s.id).de, moveset: PK.bestMoveset(d.mon, d.pool, r) };
      }));
      if (token !== renderToken) return;
      const list = PK.tmList(data);
      if (!list.length) return;   // keine TM im Team gefragt: Box bleibt weg
      const cls = { give: "good", wait: "warn", no: "bad" }, word = { give: "GEBEN", wait: "WARTEN", no: "NICHT" };
      const target = e => e.status === "give" ? (r.tmSingleUse ? `<b class="you">${esc(e.give[0].name)}</b>` : e.give.map(w => `<b class="you">${esc(w.name)}</b>`).join(", "))
        : e.status === "wait" ? "<b>noch keinem</b>" : `<b>nicht</b> an ${esc(e.no.map(w => w.name).join(", "))}`;
      $("#coachTm").innerHTML = list.map(e => {
        const note = PK.tmNote(e, r);
        const where = PK.tmWhere(e.tm, extras(), region() ? PLACES.regions[region()].places : []);   // Stufe 5b: wo es die TM gibt
        return `<div class="tm"><span class="no ${cls[e.status]}">${e.tm}<small>${word[e.status]}</small></span>
          <div><div class="tt">${esc(e.de)} <span class="to"><span aria-hidden="true">→</span><span class="sr">für</span> ${target(e)}</span></div>${note ? `<div class="td">${esc(note)}</div>` : ""}${where.length ? `<div class="tm-where">${esc(where.join(" oder "))}</div>` : ""}</div></div>`;
      }).join("");
      $("#tmBox").hidden = false;
    } catch { /* ohne Merkliste geht es auch; der Rest des Coaches steht schon */ }
  }

  /* =================== Dialog: Attacken ändern =================== */
  let moveDraft = null;   // { index, names, sel, d, allLv, allTm }

  async function openMoveDialog(index) {
    const slot = team()[index];
    if (!slot) return;
    els.moveTitle.textContent = `${byId(slot.id).de.toUpperCase()} · ATTACKEN`;
    els.moveBody.innerHTML = skeletonLines(4);
    if (!els.moveDialog.open) els.moveDialog.showModal();
    try {
      const d = await loadCoachData(slot);
      moveDraft = { index, names: d.known.filter(n => d.moves[n]).slice(0, 4), sel: null, d, allLv: false, allTm: false };
      renderMoveDraft();
    } catch (err) {
      console.warn(err);
      els.moveBody.innerHTML = `<p class="state-p">Konnte die Attacken nicht laden. Bist du online?</p>`;
    }
  }

  const machineSort = label => { const m = /^(TM|VM|TR)(\d+)$/.exec(label); return m ? ["TM", "VM", "TR"].indexOf(m[1]) * 1000 + +m[2] : 9999; };

  function renderMoveDraft() {
    const { names, sel, d } = moveDraft;
    const slot = team()[moveDraft.index];
    const de = n => PK.moveForGame(d.moves[n], game()).de;
    const free = d.pool.filter(m => !names.includes(m.name));
    const lvOpts = free.filter(m => m.source.level !== null).sort((a, b) => b.source.level - a.source.level);
    const tmOpts = free.filter(m => m.source.machine).sort((a, b) => machineSort(a.source.machine) - machineSort(b.source.machine));
    const SHOW = 4;
    const opt = (m, label, before) => `<button class="mv opt" data-move="${esc(m.name)}">
      <span>${before ? `<span class="lvlno">${label}</span> ${esc(m.de)}` : `${esc(m.de)} <span class="lvlno">${label}</span>`}</span>${typeBadge(m.type)}</button>`;
    const list = (opts, all, key, labelOf, before) => opts.length
      ? opts.slice(0, all ? opts.length : SHOW).map(m => opt(m, labelOf(m), before)).join("") +
        (!all && opts.length > SHOW ? `<button class="expand" type="button" aria-expanded="false" data-more="${key}">${opts.length - SHOW} weitere</button>` : "")
      : `<p class="hint">Keine weiteren.</p>`;
    els.moveBody.innerHTML = `
      <div class="slots">
        ${[0, 1, 2, 3].map(k => `<button class="ms${sel === k ? " pick-me" : ""}" data-slot="${k}">
          ${names[k] ? esc(de(names[k])) : `<span class="off">frei</span>`}${sel === k ? `<span class="why">tauschen gegen …</span>` : ""}</button>`).join("")}
      </div>
      <p class="hint">${sel === null ? "Tippe oben die Attacke an, die weg soll, oder einen freien Platz." : "Jetzt unten die neue Attacke antippen."}</p>
      <h3 class="sub">PER LEVEL · BIS LV ${slot.level}</h3>
      ${list(lvOpts, moveDraft.allLv, "lv", m => `Lv\u00a0${m.source.level}`, false)}
      <h3 class="sub">PER TM / VM</h3>
      ${list(tmOpts, moveDraft.allTm, "tm", m => m.source.machine, true)}
      <div class="actions">
        <button class="btn go pressable" id="movesSave">SPEICHERN</button>
        <button class="btn pressable" id="movesReset">ZURÜCKSETZEN</button>
      </div>`;
    els.moveBody.querySelectorAll("[data-slot]").forEach(b => b.addEventListener("click", () => {
      const k = +b.dataset.slot;
      moveDraft.sel = moveDraft.sel === k ? null : Math.min(k, names.length < 4 ? names.length : k);
      renderMoveDraft();
    }));
    els.moveBody.querySelectorAll("[data-move]").forEach(b => b.addEventListener("click", () => {
      const n = b.dataset.move;
      if (moveDraft.sel === null) {
        if (names.length >= 4) return;          // erst einen Platz wählen
        names.push(n);
      } else if (moveDraft.sel >= names.length) names.push(n);
      else names[moveDraft.sel] = n;
      moveDraft.sel = null;
      renderMoveDraft();
    }));
    els.moveBody.querySelectorAll("[data-more]").forEach(b => b.addEventListener("click", () => {
      moveDraft[b.dataset.more === "lv" ? "allLv" : "allTm"] = true;
      renderMoveDraft();
    }));
    $("#movesSave").addEventListener("click", () => {
      const list = [...team()];
      list[moveDraft.index] = { ...list[moveDraft.index], moves: [...names] };
      setTeam(list);
      els.moveDialog.close();
      render();
    });
    $("#movesReset").addEventListener("click", () => {
      const list = [...team()];
      const { moves, ...rest } = list[moveDraft.index];
      list[moveDraft.index] = rest;
      setTeam(list);
      els.moveDialog.close();
      render();
    });
  }

  els.moveClose.addEventListener("click", () => els.moveDialog.close());
  els.moveDialog.addEventListener("click", e => { if (e.target === els.moveDialog) els.moveDialog.close(); });

  /* =================== Stufe 5: Karte und Fundorte =================== */
  const PLACES = window.PK_PLACES, MAPS = window.PK_MAPS;
  const extras = () => PK.extrasFor(game(), window.PK_EXTRAS);           // Stufe 5b, nur Smaragd
  const placeExtras = id => { const ex = extras(); return ex && ex.places[id] || null; };
  const ITEM_IMG = slug => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${slug}.png`;
  const region = () => PK.regionFor(game(), PLACES);
  const versions = () => PLACES.versions[game().id] || [];
  const placeById = id => region() && PLACES.regions[region()].places.find(p => p.id === id);
  // Tageszeiten (ab Gen 4, Stufe 5d): alle drei für Zählungen, die gewählte für die Ortsseite
  const dayTimes = () => rules().dayTimes ? ["morning", "day", "night"] : null;
  const mapTime = () => rules().dayTimes ? (state.mapTime || PK.timeOfDay(rules())) : null;
  function openPlace(id, push = true) {
    state.view = "karte"; state.mapPlace = id; state.mapOpen = true; save();
    if (push) { try { history.pushState(null, "", `#karte/${id}`); } catch { /* egal */ } }
    render(); window.scrollTo(0, 0);
  }

  // Eigene Pixel-Karte als SVG; Orte und Routen sind antippbar (unsichtbare breite Trefferfläche)
  function mapSvg(map, selected) {
    const [w, h] = map.size;
    const d = line => "M" + line.map(([x, y]) => `${x} ${y}`).join(" L");
    let svg = `<svg viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" role="img" aria-label="Vereinfachte Karte von ${esc(region())}">`;
    svg += map.land.map(p => `<path class="land" d="${p}"/>`).join("");
    for (const [id, r] of Object.entries(map.routes)) {
      svg += `<path class="${r.water ? "sea" : r.tunnel ? "tunnel" : "road"}${id === selected ? " on" : ""}" d="${d(r.line)}"/>`;
    }
    for (const [id, [x, y]] of Object.entries(map.towns)) svg += `<rect class="town${id === selected ? " on" : ""}" x="${x - 6}" y="${y - 6}" width="12" height="12"/>`;
    // Schild am gewählten Ort (wie im Mockup), links oder rechts, damit es nicht über den Rand ragt
    if (selected) {
      // Stadt: neben dem Quadrat. Route: über der Mitte des ersten Stücks.
      const town = map.towns[selected], line = map.routes[selected] && map.routes[selected].line;
      const at = town || (line && [(line[0][0] + line[1][0]) / 2, (line[0][1] + line[1][1]) / 2]);
      if (at) {
        const name = esc((placeById(selected) || {}).de || "").toUpperCase();
        let x = at[0], anchor = "middle";
        if (town) { anchor = at[0] < w / 2 ? "start" : "end"; x += anchor === "start" ? 10 : -10; }
        else if (at[0] < 48) anchor = "start"; else if (at[0] > w - 48) anchor = "end";
        svg += `<text class="lbl" x="${x}" y="${Math.max(16, at[1] - 10)}" text-anchor="${anchor}">${name}</text>`;
      }
    }
    // Trefferflächen zuletzt, damit sie oben liegen
    for (const [id, r] of Object.entries(map.routes)) svg += `<path class="hit" data-place="${id}" d="${d(r.line)}"><title>${esc((placeById(id) || {}).de || id)}</title></path>`;
    for (const [id, [x, y]] of Object.entries(map.towns)) svg += `<rect class="hit" data-place="${id}" x="${x - 16}" y="${y - 16}" width="32" height="32"><title>${esc((placeById(id) || {}).de || id)}</title></rect>`;
    return svg + "</svg>";
  }

  function renderMap(token) {
    const reg = region();
    if (!reg || !MAPS[reg]) {
      els.content.innerHTML = `<div class="box"><h3>KARTE</h3><p class="state-p" style="margin:0">Die Karte gibt es bisher für Hoenn (Rubin/Saphir, Smaragd, Omega Rubin/Alpha Saphir) und Sinnoh (Diamant/Perl, Platin).</p></div>`;
      return;
    }
    const sel = placeById(state.mapPlace) ? state.mapPlace : null;
    const place = sel && placeById(sel);
    const n = place ? PK.placeMonCount(place, PLACES, versions(), dayTimes()) : 0;
    const nSpecial = place ? new Set(place.areas.flatMap(a => (dayTimes() || [null]).flatMap(time => PK.areaSpecial(a.id, PLACES, versions(), { time }).map(r => r.id)))).size : 0;
    const more = place ? PK.extrasSummary(placeExtras(place.id)) : [];
    els.content.innerHTML = `
      <div class="hmap">${mapSvg(MAPS[reg], sel)}</div>
      <div class="legend2" aria-hidden="true"><span><i class="sq"></i>Stadt</span><span><i></i>Route</span><span><i class="s"></i>Seeweg</span><span><i class="t"></i>Tunnel</span></div>
      <label class="search">${PK.icon("search")}<input id="placeSearch" type="search" autocomplete="off" spellcheck="false" placeholder="Ort suchen…" aria-label="Ort suchen"></label>
      <ul id="placeResults" class="suggestions inline" role="listbox" hidden></ul>
      ${place ? `<div class="box" style="margin-top:var(--s-4)"><h3>${esc(place.de.toUpperCase())}</h3>
        <p class="state-p">${n ? `${n} Pokémon in ${esc(game().name)}${nSpecial ? `, dazu ${nSpecial} mit besonderer Bedingung` : ""}.` : "Keine wilden Pokémon."}${more.length ? ` Dazu: ${esc(more.join(", "))}.` : ""}</p>
        ${n || nSpecial || more.length ? `<div class="actions" style="margin-top:0"><button class="btn go pressable" id="openPlace">ANSEHEN</button></div>` : ""}</div>`
        : `<p class="hint">Tippe auf einen Ort oder such ihn.</p>`}`;
    els.content.querySelectorAll("[data-place]").forEach(el => el.addEventListener("click", () => {
      state.mapPlace = el.dataset.place; save(); renderMap(token);
    }));
    $("#openPlace")?.addEventListener("click", () => openPlace(sel));
    const input = $("#placeSearch"), ul = $("#placeResults");
    input.addEventListener("input", () => {
      const q = norm(input.value.trim());
      if (!q) { ul.hidden = true; return; }
      const found = PLACES.regions[reg].places.filter(p => norm(p.de).includes(q) || p.id.includes(q)).slice(0, 8);
      ul.innerHTML = found.length ? found.map(p => `<li role="option" data-pid="${esc(p.id)}"><span>${esc(p.de)}</span></li>`).join("") : `<li class="empty">Kein Ort gefunden</li>`;
      ul.hidden = false;
    });
    ul.addEventListener("click", e => { const li = e.target.closest("li[data-pid]"); if (li) openPlace(li.dataset.pid); });
  }

  function renderPlace(token) {
    const place = placeById(state.mapPlace);
    if (!place) { state.mapOpen = false; save(); return renderMap(token); }
    const v = versions(), vName = { ruby: "Rubin", sapphire: "Saphir", "omega-ruby": "Omega Rubin", "alpha-sapphire": "Alpha Saphir", emerald: "Smaragd" };
    const boxes = [];
    // Bereichsname nur, wenn im gewählten Spiel mehrere Bereiche Pokémon haben (sonst „Route 104 · Route 104“)
    const time = mapTime();
    const liveAreas = place.areas.filter(a => PK.areaEncounters(a.id, PLACES, v, { time }).length).length;
    const special = [];
    for (const area of place.areas) {
      PK.areaSpecial(area.id, PLACES, v, { time }).forEach(r => special.push({ ...r, area }));
      for (const g of PK.areaEncounters(area.id, PLACES, v, { time })) {
        const title = (liveAreas > 1 ? PK.areaName(place, area).toUpperCase() + " · " : "") + PK.groupTitle(g.group, place.id);
        boxes.push(`<div class="box"><h3>${esc(title)}</h3>${g.rows.map(r => {
          const f = PK.freqWord(r.chance);
          const how = [r.rods.length ? r.rods.join(", ") : "", PK.levelText(r.min, r.max), r.only ? "nur " + r.only.map(x => vName[x] || x).join(", ") : ""].filter(Boolean);
          return `<button class="enc tap pressable" data-pick="${r.id}" aria-label="${esc((byId(r.id) || { de: "#" + r.id }).de)} ansehen"><span class="thumb"><img crossorigin="anonymous" alt="" data-mon="${r.id}"></span>
            <div><div class="en">${esc((byId(r.id) || { de: "#" + r.id }).de)}</div>${how.map(h => `<div class="lv">${esc(h)}</div>`).join("")}</div>
            <div class="fq ${f.cls}">${f.word}<small>${r.chance}&nbsp;%</small></div>${PK.icon("open")}</button>`;
        }).join("")}</div>`);
      }
    }
    // Stufe 5d: Pokémon, die nur mit besonderer Bedingung kommen (Schwarm, Poké-Radar, GBA-Slot …)
    if (special.length) boxes.push(`<div class="box"><h3>MIT BESONDERER BEDINGUNG</h3>${special.map(r => {
      const name = (byId(r.id) || { de: "#" + r.id }).de;
      return `<button class="enc tap pressable" data-pick="${r.id}" aria-label="${esc(name)} ansehen"><span class="thumb"><img crossorigin="anonymous" alt="" data-mon="${r.id}"></span>
        <div><div class="en">${esc(name)}</div><div class="lv">${esc(PK.groupWord(r.group, place.id) + "\u00a0· " + PK.levelText(r.min, r.max))}</div>
        ${r.labels.map(l => `<span class="tag est">${esc(l)}</span>`).join(" ")}</div><span></span>${PK.icon("open")}</button>`;
    }).join("")}</div>`);
    const ex = placeExtras(place.id);
    const extraBoxes = ex ? extrasBoxes(ex) : "";
    const now = PK.timeOfDay(rules());
    const timeSwitch = time ? `<div class="timesw" role="group" aria-label="Tageszeit">${["morning", "day", "night"].map(t =>
        `<button class="pressable${t === time ? " on" : ""}" data-time="${t}" aria-pressed="${t === time}">${PK.TIME_DE[t].toUpperCase()}</button>`).join("")}</div>
      ${now && time !== now ? `<p class="timesw-note">Nach deiner Uhrzeit ist gerade ${PK.TIME_DE[now]}.</p>` : ""}` : "";
    els.content.innerHTML = `
      <div class="box"><h3>${esc(place.de.toUpperCase())}</h3>
        <p class="state-p">${boxes.length ? `Wilde Pokémon in ${esc(game().name)}.` : "Hier gibt es keine wilden Pokémon."}</p>
        <div class="actions" style="margin-top:0"><button class="btn pressable" id="backMap">ZUR KARTE</button></div></div>
      ${timeSwitch}${boxes.join("")}${extraBoxes}`;
    els.content.querySelectorAll("[data-time]").forEach(b => b.addEventListener("click", () => { state.mapTime = b.dataset.time; save(); renderPlace(token); }));
    wireExtras(token);
    $("#backMap").addEventListener("click", () => { state.mapOpen = false; save(); try { history.pushState(null, "", "#karte"); } catch { /* egal */ } render(); });
    const g = game();
    els.content.querySelectorAll("img[data-mon]").forEach(async img => {
      try {
        const m = PK.pokemonForGame(await PK.loadPokemon(+img.dataset.mon), g);
        if (token === renderToken && (m.spriteStill || m.sprite)) img.src = m.spriteStill || m.sprite;
      } catch { /* ohne Bild geht es auch */ }
    });
  }

  /* ---------- Stufe 5b: Arena, Items, Geschenke, Personen, Shops ---------- */
  function itemRow(it, tag = "") {
    const img = it.tm ? ITEM_IMG("tm-normal") : ITEM_IMG(it.slug);
    const note = PK.itemNote(it);
    return `<button class="itm tap pressable" data-item="${esc(it.slug)}" data-item-de="${esc(it.de)}" aria-label="${esc(it.de)}: Steckbrief"><img alt="" src="${esc(img)}"${it.move ? ` data-tmtype="${esc(it.move)}"` : ""}>
      <div><div class="in">${it.tm ? `<span class="tmno">${esc(it.tm)}</span>` : ""}${esc(it.de)}</div>${note ? `<div class="id">${esc(note)}</div>` : ""}
        ${tag ? `<span class="tag est">${tag}</span>` : ""}</div><span></span>${PK.icon("open")}</button>`;   // Marke unter dem Namen: lange Namen passen
  }
  function extrasBoxes(ex) {
    let html = "";
    if (ex.gym) {
      const g = ex.gym;
      html += `<div class="box"><h3>ARENA${g.type ? ` ${typeBadge(g.type)}` : ""}</h3>
        <p class="kv2"><span>Leitung</span> ${esc(g.leader)} · <span>Orden</span> ${esc(g.badge)}</p>
        ${g.team.map(m => `<button class="place pressable" data-gymmon="${m.id}"><span class="gm"><span class="thumb"><img crossorigin="anonymous" alt="" data-mon="${m.id}"></span>
          <span><span class="pn2">${esc((byId(m.id) || { de: "#" + m.id }).de)}</span><br><span class="pd">${PK.levelText(m.lv, m.lv)}</span></span></span>${PK.icon("open")}</button>`).join("")}
        ${g.reward ? itemRow({ ...g.reward, kind: "reward", where: "Belohnung nach dem Sieg" }) : ""}</div>`;
    }
    const visible = ex.items.filter(i => i.kind === "ball" || i.kind === "tree"), hidden = ex.items.filter(i => i.kind === "hidden"), SHOW = 2;
    if (visible.length || hidden.length) {
      html += `<div class="box"><h3>ITEMS</h3>${visible.map(i => itemRow(i)).join("")}${hidden.slice(0, SHOW).map(i => itemRow(i, "VERSTECKT")).join("")}
        ${hidden.length > SHOW ? `<button class="expand" type="button" data-more-hidden>${hidden.length - SHOW} weitere versteckte</button>
          <div hidden data-hidden-rest>${hidden.slice(SHOW).map(i => itemRow(i, "VERSTECKT")).join("")}</div>` : ""}</div>`;
    }
    if (ex.gifts.length) html += `<div class="box"><h3>GESCHENKE</h3>${ex.gifts.map(i => itemRow(i)).join("")}</div>`;
    if (ex.people.length) html += `<div class="box"><h3>PERSONEN</h3>${ex.people.map(p => { const t = PK.personText(p);
      return `<div class="itm solo"><div><div class="in">${esc(t.name)}</div><div class="id">${esc(t.text)}</div>${p.kind === "tutor" && p.where ? `<div class="id">${esc(p.where)}</div>` : ""}</div></div>`; }).join("")}</div>`;
    // Mehrere Verkäufer im selben Stockwerk (z. B. Kaufhaus) zu einem Shop zusammenfassen
    const merge = list => Object.values(list.reduce((acc, sh) => {
      const m = acc[sh.where] = acc[sh.where] || { where: sh.where, items: [] };
      sh.items.forEach(x => { if (!m.items.some(y => y.slug === x.slug)) m.items.push(x); });
      return acc;
    }, {}));
    const base = merge(ex.shops.filter(s => !s.later)), later = merge(ex.shops.filter(s => s.later));
    for (const s of base) {
      const plus = later.filter(l => l.where === s.where).flatMap(l => l.items).filter(x => !s.items.some(y => y.slug === x.slug));
      const chip = x => `<button class="pressable" data-item="${esc(x.slug)}" data-item-de="${esc(x.de)}">${x.tm ? esc(x.tm) + " " : ""}${esc(x.de)}</button>`;
      html += `<div class="box"><h3>SHOP · ${esc(s.where.toUpperCase())}</h3><div class="chips tap">${s.items.map(chip).join("")}</div>
        ${plus.length ? `<p class="hint">Später im Spiel zusätzlich: ${esc(plus.map(x => x.de).join(", "))}.</p>` : ""}</div>`;
    }
    return html;
  }
  // Steckbrief eines Items: Bild, Name, Text aus dem Spiel, wo es das noch gibt
  async function openItemSheet(slug, nameDe) {
    els.itemTitle.textContent = nameDe.toUpperCase();
    const img = /^(tm|hm)\d+$/.test(slug) ? ITEM_IMG("tm-normal") : ITEM_IMG(slug);
    const where = PK.itemPlaces(slug, extras(), region() ? PLACES.regions[region()].places : []);
    els.itemBody.innerHTML = `<div class="big"><img alt="" src="${esc(img)}"><div class="bn">${esc(nameDe)}</div></div>
      <div class="lbl">WAS ES MACHT</div><div class="state-p" id="itemSay">${skeletonLines(2)}</div>
      ${where ? `<div class="lbl">GIBT ES AUCH</div><p class="also">${esc(where.text)}</p>` : ""}`;
    if (!els.itemDialog.open) els.itemDialog.showModal();
    try {
      const item = await PK.loadItem(slug);
      const text = PK.flavorFor(item, game());
      $("#itemSay").textContent = text || `Für ${game().name} gibt es keine Beschreibung.`;
    } catch (err) {
      console.warn(err);
      $("#itemSay").textContent = "Die Beschreibung braucht Netz.";
    }
  }
  els.itemClose.addEventListener("click", () => els.itemDialog.close());
  els.itemDialog.addEventListener("click", e => { if (e.target === els.itemDialog) els.itemDialog.close(); });

  function wireExtras(token) {
    els.content.querySelectorAll("[data-item]").forEach(b => b.addEventListener("click", () => openItemSheet(b.dataset.item, b.dataset.itemDe)));
    els.content.querySelectorAll("[data-pick]").forEach(b => b.addEventListener("click", () => openMon(+b.dataset.pick)));
    // Pokémon antippen: Gegner-Check öffnen; „Zurück“ führt wieder zum Ort
    const openMon = id => { try { history.pushState(null, "", `#${id}`); } catch { /* egal */ } choose(id); window.scrollTo(0, 0); };
    els.content.querySelectorAll("[data-gymmon]").forEach(b => b.addEventListener("click", () => openMon(+b.dataset.gymmon)));
    els.content.querySelector("[data-more-hidden]")?.addEventListener("click", e => { e.currentTarget.nextElementSibling.hidden = false; e.currentTarget.remove(); });
    // TM-Bild in der Typfarbe der Attacke (tm-fire, tm-water …)
    els.content.querySelectorAll("img[data-tmtype]").forEach(async img => {
      try { const mv = await PK.loadMove(img.dataset.tmtype); if (token === renderToken) img.src = ITEM_IMG("tm-" + PK.moveForGame(mv, game()).type); } catch { /* bleibt grau */ }
    });
  }

  // Gegner-Check: Wo fange ich es in meinem Spiel?
  async function fillCatchBox(box, entry, token) {
    const reg = region();
    if (!box || !reg) return;
    const list = PK.whereToCatch(entry.id, reg, PLACES, versions(), dayTimes());
    const SHOW = 4;
    const row = w => `<button class="place pressable" data-goto="${esc(w.place.id)}"><span><span class="pn2">${esc(PK.areaName(w.place, w.area))}</span><br>
      <span class="pd">${esc([PK.groupWord(w.group, w.place.id), w.rods.length ? w.rods.join(", ") : "", w.times ? w.times.map(t => PK.TIME_DE[t]).join(", ") : ""].filter(Boolean).join("\u00a0· "))}</span><br>
      <span class="pd">${esc(`${PK.levelText(w.min, w.max)}\u00a0· ${PK.freqWord(w.chance).word} (${w.chance}\u00a0%)`)}</span></span>${PK.icon("open")}</button>`;
    let body;
    if (list.length) {
      body = list.slice(0, SHOW).map(row).join("") +
        (list.length > SHOW ? `<button class="expand" type="button" id="moreCatch">${list.length - SHOW} weitere</button><div id="catchRest" hidden>${list.slice(SHOW).map(row).join("")}</div>` : "");
    } else {
      // Nicht wild: wenn möglich sagen, woraus es entsteht
      let from = "";
      try {
        const d = await loadEvoData(entry.id);
        const parent = d && d.rows.find(r => r.node.to.some(c => c.id === entry.id));
        if (parent) from = ` Entwickelt sich aus ${esc(byId(parent.id).de)}.`;
      } catch { /* ohne Kette geht es auch */ }
      body = `<p class="state-p" style="margin:0">In ${esc(game().name)} nicht wild zu finden.${from}</p>`;
    }
    if (token !== renderToken) return;
    box.innerHTML = `<div class="box"><h3>WO FANGEN IN ${esc(game().name.toUpperCase())}</h3>${body}</div>`;
    box.querySelectorAll("[data-goto]").forEach(b => b.addEventListener("click", () => openPlace(b.dataset.goto)));
    $("#moreCatch")?.addEventListener("click", e => { e.currentTarget.remove(); $("#catchRest").hidden = false; });
  }

  /* =================== Stufe 4: Team-Berater =================== */
  async function fillTeamCheck(token) {
    const box = $("#teamCheck");
    if (!box) return;
    try {
      const members = await Promise.all(team().map(loadMember));
      if (token !== renderToken) return;
      const gen = rules().gen;
      const risks = PK.teamRisks(members, gen), tip = PK.riskTip(risks, gen);
      const gaps = members.some(m => m.hasLearnData) ? PK.attackGaps(members, gen) : null;
      const riskRows = risks.map(r => { const t = PK.riskText(r);
        return `<div class="risk-row">${typeBadge(r.type)}<div><div class="rt">${esc(t.main)}</div><div class="rs">${esc(t.sub)}</div></div></div>`; }).join("");
      box.innerHTML = `
        <div class="box"><h3>GEFAHREN FÜRS TEAM</h3>
          ${risks.length ? riskRows : `<p class="state-p" style="margin:0">Kein Typ trifft mehrere deiner Pokémon doppelt.</p>`}
          ${tip ? `<p class="state-p tip">${esc(tip.text).replace(esc(tip.word), `<b class="you">${esc(tip.word)}</b>`)} <span class="tag est">TIPP</span></p>` : ""}
        </div>
        ${gaps === null ? "" : `<div class="box"><h3>LÜCKEN IM ANGRIFF</h3>
          ${gaps.length ? `<p class="state-p" style="margin-bottom:var(--s-2)">Gegen diese Typen trifft gerade keiner doppelt:</p>
            <div class="gaps">${gaps.map(typeBadge).join("")}</div>
            ${preload.running ? "" : `<p class="hint">Im Coach siehst du, welche TMs Lücken schließen.</p>`}`
          : `<p class="state-p" style="margin:0">Dein Team trifft jeden Typ mindestens einmal doppelt.</p>`}</div>`}`;
    } catch (err) {
      console.warn(err);   // ohne Daten bleibt der Team-Check weg; das Team selbst steht schon
    }
  }

  /* =================== Stufe E: Entwicklungen =================== */
  // Alles für die Box ENTWICKLUNG: Kette fürs Spiel, Bilder und Werte, deutsche Namen
  async function loadEvoData(id) {
    const g = game(), r = rules();
    const sp = await PK.loadSpecies(id);
    if (!sp.chain) return null;
    const roots = PK.evoTree(await PK.loadChain(sp.chain), g, r);
    const rows = PK.evoRows(roots);
    if (rows.length < 2) return null;                  // entwickelt sich nicht: keine Box
    const mons = {};
    await Promise.all(rows.map(async row => { mons[row.id] = PK.pokemonForGame(await PK.loadPokemon(row.id), g); }));
    const need = PK.evoNeeds(roots), names = { item: {}, location: {}, move: {} };
    await Promise.all([
      ...need.item.map(async n => { names.item[n] = await PK.loadGermanName("item", n).catch(() => n); }),
      ...need.location.map(async n => { names.location[n] = await PK.loadGermanName("location", n).catch(() => n); }),
      ...need.move.map(async n => { names.move[n] = (await PK.loadMove(n).catch(() => ({ de: n }))).de; }),
    ]);
    const N = { item: n => names.item[n] || n, location: n => names.location[n] || n, move: n => names.move[n] || n,
      mon: x => (byId(x) || { de: String(x) }).de, parent: "" };
    return { roots, rows, mons, N };
  }

  // level: nur im Coach (dann mit Satz und "was wird besser")
  async function fillEvoBox(box, id, token, level = null) {
    if (!box) return;
    try {
      const d = await loadEvoData(id);
      if (token !== renderToken || !d) return;
      const de = x => byId(x).de;
      const anyUnclear = d.rows.some(r => r.node.unclear);
      let say = "";
      if (level !== null) {
        const c = PK.evoCoach(d.roots, id, level, de, d.N, game().name);
        const text = c.next ? esc(c.text).replace(esc(c.next), `<b class="you">${esc(c.next)}</b>`) : esc(c.text);
        const gain = c.nextId && !c.unclear && d.mons[c.nextId] ? PK.evoGain(d.mons[id], d.mons[c.nextId], de(c.nextId), rules()) : null;
        // Stufe 4: Lohnt sich das Warten? (nur bei genau einer Entwicklung mit klarem Weg)
        let waitHtml = "";
        if (c.nextId && !c.unclear) {
          const w = PK.waitAdvice(d.mons[id].learn, d.mons[c.nextId].learn, level, rules());
          if (w) {
            const moveDe = {};
            await Promise.all(w.late.map(async x => { moveDe[x.move] = (await PK.loadMove(x.move).catch(() => ({ de: x.move }))).de; }));
            const wt = PK.waitText(w, de(c.nextId), m => moveDe[m] || m);
            waitHtml = `<p class="evo-wait"><b>${esc(wt.lead)}</b> ${esc(wt.text)}</p>`;
          }
        }
        if (token !== renderToken) return;
        say = `<p class="evo-say">${text}</p>${gain ? `<div class="line">${esc(gain.text).replace(/(\d+ statt \d+,?)/g, '<span class="nw">$1</span>')}</div>` : ""}${waitHtml}`;
      }
      const rowsHtml = d.rows.map(({ id: rid, depth, node }) => {
        const parent = d.rows.find(x => x.node.to.includes(node));
        const how = depth === 0 ? "" : node.unclear ? `Weg für ${esc(game().name)} unklar`
          : esc(PK.evoHow(node, { ...d.N, parent: parent ? de(parent.id) : "" })).replace(/ (\S+)$/, "&nbsp;$1");   // letztes Wort nie allein in eine Zeile
        const img = d.mons[rid].spriteStill || d.mons[rid].sprite || "";
        return `<li class="${depth ? "sub" : ""}${rid === id ? " me" : ""}">${depth ? PK.icon("arrow") : ""}
          <span class="thumb"><img crossorigin="anonymous" src="${esc(img)}" alt=""></span>
          <div><div class="en">${esc(de(rid))}${rid === id ? ` <span class="here">· HIER</span>` : ""}</div>${how ? `<div class="how">${how}</div>` : ""}</div></li>`;
      }).join("");
      box.innerHTML = `<div class="box"><h3>ENTWICKLUNG${anyUnclear ? ` <span class="tag est">UNKLAR</span>` : ""}</h3>${say}<ul class="evo">${rowsHtml}</ul></div>`;
    } catch (err) {
      console.warn(err);   // ohne Netz und nicht vorgeladen: Box bleibt einfach weg
    }
  }

  /* =================== Stufe 6: aufs iPhone, offline, Team mitnehmen =================== */
  const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const canInstall = () => /^https?:$/.test(location.protocol);   // per Doppelklick (file://) geht es nicht
  const preloaded = new Set();                                      // Spiele, die ganz gespeichert sind
  const gameName = id => (PK.GAMES.find(g => g.id === id) || game()).name;

  // Service Worker nur über https oder localhost
  if ("serviceWorker" in navigator && canInstall()) navigator.serviceWorker.register("sw.js").catch(err => console.warn(err));
  // Bilder fürs Vorladen in denselben Speicher legen, den der Service Worker nutzt
  const saveSprite = ("caches" in window && canInstall()) ? async url => {
    const cache = await caches.open(PK.SPRITE_CACHE);
    if (!(await cache.match(url))) await cache.add(new Request(url, { mode: "cors" }));
  } : null;

  // Kästen oben im Reiter GEGNER: Installations-Anleitung und Offline-Stand
  function topBoxes() {
    let html = "";
    if (canInstall() && !isStandalone() && !state.installHidden && navigator.onLine) html += `
      <div class="box" id="installBox">
        <h3>AUFS IPHONE</h3>
        <ol class="steps">
          <li><span class="n">1</span><span>Diese Seite in <b>Safari</b> öffnen.</span></li>
          <li><span class="n">2</span><span>Unten auf Teilen tippen ${PK.icon("share")}</span></li>
          <li><span class="n">3</span><span>„Zum Home-Bildschirm“ ${PK.icon("plus")}</span></li>
        </ol>
        <p class="hint">Danach startet PokéKompass wie eine App, auch ohne Netz.</p>
        <div class="actions"><button class="btn pressable" id="installOk">VERSTANDEN</button></div>
      </div>`;
    if (!navigator.onLine) html += `
      <div class="box"><h3>${esc(game().name.toUpperCase())} <span class="tag est">OFFLINE</span></h3>
        <p class="state-p" style="margin:0">${preloaded.has(state.gameId) ? `${PK.icon("check")} Alles gespeichert. Geht ohne Netz.` : "Nicht vorgeladen. Nur schon Angesehenes geht."}</p></div>`;
    return html;
  }
  function wireTopBoxes() {
    $("#installOk")?.addEventListener("click", () => { state.installHidden = true; save(); $("#installBox").remove(); });
  }
  window.addEventListener("online", () => render());
  window.addEventListener("offline", () => render());

  /* ---------- Spiel vorladen ---------- */
  const preload = { gameId: null, running: false, paused: false, failed: false, p: null, started: 0 };

  function offlineBoxInner() {
    const id = preload.running || preload.paused || preload.failed ? preload.gameId : state.gameId;
    const title = `OFFLINE · ${esc(gameName(id).toUpperCase())}`;
    if (preloaded.has(id) && !preload.running) {
      return `<h3>${title}</h3><p class="state-p" style="margin:0">${PK.icon("check")} Alles gespeichert. Geht ohne Netz.</p>`;
    }
    if (!preload.p || preload.gameId !== id) {
      return `<h3>${title}</h3><p class="state-p">Lade ${esc(gameName(id))} einmal ganz. Dann geht alles ohne Netz.</p>
        <div class="actions" style="margin-top:0"><button class="btn pressable" id="preloadGo">${PK.icon("download")} SPIEL VORLADEN</button></div>`;
    }
    const p = preload.p;
    const row = (label, [done, total]) => `<div class="prog"><span>${label}</span>
      <div class="bar" aria-hidden="true"><i style="width:${total ? Math.round(100 * done / total) : 0}%"></i></div>
      <span class="c">${total === null ? "wartet" : `${done}/${total}`}</span></div>`;
    const rows = row("Pokémon", p.mons) + row("Attacken", p.moves) + row("TMs, VMs", p.tms) + row("Entwicklungen", p.evo || [0, null]) + (p.items ? row("Items", p.items) : "");
    if (preload.running) return `<h3>${title} <span class="loading">LÄDT…</span></h3>${rows}
      <p class="hint" id="preloadEta">${PK.etaText(PK.preloadEta(p, Date.now() - preload.started))}</p>
      <div class="actions"><button class="btn pressable" id="preloadPause">PAUSE</button></div>`;
    return `<h3>${title}</h3>${rows}
      <p class="hint">${preload.failed ? "Unterbrochen. Hast du Netz?" : "Pausiert. Gespeichertes bleibt."}</p>
      <div class="actions"><button class="btn pressable" id="preloadGo">WEITER</button></div>`;
  }
  function wireOfflineBox() {
    $("#preloadGo")?.addEventListener("click", startPreload);
    $("#preloadPause")?.addEventListener("click", () => { preload.paused = true; });
  }
  function refreshOfflineBox() {
    const box = $("#offlineBox");
    if (!box) return;
    box.innerHTML = offlineBoxInner();
    PK.fillIcons(box);
    wireOfflineBox();
  }
  let lastPaint = 0;
  async function startPreload() {
    if (preload.running) return;
    const g = (preload.paused || preload.failed) && preload.gameId ? PK.GAMES.find(x => x.id === preload.gameId) : game();
    Object.assign(preload, { gameId: g.id, running: true, paused: false, failed: false, started: Date.now() });
    preload.p = { mons: [0, PK.rulesFor(g).dexMax], moves: [0, null], tms: [0, null], evo: [0, null], items: PK.extrasFor(g, window.PK_EXTRAS) ? [0, null] : null };   // gleich die Balken zeigen
    try { navigator.storage?.persist?.(); } catch { /* iOS entscheidet selbst */ }
    refreshOfflineBox();
    try {
      const res = await PK.preloadGame(g, PK.rulesFor(g), {
        stopped: () => preload.paused,
        saveSprite,
        onProgress: p => {
          preload.p = p;
          if (Date.now() - lastPaint > 250) { lastPaint = Date.now(); refreshOfflineBox(); }   // nicht bei jedem Abruf neu zeichnen
        },
      });
      if (res.done) preloaded.add(g.id);
    } catch (err) {
      console.warn(err);
      preload.failed = true;
    }
    preload.running = false;
    refreshOfflineBox();
  }

  /* ---------- Team mitnehmen: QR-Code und Link ---------- */
  const linkBase = () => PK.HOME_URL;   // Team-Links öffnen immer die App im Netz (js/offline.js)
  function qrSvg(text) {
    const qr = qrcode(0, "M");          // Größe automatisch, mittlere Fehlerkorrektur
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount(), q = 4;   // 4 Felder Rand, wie es Kameras brauchen
    let rects = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) rects += `<rect x="${c + q}" y="${r + q}" width="1" height="1"/>`;
    return `<svg viewBox="0 0 ${n + 2 * q} ${n + 2 * q}" shape-rendering="crispEdges" role="img" aria-label="QR-Code mit deinem Team"><g fill="var(--bg)">${rects}</g></svg>`;
  }
  function openShareDialog() {
    const list = team();
    const link = list.length ? PK.teamLink(linkBase(), state.gameId, list) : "";
    els.shareBody.innerHTML = `
      ${list.length ? `
        <div class="qr">${qrSvg(link)}</div>
        <p class="state-p">Mit der iPhone-Kamera scannen.</p>
        <div class="link" id="shareLink">${esc(link)}</div>
        <p class="hint">Speicher den Link in Notizen. Damit holst du dein Team zurück.</p>
        <div class="actions"><button class="btn go pressable" id="copyLink">LINK KOPIEREN</button></div>` : ""}
      <label class="search${list.length ? " paste" : ""}"><input id="pasteLink" type="url" autocomplete="off" spellcheck="false" placeholder="Team-Link hier einfügen" aria-label="Team-Link einfügen"></label>
      <p class="state-p" id="pasteMsg" hidden></p>
      <div class="actions"><button class="btn pressable" id="pasteGo">ÜBERNEHMEN</button></div>`;
    $("#copyLink")?.addEventListener("click", async e => {
      const btn = e.currentTarget;
      try { await navigator.clipboard.writeText(link); btn.textContent = "KOPIERT"; }
      catch { getSelection().selectAllChildren($("#shareLink")); btn.textContent = "MARKIERT"; }   // ohne Zwischenablage: Text markieren
      setTimeout(() => { btn.textContent = "LINK KOPIEREN"; }, 2000);
    });
    $("#pasteGo").addEventListener("click", () => {
      const got = PK.teamFromLink($("#pasteLink").value, id => !!byId(id));
      if (!got) { const m = $("#pasteMsg"); m.textContent = "Das ist kein Team-Link."; m.hidden = false; return; }
      els.shareDialog.close();
      offerImport(got.gameId, got.team);
    });
    if (!els.shareDialog.open) els.shareDialog.showModal();
  }
  els.shareClose.addEventListener("click", () => els.shareDialog.close());
  els.shareDialog.addEventListener("click", e => { if (e.target === els.shareDialog) els.shareDialog.close(); });

  /* ---------- Team aus einem Link übernehmen ---------- */
  // Leeres oder gleiches Team: gleich übernehmen. Sonst erst fragen, damit nichts aus Versehen verloren geht.
  function offerImport(gameId, list) {
    const gid = PK.GAMES.some(g => g.id === gameId) ? gameId : state.gameId;
    const current = state.teams[gid] || [];
    const apply = () => {
      state.gameId = gid; state.teams[gid] = list; save();
      renderGameChip(); state.view = "team"; save(); render();
    };
    if (!current.length || PK.sameTeam(current, list)) return apply();
    els.importBody.innerHTML = `
      <div class="mini">${list.map((s, i) => `<span class="thumb"><img crossorigin="anonymous" alt="${esc(byId(s.id).de)}" data-imp="${i}"></span>`).join("")}</div>
      <p class="state-p">${list.length} Pokémon für ${esc(gameName(gid))} aus dem Link.</p>
      <p class="hint">Ersetzt dein ${esc(gameName(gid))}-Team auf diesem Gerät.</p>
      <div class="actions"><button class="btn pressable" id="importNo">ABBRECHEN</button><button class="btn go pressable" id="importYes">ÜBERNEHMEN</button></div>`;
    $("#importNo").addEventListener("click", () => els.importDialog.close());
    $("#importYes").addEventListener("click", () => { els.importDialog.close(); apply(); });
    const g = PK.GAMES.find(x => x.id === gid);
    list.forEach(async (s, i) => {
      try {
        const m = PK.pokemonForGame(await PK.loadPokemon(s.id), g);
        const img = els.importBody.querySelector(`img[data-imp="${i}"]`);
        if (img && m.spriteStill) img.src = m.spriteStill;
      } catch { /* ohne Bild geht es auch */ }
    });
    if (!els.importDialog.open) els.importDialog.showModal();
  }
  els.importClose.addEventListener("click", () => els.importDialog.close());
  els.importDialog.addEventListener("click", e => { if (e.target === els.importDialog) els.importDialog.close(); });

  /* =================== Start =================== */
  // Direktlink: index.html#257 öffnet Lohgock (praktisch für Lesezeichen)
  // index.html#team zeigt das Team, #team/neu öffnet "Pokémon dazu", #team/1 ändert das erste Team-Pokémon
  // index.html#coach/2 zeigt den Coach fürs zweite Team-Pokémon, #coach/2/attacken öffnet "Attacken ändern"
  function readHash() {
    const h = location.hash.slice(1);
    const k = h.match(/^karte(?:\/([a-z0-9-]+))?$/);
    if (k) {
      state.view = "karte";
      state.mapOpen = !!(k[1] && placeById(k[1]));
      if (state.mapOpen) state.mapPlace = k[1];
      save(); render();
      return;
    }
    const c = h.match(/^coach(?:\/(\d)(\/attacken)?)?$/);
    if (c) {
      state.view = "coach";
      if (c[1] && team()[+c[1] - 1]) state.coachSlot = +c[1] - 1;
      save(); render();
      if (c[2] && team()[state.coachSlot]) openMoveDialog(state.coachSlot);
      return;
    }
    const m = h.match(/^team(?:\/(neu|\d))?$/);
    if (m) {
      state.view = "team"; save(); render();
      if (m[1] === "neu" && team().length < PK.TEAM_RULES.maxTeam) openTeamDialog(null);
      else if (m[1] && team()[+m[1] - 1]) openTeamDialog(+m[1] - 1);
      return;
    }
    const id = +h;
    if (id && byId(id)) { state.opponentId = id; state.view = "gegner"; save(); render(); }
  }
  window.addEventListener("hashchange", readHash);

  // Spiel per Link wählen: index.html?spiel=red-blue (für Lesezeichen und Prüf-Agenten)
  const spielParam = new URLSearchParams(location.search).get("spiel");
  if (spielParam && PK.GAMES.some(g => g.id === spielParam)) { state.gameId = spielParam; save(); }

  // Team per Link: index.html?team=260:40,277:34 (Nummer:Level), optional mit Attacken 260:40:surf+ice-beam
  // (für den QR-Code aus „TEAM MITNEHMEN“ und für die Prüf-Agenten)
  const teamParam = new URLSearchParams(location.search).get("team");
  let pendingImport = null;
  if (teamParam !== null) {
    const list = PK.teamFromParam(teamParam, id => !!byId(id));
    if (!team().length || PK.sameTeam(team(), list)) setTeam(list);
    else pendingImport = list;   // anderes Team schon da: erst fragen (nach dem ersten Zeichnen)
  }
  // Link-Teile aus der Adresse nehmen, damit Neuladen nicht noch einmal übernimmt
  if (location.search && /[?&](team|spiel)=/.test(location.search)) {
    try { history.replaceState(null, "", location.pathname + location.hash); } catch { /* egal */ }
  }

  renderGameChip();
  if (/^#(\d+|team(\/(neu|\d))?|coach(\/\d(\/attacken)?)?|karte(\/[a-z0-9-]+)?)$/.test(location.hash)) readHash(); else render();
  if (pendingImport) offerImport(state.gameId, pendingImport);
  // Welche Spiele sind schon ganz gespeichert? (für die Offline-Kästen)
  Promise.all(PK.GAMES.map(async g => { if (await PK.isPreloaded(g.id)) preloaded.add(g.id); }))
    .then(() => { if (preloaded.size) { refreshOfflineBox(); if (!navigator.onLine) render(); } });
})();
