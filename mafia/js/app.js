/* Screens and flow. The game rules live in js/modes/*.js. */
(function () {
  'use strict';

  var Store = window.MafiaStore;
  var M = window.MafiaModes.classic;
  var N = window.MafiaNarratives;
  var app = document.getElementById('app');

  /* ---------- state ---------- */

  var prefs = loadPrefs();
  var G = null;                 // the game in progress
  var ui = { screen: /[?&]room=[A-Za-z]{4}(?:&|$)/.test(location.search) ? 'onStart' : 'home' };  // which screen, and what is selected on it
  var saved = Store.load('game');
  var timerHandle = null;
  var lastScreen = null;

  function loadPrefs() {
    var p = Store.load('prefs') || {};
    var settings = {};
    var k;
    for (k in M.DEFAULT_SETTINGS) settings[k] = M.DEFAULT_SETTINGS[k];
    for (k in (p.settings || {})) if (k in settings) settings[k] = p.settings[k];
    // Role reveal became opt-in: switch it off once for setups saved before that.
    if ((p.v || 1) < 2) settings.revealOnDeath = false;
    return {
      v: 2,
      names: Array.isArray(p.names) ? p.names : [],
      mayor: p.mayor || 0,
      countsMode: p.countsMode === 'random' ? 'random' : 'manual',
      counts: p.counts || null,
      countsFor: p.countsFor || 0,
      showRandom: p.showRandom !== false,
      randomMedium: p.randomMedium === true,
      skin: p.skin === 'file' ? 'file' : 'noir',
      settings: settings
    };
  }

  function savePrefs() { Store.save('prefs', prefs); }

  function persistGame() {
    if (G && !O.want) Store.save('game', { G: G, ui: ui.screen === 'confirm' ? ui.back : ui });
  }

  /* ---------- installing as an app ---------- */

  var installEvt = null; // the browser's own install prompt, when it offers one

  function isInstalled() {
    return navigator.standalone === true ||
      !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  }
  function canInstall() {
    return /^https?:$/.test(location.protocol) && !isInstalled();
  }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    installEvt = e;
  });
  window.addEventListener('appinstalled', function () {
    installEvt = null;
    if (ui.screen === 'home' || ui.screen === 'installHelp') go('home');
  });

  /* ---------- helpers ---------- */

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function P(id) { return G.players[id]; }
  function nm(id) { return esc(P(id).name); }
  function mayor() { return P(G.mayorId); }
  function role(id) { return M.ROLES[P(id).role]; }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }
  function article(roleName) { return roleName === 'Mafia' ? 'Mafia' : 'a ' + roleName; }

  function countsLine() {
    if (!G.settings.showCounts) return 'The number of mafia, doctors and detectives is hidden in this game.';
    var c = G.counts;
    var med = c.medium || 0;
    var v = G.players.length - c.mafia - c.doctor - c.detective - med;
    return 'In this game: ' + c.mafia + ' mafia, ' + plural(c.doctor, 'doctor') + ', ' +
      plural(c.detective, 'detective') + ', ' + (med ? plural(med, 'medium') + ', ' : '') + plural(v, 'villager') + '.';
  }

  function bar(label) {
    return '<div class="bar"><span class="phase">' + esc(label) + '</span>' +
      '<button class="link" data-act="quit">Quit game</button></div>';
  }

  function btn(label, act, cls, attrs) {
    return '<button class="btn ' + (cls || '') + '" data-act="' + act + '" ' + (attrs || '') + '>' + label + '</button>';
  }

  function passScreen(label, glyph, to, name, note, act, extra) {
    return bar(label) +
      '<div class="pass">' +
        '<div class="glyph" aria-hidden="true">' + glyph + '</div>' +
        '<div class="to">' + esc(to) + '</div>' +
        '<div class="who">' + esc(name) + '</div>' +
        (note ? '<p class="muted">' + note + '</p>' : '') +
      '</div>' + (extra || '') +
      btn('I am ' + esc(name), act, 'primary');
  }

  function choiceList(ids, sel, extra) {
    var html = '<div class="choices">';
    ids.forEach(function (id) {
      html += '<button class="choice' + (sel === id ? ' on' : '') + '" data-act="select" data-id="' + id + '" aria-pressed="' + (sel === id) + '">' +
        '<span>' + nm(id) + '</span><span class="mark" aria-hidden="true">●</span></button>';
    });
    if (extra) {
      html += '<button class="choice' + (sel === 'none' ? ' on' : '') + '" data-act="select" data-id="none" aria-pressed="' + (sel === 'none') + '">' +
        '<span>' + esc(extra) + '</span><span class="mark" aria-hidden="true">●</span></button>';
    }
    return html + '</div>';
  }

  function tallyBars(list) {
    var max = list.length ? list[0].votes : 1;
    return '<div class="tally">' + list.map(function (x) {
      return '<div class="line"><span>' + nm(x.id) + '</span>' +
        '<div class="track"><div class="fill" style="width:' + Math.round(100 * x.votes / max) + '%"></div></div>' +
        '<span class="n">' + x.votes + '</span></div>';
    }).join('') + '</div>';
  }

  /* A line of narration for the mayor to read aloud. Each moment (slot) keeps the
     line it was given, and a line is not used again in the same game until every
     other line of its kind has been used. */
  function story(kind, slot, id) {
    var st = G.story || (G.story = { used: {}, at: {} });
    var key = kind + ':' + slot;
    if (st.at[key] === undefined) {
      var used = st.used[kind] || (st.used[kind] = []);
      if (used.length >= N[kind].length) used.length = 0;
      var free = [];
      for (var i = 0; i < N[kind].length; i++) if (used.indexOf(i) === -1) free.push(i);
      var pick = free[M.randInt(free.length)];
      used.push(pick);
      st.at[key] = pick;
    }
    var text = esc(N[kind][st.at[key]]);
    if (id !== undefined && id !== null) text = text.split('{name}').join(nm(id));
    return '<p class="story">' + text + '</p>';
  }

  function ensureCounts() {
    var n = prefs.names.length;
    if (!prefs.counts || prefs.countsFor !== n || M.validateCounts(n, prefs.counts)) {
      prefs.counts = M.suggestCounts(n);
      prefs.countsFor = n;
    }
    if (prefs.counts.medium === undefined) prefs.counts.medium = 0;
  }

  /* ---------- screens ---------- */

  var THEME = {
    nightPass: 'night', nightPick: 'night', nightAck: 'night',
    ghostPass: 'night', ghostWrite: 'night', spirits: 'night',
    mayorPass: 'day', morning: 'day', day: 'day', voteOpen: 'day', votePass: 'day',
    votePick: 'day', voteTotals: 'day', dayResult: 'day'
  };

  var ONLINE_THEME = { ghosts: 'night', night: 'night', morning: 'day', day: 'day', vote: 'day', tiebreak: 'day', voteResult: 'day' };

  var screens = {};

  screens.home = function () {
    var html = '<div class="hero"><h1>Mafia</h1><div class="tag">Pass and play</div></div>' +
      '<p class="center muted">One device, passed around the table. Nobody closes their eyes.</p>';
    if (saved && saved.G && !saved.G.winner) {
      html += btn('Resume the game in progress', 'resume', 'primary');
    }
    html += '<div><h3>Game modes</h3><div class="stack">' +
      '<button class="btn mode' + (saved && saved.G && !saved.G.winner ? '' : ' primary') + '" data-act="newGame">' +
        '<strong>' + esc(M.title) + '</strong><span>' + esc(M.summary) + '</span></button>' +
      '<button class="btn mode" data-act="onStartScreen"><strong>Own phones</strong><span>' +
        (onSaved ? 'You were in room ' + esc(onSaved.code) + '. Tap to rejoin or start another.' : 'Classic Mafia with every player on their own device, all acting at once. Needs a connection.') + '</span></button>' +
      '<button class="btn mode" disabled><strong>More modes</strong><span>Coming later.</span></button>' +
      '</div></div>' +
      '<div class="grow"></div>';
    if (canInstall()) {
      html += '<p class="center small muted">Play here in your browser, or install the app on this device to play offline.</p>' +
        btn('Install the web app', 'install');
    }
    return html + btn('How to play', 'howto');
  };

  screens.installHelp = function () {
    return '<h1>Install the web app</h1><div class="howto stack">' +
      '<p>Installing puts Mafia on your home screen. It opens full screen and works without the internet.</p>' +
      '<h2>iPhone or iPad</h2><ul><li>Open this page in Safari.</li><li>Tap the Share button, then <strong>Add to Home Screen</strong>.</li></ul>' +
      '<h2>Android</h2><ul><li>Open the browser menu (⋮).</li><li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li></ul>' +
      '<h2>Computer</h2><ul><li>In Chrome or Edge, click the install icon at the right of the address bar, or open the menu and choose <strong>Install</strong>.</li></ul>' +
      '</div><div class="grow"></div>' + btn('Back', 'home', 'primary');
  };

  /* Asked in the page itself, because some browsers and installed apps block pop-up dialogs. */
  screens.confirm = function () {
    return '<div class="pass"><h1>' + esc(ui.msg) + '</h1></div>' +
      btn(esc(ui.yesLabel), ui.yes, 'danger') + btn('Cancel', 'confirmNo', 'primary');
  };

  screens.howto = function () {
    return '<h1>How to play</h1><div class="howto stack">' +
      '<p>The <strong>mafia</strong> are a hidden few who know each other. Everyone else is the <strong>town</strong>.</p>' +
      '<h2>Using this app</h2><ul>' +
      '<li>One player is the <strong>mayor</strong>. The mayor reads the app aloud, runs the discussion and counts the votes. The mayor is dealt a role like everyone else.</li>' +
      '<li>When the screen says to pass the device, hand it over without looking.</li>' +
      '<li>At night every living player takes a turn and picks names in the same way, so nobody can tell who has a special role.</li></ul>' +
      '<h2>Roles</h2><ul>' +
      '<li><strong>Mafia</strong> each rank three townspeople to kill: 3 points for a first choice, 2 for a second, 1 for a third. The highest total dies. If the top is tied, nobody dies.</li>' +
      '<li><strong>Doctors</strong> each protect one player per night: their first pick. A doctor cannot protect themselves or another doctor.</li>' +
      '<li><strong>Detectives</strong> each investigate one player per night, their first pick, and learn whether that player is mafia.</li>' +
      '<li><strong>Mediums</strong> are optional. In a game with a medium, dead players become ghosts: at the start of each night each ghost may type or draw one message. A living medium sees the messages, garbled and unsigned: every typed letter arrives, but scattered, turned, drifting and mixed with false ones. The dead may lie. Every other living player sees the same messages drowned in noise, for the same length of time, so nobody can tell who the medium is.</li>' +
      '<li><strong>Villagers</strong> pick who they suspect. It does not change the game, but it keeps every turn looking the same.</li>' +
      '<li>The night is not silent. Unless the mayor switches it off, the living keep debating while the device goes round, and each player is asked a question to answer aloud before taking their turn. Nobody may say what they did or saw on the device.</li>' +
      '<li>The mayor can switch to one pick each instead of three. Then the most-picked name among the mafia dies, and a tie goes to the mafia member who played last.</li></ul>' +
      '<h2>Day</h2><ul>' +
      '<li>The mayor announces who died in the night. The app gives the mayor a short piece of story to read aloud at each step.</li>' +
      '<li>Everyone still alive discusses, then votes to eliminate one player.</li>' +
      '<li>Dead players stay silent and do not vote. A dead mayor keeps running the game.</li></ul>' +
      '<h2>Winning</h2><ul>' +
      '<li>The <strong>mafia</strong> win when they equal or outnumber the town.</li>' +
      '<li>The app does not say when the last mafia member is out. The game carries on, and nobody dies at night.</li>' +
      '<li>After any night with no death, the town must decide: were the mafia stopped, or are they all gone? The town may vote someone out as usual, or end the day without a vote.</li>' +
      '<li>The <strong>town</strong> wins by ending a day without voting anyone out once the mafia are all gone.</li>' +
      '<li>If the town votes someone out when no mafia are left, the <strong>town loses</strong>.</li>' +
      '<li>The mayor can turn this off. Then the town wins as soon as every mafia member is out.</li></ul>' +
      '</div><div class="grow"></div>' + btn('Back', 'home', 'primary');
  };

  screens.players = function () {
    var n = prefs.names.length;
    var html = '<div class="bar"><span class="phase">' + esc(M.title) + '</span><button class="link" data-act="home">Back</button></div>' +
      '<h1>Who is playing?</h1>' +
      '<p class="muted">Add everyone in seating order, then choose the mayor. ' + M.MIN_PLAYERS + ' to ' + M.MAX_PLAYERS + ' players.</p>' +
      '<form class="add" id="addForm" autocomplete="off">' +
        '<input type="text" id="addName" maxlength="16" placeholder="Name" aria-label="Player name" enterkeyhint="done"' + (n >= M.MAX_PLAYERS ? ' disabled' : '') + '>' +
        '<button class="btn primary" type="submit"' + (n >= M.MAX_PLAYERS ? ' disabled' : '') + '>Add</button>' +
      '</form>';
    if (ui.error) html += '<p class="warn" role="alert">' + esc(ui.error) + '</p>';
    html += '<ol class="people">';
    prefs.names.forEach(function (name, i) {
      var isMayor = i === prefs.mayor;
      html += '<li><span class="num">' + (i + 1) + '</span><span class="name">' + esc(name) + '</span>' +
        '<button class="icon mayor' + (isMayor ? ' on' : '') + '" data-act="setMayor" data-i="' + i + '" aria-pressed="' + isMayor + '">' + (isMayor ? '★ Mayor' : 'Mayor') + '</button>' +
        '<button class="icon" data-act="moveUp" data-i="' + i + '" aria-label="Move ' + esc(name) + ' up"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
        '<button class="icon" data-act="moveDown" data-i="' + i + '" aria-label="Move ' + esc(name) + ' down"' + (i === n - 1 ? ' disabled' : '') + '>↓</button>' +
        '<button class="icon" data-act="removeName" data-i="' + i + '" aria-label="Remove ' + esc(name) + '">✕</button></li>';
    });
    html += '</ol><div class="grow"></div><div class="sticky">' +
      btn(n < M.MIN_PLAYERS ? 'Add ' + (M.MIN_PLAYERS - n) + ' more to continue' : 'Next: set up the game (' + n + ' players)',
        'toSetup', 'primary', n < M.MIN_PLAYERS ? 'disabled' : '') + '</div>';
    return html;
  };

  screens.setup = function () {
    ensureCounts();
    var n = prefs.names.length;
    var s = prefs.settings;
    var manual = prefs.countsMode === 'manual';
    var html = '<div class="bar"><span class="phase">' + n + ' players · Mayor: ' + esc(prefs.names[prefs.mayor]) + '</span>' +
      '<button class="link" data-act="toPlayers">Back</button></div>' +
      '<h1>Set up the game</h1>' +
      '<div><h3>Look</h3><div class="seg" role="group" aria-label="Look of the app">' +
        '<button class="' + (prefs.skin === 'noir' ? 'on' : '') + '" data-act="skin" data-v="noir" aria-pressed="' + (prefs.skin === 'noir') + '">Film noir</button>' +
        '<button class="' + (prefs.skin === 'file' ? 'on' : '') + '" data-act="skin" data-v="file" aria-pressed="' + (prefs.skin === 'file') + '">Case file</button>' +
      '</div></div>' +
      '<div><h3>Roles</h3><div class="seg" role="group" aria-label="How to choose role counts">' +
        '<button class="' + (manual ? 'on' : '') + '" data-act="countsMode" data-v="manual" aria-pressed="' + manual + '">Mayor chooses</button>' +
        '<button class="' + (manual ? '' : 'on') + '" data-act="countsMode" data-v="random" aria-pressed="' + !manual + '">Randomize</button>' +
      '</div></div>';

    if (manual) {
      var c = prefs.counts;
      var err = M.validateCounts(n, c);
      var villagers = n - c.mafia - c.doctor - c.detective - c.medium;
      html += '<div class="panel">';
      [['mafia', 'Mafia'], ['doctor', 'Doctors'], ['detective', 'Detectives'], ['medium', 'Mediums']].forEach(function (r) {
        html += '<div class="stepper"><span class="role-' + r[0] + '"><strong>' + r[1] + '</strong></span><span class="ctl">' +
          '<button class="icon" data-act="step" data-role="' + r[0] + '" data-d="-1" aria-label="Fewer ' + r[1] + '">−</button>' +
          '<span class="val">' + c[r[0]] + '</span>' +
          '<button class="icon" data-act="step" data-role="' + r[0] + '" data-d="1" aria-label="More ' + r[1] + '">+</button></span></div>';
      });
      html += '<p class="small muted">' + (err ? '' : 'The other ' + plural(villagers, 'player') + ' will be ' + (villagers === 1 ? 'a villager' : 'villagers') + '.') + '</p>' +
        (err ? '<p class="warn" role="alert">' + esc(err) + '</p>' : '') + '</div>';
    } else {
      var cap = M.thirdCap(n);
      html += '<div class="panel stack"><p>The app picks the counts when the game starts. With ' + n + ' players: 1 to ' + cap +
        ' mafia, 0 to ' + cap + ' doctors and 0 to ' + cap + ' detectives.</p>' +
        '<label class="opt"><span class="lbl">Tell everyone the counts<small>Off keeps them hidden until the game ends.</small></span>' +
        '<input type="checkbox" data-pref="showRandom"' + (prefs.showRandom ? ' checked' : '') + '></label>' +
        '<label class="opt"><span class="lbl">Include a medium<small>One player who receives garbled messages from the dead.</small></span>' +
        '<input type="checkbox" data-pref="randomMedium"' + (prefs.randomMedium ? ' checked' : '') + '></label></div>';
    }

    function check(key, label, hint) {
      return '<label class="opt"><span class="lbl">' + label + '<small>' + hint + '</small></span>' +
        '<input type="checkbox" data-set="' + key + '"' + (s[key] ? ' checked' : '') + '></label>';
    }
    function select(key, label, hint, options) {
      return '<label class="opt"><span class="lbl">' + label + '<small>' + hint + '</small></span><select data-set="' + key + '">' +
        options.map(function (o) {
          return '<option value="' + o[0] + '"' + (String(s[key]) === String(o[0]) ? ' selected' : '') + '>' + o[1] + '</option>';
        }).join('') + '</select></label>';
    }
    html += '<div><h3>Rules</h3><div class="panel">' +
      check('rank', 'Three ranked picks', 'At night everyone ranks three names. The mafia\'s rankings are added up, and a tie kills nobody. Off: one pick each.') +
      check('hiddenEnd', 'Hidden ending', 'The game does not say when the mafia are gone. Voting out a townsperson after that loses the game.') +
      check('nightTalk', 'Talk through the night', 'The debate carries on while the device goes round at night, and the day is kept short.') +
      check('questions', 'Table questions', 'Each night pass asks that player a question to answer aloud before their turn.') +
      check('secretVote', 'Secret voting', 'Pass the device to vote instead of a show of hands.') +
      check('tally', 'Town suspicion tally', 'Each morning, show who the villagers suspected.') +
      check('repeatProtect', 'Doctor may repeat', 'Allow protecting the same player two nights running.') +
      select('tie', 'Tied vote', 'What happens when the vote is tied.', [['none', 'Nobody is out'], ['mayor', 'Mayor decides']]) +
      select('timer', 'Discussion timer', 'Counts down during the day.', [[0, 'Off'], [2, '2 minutes'], [3, '3 minutes'], [5, '5 minutes']]) +
      ((manual ? prefs.counts.medium > 0 : prefs.randomMedium)
        ? select('ghostMode', 'Messages from the dead', 'How dead players write to the medium.', [['type', 'Typed'], ['draw', 'Drawn']]) +
          select('ghostClarity', 'How garbled', 'How much of each message is spoiled on the way.', [[1, 'Murky'], [2, 'Faint'], [3, 'Barely there']])
        : '') +
      check('revealOnDeath', 'Special: reveal role on death', 'Show what a dead player was. This can give away when the mafia are gone.') +
      '</div></div>' +
      '<div class="sticky">' + btn('Deal the roles', 'start', 'primary', manual && M.validateCounts(n, prefs.counts) ? 'disabled' : '') + '</div>';
    return html;
  };

  screens.revealPass = function () {
    var p = G.players[ui.turn];
    var note = ui.turn === 0 ? 'Roles have been dealt. ' + esc(countsLine()) + ' Each player looks at their role in private.' : 'Look at your role in private.';
    return passScreen('Roles · ' + (ui.turn + 1) + ' of ' + G.players.length, '🎴', 'Pass the device to', p.name, note, 'showReveal');
  };

  screens.reveal = function () {
    var p = G.players[ui.turn];
    var r = M.ROLES[p.role];
    var mates = M.teammates(G, p.id);
    var extra = '';
    if (p.role === 'mafia') {
      extra = mates.length ? 'Your fellow mafia: <strong>' + mates.map(nm).join(', ') + '</strong>' : 'You are the only mafia.';
    } else if (p.role === 'doctor' && mates.length) {
      extra = 'Other doctors: <strong>' + mates.map(nm).join(', ') + '</strong>';
    }
    var isMayor = p.id === G.mayorId;
    return bar('Roles · ' + (ui.turn + 1) + ' of ' + G.players.length) +
      '<h2>' + esc(p.name) + ', this is for your eyes only</h2>' +
      '<button class="hold" id="hold" aria-label="Press and hold to see your role">' +
        '<span class="front"><span class="big">Press and hold</span><br><span class="muted">Your role shows while you hold. Let go to hide it.</span></span>' +
        '<span class="secret"><span class="muted">You are</span>' +
          '<span class="role-name role-' + p.role + '">' + esc(r.name) + '</span>' +
          '<span>' + esc(r.blurb) + '</span>' +
          (extra ? '<span>' + extra + '</span>' : '') +
          (isMayor ? '<span class="muted">You are also the mayor.</span>' : '') +
        '</span>' +
      '</button>' +
      btn('Press this button once you know your role', 'revealDone', 'primary', 'id="revealDone" disabled') +
      '<p class="center muted">Then pass the device to <strong>' +
        esc(ui.turn + 1 < G.players.length ? G.players[ui.turn + 1].name : mayor().name + ', the mayor') + '</strong>.</p>';
  };

  screens.nightPass = function () {
    var order = M.nightOrder(G);
    var p = P(order[ui.turn]);
    var talk = G.settings.nightTalk;
    var note = ui.turn === 0
      ? 'Night ' + G.round + ' falls. Every living player takes a turn and picks ' + (G.settings.rank ? 'three names' : 'one name') + '.' +
        (talk ? ' The town does not sleep: keep talking while the device goes round.' : '')
      : 'Take your night turn in private.' + (talk ? ' Everyone else, keep talking.' : '');
    // A question for this player to answer aloud, so the table has something to react to on every pass.
    var ask = G.settings.questions
      ? '<div class="panel stack ask"><h3>' + esc(p.name) + ', answer aloud before your turn</h3>' +
        story(G.round === 1 ? 'questionFirst' : 'question', G.round + '.' + ui.turn) + '</div>'
      : '';
    return passScreen('Night ' + G.round + ' · ' + (ui.turn + 1) + ' of ' + order.length, '🌙', 'Pass the device to', p.name, note, 'showNight', ask);
  };

  /* ----- the dead write to the medium ----- */

  screens.ghostPass = function () {
    var dead = M.ghostOrder(G);
    var p = P(dead[ui.turn]);
    var note = (ui.turn === 0 ? 'Before the living take their turns, the dead may speak. ' : '') + 'Write your message in private.';
    return passScreen('Night ' + G.round + ' · The dead · ' + (ui.turn + 1) + ' of ' + dead.length, '', 'Pass the device to the ghost of', p.name, note, 'showGhost');
  };

  screens.ghostWrite = function () {
    var dead = M.ghostOrder(G);
    var p = P(dead[ui.turn]);
    var draw = G.settings.ghostMode === 'draw';
    var html = bar('Night ' + G.round + ' · The dead · ' + (ui.turn + 1) + ' of ' + dead.length) +
      '<h2>' + esc(p.name) + ', you are dead, but not silent</h2>' +
      '<p>' + (draw ? 'Draw a message for the medium.' : 'Write a message for the medium.') +
      ' It will arrive garbled, and nobody will know who sent it. You may say anything, true or false.</p>';
    if (draw) {
      html += '<canvas class="pad" id="pad" aria-label="Drawing area"></canvas>' +
        '<p class="small muted">Draw big. Only a rough, blocky copy gets through.</p>' +
        '<div class="grow"></div><div class="row">' + btn('Clear', 'ghostClear') + btn('Send', 'ghostSend', 'primary') + '</div>';
    } else {
      html += '<input class="ghost-input" type="text" id="ghostText" maxlength="' + M.MAX_MESSAGE + '" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Your message" placeholder="Up to ' + M.MAX_MESSAGE + ' letters">' +
        '<p class="small muted">Letters, numbers and spaces only. Every letter will arrive, but scattered across the page, turned about and mixed with false ones.</p>' +
        '<div class="grow"></div>' + btn('Send', 'ghostSend', 'primary');
    }
    return html + btn('Send nothing', 'ghostSkip');
  };

  /* Letters thrown across a box. Each glyph is [letter, x, y, turn, size].
     bindFields then sets them moving and lets players drag and throw them. */
  function glyphField(glyphs, cls) {
    return '<div class="spirit-field ' + (cls || '') + '">' + glyphs.map(function (g) {
      return '<span class="g" data-x="' + g[1] / 1000 + '" data-y="' + g[2] / 1000 + '" data-rot="' + g[3] + '" style="font-size:' + g[4] + '%">' +
        '<i style="transform:rotate(' + g[3] + 'deg)">' + esc(g[0]) + '</i></span>';
    }).join('') + '</div>';
  }

  function gridSvg(n, isOn) {
    var rects = '';
    for (var i = 0; i < n * n; i++) {
      if (isOn(i)) rects += '<rect x="' + (i % n) + '" y="' + Math.floor(i / n) + '" width="1.03" height="1.03"/>';
    }
    return '<svg class="spirit-draw" viewBox="0 0 ' + n + ' ' + n + '" role="img" aria-label="A garbled drawing">' + rects + '</svg>';
  }

  /* One message as the medium sees it. */
  function spiritHtml(m) {
    if (m.kind === 'draw') return '<div class="panel">' + gridSvg(m.n, function (i) { return m.cells.charAt(i) === '1'; }) + '</div>';
    if (m.glyphs) return '<div class="panel">' + glyphField(m.glyphs) + '</div>';
    return '<div class="panel"><div class="spirit-text">' + esc(m.text) + '</div></div>';
  }

  var SEA = 150; // false letters shown to a player who is not the medium

  /* What everyone else sees: tonight's messages are in there, but drowned.
     Typed letters are re-thrown at random among many false ones. Drawn blocks
     are only a little more likely to show than the false blocks around them. */
  function noiseHtml() {
    var all = G.night.spirits || [];
    function unit(n) { return M.randInt(n); }
    if (G.settings.ghostMode === 'draw') {
      var n = all.length && all[0].n ? all[0].n : 10;
      return '<div class="panel">' + gridSvg(n, function (i) {
        var real = all.some(function (m) { return m.cells && m.cells.charAt(i) === '1'; });
        return unit(100) < (real ? 60 : 45);
      }) + '</div>';
    }
    var glyphs = [];
    function toss(ch) { glyphs.push([ch, 30 + unit(941), 30 + unit(941), unit(361) - 180, 70 + unit(101)]); }
    all.forEach(function (m) { (m.glyphs || []).forEach(function (g) { toss(g[0]); }); });
    for (var i = 0; i < SEA; i++) toss(M.noiseLetter());
    return glyphField(M.shuffle(glyphs), 'sea');
  }

  /* Every living player sees a screen like this for the same length of time, so
     that a medium reading messages cannot be told apart from anyone else. */
  screens.spirits = function () {
    var order = M.nightOrder(G);
    var id = order[ui.turn];
    var heard = M.spiritsFor(G, id);
    var draw = G.settings.ghostMode === 'draw';
    var html = bar('Night ' + G.round + ' · ' + (ui.turn + 1) + ' of ' + order.length) +
      '<h2>' + nm(id) + ', the dead are trying to speak</h2>';
    if (heard === null) {
      html += '<p>You are not a medium. To you it is only noise.</p>' + noiseHtml();
    } else if (!heard.length) {
      html += '<div class="panel result"><div class="big">Silence</div><p class="muted">You are the medium, but the dead sent nothing tonight.</p></div>';
    } else {
      html += '<p>You are the medium. ' + (heard.length === 1 ? 'One message has' : heard.length + ' messages have') + ' come through. ' +
        (draw ? 'Parts are missing and some marks are false.'
          : 'Every letter of it is here, but so are letters that were never sent. It began at the top left, and the letters have drifted and turned.') +
        ' The dead may lie.</p>' + heard.map(spiritHtml).join('');
    }
    return html + '<div class="grow"></div><div class="sticky">' + '<div class="countdown" id="spiritGo" aria-live="off"></div><p class="muted center">The messages fade when this reaches zero.</p></div>';
  };

  screens.nightPick = function () {
    var order = M.nightOrder(G);
    var id = order[ui.turn];
    var p = P(id);
    var r = M.ROLES[p.role];
    var targets = M.nightTargets(G, id);
    var html = bar('Night ' + G.round + ' · ' + (ui.turn + 1) + ' of ' + order.length) +
      '<h2>' + esc(p.name) + ', you are <span class="role-' + p.role + '">' + esc(article(r.name)) + '</span></h2>' +
      '<p>' + esc(G.settings.rank ? r.rankPrompt : r.prompt) + '</p>';
    if (G.settings.rank) {
      var need = M.picksNeeded(G, id);
      var picked = ui.rank || [];
      if (!need) {
        return html + '<div class="panel">There is nobody you can choose tonight.</div><div class="grow"></div>' +
          btn('Confirm', 'nightConfirm', 'primary');
      }
      html += '<p class="small muted">Tap ' + plural(need, 'name') + ' in order. Tap a name again to take it off.</p><div class="choices">';
      targets.forEach(function (t) {
        var place = picked.indexOf(t);
        html += '<button class="choice' + (place !== -1 ? ' on' : '') + '" data-act="rankTap" data-id="' + t + '" aria-pressed="' + (place !== -1) + '">' +
          '<span>' + nm(t) + '</span><span class="mark">' + (place !== -1 ? place + 1 : '') + '</span></button>';
      });
      return html + '</div><div class="grow"></div><div class="sticky">' +
        btn(picked.length < need ? 'Pick ' + (need - picked.length) + ' more' : 'Confirm', 'nightConfirm', 'primary', picked.length === need ? '' : 'disabled') + '</div>';
    }
    if (p.role === 'mafia') {
      var earlier = M.mafiaPicksSoFar(G);
      if (earlier.length) {
        html += '<div class="panel small">Tonight so far: ' + earlier.map(function (e) {
          return '<strong>' + nm(e.by) + '</strong> chose <strong>' + nm(e.target) + '</strong>';
        }).join('; ') + '.</div>';
      }
    }
    if (!targets.length) {
      html += '<div class="panel">There is nobody you can choose tonight.</div><div class="grow"></div>' +
        btn('Confirm', 'nightConfirm', 'primary');
    } else {
      html += choiceList(targets, ui.sel) + '<div class="grow"></div><div class="sticky">' +
        btn('Confirm', 'nightConfirm', 'primary', ui.sel === undefined ? 'disabled' : '') + '</div>';
    }
    return html;
  };

  screens.nightAck = function () {
    var order = M.nightOrder(G);
    var p = P(order[ui.turn]);
    var a = ui.ack;
    var first = a.picks.length ? a.picks[0] : null;
    var rest = a.picks.slice(1);
    var list = a.picks.map(function (t, i) { return (a.picks.length > 1 ? (i + 1) + '. ' : '') + nm(t); }).join('<br>');
    var body;
    if (first === null) {
      body = '<div class="big">Nothing to do</div>';
    } else if (p.role === 'detective') {
      body = '<div class="big">' + nm(first) + ' is ' + (a.isMafia ? '<span class="role-mafia">Mafia</span>' : '<span class="role-doctor">not Mafia</span>') + '</div>';
    } else if (p.role === 'mafia') {
      body = '<div class="big">' + (rest.length ? 'Your ranking' : 'Your pick') + '<br>' + list + '</div><p class="muted">' +
        (G.settings.rank ? 'The mafia\'s rankings are added up. The highest total dies; a tie kills nobody.' : 'The most-picked name among the mafia is the victim.') + '</p>';
    } else if (p.role === 'doctor') {
      body = '<div class="big">You are protecting ' + nm(first) + '</div>';
    } else {
      body = '<div class="big">You suspect<br>' + list + '</div>';
    }
    if (rest.length && (p.role === 'detective' || p.role === 'doctor')) {
      body += '<p class="muted">Your other picks do nothing.</p>';
    }
    return bar('Night ' + G.round + ' · ' + (ui.turn + 1) + ' of ' + order.length) +
      '<div class="pass"><div class="panel result">' + body + '</div></div>' +
      btn('Done. Hide and pass on', 'nightNext', 'primary');
  };

  screens.mayorPass = function () {
    var label = ui.next === 'opening' ? 'Everyone knows their role' : ui.next === 'morning' ? 'Night ' + G.morning.round + ' is over' : 'Voting is over';
    var note = ui.next === 'opening' ? 'The mayor sets the scene before the first night.' : ui.next === 'morning' ? 'The mayor reads out what happened in the night.' : 'The mayor reads out the result of the vote.';
    return passScreen(label, '★', 'Hand the device to the mayor', mayor().name, note, 'mayorReady');
  };

  screens.opening = function () {
    return bar('Before night 1') + '<h3>Mayor, read this aloud</h3>' +
      story('opening', 0) + story('nightfall', 1) +
      '<div class="grow"></div>' + btn('Begin night 1', 'beginNight', 'primary');
  };

  screens.morning = function () {
    var m = G.morning;
    var html = bar('Morning ' + m.round) + '<h3>Mayor, read this aloud</h3>' +
      story(m.killed === null ? 'quiet' : 'death', m.round, m.killed);
    if (m.killed === null) {
      html += '<div class="panel result"><div class="glyph" aria-hidden="true">☀️</div><div class="big">Nobody died last night</div>' +
        (G.settings.hiddenEnd ? '<p>Either the mafia were stopped, or there are no mafia left.</p>' : '') + '</div>';
    } else {
      html += '<div class="panel result"><div class="glyph" aria-hidden="true">🕯️</div><div class="big">' + nm(m.killed) + ' was killed in the night</div><div class="stamp">Deceased</div>' +
        (G.settings.revealOnDeath ? '<p>' + nm(m.killed) + ' was <strong class="role-' + P(m.killed).role + '">' + esc(article(role(m.killed).name)) + '</strong>.</p>' : '') + '</div>';
    }
    if (G.settings.tally) {
      html += '<div class="panel"><h3>Town suspicion' + (G.settings.rank ? ' (points)' : '') + '</h3>' +
        (m.tally.length ? tallyBars(m.tally) : '<p class="muted">No villager picks last night.</p>') + '</div>';
    }
    html += '<div class="grow"></div>' + btn(G.winner ? 'See how the game ended' : 'Start day ' + m.round, 'afterMorning', 'primary');
    return html;
  };

  function rosterChips() {
    return '<div class="chips">' + G.players.map(function (p) {
      return '<span class="chip' + (p.alive ? '' : ' dead') + (p.id === G.mayorId ? ' star' : '') + '">' + esc(p.name) + '</span>';
    }).join('') + '</div>';
  }

  screens.day = function () {
    var dayNo = G.morning ? G.morning.round : G.round;
    var alive = M.turnOrder(G).length;
    var quiet = G.settings.hiddenEnd && G.morning && G.morning.killed === null;
    var html = bar('Day ' + dayNo) + '<h3>Mayor, read this aloud</h3>' + story('discuss', dayNo) + '<h1>' + (G.settings.nightTalk ? 'Last words' : 'Discuss') + '</h1>' +
      '<p>' + alive + ' players are alive. ' + (G.settings.nightTalk
        ? 'The town talked through the night, so keep the day short: react to the news, give last words, then vote.'
        : 'Talk it over, then vote to eliminate one player.') + '</p>' +
      (quiet ? '<div class="panel stack"><p><strong>Nobody died last night.</strong> Are the mafia all gone?</p>' +
        '<p class="small">If they are, ending the day without a vote wins the game for the town, and voting anyone out loses it. ' +
        'If they are not, ending the day without a vote gives the mafia another night.</p></div>' : '') +
      '<div class="panel stack">' + rosterChips() + '<p class="small muted">' + esc(countsLine()) + '</p></div>';
    if (G.settings.timer > 0) {
      html += '<div class="panel stack"><div class="timer" id="timer">' + fmt(G.settings.timer * 60) + '</div>' +
        btn(ui.timerEnd ? 'Restart timer' : 'Start timer', 'timerStart') + '</div>';
    }
    html += '<p class="small muted">' + (G.settings.secretVote
      ? 'Voting is secret: the device goes round and each living player picks a name.'
      : 'Voting is a show of hands. The mayor counts and enters the result.') +
      ' On a tie, ' + (G.settings.tie === 'mayor' ? 'the mayor decides.' : 'nobody is eliminated.') + '</p>' +
      '<div class="grow"></div><h3>When the talk is done, read this aloud</h3>' + story('vote', dayNo) +
      btn('Call the vote', 'callVote', 'primary') +
      (quiet ? btn('End the day without a vote', 'restDay') : '');
    return html;
  };

  screens.voteOpen = function () {
    var dayNo = G.morning ? G.morning.round : G.round;
    return bar('Day ' + dayNo + ' · Vote') + '<h1>Who is voted out?</h1>' +
      '<p class="muted">Mayor: count the hands, then choose the player with the most votes. On a tie, ' +
      (G.settings.tie === 'mayor' ? 'you decide.' : 'nobody is eliminated.') + '</p>' +
      choiceList(M.turnOrder(G), ui.sel, 'Nobody is eliminated') +
      '<div class="grow"></div><div class="sticky">' +
      btn('Confirm', 'voteOpenConfirm', 'primary', ui.sel === undefined ? 'disabled' : '') + '</div>' +
      '<button class="link" data-act="backToDay">Back to discussion</button>';
  };

  screens.votePass = function () {
    var p = P(ui.voters[ui.turn]);
    return passScreen('Vote · ' + (ui.turn + 1) + ' of ' + ui.voters.length, '🗳️', 'Pass the device to', p.name, 'Vote in private.', 'showVote');
  };

  screens.votePick = function () {
    var id = ui.voters[ui.turn];
    var others = M.turnOrder(G).filter(function (x) { return x !== id; });
    return bar('Vote · ' + (ui.turn + 1) + ' of ' + ui.voters.length) +
      '<h2>' + nm(id) + ', who should be eliminated?</h2>' +
      choiceList(others, ui.sel, 'Abstain') +
      '<div class="grow"></div><div class="sticky">' +
      btn('Cast my vote', 'voteCast', 'primary', ui.sel === undefined ? 'disabled' : '') + '</div>';
  };

  screens.voteTotals = function () {
    var t = M.tallyVotes(ui.votes);
    var dayNo = G.morning ? G.morning.round : G.round;
    var html = bar('Day ' + dayNo + ' · Vote') + '<h3>Mayor, read this aloud</h3><h1>The votes</h1>' +
      '<div class="panel">' + (t.counts.length ? tallyBars(t.counts) : '<p class="muted">Everyone abstained.</p>') + '</div><div class="grow"></div>';
    if (t.top.length === 0) {
      html += '<p class="center">Nobody received a vote.</p>' + btn('Continue', 'finishDay', 'primary', 'data-id="none"');
    } else if (t.top.length === 1) {
      html += '<p class="center"><strong>' + nm(t.top[0]) + '</strong> has the most votes.</p>' +
        btn('Continue', 'finishDay', 'primary', 'data-id="' + t.top[0] + '"');
    } else if (G.settings.tie === 'mayor') {
      html += '<p class="center">It is a tie. Mayor, choose who is eliminated.</p>' +
        t.top.map(function (id) { return btn(nm(id), 'finishDay', '', 'data-id="' + id + '"'); }).join('') +
        btn('Nobody is eliminated', 'finishDay', '', 'data-id="none"');
    } else {
      html += '<p class="center">It is a tie. Nobody is eliminated.</p>' + btn('Continue', 'finishDay', 'primary', 'data-id="none"');
    }
    return html;
  };

  screens.dayResult = function () {
    var html = bar('Day ' + (G.round - 1) + ' ends') + '<h3>Mayor, read this aloud</h3>' +
      story(ui.out === null ? 'spared' : 'out', G.round - 1, ui.out) + '<div class="pass">';
    if (ui.out === null) {
      html += '<div class="panel result"><div class="glyph" aria-hidden="true">🤝</div><div class="big">Nobody was eliminated</div></div>';
    } else {
      html += '<div class="panel result"><div class="glyph" aria-hidden="true">⚖️</div><div class="big">' + nm(ui.out) + ' was voted out</div><div class="stamp">Voted out</div>' +
        (G.settings.revealOnDeath ? '<p>' + nm(ui.out) + ' was <strong class="role-' + P(ui.out).role + '">' + esc(article(role(ui.out).name)) + '</strong>.</p>' : '') + '</div>';
    }
    html += '</div>' + (G.winner ? '' : '<h3>Then read this aloud</h3>' + story('nightfall', G.round)) +
      btn(G.winner ? 'See how the game ended' : 'Begin night ' + G.round, 'afterDay', 'primary');
    return html;
  };

  screens.over = function () {
    var town = G.winner === 'town';
    var title = town ? 'The town wins' : G.winner === 'nobody' ? 'The town loses' : 'The mafia win';
    var why = G.winner === 'nobody' ? 'The mafia were already gone, and the town voted out one of its own.'
      : !town ? 'The mafia now equal or outnumber the town.'
      : G.settings.hiddenEnd ? 'The mafia were all gone, and the town let the day pass in peace.'
      : 'Every mafia member has been eliminated.';
    return '<div class="hero"><div class="tag">Game over</div><h1 class="' + (town ? 'role-doctor' : 'role-mafia') + '">' +
      title + '</h1><div class="stamp">Case closed</div></div>' +
      '<h3>Mayor, read this aloud</h3>' +
      story(G.winner === 'nobody' ? 'townLoses' : !town ? 'mafiaWins' : G.settings.hiddenEnd ? 'townWins' : 'townWinsOpen', 'end') +
      '<p class="center muted">' + why + '</p>' +
      '<div class="panel"><table class="roster">' + G.players.map(function (p) {
        return '<tr class="' + (p.alive ? '' : 'dead') + '"><td>' + esc(p.name) + (p.id === G.mayorId ? ' ★' : '') +
          '</td><td class="role-' + p.role + '">' + esc(M.ROLES[p.role].name) + '</td></tr>';
      }).join('') + '</table></div>' +
      '<p class="small muted center">★ mayor · crossed out = dead</p><div class="grow"></div>' +
      btn('Play again with the same players', 'again', 'primary') + btn('Home', 'endToHome');
  };

  /* ---------- actions ---------- */

  function go(screen, patch) {
    var next = { screen: screen };
    for (var k in (patch || {})) next[k] = patch[k];
    ui = next;
    render();
  }

  function endGame() {
    G = null;
    saved = null;
    Store.remove('game');
  }

  function parseSel(v) { return v === 'none' ? 'none' : Number(v); }

  function advanceNight() {
    var order = M.nightOrder(G);
    if (ui.turn + 1 < order.length) return go('nightPass', { turn: ui.turn + 1 });
    M.resolveNight(G);
    go('mayorPass', { next: 'morning' });
  }

  var actions = {
    home: function () { go('home'); },
    howto: function () { go('howto'); },
    install: function () {
      if (!installEvt) return go('installHelp');
      installEvt.prompt();
      installEvt = null;
    },
    newGame: function () {
      if (saved && saved.G && !saved.G.winner) {
        return go('confirm', { msg: 'Start a new game? The game in progress will be lost.', yesLabel: 'Start a new game', yes: 'newYes', back: ui });
      }
      endGame();
      go('players');
    },
    newYes: function () { endGame(); go('players'); },
    quitYes: function () {
      if (O.want) {
        // Mid-game, keep the way back in: the game cannot go on without its mayor, and anyone may have left by mistake.
        var keep = O.v && O.v.phase !== 'lobby' && O.v.phase !== 'over' ? onSaved : null;
        onSend({ t: 'leave' });
        onDrop();
        if (keep) { onSaved = keep; Store.save('online', keep); }
        return go('home');
      }
      endGame(); go('home');
    },
    confirmNo: function () { ui = ui.back; render(); },
    resume: function () {
      G = saved.G;
      ui = saved.ui;
      // Never reopen straight onto a private screen: go back to its hand-over screen.
      if (ui.screen === 'reveal') ui = { screen: 'revealPass', turn: ui.turn };
      else if (ui.screen === 'nightPick' || ui.screen === 'spirits') ui = { screen: 'nightPass', turn: ui.turn };
      else if (ui.screen === 'ghostWrite') ui = { screen: 'ghostPass', turn: ui.turn };
      else if (ui.screen === 'nightAck') return advanceNight();
      else if (ui.screen === 'votePick') ui = { screen: 'votePass', turn: ui.turn, voters: ui.voters, votes: ui.votes };
      render();
    },
    quit: function () {
      if (O.want) return go('confirm', { msg: O.v && O.v.phase !== 'lobby' && O.v.phase !== 'over' ? 'Leave this room? You can rejoin from the home screen while the game lasts. Until then the mayor will have to skip your turns.' : 'Leave this room?', yesLabel: 'Leave the room', yes: 'quitYes', back: ui });
      go('confirm', { msg: 'Quit this game? It cannot be resumed.', yesLabel: 'Quit game', yes: 'quitYes', back: ui });
    },

    toPlayers: function () { go('players'); },
    setMayor: function (d) { prefs.mayor = Number(d.i); savePrefs(); render(); },
    moveUp: function (d) { moveName(Number(d.i), -1); },
    moveDown: function (d) { moveName(Number(d.i), 1); },
    removeName: function (d) {
      var i = Number(d.i);
      prefs.names.splice(i, 1);
      if (prefs.mayor === i) prefs.mayor = 0;
      else if (prefs.mayor > i) prefs.mayor--;
      savePrefs();
      go('players');
    },
    toSetup: function () { go('setup'); },

    skin: function (d) { prefs.skin = d.v === 'file' ? 'file' : 'noir'; savePrefs(); render(); },
    countsMode: function (d) { prefs.countsMode = d.v; savePrefs(); render(); },
    step: function (d) {
      var v = prefs.counts[d.role] + Number(d.d);
      var min = d.role === 'mafia' ? 1 : 0;
      prefs.counts[d.role] = Math.max(min, Math.min(prefs.names.length, v));
      savePrefs();
      render();
    },
    start: function () {
      var n = prefs.names.length;
      var manual = prefs.countsMode === 'manual';
      var counts = manual ? prefs.counts : M.randomCounts(n);
      if (!manual && prefs.randomMedium) {
        var withMedium = { mafia: counts.mafia, doctor: counts.doctor, detective: counts.detective, medium: 1 };
        if (!M.validateCounts(n, withMedium)) counts = withMedium;
      }
      var settings = {};
      for (var k in prefs.settings) settings[k] = prefs.settings[k];
      settings.showCounts = manual || prefs.showRandom;
      G = M.newGame({ names: prefs.names.slice(), mayorId: prefs.mayor, counts: counts, settings: settings });
      go('revealPass', { turn: 0 });
    },

    showReveal: function () { go('reveal', { turn: ui.turn }); },
    revealDone: function () {
      if (ui.turn + 1 < G.players.length) go('revealPass', { turn: ui.turn + 1 });
      else go('mayorPass', { next: 'opening' });
    },
    beginNight: startNight,

    showGhost: function () { go('ghostWrite', { turn: ui.turn }); },
    ghostClear: function () { padStrokes = []; render(); },
    ghostSend: function () {
      var input = document.getElementById('ghostText');
      ghostDone(input ? input.value : padStrokes);
    },
    ghostSkip: function () { ghostDone(null); },
    spiritDone: function () { go('nightPick', { turn: ui.turn }); },

    select: function (d) { ui.sel = parseSel(d.id); render(); },
    rankTap: function (d) {
      var id = Number(d.id);
      var list = (ui.rank || []).slice();
      var at = list.indexOf(id);
      if (at !== -1) list.splice(at, 1);
      else if (list.length < M.picksNeeded(G, M.nightOrder(G)[ui.turn])) list.push(id);
      ui.rank = list;
      render();
    },

    showNight: function () {
      if (M.ghostsWrite(G)) go('spirits', { turn: ui.turn, until: Date.now() + SPIRIT_MS });
      else go('nightPick', { turn: ui.turn });
    },
    nightConfirm: function () {
      var id = M.nightOrder(G)[ui.turn];
      var picks = G.settings.rank ? (ui.rank || []) : (ui.sel === undefined ? [] : [ui.sel]);
      var res = M.submitNightPick(G, id, picks);
      go('nightAck', { turn: ui.turn, ack: { picks: picks, isMafia: !!res.isMafia } });
    },
    nightNext: advanceNight,

    mayorReady: function () { go(ui.next, { votes: ui.votes }); },
    afterMorning: function () { go(G.winner ? 'over' : 'day'); },

    timerStart: function () { ui.timerEnd = Date.now() + G.settings.timer * 60000; ui.buzzed = false; render(); },
    callVote: function () {
      if (G.settings.secretVote) go('votePass', { turn: 0, voters: M.shuffle(M.turnOrder(G)), votes: {} });
      else go('voteOpen');
    },
    backToDay: function () { go('day'); },
    restDay: function () { finishDay(null); },
    voteOpenConfirm: function () { finishDay(ui.sel === 'none' ? null : ui.sel); },
    showVote: function () { go('votePick', { turn: ui.turn, voters: ui.voters, votes: ui.votes }); },
    voteCast: function () {
      ui.votes[ui.voters[ui.turn]] = ui.sel === 'none' ? null : ui.sel;
      if (ui.turn + 1 < ui.voters.length) go('votePass', { turn: ui.turn + 1, voters: ui.voters, votes: ui.votes });
      else go('mayorPass', { next: 'voteTotals', votes: ui.votes });
    },
    finishDay: function (d) { finishDay(d.id === 'none' ? null : Number(d.id)); },
    afterDay: function () {
      if (G.winner) go('over');
      else startNight();
    },

    again: function () { endGame(); go('setup'); },
    endToHome: function () { endGame(); go('home'); }
  };

  var SPIRIT_MS = 10000; // how long every living player gets with the messages before they fade
  var padStrokes = [];  // the drawing a ghost is making; never saved

  /* A night opens with the dead writing, if this game has a medium and anyone has died. */
  function startNight() {
    padStrokes = [];
    M.shuffleNight(G);
    if (M.ghostsWrite(G)) go('ghostPass', { turn: 0 });
    else go('nightPass', { turn: 0 });
  }

  function ghostDone(message) {
    var dead = M.ghostOrder(G);
    M.sendSpirit(G, dead[ui.turn], message);
    padStrokes = [];
    if (ui.turn + 1 < dead.length) go('ghostPass', { turn: ui.turn + 1 });
    else go('nightPass', { turn: 0 });
  }

  /* The drawing pad: records strokes as points from 0 to 1 and shows them as they are drawn. */
  function bindPad() {
    var pad = document.getElementById('pad');
    var size = pad.clientWidth;
    var scale = window.devicePixelRatio || 1;
    pad.width = pad.height = Math.round(size * scale);
    var ctx = pad.getContext('2d');
    ctx.lineWidth = 5 * scale;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.strokeStyle = getComputedStyle(pad).color;
    function at(e) {
      var r = pad.getBoundingClientRect();
      return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
    }
    function seg(a, b) {
      ctx.beginPath();
      ctx.moveTo(a[0] * pad.width, a[1] * pad.height);
      ctx.lineTo(b[0] * pad.width, b[1] * pad.height);
      ctx.stroke();
    }
    padStrokes.forEach(function (st) { for (var i = 0; i < st.length; i++) seg(st[Math.max(0, i - 1)], st[i]); });
    var cur = null;
    var points = padStrokes.reduce(function (n, st) { return n + st.length; }, 0);
    pad.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      try { pad.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      cur = [at(e)];
      padStrokes.push(cur);
      seg(cur[0], cur[0]);
    });
    pad.addEventListener('pointermove', function (e) {
      if (!cur || points > 4000) return;
      var pt = at(e);
      seg(cur[cur.length - 1], pt);
      cur.push(pt);
      points++;
    });
    function end() { cur = null; }
    pad.addEventListener('pointerup', end);
    pad.addEventListener('pointercancel', end);
  }

  /* The floating letters. Each one drifts slowly and bounces off the edges of
     its box. A player can pick one up and move it; when they let go it carries
     on at the speed and direction it was moving, then slowly eases back to a drift. */
  var DRIFT = 12;        // gentle speed, in pixels a second
  var MAX_SPEED = 1600;  // fastest a thrown letter may travel
  var floatHandle = null;

  function bindFields() {
    var still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var drift = still ? 0 : DRIFT;
    var fields = Array.prototype.map.call(document.querySelectorAll('.spirit-field'), function (field) {
      var w = field.clientWidth, h = field.clientHeight;
      var held = null;
      var top = 1;
      var items = Array.prototype.map.call(field.querySelectorAll('.g'), function (el) {
        var angle = Math.random() * Math.PI * 2;
        var speed = drift * (0.5 + Math.random());
        return { el: el, x: Number(el.dataset.x) * w, y: Number(el.dataset.y) * h, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, trail: [], rot: Number(el.dataset.rot) || 0 };
      });
      function place(it) { it.el.style.transform = 'translate(' + it.x.toFixed(1) + 'px,' + it.y.toFixed(1) + 'px) translate(-50%,-50%)'; }
      function point(e) {
        var r = field.getBoundingClientRect();
        return { x: Math.min(w - 12, Math.max(12, e.clientX - r.left)), y: Math.min(h - 12, Math.max(12, e.clientY - r.top)), t: e.timeStamp || Date.now() };
      }
      function turn(it, deg) { it.rot = deg; it.el.firstChild.style.transform = 'rotate(' + deg.toFixed(1) + 'deg)'; }
      function bearing(it, e) { // direction from the held letter to a second finger, in degrees
        var r = field.getBoundingClientRect();
        return Math.atan2(e.clientY - r.top - it.y, e.clientX - r.left - it.x) * 180 / Math.PI;
      }
      var heldId = null;  // the finger carrying the letter
      var twist = null;   // a second finger turning it
      var start = null;   // where and when the carrying finger went down
      var was = null;     // how the letter was moving before it was picked up
      items.forEach(place);
      field.addEventListener('pointerdown', function (e) {
        if (held) { // a second finger: twist the held letter
          if (!twist && e.pointerId !== heldId) {
            e.preventDefault();
            twist = { id: e.pointerId, from: bearing(held, e), rot: held.rot };
            held.el.classList.add('turning');
          }
          return;
        }
        var g = e.target.closest ? e.target.closest('.g') : null;
        if (!g) return;
        e.preventDefault();
        held = items.filter(function (it) { return it.el === g; })[0];
        heldId = e.pointerId;
        start = { x: e.clientX, y: e.clientY, t: Date.now(), moved: false, twisted: false };
        was = { vx: held.vx, vy: held.vy };
        held.trail = [point(e)];
        held.vx = held.vy = 0;
        g.classList.add('held');
        g.style.zIndex = ++top;
        try { g.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      });
      field.addEventListener('pointermove', function (e) {
        if (!held) return;
        if (twist && e.pointerId === twist.id) {
          start.twisted = true;
          turn(held, twist.rot + bearing(held, e) - twist.from);
          return;
        }
        if (e.pointerId !== heldId) return;
        if (Math.abs(e.clientX - start.x) + Math.abs(e.clientY - start.y) > 8) start.moved = true;
        var p = point(e);
        held.x = p.x; held.y = p.y;
        held.trail.push(p);
        if (held.trail.length > 6) held.trail.shift();
        place(held);
      });
      function drop(e) {
        if (!held) return;
        if (twist && e && e.pointerId === twist.id) { // the turning finger lifted; the letter is still held
          twist = null;
          held.el.classList.remove('turning');
          return;
        }
        if (e && e.pointerId !== heldId) return;
        if (!start.moved && !start.twisted && Date.now() - start.t < 400) {
          // A tap: turn the letter an eighth of a circle and let it carry on as it was.
          held.el.classList.add('turning');
          turn(held, held.rot + 45);
          held.vx = was.vx; held.vy = was.vy;
          held.el.classList.remove('held');
          var tapped = held.el;
          setTimeout(function () { tapped.classList.remove('turning'); }, 200);
          held = null; twist = null;
          return;
        }
        // Speed over the last moments of the drag, so a flick throws and a careful placement does not.
        var now = (e && e.timeStamp) || Date.now();
        var recent = held.trail.filter(function (p) { return now - p.t < 120; });
        if (recent.length > 1) {
          var a = recent[0], b = recent[recent.length - 1];
          var dt = Math.max(16, b.t - a.t) / 1000;
          held.vx = (b.x - a.x) / dt;
          held.vy = (b.y - a.y) / dt;
          var sp = Math.sqrt(held.vx * held.vx + held.vy * held.vy);
          if (sp > MAX_SPEED) { held.vx *= MAX_SPEED / sp; held.vy *= MAX_SPEED / sp; }
        }
        held.el.classList.remove('held');
        held.el.classList.remove('turning');
        held = null; twist = null;
      }
      field.addEventListener('pointerup', drop);
      field.addEventListener('pointercancel', drop);
      return {
        step: function (dt) {
          w = field.clientWidth; h = field.clientHeight;
          items.forEach(function (it) {
            if (it === held) return;
            var sp = Math.sqrt(it.vx * it.vx + it.vy * it.vy);
            if (!sp) return;
            if (sp > drift) { // ease a thrown letter back toward a drift
              var k = Math.max(drift / sp, Math.exp(-0.5 * dt));
              it.vx *= k; it.vy *= k;
            }
            it.x += it.vx * dt; it.y += it.vy * dt;
            if (it.x < 12) { it.x = 12; it.vx = Math.abs(it.vx); }
            if (it.x > w - 12) { it.x = w - 12; it.vx = -Math.abs(it.vx); }
            if (it.y < 12) { it.y = 12; it.vy = Math.abs(it.vy); }
            if (it.y > h - 12) { it.y = h - 12; it.vy = -Math.abs(it.vy); }
            place(it);
          });
        }
      };
    });
    var last = null;
    function frame(t) {
      var dt = last === null ? 0 : Math.min(0.05, (t - last) / 1000);
      last = t;
      fields.forEach(function (f) { f.step(dt); });
      floatHandle = requestAnimationFrame(frame);
    }
    floatHandle = requestAnimationFrame(frame);
  }

  function tickSpirit() {
    var go = document.getElementById('spiritGo');
    if (!go) return;
    var left = Math.ceil(((ui.until || 0) - Date.now()) / 1000);
    if (left > 0) go.textContent = left;
    else if (ui.screen === 'spirits') actions.spiritDone();
  }

  function finishDay(id) {
    M.resolveDay(G, id);
    go('dayResult', { out: id });
  }

  function moveName(i, d) {
    var j = i + d;
    if (j < 0 || j >= prefs.names.length) return;
    var t = prefs.names[i]; prefs.names[i] = prefs.names[j]; prefs.names[j] = t;
    if (prefs.mayor === i) prefs.mayor = j;
    else if (prefs.mayor === j) prefs.mayor = i;
    savePrefs();
    render();
  }

  function addName(raw) {
    var name = raw.replace(/\s+/g, ' ').trim();
    if (!name) return;
    var lower = name.toLowerCase();
    if (prefs.names.some(function (x) { return x.toLowerCase() === lower; })) {
      ui.error = 'There is already a player called ' + name + '.';
    } else if (prefs.names.length < M.MAX_PLAYERS) {
      prefs.names.push(name);
      ui.error = null;
      savePrefs();
    }
    render();
    var input = document.getElementById('addName');
    if (input && !input.disabled) input.focus();
  }

  /* ---------- timer ---------- */

  function fmt(sec) {
    sec = Math.max(0, Math.ceil(sec));
    var s = sec % 60;
    return Math.floor(sec / 60) + ':' + (s < 10 ? '0' : '') + s;
  }

  function tick() {
    var el = document.getElementById('timer');
    if (!el || !ui.timerEnd) return;
    var left = (ui.timerEnd - Date.now()) / 1000;
    if (left <= 0) {
      el.textContent = "Time's up";
      el.classList.add('up');
      if (!ui.buzzed) {
        ui.buzzed = true;
        if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
      }
    } else {
      el.textContent = fmt(left);
    }
  }

  /* ---------- own phones: every player on their own device ----------
     The server keeps the game and sends each phone a view: the public facts plus
     what that player alone may see. G is pointed at the view's game so the shared
     helpers (names, chips, tallies, ghost letters) work unchanged. Nothing from
     this mode is saved as the pass-and-play game. */

  var SERVER = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'http://127.0.0.1:8787' : 'https://mafia-rooms.donkeyeatsbacon.workers.dev';
  var O = { ws: null, v: null, key: '', code: '', token: '', name: '', err: '', want: false, retry: 0, lost: false, spiritFor: 0, spiritEnd: 0, busy: false };
  var onSaved = Store.load('online'); // the room this phone was last in, for rejoining

  /* The address a QR code carries: this page, with the room code on the end. */
  function onLink(code) { return location.origin + location.pathname + '?room=' + code; }

  /* A phone that scanned the code arrives with ?room=CODE. Remember the code,
     tidy the address bar, and open straight onto the join screen. */
  var onScanned = (function () {
    var m = /[?&]room=([A-Za-z]{4})(?:&|$)/.exec(location.search);
    if (!m) return '';
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* not allowed here */ }
    return m[1].toUpperCase();
  })();

  function onToken() {
    var a = new Uint8Array(16), s = '';
    crypto.getRandomValues(a);
    for (var i = 0; i < a.length; i++) s += (a[i] < 16 ? '0' : '') + a[i].toString(16);
    return s;
  }

  function onConnect(code, name, token) {
    O.code = code; O.name = name; O.token = token; O.want = true; O.err = ''; O.v = null; O.key = ''; O.retry = 0;
    onScanned = '';
    onSaved = { code: code, name: name, token: token };
    Store.save('online', onSaved);
    G = null;
    onOpen();
    go('online');
  }

  function onOpen() {
    if (O.ws) { O.ws.onclose = null; O.ws.onmessage = null; try { O.ws.close(); } catch (e) { /* gone */ } }
    var ws = new WebSocket(SERVER.replace(/^http/, 'ws') + '/room/' + O.code + '/ws?name=' + encodeURIComponent(O.name) + '&token=' + O.token);
    O.ws = ws;
    ws.onopen = function () { O.retry = 0; O.lost = false; onNote(); };
    ws.onmessage = function (e) {
      if (e.data === 'pong') return;
      var m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      if (m.t === 'view') return onView(m.v);
      if (m.t !== 'error') return;
      if (m.fatal) { // the room is gone, full or already playing
        onDrop();
        O.err = m.msg;
        go('onStart');
      } else {
        O.err = m.msg;
        if (ui.screen === 'online') render();
      }
    };
    ws.onclose = function () {
      if (!O.want || O.ws !== ws) return;
      O.lost = true; O.retry++;
      onNote();
      setTimeout(function () { if (O.want && O.ws === ws) onOpen(); }, Math.min(8000, 600 * O.retry));
    };
  }

  /* Forget the room on this phone. */
  function onDrop() {
    O.want = false;
    if (O.ws) { O.ws.onclose = null; O.ws.onmessage = null; try { O.ws.close(); } catch (e) { /* gone */ } }
    O.ws = null; O.v = null; O.key = '';
    onSaved = null;
    Store.remove('online');
    G = null;
  }

  function onSend(m) {
    if (O.ws && O.ws.readyState === 1) { O.ws.send(JSON.stringify(m)); return true; }
    O.err = 'Not connected. Trying again.';
    onNote();
    return false;
  }

  /* A new view from the server. Redraw only if something this player can see
     changed, so that a typed message, a drawing or the drifting letters are not
     wiped each time somebody else finishes their turn. */
  function onView(v) {
    var nt = v.night;
    var key = JSON.stringify([v.phase, v.G, v.me, v.done, nt && [nt.targets, nt.need, nt.earlier], v.ack, v.vote, v.last, v.story, v.lobby, v.host]);
    if (v.phase === 'night' && nt && O.spiritFor !== v.G.round) {
      O.spiritFor = v.G.round;
      O.spiritEnd = nt.spirits ? Date.now() + nt.spiritLeft : 0;
    }
    if (v.phase !== 'night') O.spiritFor = 0;
    var moved = !O.v || O.v.phase !== v.phase;
    var same = key === O.key;
    O.v = v; O.key = key; O.err = '';
    if (ui.screen === 'confirm') { if (ui.back.screen === 'online') G = v.G || null; return; }
    if (ui.screen !== 'online') return;
    G = v.G || null;
    if (same) return onNote();
    if (moved) { ui = { screen: 'online' }; padStrokes = []; lastScreen = null; }
    render();
  }

  /* The line that says who the table is waiting for. It is refreshed in place. */
  function onNoteHtml() {
    var v = O.v, html = '';
    if (O.lost) html += '<p class="warn small" role="status">Connection lost. Reconnecting…</p>';
    if (O.err) html += '<p class="warn small" role="alert">' + esc(O.err) + '</p>';
    if (!v || !v.G || !v.waiting || !v.waiting.length) return html;
    var away = function (id) { return v.here.indexOf(id) === -1; };
    html += '<p class="small muted">Waiting for ' + v.waiting.map(function (id) { return nm(id) + (away(id) ? ' (away)' : ''); }).join(', ') + '.</p>';
    if (v.you === G.mayorId) {
      html += '<details class="small"><summary>Mayor: someone not responding?</summary><div class="stack">' +
        v.waiting.map(function (id) { return btn('Skip ' + nm(id), 'onSkip', '', 'data-id="' + id + '"'); }).join('') + '</div></details>';
    }
    return html;
  }
  function onNote() {
    var el = document.getElementById('onNote');
    if (el) el.innerHTML = onNoteHtml();
  }
  function onWait(text) {
    return '<div class="pass"><div class="glyph" aria-hidden="true">⏳</div><p>' + text + '</p></div>';
  }
  function onStories(v, from, to) {
    if (!v.story) return '';
    return v.story.slice(from || 0, to).map(function (t) { return '<p class="story">' + esc(t) + '</p>'; }).join('');
  }
  function onMayor(v) { return v.you === G.mayorId; }

  screens.onStart = function () {
    var name = O.name || (onSaved && onSaved.name) || '';
    var html = '<div class="bar"><span class="phase">Own phones</span><button class="link" data-act="home">Back</button></div>' +
      '<h1>Everyone on their own phone</h1>' +
      '<p class="muted">Each player joins on their own device and everyone takes their turn at the same time. Every phone needs an internet connection.</p>' +
      (O.err ? '<p class="warn" role="alert">' + esc(O.err) + '</p>' : '');
    var rejoin = onSaved && (!onScanned || onSaved.code === onScanned);
    if (rejoin) html += btn('Rejoin room ' + esc(onSaved.code) + ' as ' + esc(onSaved.name), 'onRejoin', 'primary');
    var nameBox = '<div><h3>Your name</h3><input class="field" id="onName" type="text" maxlength="16" autocomplete="off" value="' + esc(name) + '" placeholder="Name"></div>';
    var join = '<div class="panel stack"><h3>Join ' + (onScanned ? 'room ' + esc(onScanned) : 'a room') + '</h3>' +
        '<input class="field code" id="onCode" type="text" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Room code" aria-label="Room code" value="' + esc(onScanned) + '">' +
        btn('Join', 'onJoin', onScanned && !rejoin ? 'primary' : '') +
        (onScanned ? '' : '<p class="small muted">Or scan the square on the host\'s screen with your camera.</p>') + '</div>';
    var host = '<div class="panel stack"><h3>Start a room</h3><p class="small muted">You will be the mayor: you set up the game and read the story aloud.</p>' +
        btn('Host a new room', 'onHost', rejoin || onScanned ? '' : 'primary', O.busy ? 'disabled' : '') + '</div>';
    return html + nameBox + (onScanned ? join + host : host + join);
  };

  var onPhase = {};

  onPhase.lobby = function (v) {
    var L = v.lobby, u = L.setup, s = u.settings, n = L.members.length, manual = u.countsMode === 'manual';
    var html = bar('Room ' + v.code) +
      '<div class="panel result">' + (window.MafiaQR ? window.MafiaQR.svg(onLink(v.code)) : '') +
      '<div class="muted">Room code</div><div class="big code">' + esc(v.code) + '</div>' +
      '<p class="small muted">To join, scan the square with a phone camera. Or open rosterhelper.com/mafia, choose Own phones and enter the code.</p></div>' +
      '<div class="panel stack"><h3>' + plural(n, 'player') + ' in the room</h3><div class="chips">' + L.members.map(function (m, i) {
        return '<span class="chip' + (i === L.host ? ' star' : '') + '">' + esc(m) + '</span>';
      }).join('') + '</div><p class="small muted">★ host and mayor</p></div><div id="onNote">' + onNoteHtml() + '</div>';
    if (!v.host) return html + onWait('Waiting for ' + esc(L.members[L.host] || 'the host') + ' to start the game.');

    function check(key, label, hint) {
      return '<label class="opt"><span class="lbl">' + label + '<small>' + hint + '</small></span>' +
        '<input type="checkbox" data-on="s.' + key + '"' + (s[key] ? ' checked' : '') + '></label>';
    }
    function select(key, label, hint, options) {
      return '<label class="opt"><span class="lbl">' + label + '<small>' + hint + '</small></span><select data-on="s.' + key + '">' +
        options.map(function (o) { return '<option value="' + o[0] + '"' + (String(s[key]) === String(o[0]) ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>';
    }
    html += '<div><h3>Roles</h3><div class="seg" role="group" aria-label="How to choose role counts">' +
      '<button class="' + (manual ? 'on' : '') + '" data-act="onMode" data-v="manual" aria-pressed="' + manual + '">Mayor chooses</button>' +
      '<button class="' + (manual ? '' : 'on') + '" data-act="onMode" data-v="random" aria-pressed="' + !manual + '">Randomize</button></div></div>';
    if (manual) {
      var c = u.counts;
      html += '<div class="panel">';
      [['mafia', 'Mafia'], ['doctor', 'Doctors'], ['detective', 'Detectives'], ['medium', 'Mediums']].forEach(function (r) {
        html += '<div class="stepper"><span class="role-' + r[0] + '"><strong>' + r[1] + '</strong></span><span class="ctl">' +
          '<button class="icon" data-act="onStep" data-role="' + r[0] + '" data-d="-1" aria-label="Fewer ' + r[1] + '">−</button>' +
          '<span class="val">' + c[r[0]] + '</span>' +
          '<button class="icon" data-act="onStep" data-role="' + r[0] + '" data-d="1" aria-label="More ' + r[1] + '">+</button></span></div>';
      });
      html += (L.error ? '<p class="warn" role="alert">' + esc(L.error) + '</p>' : '') + '</div>';
    } else {
      html += '<div class="panel stack"><p>The app picks the counts when the game starts.</p>' +
        '<label class="opt"><span class="lbl">Tell everyone the counts<small>Off keeps them hidden until the game ends.</small></span>' +
        '<input type="checkbox" data-on="showRandom"' + (u.showRandom ? ' checked' : '') + '></label>' +
        '<label class="opt"><span class="lbl">Include a medium<small>One player who receives garbled messages from the dead.</small></span>' +
        '<input type="checkbox" data-on="randomMedium"' + (u.randomMedium ? ' checked' : '') + '></label>' +
        (L.error ? '<p class="warn" role="alert">' + esc(L.error) + '</p>' : '') + '</div>';
    }
    html += '<div><h3>Rules</h3><div class="panel">' +
      check('rank', 'Three ranked picks', 'At night everyone ranks three names. The mafia\'s rankings are added up, and a tie kills nobody. Off: one pick each.') +
      check('hiddenEnd', 'Hidden ending', 'The game does not say when the mafia are gone. Voting out a townsperson after that loses the game.') +
      check('tally', 'Town suspicion tally', 'Each morning, show who the villagers suspected.') +
      check('repeatProtect', 'Doctor may repeat', 'Allow protecting the same player two nights running.') +
      select('tie', 'Tied vote', 'What happens when the vote is tied.', [['none', 'Nobody is out'], ['mayor', 'Mayor decides']]) +
      ((manual ? u.counts.medium > 0 : u.randomMedium)
        ? select('ghostMode', 'Messages from the dead', 'How dead players write to the medium.', [['type', 'Typed'], ['draw', 'Drawn']]) +
          select('ghostClarity', 'How garbled', 'How much of each message is spoiled on the way.', [[1, 'Murky'], [2, 'Faint'], [3, 'Barely there']])
        : '') +
      check('revealOnDeath', 'Special: reveal role on death', 'Show what a dead player was. This can give away when the mafia are gone.') +
      '</div><p class="small muted">Everyone votes in private on their own phone.</p></div>' +
      '<div class="sticky">' + btn('Start the game', 'onStartGame', 'primary', L.error ? 'disabled' : '') + '</div>';
    return html;
  };

  onPhase.reveal = function (v) {
    var p = P(v.you), r = M.ROLES[v.me.role], mates = v.me.mates, extra = '';
    if (v.me.role === 'mafia') extra = mates.length ? 'Your fellow mafia: <strong>' + mates.map(nm).join(', ') + '</strong>' : 'You are the only mafia.';
    else if (v.me.role === 'doctor' && mates.length) extra = 'Other doctors: <strong>' + mates.map(nm).join(', ') + '</strong>';
    return bar('Roles') + '<h2>' + esc(p.name) + ', this is for your eyes only</h2>' +
      '<p class="small muted">' + esc(countsLine()) + '</p>' +
      '<button class="hold" id="hold" aria-label="Press and hold to see your role">' +
        '<span class="front"><span class="big">Press and hold</span><br><span class="muted">Your role shows while you hold. Let go to hide it.</span></span>' +
        '<span class="secret"><span class="muted">You are</span>' +
          '<span class="role-name role-' + v.me.role + '">' + esc(r.name) + '</span><span>' + esc(r.blurb) + '</span>' +
          (extra ? '<span>' + extra + '</span>' : '') + (onMayor(v) ? '<span class="muted">You are also the mayor.</span>' : '') +
        '</span></button>' +
      (v.done ? '<p class="center">You are ready.</p>' : btn('Press this button once you know your role', 'onReady', 'primary', 'id="revealDone" disabled')) +
      '<div id="onNote">' + onNoteHtml() + '</div>';
  };

  onPhase.opening = function (v) {
    if (!onMayor(v)) return bar('Before night 1') + onWait('Listen to ' + nm(G.mayorId) + ', the mayor.');
    return bar('Before night 1') + '<h3>Mayor, read this aloud</h3>' + onStories(v) +
      '<div class="grow"></div>' + btn('Begin night 1', 'onNext', 'primary');
  };

  onPhase.ghosts = function (v) {
    var head = bar('Night ' + G.round + ' · The dead');
    var note = '<div id="onNote">' + onNoteHtml() + '</div>';
    if (v.me.alive) return head + '<h2>The dead are trying to speak</h2>' + onWait('The ghosts are writing. Your turn comes next.') + note;
    if (v.done) return head + '<h2>Your turn is done</h2>' + onWait('Stay silent while the others finish.') + note;
    var draw = G.settings.ghostMode === 'draw';
    var html = head + '<h2>' + nm(v.you) + ', you are dead, but not silent</h2>' +
      '<p>' + (draw ? 'Draw a message for the medium.' : 'Write a message for the medium.') +
      ' It will arrive garbled, and nobody will know who sent it. You may say anything, true or false.</p>';
    if (draw) {
      html += '<canvas class="pad" id="pad" aria-label="Drawing area"></canvas>' +
        '<p class="small muted">Draw big. Only a rough, blocky copy gets through.</p>' +
        '<div class="grow"></div><div class="row">' + btn('Clear', 'ghostClear') + btn('Send', 'onGhost', 'primary') + '</div>';
    } else {
      html += '<input class="ghost-input" type="text" id="ghostText" maxlength="' + M.MAX_MESSAGE + '" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Your message" placeholder="Up to ' + M.MAX_MESSAGE + ' letters">' +
        '<p class="small muted">Letters, numbers and spaces only. Every letter will arrive, but scattered across the page, turned about and mixed with false ones.</p>' +
        '<div class="grow"></div>' + btn('Send', 'onGhost', 'primary');
    }
    return html + btn('Send nothing', 'onGhostSkip') + note;
  };

  function onAckHtml(v) {
    var a = v.ack, role = v.me.role;
    var first = a.picks.length ? a.picks[0] : null;
    var list = a.picks.map(function (t, i) { return (a.picks.length > 1 ? (i + 1) + '. ' : '') + nm(t); }).join('<br>');
    if (first === null) return '<div class="big">Nothing to do</div>';
    if (role === 'detective') return '<div class="big">' + nm(first) + ' is ' + (a.isMafia ? '<span class="role-mafia">Mafia</span>' : '<span class="role-doctor">not Mafia</span>') + '</div>';
    if (role === 'mafia') return '<div class="big">' + (a.picks.length > 1 ? 'Your ranking' : 'Your pick') + '<br>' + list + '</div>';
    if (role === 'doctor') return '<div class="big">You are protecting ' + nm(first) + '</div>';
    return '<div class="big">You suspect<br>' + list + '</div>';
  }

  onPhase.night = function (v) {
    var head = bar('Night ' + G.round);
    var note = '<div id="onNote">' + onNoteHtml() + '</div>';
    if (!v.me.alive) return head + '<h2>You are dead</h2>' + onWait('Stay silent while the living take their turns.') + note;
    if (v.done) {
      return head + '<h2>Your turn is done</h2>' +
        (v.ack ? '<details class="panel"><summary>What you did tonight (private)</summary><div class="result">' + onAckHtml(v) + '</div></details>' : '') +
        onWait('Wait for the others.') + note;
    }
    var nt = v.night, role = v.me.role, r = M.ROLES[role], html;
    if (nt.spirits && Date.now() < O.spiritEnd) {
      var heard = G.night.spirits, draw = G.settings.ghostMode === 'draw';
      html = head + '<h2>' + nm(v.you) + ', the dead are trying to speak</h2>';
      if (role !== 'medium') html += '<p>You are not a medium. To you it is only noise.</p>' + noiseHtml();
      else if (!heard.length) html += '<div class="panel result"><div class="big">Silence</div><p class="muted">You are the medium, but the dead sent nothing tonight.</p></div>';
      else {
        html += '<p>You are the medium. ' + (heard.length === 1 ? 'One message has' : heard.length + ' messages have') + ' come through. ' +
          (draw ? 'Parts are missing and some marks are false.' : 'Every letter of it is here, but so are letters that were never sent. It began at the top left, and the letters have drifted and turned.') +
          ' The dead may lie.</p>' + heard.map(spiritHtml).join('');
      }
      return html + '<div class="grow"></div><div class="sticky"><div class="countdown" id="spiritGo"></div><p class="muted center">The messages fade when this reaches zero.</p></div>';
    }
    html = head + '<h2>' + nm(v.you) + ', you are <span class="role-' + role + '">' + esc(article(r.name)) + '</span></h2>' +
      '<p>' + esc(G.settings.rank ? r.rankPrompt : r.prompt) + '</p>';
    if (!nt.need) {
      return html + '<div class="panel">There is nobody you can choose tonight.</div><div class="grow"></div>' + btn('Confirm', 'onPick', 'primary') + note;
    }
    if (G.settings.rank) {
      var picked = ui.rank || [];
      html += '<p class="small muted">Tap ' + plural(nt.need, 'name') + ' in order. Tap a name again to take it off.</p><div class="choices">';
      nt.targets.forEach(function (t) {
        var place = picked.indexOf(t);
        html += '<button class="choice' + (place !== -1 ? ' on' : '') + '" data-act="onRank" data-id="' + t + '" aria-pressed="' + (place !== -1) + '">' +
          '<span>' + nm(t) + '</span><span class="mark">' + (place !== -1 ? place + 1 : '') + '</span></button>';
      });
      return html + '</div><div class="grow"></div><div class="sticky">' +
        btn(picked.length < nt.need ? 'Pick ' + (nt.need - picked.length) + ' more' : 'Confirm', 'onPick', 'primary', picked.length === nt.need ? '' : 'disabled') + '</div>' + note;
    }
    if (nt.earlier.length) {
      html += '<div class="panel small">Tonight so far: ' + nt.earlier.map(function (e) {
        return '<strong>' + nm(e.by) + '</strong> chose <strong>' + nm(e.target) + '</strong>';
      }).join('; ') + '.</div>';
    }
    return html + choiceList(nt.targets, ui.sel) + '<div class="grow"></div><div class="sticky">' +
      btn('Confirm', 'onPick', 'primary', ui.sel === undefined ? 'disabled' : '') + '</div>' + note;
  };

  onPhase.morning = function (v) {
    var m = G.morning, boss = onMayor(v);
    var html = bar('Morning ' + m.round) + (boss ? '<h3>Mayor, read this aloud</h3>' + onStories(v) : '');
    if (m.killed === null) {
      html += '<div class="panel result"><div class="glyph" aria-hidden="true">☀️</div><div class="big">Nobody died last night</div>' +
        (G.settings.hiddenEnd ? '<p>Either the mafia were stopped, or there are no mafia left.</p>' : '') + '</div>';
    } else {
      html += '<div class="panel result"><div class="glyph" aria-hidden="true">🕯️</div><div class="big">' + nm(m.killed) + ' was killed in the night</div><div class="stamp">Deceased</div>' +
        (G.settings.revealOnDeath && P(m.killed).role ? '<p>' + nm(m.killed) + ' was <strong class="role-' + P(m.killed).role + '">' + esc(article(role(m.killed).name)) + '</strong>.</p>' : '') + '</div>';
    }
    if (G.settings.tally) {
      html += '<div class="panel"><h3>Town suspicion' + (G.settings.rank ? ' (points)' : '') + '</h3>' +
        (m.tally.length ? tallyBars(m.tally) : '<p class="muted">No villager picks last night.</p>') + '</div>';
    }
    if (v.ack) html += '<details class="panel"><summary>What you did last night (private)</summary><div class="result">' + onAckHtml(v) + '</div></details>';
    return html + '<div class="grow"></div>' + (boss ? btn(G.ending ? 'See how the game ended' : 'Start day ' + m.round, 'onNext', 'primary')
      : '<p class="center muted">The mayor moves the game on.</p>');
  };

  onPhase.day = function (v) {
    var dayNo = G.morning ? G.morning.round : G.round, boss = onMayor(v);
    var alive = G.players.filter(function (p) { return p.alive; }).length;
    var quiet = G.settings.hiddenEnd && G.morning && G.morning.killed === null;
    var html = bar('Day ' + dayNo) + (boss ? '<h3>Mayor, read this aloud</h3>' + onStories(v, 0, 1) : '') + '<h1>Discuss</h1>' +
      '<p>' + alive + ' players are alive. Talk it over, then vote to eliminate one player.</p>' +
      (quiet ? '<div class="panel stack"><p><strong>Nobody died last night.</strong> Are the mafia all gone?</p>' +
        '<p class="small">If they are, ending the day without a vote wins the game for the town, and voting anyone out loses it. ' +
        'If they are not, ending the day without a vote gives the mafia another night.</p></div>' : '') +
      '<div class="panel stack">' + rosterChips() + '<p class="small muted">' + esc(countsLine()) + '</p></div>' +
      '<p class="small muted">Everyone votes in private on their own phone. On a tie, ' + (G.settings.tie === 'mayor' ? 'the mayor decides.' : 'nobody is eliminated.') + '</p>' +
      (v.me.alive ? '' : '<p class="small muted">You are dead: stay silent, and you do not vote.</p>') +
      '<div id="onNote">' + onNoteHtml() + '</div><div class="grow"></div>';
    if (!boss) return html + '<p class="center muted">The mayor will call the vote.</p>';
    return html + '<h3>When the talk is done, read this aloud</h3>' + onStories(v, 1) +
      btn('Call the vote', 'onCallVote', 'primary') + (quiet ? btn('End the day without a vote', 'onRest') : '');
  };

  onPhase.vote = function (v) {
    var dayNo = G.morning ? G.morning.round : G.round;
    var head = bar('Day ' + dayNo + ' · Vote'), note = '<div id="onNote">' + onNoteHtml() + '</div>';
    if (!v.me.alive) return head + '<h2>The town is voting</h2>' + onWait('You are dead, so you do not vote.') + note;
    if (v.done) return head + '<h2>Your vote is in</h2>' + onWait('Wait for the others.') + note;
    return head + '<h2>' + nm(v.you) + ', who should be eliminated?</h2><p class="muted">Your vote is private.</p>' +
      choiceList(v.vote.options, ui.sel, 'Abstain') + '<div class="grow"></div><div class="sticky">' +
      btn('Cast vote', 'onVote', 'primary', ui.sel === undefined ? 'disabled' : '') + '</div>' + note;
  };

  function onTotals(v) {
    var c = v.last && v.last.counts;
    if (!c) return '';
    return '<div class="panel"><h3>The votes</h3>' + (c.length ? tallyBars(c) : '<p class="muted">Everyone abstained.</p>') + '</div>';
  }

  onPhase.tiebreak = function (v) {
    var dayNo = G.morning ? G.morning.round : G.round;
    var html = bar('Day ' + dayNo + ' · Vote') + onTotals(v) + '<div id="onNote">' + onNoteHtml() + '</div><div class="grow"></div>';
    if (!onMayor(v)) return html + '<p class="center">It is a tie. ' + nm(G.mayorId) + ', the mayor, decides.</p>';
    return html + '<p class="center">It is a tie. Mayor, choose who is eliminated.</p>' +
      v.last.top.map(function (id) { return btn(nm(id), 'onTie', '', 'data-id="' + id + '"'); }).join('') +
      btn('Nobody is eliminated', 'onTie', '', 'data-id="none"');
  };

  onPhase.voteResult = function (v) {
    var out = v.last.out, boss = onMayor(v);
    var html = bar('Day ' + (G.round - 1) + ' ends') + (boss ? '<h3>Mayor, read this aloud</h3>' + onStories(v, 0, 1) : '');
    if (out === null) {
      html += '<div class="panel result"><div class="glyph" aria-hidden="true">🤝</div><div class="big">' + (v.last.rested ? 'The day ended without a vote' : 'Nobody was eliminated') + '</div></div>';
    } else {
      html += '<div class="panel result"><div class="glyph" aria-hidden="true">⚖️</div><div class="big">' + nm(out) + ' was voted out</div><div class="stamp">Voted out</div>' +
        (G.settings.revealOnDeath && P(out).role ? '<p>' + nm(out) + ' was <strong class="role-' + P(out).role + '">' + esc(article(role(out).name)) + '</strong>.</p>' : '') + '</div>';
    }
    html += onTotals(v) + '<div class="grow"></div>';
    if (!boss) return html + '<p class="center muted">The mayor moves the game on.</p>';
    return html + (G.ending ? '' : '<h3>Then read this aloud</h3>' + onStories(v, 1)) +
      btn(G.ending ? 'See how the game ended' : 'Begin night ' + G.round, 'onNext', 'primary');
  };

  onPhase.over = function (v) {
    var town = G.winner === 'town';
    var title = town ? 'The town wins' : G.winner === 'nobody' ? 'The town loses' : 'The mafia win';
    var why = G.winner === 'nobody' ? 'The mafia were already gone, and the town voted out one of its own.'
      : !town ? 'The mafia now equal or outnumber the town.'
      : G.settings.hiddenEnd ? 'The mafia were all gone, and the town let the day pass in peace.'
      : 'Every mafia member has been eliminated.';
    return '<div class="hero"><div class="tag">Game over</div><h1 class="' + (town ? 'role-doctor' : 'role-mafia') + '">' + title + '</h1><div class="stamp">Case closed</div></div>' +
      (onMayor(v) ? '<h3>Mayor, read this aloud</h3>' + onStories(v) : '') +
      '<p class="center muted">' + why + '</p>' +
      '<div class="panel"><table class="roster">' + G.players.map(function (p) {
        return '<tr class="' + (p.alive ? '' : 'dead') + '"><td>' + esc(p.name) + (p.id === G.mayorId ? ' ★' : '') +
          '</td><td class="role-' + p.role + '">' + esc(M.ROLES[p.role].name) + '</td></tr>';
      }).join('') + '</table></div>' +
      '<p class="small muted center">★ mayor · crossed out = dead</p><div class="grow"></div>' +
      (v.host ? btn('Play again in this room', 'onAgain', 'primary') : '<p class="center muted">The host can start another game in this room.</p>') +
      btn('Leave the room', 'quit');
  };

  screens.online = function () {
    var v = O.v;
    if (!v) {
      return '<div class="bar"><span class="phase">Room ' + esc(O.code) + '</span><button class="link" data-act="onCancel">Cancel</button></div>' +
        onWait('Connecting to the room…') + '<div id="onNote">' + onNoteHtml() + '</div>';
    }
    return onPhase[v.phase](v);
  };

  /* After drawing an online screen: hook up whatever it shows. */
  function onBind() {
    var v = O.v;
    if (!v) return;
    if (document.getElementById('hold')) bindHold();
    if (document.getElementById('pad')) bindPad();
    if (document.getElementById('spiritGo')) {
      bindFields();
      var tickOn = function () {
        var el = document.getElementById('spiritGo');
        var left = Math.ceil((O.spiritEnd - Date.now()) / 1000);
        if (left > 0) { if (el) el.textContent = left; } else if (ui.screen === 'online') render();
      };
      tickOn();
      timerHandle = setInterval(tickOn, 250);
    }
  }

  var onActions = {
    onStartScreen: function () { O.err = ''; go('onStart'); },
    onHost: function () {
      var name = (document.getElementById('onName').value || '').trim();
      if (!name) { O.err = 'Enter your name first.'; return render(); }
      O.name = name; O.err = ''; O.busy = true; render();
      fetch(SERVER + '/room', { method: 'POST' }).then(function (r) { return r.json(); }).then(function (d) {
        O.busy = false;
        if (!d.code) throw new Error(d.error || 'The room could not be made.');
        onConnect(d.code, name, onToken());
      }).catch(function (e) {
        O.busy = false;
        O.err = e && e.message && !/fetch|network/i.test(e.message) ? e.message : 'Could not reach the room server. Check your connection.';
        if (ui.screen === 'onStart') render();
      });
    },
    onJoin: function () {
      var name = (document.getElementById('onName').value || '').trim();
      var code = (document.getElementById('onCode').value || '').toUpperCase().replace(/[^A-Z]/g, '');
      O.name = name;
      if (!name) { O.err = 'Enter your name first.'; return render(); }
      if (code.length !== 4) { O.err = 'A room code is four letters.'; return render(); }
      onConnect(code, name, onSaved && onSaved.code === code && onSaved.name === name ? onSaved.token : onToken());
    },
    onRejoin: function () { onConnect(onSaved.code, onSaved.name, onSaved.token); },
    onCancel: function () { onDrop(); go('onStart'); },
    onMode: function (d) { onSend({ t: 'setup', patch: { countsMode: d.v } }); },
    onStep: function (d) {
      var c = {}, cur = O.v.lobby.setup.counts;
      for (var k in cur) c[k] = cur[k];
      c[d.role] = Math.max(d.role === 'mafia' ? 1 : 0, c[d.role] + Number(d.d));
      onSend({ t: 'setup', patch: { counts: c } });
    },
    onStartGame: function () { onSend({ t: 'start' }); },
    onReady: function () { onSend({ t: 'ready' }); },
    onNext: function () { onSend({ t: 'next' }); },
    onSkip: function (d) { onSend({ t: 'skip', id: Number(d.id) }); },
    onGhost: function () {
      var input = document.getElementById('ghostText');
      if (onSend({ t: 'ghost', message: input ? input.value : padStrokes })) padStrokes = [];
    },
    onGhostSkip: function () { if (onSend({ t: 'ghost', message: null })) padStrokes = []; },
    onRank: function (d) {
      var id = Number(d.id), list = (ui.rank || []).slice(), at = list.indexOf(id);
      if (at !== -1) list.splice(at, 1);
      else if (list.length < O.v.night.need) list.push(id);
      ui.rank = list;
      render();
    },
    onPick: function () {
      var need = O.v.night.need;
      onSend({ t: 'pick', picks: !need ? [] : G.settings.rank ? (ui.rank || []) : [ui.sel] });
    },
    onCallVote: function () { onSend({ t: 'callVote' }); },
    onRest: function () { onSend({ t: 'restDay' }); },
    onVote: function () { onSend({ t: 'vote', id: ui.sel === 'none' ? null : ui.sel }); },
    onTie: function (d) { onSend({ t: 'tiebreak', id: d.id === 'none' ? null : Number(d.id) }); },
    onAgain: function () { onSend({ t: 'again' }); }
  };
  for (var onKey in onActions) actions[onKey] = onActions[onKey];

  // Keep the connection honest: a phone that slept may hold a dead socket.
  setInterval(function () { if (O.want && O.ws && O.ws.readyState === 1) O.ws.send('ping'); }, 25000);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && O.want && (!O.ws || O.ws.readyState > 1)) onOpen();
  });

  /* ---------- render and events ---------- */

  function render() {
    if (timerHandle) { clearInterval(timerHandle); timerHandle = null; }
    if (floatHandle) { cancelAnimationFrame(floatHandle); floatHandle = null; }
    app.innerHTML = screens[ui.screen]();
    document.body.dataset.skin = prefs.skin;
    var themed = ui.screen === 'confirm' ? ui.back.screen : ui.screen;
    document.body.dataset.theme = (themed === 'online' ? ONLINE_THEME[O.v ? O.v.phase : ''] : THEME[themed]) || 'base';
    if (ui.screen !== lastScreen) { window.scrollTo(0, 0); lastScreen = ui.screen; }
    persistGame();

    if (ui.screen === 'online') onBind();
    if (ui.screen === 'reveal') bindHold();
    if (ui.screen === 'ghostWrite' && document.getElementById('pad')) bindPad();
    if (ui.screen === 'spirits') { bindFields(); tickSpirit(); timerHandle = setInterval(tickSpirit, 250); }
    if (ui.screen === 'day' && ui.timerEnd) { tick(); timerHandle = setInterval(tick, 250); }
  }

  function bindHold() {
    var pad = document.getElementById('hold');
    var done = document.getElementById('revealDone');
    function show(e) {
      if (e.pointerId !== undefined && pad.setPointerCapture) {
        try { pad.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      }
      pad.classList.add('showing');
      if (done) done.disabled = false;
    }
    function hide() { pad.classList.remove('showing'); }
    pad.addEventListener('pointerdown', show);
    pad.addEventListener('pointerup', hide);
    pad.addEventListener('pointercancel', hide);
    pad.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    pad.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); show(e); } });
    pad.addEventListener('keyup', hide);
    pad.addEventListener('blur', hide);
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    var fn = actions[el.dataset.act];
    if (fn) fn(el.dataset);
  });

  document.addEventListener('submit', function (e) {
    if (e.target.id !== 'addForm') return;
    e.preventDefault();
    addName(document.getElementById('addName').value);
  });

  document.addEventListener('change', function (e) {
    var el = e.target;
    if (el.dataset.set) {
      var key = el.dataset.set;
      if (el.type === 'checkbox') prefs.settings[key] = el.checked;
      else prefs.settings[key] = (key === 'timer' || key === 'ghostClarity') ? Number(el.value) : el.value;
      savePrefs();
    } else if (el.dataset.on) {
      var on = el.dataset.on, val = el.type === 'checkbox' ? el.checked : on === 's.ghostClarity' ? Number(el.value) : el.value, patch = {};
      if (on.indexOf('s.') === 0) { patch.settings = {}; patch.settings[on.slice(2)] = val; } else patch[on] = val;
      onSend({ t: 'setup', patch: patch });
    } else if (el.dataset.pref) {
      prefs[el.dataset.pref] = el.checked;
      savePrefs();
      render();
    }
  });

  // Hide anything private if the app is put in the background mid-turn.
  document.addEventListener('visibilitychange', function () {
    var pad = document.getElementById('hold');
    if (document.hidden && pad) pad.classList.remove('showing');
  });

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline use is optional */ });
    });
  }

  render();
})();
