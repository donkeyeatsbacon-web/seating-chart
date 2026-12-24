/* Classic Mafia: roles, dealing, night resolution, voting and win rules.
   No screen code in this file. Works in the browser (window.MafiaModes.classic)
   and in Node (module.exports) so the rules can be tested on their own. */
(function (root) {
  'use strict';

  var ROLES = {
    mafia: {
      name: 'Mafia', team: 'mafia',
      blurb: 'Each night, choose a townsperson to kill. By day, blend in.',
      prompt: 'Choose who the mafia will kill tonight.',
      rankPrompt: 'Rank the townspeople you most want dead, most wanted first. The mafia\'s rankings are added up, and a tie means nobody dies.'
    },
    doctor: {
      name: 'Doctor', team: 'town',
      blurb: 'Each night, protect one player from the mafia. You cannot protect yourself or another doctor.',
      prompt: 'Choose one player to protect tonight.',
      rankPrompt: 'Your first pick is the player you protect tonight. Your other picks do nothing.'
    },
    detective: {
      name: 'Detective', team: 'town',
      blurb: 'Each night, investigate one player to learn whether they are mafia.',
      prompt: 'Choose one player to investigate tonight.',
      rankPrompt: 'Your first pick is the player you investigate tonight. Your other picks do nothing.'
    },
    villager: {
      name: 'Villager', team: 'town',
      blurb: 'You have no night power. Find the mafia by talking and voting.',
      prompt: 'Choose the player you suspect most.',
      rankPrompt: 'Pick the players you suspect most, most suspect first.'
    }
  };

  var MIN_PLAYERS = 5;
  var MAX_PLAYERS = 20;
  var RANK_SIZE = 3;

  var DEFAULT_SETTINGS = {
    repeatProtect: false, // may a doctor protect the same player two nights running
    revealOnDeath: false, // show a dead player's role (off unless the mayor turns it on)
    secretVote: false,    // pass the device round to vote instead of a show of hands
    tally: false,         // show the villagers' suspicion tally each morning
    tie: 'none',          // 'none' = nobody eliminated, 'mayor' = mayor breaks the tie
    timer: 0,             // discussion timer in minutes, 0 = off
    showCounts: true,     // tell everyone how many of each role are in the game
    rank: true,           // every player ranks three names at night; a tied mafia ranking kills nobody
    hiddenEnd: true       // the game does not say when the last mafia is out; the town must work it out
  };

  /* A whole number from 0 to n-1, every value equally likely.
     Uses the device's cryptographic random source (the same one used for
     encryption keys), and throws away draws that would favour low numbers.
     Tests may pass their own rng (a function returning 0..1) to get repeatable results. */
  function randInt(n, rng) {
    if (rng) return Math.floor(rng() * n);
    var c = root.crypto || (typeof globalThis !== 'undefined' && globalThis.crypto);
    if (!c || !c.getRandomValues) return Math.floor(Math.random() * n);
    var limit = 4294967296 - (4294967296 % n);
    var buf = new Uint32Array(1);
    do { c.getRandomValues(buf); } while (buf[0] >= limit);
    return buf[0] % n;
  }

  function suggestCounts(n) {
    var mafia = n <= 6 ? 1 : n <= 10 ? 2 : n <= 14 ? 3 : 4;
    return { mafia: mafia, doctor: 1, detective: 1 };
  }

  function thirdCap(n) {
    return Math.floor(n / 3);
  }

  /* Returns a message if the counts cannot make a playable game, else null. */
  function validateCounts(n, c) {
    if (n < MIN_PLAYERS) return 'You need at least ' + MIN_PLAYERS + ' players.';
    if (n > MAX_PLAYERS) return 'The most players is ' + MAX_PLAYERS + '.';
    if (c.mafia < 1) return 'There must be at least 1 mafia.';
    if (c.doctor < 0 || c.detective < 0) return 'Counts cannot be negative.';
    if (c.mafia * 2 >= n) return 'Mafia must be fewer than half the players.';
    if (c.mafia + c.doctor + c.detective > n) return 'There are more roles than players.';
    return null;
  }

  /* Randomize: each count is capped at one third of the players (rounded down).
     At least 1 mafia; doctors and detectives may be 0. Re-rolls until playable. */
  function randomCounts(n, rng) {
    var cap = Math.max(1, thirdCap(n));
    for (;;) {
      var c = {
        mafia: 1 + randInt(cap, rng),
        doctor: randInt(cap + 1, rng),
        detective: randInt(cap + 1, rng)
      };
      if (!validateCounts(n, c)) return c;
    }
  }

  /* Fisher-Yates shuffle: every possible order is equally likely. */
  function shuffle(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = randInt(i + 1, rng);
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function newGame(opts, rng) {
    var names = opts.names;
    var counts = opts.counts;
    var err = validateCounts(names.length, counts);
    if (err) throw new Error(err);
    var deck = [];
    var i;
    for (i = 0; i < counts.mafia; i++) deck.push('mafia');
    for (i = 0; i < counts.doctor; i++) deck.push('doctor');
    for (i = 0; i < counts.detective; i++) deck.push('detective');
    while (deck.length < names.length) deck.push('villager');
    deck = shuffle(deck, rng);
    var settings = {};
    var k;
    for (k in DEFAULT_SETTINGS) settings[k] = DEFAULT_SETTINGS[k];
    for (k in (opts.settings || {})) settings[k] = opts.settings[k];
    return {
      mode: 'classic',
      players: names.map(function (name, idx) {
        return { id: idx, name: name, role: deck[idx], alive: true };
      }),
      mayorId: opts.mayorId || 0,
      counts: { mafia: counts.mafia, doctor: counts.doctor, detective: counts.detective },
      settings: settings,
      round: 1,
      night: { picks: {}, ranks: {}, order: [] },
      lastProtect: {},
      morning: null,
      winner: null
    };
  }

  function player(game, id) {
    return game.players[id];
  }

  /* Living players in seating order. */
  function turnOrder(game) {
    return game.players.filter(function (p) { return p.alive; })
      .map(function (p) { return p.id; });
  }

  /* Other players who share this player's role and are known to them.
     Mafia know the mafia; doctors know the doctors (they cannot protect each other). */
  function teammates(game, id) {
    var me = player(game, id);
    if (me.role !== 'mafia' && me.role !== 'doctor') return [];
    return game.players.filter(function (p) { return p.role === me.role && p.id !== id; })
      .map(function (p) { return p.id; });
  }

  /* Who this player may choose tonight. */
  function nightTargets(game, id) {
    var me = player(game, id);
    return game.players.filter(function (p) {
      if (!p.alive) return false;
      if (me.role === 'mafia') return p.role !== 'mafia';
      if (me.role === 'doctor') {
        if (p.role === 'doctor') return false; // covers self and other doctors
        if (!game.settings.repeatProtect && game.lastProtect[id] === p.id) return false;
        return true;
      }
      return p.id !== id;
    }).map(function (p) { return p.id; });
  }

  /* How many names this player must pick tonight. */
  function picksNeeded(game, id) {
    var n = nightTargets(game, id).length;
    return Math.min(game.settings.rank ? RANK_SIZE : 1, n);
  }

  /* This player's picks tonight, first choice first. */
  function rankOf(game, id) {
    var r = game.night.ranks && game.night.ranks[id];
    if (r) return r;
    return game.night.picks[id] === undefined ? [] : [game.night.picks[id]];
  }

  /* What the mafia members who played earlier tonight chose. */
  function mafiaPicksSoFar(game) {
    return game.night.order.filter(function (pid) {
      return player(game, pid).role === 'mafia';
    }).map(function (pid) {
      return { by: pid, target: game.night.picks[pid] };
    });
  }

  /* Records a night choice: one player id, or a list of ids in order of preference
     (first choice first). The first choice is the one a doctor protects and a
     detective investigates. Returns { isMafia } for a detective, else {}. */
  function submitNightPick(game, id, choice) {
    var me = player(game, id);
    if (!me.alive) throw new Error('Dead players do not act.');
    if (game.night.order.indexOf(id) !== -1) throw new Error('This player has already acted tonight.');
    var allowed = nightTargets(game, id);
    var list = (choice === null || choice === undefined) ? [] : [].concat(choice);
    if (list.length !== picksNeeded(game, id)) {
      throw new Error(list.length ? 'The wrong number of players was chosen.' : 'A choice is required.');
    }
    list.forEach(function (t, i) {
      if (allowed.indexOf(t) === -1) throw new Error('That player cannot be chosen.');
      if (list.indexOf(t) !== i) throw new Error('A player cannot be chosen twice.');
    });
    game.night.order.push(id);
    if (!list.length) return {};
    if (!game.night.ranks) game.night.ranks = {};
    game.night.picks[id] = list[0];
    game.night.ranks[id] = list;
    if (me.role === 'detective') return { isMafia: player(game, list[0]).role === 'mafia' };
    return {};
  }

  /* Points for a place in a ranking: 3 for first, 2 for second, 1 for third. */
  function rankPoints(place) {
    return RANK_SIZE - place;
  }

  /* The mafia's victim, or null if nobody is to die.
     Ranked picks: each member's rankings score 3, 2 and 1 points; the highest
     total is the victim, and a tie for the top kills nobody.
     Single picks: most votes wins; a tie goes to the pick of the mafia member
     who played last among the tied choices. */
  function mafiaTarget(game) {
    var picks = mafiaPicksSoFar(game);
    if (!picks.length) return null;
    var counts = {};
    var max = 0;
    if (game.settings.rank) {
      picks.forEach(function (p) {
        rankOf(game, p.by).forEach(function (t, place) {
          counts[t] = (counts[t] || 0) + rankPoints(place);
          if (counts[t] > max) max = counts[t];
        });
      });
      var top = Object.keys(counts).filter(function (k) { return counts[k] === max; });
      return top.length === 1 ? Number(top[0]) : null;
    }
    picks.forEach(function (p) {
      counts[p.target] = (counts[p.target] || 0) + 1;
      if (counts[p.target] > max) max = counts[p.target];
    });
    for (var i = picks.length - 1; i >= 0; i--) {
      if (counts[picks[i].target] === max) return picks[i].target;
    }
    return null;
  }

  function resolveNight(game) {
    var target = mafiaTarget(game);
    var protectedIds = {};
    var lastProtect = {};
    var suspicion = {};
    game.night.order.forEach(function (pid) {
      var pick = game.night.picks[pid];
      if (pick === undefined) return;
      var role = player(game, pid).role;
      if (role === 'doctor') { protectedIds[pick] = true; lastProtect[pid] = pick; }
      if (role === 'villager') {
        if (game.settings.rank) {
          rankOf(game, pid).forEach(function (t, place) {
            suspicion[t] = (suspicion[t] || 0) + rankPoints(place);
          });
        } else {
          suspicion[pick] = (suspicion[pick] || 0) + 1;
        }
      }
    });
    var killed = (target !== null && !protectedIds[target]) ? target : null;
    if (killed !== null) player(game, killed).alive = false;
    var tally = Object.keys(suspicion).map(function (k) {
      return { id: Number(k), votes: suspicion[k] };
    }).sort(function (a, b) { return b.votes - a.votes || a.id - b.id; });
    game.lastProtect = lastProtect;
    game.morning = { round: game.round, killed: killed, tally: tally };
    game.night = { picks: {}, ranks: {}, order: [] };
    game.winner = checkWin(game);
    return game.morning;
  }

  /* votes: { voterId: targetId or null }. Null is an abstention. */
  function tallyVotes(votes) {
    var counts = {};
    Object.keys(votes).forEach(function (v) {
      var t = votes[v];
      if (t === null || t === undefined) return;
      counts[t] = (counts[t] || 0) + 1;
    });
    var list = Object.keys(counts).map(function (k) {
      return { id: Number(k), votes: counts[k] };
    }).sort(function (a, b) { return b.votes - a.votes || a.id - b.id; });
    var max = list.length ? list[0].votes : 0;
    var top = list.filter(function (x) { return x.votes === max; })
      .map(function (x) { return x.id; });
    return { counts: list, max: max, top: top };
  }

  function livingMafia(game) {
    return game.players.filter(function (p) { return p.alive && p.role === 'mafia'; }).length;
  }

  /* Ends the day. eliminatedId may be null (nobody voted out).
     Hidden ending: once the mafia are all out the game carries on without saying so.
     The town then wins by letting a day pass with nobody voted out, and loses
     (winner 'nobody') by voting out one of its own. */
  function resolveDay(game, eliminatedId) {
    var out = eliminatedId !== null && eliminatedId !== undefined;
    var mafiaGone = livingMafia(game) === 0;
    if (out) {
      var p = player(game, eliminatedId);
      if (!p || !p.alive) throw new Error('That player cannot be eliminated.');
      p.alive = false;
    }
    game.round += 1;
    if (game.settings.hiddenEnd && mafiaGone) game.winner = out ? 'nobody' : 'town';
    else game.winner = checkWin(game);
    return game.winner;
  }

  function checkWin(game) {
    var mafia = 0, town = 0;
    game.players.forEach(function (p) {
      if (!p.alive) return;
      if (p.role === 'mafia') mafia++; else town++;
    });
    if (mafia === 0) return game.settings.hiddenEnd ? null : 'town';
    if (mafia >= town) return 'mafia';
    return null;
  }

  var api = {
    id: 'classic',
    title: 'Classic Mafia',
    summary: 'Mafia, doctors and detectives. The town votes by day; the mafia strikes by night.',
    ROLES: ROLES,
    MIN_PLAYERS: MIN_PLAYERS,
    MAX_PLAYERS: MAX_PLAYERS,
    RANK_SIZE: RANK_SIZE,
    picksNeeded: picksNeeded,
    rankOf: rankOf,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    suggestCounts: suggestCounts,
    thirdCap: thirdCap,
    validateCounts: validateCounts,
    randomCounts: randomCounts,
    randInt: randInt,
    shuffle: shuffle,
    newGame: newGame,
    turnOrder: turnOrder,
    teammates: teammates,
    nightTargets: nightTargets,
    mafiaPicksSoFar: mafiaPicksSoFar,
    submitNightPick: submitNightPick,
    mafiaTarget: mafiaTarget,
    resolveNight: resolveNight,
    tallyVotes: tallyVotes,
    resolveDay: resolveDay,
    checkWin: checkWin
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MafiaModes = root.MafiaModes || {};
  root.MafiaModes.classic = api;
})(typeof window !== 'undefined' ? window : globalThis);
