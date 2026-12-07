/* Historique Fantasy : un line-up validé vaut pour la semaine de compétition
   qui commence au verrouillage suivant (lundi 00:00 Paris). Dès que cette
   semaine a commencé, il passe dans l'historique. Le brouillon de la semaine
   suivante est pré-rempli (cartes reprises, à revalider). */
(function () {
  const COMP_ID = "all-stars-5";

  function lineupKey(userId) { return `charts.s1.${userId}.lineup`; }
  function historyKey(userId) { return `charts.s1.${userId}.fantasyHistory`; }
  function revealedKey(userId) { return `charts.s1.${userId}.fantasyRevealed`; }

  function revealId(compId, weekStart) {
    return `${compId || COMP_ID}|${weekStart}`;
  }

  function revealedSet(userId) {
    const raw = read(revealedKey(userId), []);
    return new Set(Array.isArray(raw) ? raw : []);
  }

  function isRevealed(userId, compId, weekStart) {
    if (!userId || !weekStart) return true;
    return revealedSet(userId).has(revealId(compId, weekStart));
  }

  function writeRevealed(userId, set) {
    localStorage.setItem(revealedKey(userId), JSON.stringify([...set]));
  }

  function markRevealed(userId, compId, weekStart, opts) {
    if (!userId || !weekStart) return false;
    const id = revealId(compId, weekStart);
    const set = revealedSet(userId);
    const already = set.has(id);
    if (!already) {
      set.add(id);
      writeRevealed(userId, set);
      document.dispatchEvent(new CustomEvent("charts:fantasy-reveal"));
    }
    if (!(opts && opts.localOnly) && window.ChartsState && ChartsState.markFantasyRevealed) {
      ChartsState.markFantasyRevealed(compId, weekStart).catch(() => {});
    }
    return !already;
  }

  /* Fusion serveur → local (union). Les ids locaux absents du serveur
     sont renvoyés pour un push one-shot (migration multi-appareils). */
  function applyRevealedFromServer(userId, history) {
    if (!userId) return [];
    const set = revealedSet(userId);
    const serverIds = new Set();
    let dirty = false;
    for (const entry of history || []) {
      if (!entry || !entry.weekStart) continue;
      const id = revealId(entry.compId, entry.weekStart);
      if (entry.revealed) {
        serverIds.add(id);
        if (!set.has(id)) {
          set.add(id);
          dirty = true;
        }
      }
    }
    if (dirty) {
      writeRevealed(userId, set);
      document.dispatchEvent(new CustomEvent("charts:fantasy-reveal"));
    }
    return [...set].filter(id => !serverIds.has(id));
  }

  function hasFinalResult(entry) {
    if (!entry) return false;
    if (Number.isFinite(Number(entry.rank)) && Number(entry.rank) > 0) return true;
    if (entry.finalized) return true;
    return !!boardFor(entry.compId || COMP_ID, entry.weekStart);
  }

  function unseen(userId, now = new Date()) {
    return finished(userId, now).filter(entry =>
      hasFinalResult(entry) && !isRevealed(userId, entry.compId, entry.weekStart)
    );
  }

  function unseenCount(userId, now = new Date()) {
    return unseen(userId, now).length;
  }

  function setBadge(el, n) {
    if (!el) return;
    n = Math.max(0, Number(n) || 0);
    el.textContent = String(n);
    if (n < 1) el.setAttribute("hidden", "");
    else el.removeAttribute("hidden");
  }

  function refreshArenaBadges(userId) {
    const n = userId ? unseenCount(userId) : 0;
    setBadge(document.getElementById("arenaNavBadge"), n);
    setBadge(document.getElementById("arenaTileBadge"), n);
    setBadge(document.getElementById("doneTabBadge"), n);
    const bar = document.getElementById("mobileTabBar");
    if (bar) setBadge(bar.querySelector('[data-tab-badge="arena"]'), n);
    return n;
  }

  function isoDate(d) {
    const pad = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function startOf(weekStart) {
    const [y, m, d] = weekStart.split("-").map(Number);
    return new Date(y, m - 1, d, 0, 0, 0, 0);
  }

  function read(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "");
      return value ?? fallback;
    } catch {
      return fallback;
    }
  }

  function list(userId) {
    const items = read(historyKey(userId), []);
    return Array.isArray(items) ? items : [];
  }

  /* Lundi de référence : serveur (Paris) si connu, sinon navigateur. */
  function clockMonday(now = new Date()) {
    const clock = read("charts.s1.fantasyClock", null);
    if (clock && clock.currentMonday && /^\d{4}-\d{2}-\d{2}$/.test(clock.currentMonday)) {
      return clock.currentMonday;
    }
    const d = new Date(now);
    const day = (d.getDay() + 6) % 7; // lundi = 0
    d.setDate(d.getDate() - day);
    d.setHours(0, 0, 0, 0);
    return isoDate(d);
  }

  function nextWeekStart(now = new Date()) {
    const clock = read("charts.s1.fantasyClock", null);
    if (clock && clock.nextMonday && /^\d{4}-\d{2}-\d{2}$/.test(clock.nextMonday)) {
      return clock.nextMonday;
    }
    return isoDate(window.ChartsLock.next(now));
  }

  function rollover(userId, now = new Date()) {
    if (window.ChartsState) return false;
    if (!userId) return false;
    const lineup = read(lineupKey(userId), null);
    if (!lineup || !lineup.locked || !lineup.slots) return false;
    if (!lineup.weekStart) {
      lineup.weekStart = nextWeekStart(now);
      localStorage.setItem(lineupKey(userId), JSON.stringify(lineup));
      return false;
    }
    if (now < startOf(lineup.weekStart)) return false;
    const history = list(userId);
    if (!history.some(item => item.weekStart === lineup.weekStart && item.compId === COMP_ID)) {
      history.push({ compId: COMP_ID, weekStart: lineup.weekStart, slots: { ...lineup.slots } });
      history.sort((a, b) => b.weekStart.localeCompare(a.weekStart));
      localStorage.setItem(historyKey(userId), JSON.stringify(history));
    }
    // Brouillon suivant : mêmes cartes, non validé.
    lineup.locked = false;
    lineup.weekStart = nextWeekStart(now);
    localStorage.setItem(lineupKey(userId), JSON.stringify(lineup));
    return true;
  }

  function weekEnd(weekStart) {
    const end = startOf(weekStart);
    end.setDate(end.getDate() + 6);
    return end;
  }

  function resultDate(weekStart) {
    const day = startOf(weekStart);
    day.setDate(day.getDate() + 8);
    return day;
  }

  function weekLabel(weekStart) {
    const [y, m, d] = weekStart.split("-").map(Number);
    const start = new Date(Date.UTC(y, m - 1, d));
    const end = new Date(start.getTime() + 6 * 86400000);
    return window.ChartsLock.spanLabel(start, end);
  }

  function isOngoing(entry, now = new Date()) {
    const current = clockMonday(now);
    return entry.weekStart === current;
  }

  function isFinished(entry, now = new Date()) {
    const current = clockMonday(now);
    return entry.weekStart < current;
  }

  function ongoing(userId, now = new Date()) {
    return list(userId).filter(entry => isOngoing(entry, now));
  }

  function finished(userId, now = new Date()) {
    return list(userId).filter(entry => isFinished(entry, now));
  }

  function lastFinished(userId, now = new Date()) {
    const rows = finished(userId, now);
    return rows.length ? rows[0] : null;
  }

  function participants(compId, weekStart) {
    const ids = window.ChartsAccounts ? window.ChartsAccounts.ids() : [];
    const out = [];
    for (const userId of ids) {
      const entry = list(userId).find(item => item.compId === compId && item.weekStart === weekStart);
      if (entry) out.push({ userId, slots: entry.slots || {} });
    }
    return out;
  }

  /* Classement d'une compétition terminée : board serveur d'abord, sinon archive. */
  function standings(week, compId, weekStart, byId) {
    const boards = read("charts.s1.fantasyBoards", {});
    const board = boards && boards[`${compId}|${weekStart}`];
    if (Array.isArray(board) && board.length) {
      return board.map(row => ({
        userId: row.userId,
        pseudo: row.pseudo,
        total: Number(row.total) || 0,
        rank: Number(row.rank) || 0,
        reward: Number(row.reward) || 0,
        slots: row.slots || null,
        final: true
      }));
    }
    if (!week || !byId) return [];
    const L = window.ChartsListens;
    const rows = participants(compId, weekStart).map(row => ({
      ...row,
      total: L.scoreWith(week, row.slots, byId, L.alchemy(row.slots, byId)).total,
      final: false
    }));
    rows.sort((a, b) => b.total - a.total);
    rows.forEach((row, i) => {
      const prev = rows[i - 1];
      row.rank = prev && Math.abs(prev.total - row.total) < 1e-9 ? prev.rank : i + 1;
    });
    return rows;
  }

  function boardFor(compId, weekStart) {
    const boards = read("charts.s1.fantasyBoards", {});
    const board = boards && boards[`${compId}|${weekStart}`];
    return Array.isArray(board) && board.length ? board : null;
  }

  /* État d'affichage d'une semaine terminée. */
  function resultPhase(entry, now = new Date()) {
    if (Number.isFinite(Number(entry.rank)) && Number(entry.rank) > 0) return "final";
    if (entry.finalized) return "final";
    if (boardFor(entry.compId, entry.weekStart)) return "final";
    if (now >= resultDate(entry.weekStart)) return "pending";
    return "scheduled";
  }

  function rankingUrl(compId, weekStart) {
    return `fantasy-classement.html?comp=${encodeURIComponent(compId)}&semaine=${encodeURIComponent(weekStart)}`;
  }

  /* Exemplaires engagés dans une compétition en cours : ni vente ni échange. */
  function activeUses(userId, cardId, now = new Date()) {
    return ongoing(userId, now).reduce((max, entry) => {
      const n = Object.values(entry.slots || {}).filter(id => id === cardId).length;
      return Math.max(max, n);
    }, 0);
  }

  /* Mock proto : Joueur A a joué la semaine du 2 nov. (terminée) et a engagé
     une équipe pour celle du 9 nov. (en cours). */
  const U1_TEAM = {
    voix: "s1:Q2831",
    ryt1: "s1:Q2165976",
    ryt2: "s1:Q2026621",
    melo1: "s1:Q19848",
    melo2: "s1:Q34424"
  };
  const MOCKS = [
    { userId: "u1", weekStart: "2026-11-02", slots: U1_TEAM },
    { userId: "u1", weekStart: "2026-11-09", slots: U1_TEAM }
  ];

  function seedMocks() {
    for (const { userId, ...mock } of MOCKS) {
      const flag = `charts.s1.${userId}.fantasyMock.${mock.weekStart}`;
      if (localStorage.getItem(flag)) continue;
      const ownedKey = `charts.s1.${userId}.owned`;
      const owned = read(ownedKey, null) || { v: 2, got: {}, fresh: {}, fav: {} };
      owned.got = owned.got || {};
      for (const cardId of Object.values(mock.slots)) {
        if (owned.got[cardId] && owned.got[cardId].n > 0) continue;
        owned.got[cardId] = { n: 1, t: startOf(mock.weekStart).getTime() - 86400000, origins: [{ k: "booster" }] };
      }
      localStorage.setItem(ownedKey, JSON.stringify(owned));
      const history = list(userId).filter(item => !(item.weekStart === mock.weekStart && item.compId === COMP_ID));
      history.push({ compId: COMP_ID, weekStart: mock.weekStart, slots: { ...mock.slots } });
      history.sort((a, b) => b.weekStart.localeCompare(a.weekStart));
      localStorage.setItem(historyKey(userId), JSON.stringify(history));
      localStorage.setItem(flag, "1");
    }
  }

  if (!window.ChartsState) seedMocks();

  window.ChartsHistory = {
    COMP_ID, list, ongoing, finished, lastFinished, isOngoing, isFinished, activeUses, rollover,
    participants, standings, boardFor, resultPhase, rankingUrl,
    nextWeekStart, clockMonday, weekEnd, resultDate, weekLabel,
    hasFinalResult, isRevealed, markRevealed, applyRevealedFromServer,
    unseen, unseenCount, refreshArenaBadges
  };
})();
