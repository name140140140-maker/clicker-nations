(function () {
  var tg = window.Telegram && window.Telegram.WebApp;
  if (tg) { try { tg.ready(); tg.expand(); } catch (e) {} }
  var user = tg && tg.initDataUnsafe && tg.initDataUnsafe.user;

  var SB = 'https://zrpwgavfploiaqrqpcvv.supabase.co';
  var KEY = 'sb_publishable_Kp13ZD0NtWypUYegahB35g_X2nOWmzn';

  var app = document.getElementById('app');
  var cleanup = null;

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a) { return a.map(function (x) { return [Math.random(), x]; }).sort(function (p, q) { return p[0] - q[0]; }).map(function (p) { return p[1]; }); }
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('bal_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('bal_' + k, JSON.stringify(v)); } catch (e) {} }
  };
  function show(fn) { if (cleanup) { cleanup(); cleanup = null; } fn(); }

  /* ---------- Поганий синтезатор ---------- */
  var ctx = null;
  var VOW = { 'а': [800, 1200], 'о': [500, 900], 'у': [320, 800], 'е': [550, 1800], 'и': [400, 1500], 'і': [300, 2200], 'я': [800, 1500], 'ю': [330, 1100], 'є': [550, 1800], 'ї': [300, 2200] };
  var SON = 'мнлрвй';
  function say(text, bad) {
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
    } catch (e) { return; }
    var j = (bad == null ? 6 : bad) / 10, base = 110;
    var out = ctx.createGain(); out.gain.value = 0.5;
    var crush = ctx.createWaveShaper(), lv = Math.max(3, Math.round(40 - j * 36)), c = new Float32Array(1024);
    for (var i = 0; i < 1024; i++) c[i] = Math.round((i / 1023 * 2 - 1) * lv) / lv;
    crush.curve = c; out.connect(crush); crush.connect(ctx.destination);
    var t = ctx.currentTime + 0.05;
    text.toLowerCase().split('').forEach(function (ch) {
      if (ch === 'ь' || ch === "'" || ch === '’') return;
      var dur = rnd(0.09, 0.17);
      if (VOW[ch]) {
        var o = ctx.createOscillator(); o.type = 'sawtooth';
        var f0 = base * (1 + rnd(-0.5, 0.8) * j);
        o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * (1 + rnd(-0.4, 0.4) * j), t + dur);
        var g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.9, t + 0.015); g.gain.linearRampToValueAtTime(0.0001, t + dur);
        VOW[ch].forEach(function (fr) {
          var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 6; bp.frequency.value = fr * (1 + rnd(-0.25, 0.25) * j);
          o.connect(bp); bp.connect(g);
        });
        g.connect(out); o.start(t); o.stop(t + dur + 0.02); t += dur;
      } else if (SON.indexOf(ch) >= 0) {
        var s = ctx.createOscillator(); s.type = 'square'; s.frequency.value = base * rnd(0.8, 1.3);
        var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
        var g2 = ctx.createGain(); g2.gain.setValueAtTime(0.4, t); g2.gain.linearRampToValueAtTime(0.0001, t + dur);
        s.connect(lp); lp.connect(g2); g2.connect(out); s.start(t); s.stop(t + dur + 0.02); t += dur * 0.8;
      } else if (/[а-яіїєґ]/.test(ch)) {
        var d = dur * 0.55, buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * d), ctx.sampleRate), arr = buf.getChannelData(0);
        for (var k = 0; k < arr.length; k++) arr[k] = Math.random() * 2 - 1;
        var src = ctx.createBufferSource(); src.buffer = buf;
        var bp2 = ctx.createBiquadFilter(); bp2.type = 'bandpass'; bp2.Q.value = 3; bp2.frequency.value = rnd(1500, 7000);
        var g3 = ctx.createGain(); g3.gain.setValueAtTime(0.5, t); g3.gain.linearRampToValueAtTime(0.0001, t + d);
        src.connect(bp2); bp2.connect(g3); g3.connect(out); src.start(t); t += d;
      } else { t += /\s/.test(ch) ? 0.1 : 0.2; }
    });
  }

  /* ---------- Таблиця рекордів (Supabase REST) ---------- */
  function saveScore(game, name, score) {
    return fetch(SB + '/rest/v1/balahan_scores', {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ game: game, player: name, tg_id: user ? user.id : null, score: score })
    }).then(function (r) { if (!r.ok) throw new Error('save'); });
  }
  function topScores(game) {
    return fetch(SB + '/rest/v1/balahan_scores?game=eq.' + game + '&select=player,score&order=score.desc&limit=10', { headers: { apikey: KEY } })
      .then(function (r) { if (!r.ok) throw new Error('load'); return r.json(); });
  }

  /* ---------- Дані ---------- */
  var GAMES = {
    diktor: { name: 'Поганий диктор', desc: 'Слухайте перекручену фразу й вгадуйте, що це було.', max: 8 },
    pravda: { name: 'Правда чи нісенітниця', desc: 'Диктор читає твердження. Повірити чи ні?', max: 10 },
    kurka: { name: 'Курка-втікачка', desc: '20 секунд ловіть курку, яка не хоче бути спійманою.', max: 99 }
  };
  var PHRASES = ['Бабця купила трактор у відпустку', 'Кіт вивчає податкове право', 'Борщ утік на південь', 'Дід запустив ракету з городу', 'Кавун склав іспит на права', 'Півень читає новини уголос', 'Холодильник заспівав оперу', 'Сусід вирощує хмари у відрі', 'Бульдозер плаче над пирогом', 'Картопля пішла в депутати', 'Мама сховала Місяць у шафу', 'Тролейбус п’є чай із вареником'];
  var FACTS = [
    ['Восьминіг має три серця', 1], ['Мед може не псуватися тисячі років', 1], ['Банани трохи радіоактивні', 1], ['Вомбати роблять кубічні какашки', 1],
    ['У равликів тисячі дрібних зубів', 1], ['Помідор із ботанічного погляду є ягодою', 1],
    ['Страуси ховають голову в пісок', 0], ['Золота рибка пам’ятає лише три секунди', 0], ['Блискавка ніколи не б’є двічі в одне місце', 0],
    ['Кити є різновидом риб', 0], ['Великий китайський мур видно з Місяця неозброєним оком', 0], ['Людина використовує лише десять відсотків мозку', 0]
  ];

  /* ---------- Екрани ---------- */
  function hub() {
    var h = '<h1>Балаган</h1><p class="sub">Абсурдні ігри. Чим гірше звучить, тим краще.</p>';
    Object.keys(GAMES).forEach(function (id) {
      var b = store.get('best_' + id, 0);
      h += '<button class="card" data-g="' + id + '"><i>рекорд: ' + b + '</i><b>' + GAMES[id].name + '</b><span>' + GAMES[id].desc + '</span></button>';
    });
    app.innerHTML = h;
    app.querySelectorAll('[data-g]').forEach(function (el) { el.onclick = function () { show(games[el.dataset.g]); }; });
  }

  function finish(game, score) {
    var best = store.get('best_' + game, 0), isBest = score > best;
    if (isBest) store.set('best_' + game, score);
    var name = store.get('name', '') || (user && user.first_name) || '';
    app.innerHTML = '<h2>' + GAMES[game].name + '</h2><div class="big">' + score + '</div><p class="sub" style="text-align:center">' + (isBest ? 'Новий особистий рекорд!' : 'Ваш рекорд: ' + best) + '</p>' +
      '<input type="text" id="nm" maxlength="24" placeholder="Ваше ім’я для таблиці" value="' + esc(name) + '" aria-label="Ім’я">' +
      '<button class="btn" id="sv">Записати в таблицю</button><div id="lb"></div>' +
      '<div class="row2"><button class="ghost" id="again">Ще раз</button><button class="ghost" id="menu">У меню</button></div>';
    var saved = false, lb = document.getElementById('lb');
    function loadTop() {
      lb.textContent = 'Завантажую таблицю…';
      topScores(game).then(function (rows) {
        if (!rows.length) { lb.textContent = 'У таблиці ще порожньо.'; return; }
        lb.innerHTML = '<ol>' + rows.map(function (r) { return '<li>' + esc(r.player) + ': <b>' + esc(r.score) + '</b></li>'; }).join('') + '</ol>';
      }).catch(function () { lb.textContent = 'Таблиця тимчасово недоступна.'; });
    }
    loadTop();
    document.getElementById('sv').onclick = function () {
      var n = document.getElementById('nm').value.trim().slice(0, 24);
      if (!n) { lb.textContent = 'Спочатку введіть ім’я.'; return; }
      if (saved) return; saved = true; store.set('name', n);
      this.disabled = true;
      saveScore(game, n, score).then(loadTop).catch(function () { saved = false; document.getElementById('sv').disabled = false; lb.textContent = 'Не вдалося записати. Спробуйте ще раз.'; });
    };
    document.getElementById('again').onclick = function () { show(games[game]); };
    document.getElementById('menu').onclick = function () { show(hub); };
  }

  function quiz(game, total, makeRound) {
    var round = 0, score = 0, dead = false;
    cleanup = function () { dead = true; };
    (function next() {
      if (dead) return;
      if (round >= total) { finish(game, score); return; }
      var r = makeRound(round);
      app.innerHTML = '<div class="bar"><span>Раунд ' + (round + 1) + ' з ' + total + '</span><span>Очки: ' + score + '</span></div>' + r.html +
        '<button class="ghost" id="menu">Вийти</button>';
      document.getElementById('menu').onclick = function () { show(hub); };
      var again = document.getElementById('again'); if (again) again.onclick = function () { say(r.speak, r.bad); };
      var done = false;
      app.querySelectorAll('[data-a]').forEach(function (b) {
        b.onclick = function () {
          if (done) return; done = true;
          var ok = r.check(b.dataset.a);
          if (ok) score++;
          b.classList.add(ok ? 'ok' : 'bad');
          if (!ok) app.querySelectorAll('[data-a]').forEach(function (x) { if (r.check(x.dataset.a)) x.classList.add('ok'); });
          round++; setTimeout(next, 1000);
        };
      });
      setTimeout(function () { say(r.speak, r.bad); }, 150);
    })();
  }

  var games = {
    diktor: function () {
      var order = shuffle(PHRASES);
      quiz('diktor', 8, function (i) {
        var target = order[i % order.length];
        var opts = shuffle([target].concat(shuffle(PHRASES.filter(function (p) { return p !== target; })).slice(0, 3)));
        return {
          speak: target, bad: 7,
          check: function (a) { return a === target; },
          html: '<button class="card say" id="again" aria-label="Послухати ще раз">🔊</button>' +
            opts.map(function (o) { return '<button class="opt" data-a="' + esc(o) + '">' + esc(o) + '</button>'; }).join('')
        };
      });
    },
    pravda: function () {
      var order = shuffle(FACTS);
      quiz('pravda', 10, function (i) {
        var f = order[i % order.length];
        return {
          speak: f[0], bad: 5,
          check: function (a) { return (a === '1') === !!f[1]; },
          html: '<div class="stmt">' + esc(f[0]) + '</div><button class="ghost" id="again">🔊 Послухати диктора</button>' +
            '<div class="row2"><button class="opt" data-a="1">Правда</button><button class="opt" data-a="0">Нісенітниця</button></div>'
        };
      });
    },
    kurka: function () {
      var score = 0, left = 20, timer;
      app.innerHTML = '<div class="bar"><span id="tl">Час: 20</span><span id="sc">Очки: 0</span></div><div id="arena"><button id="hen" aria-label="Курка">🐔</button></div><button class="ghost" id="menu" style="margin-top:12px">Вийти</button>';
      var arena = document.getElementById('arena'), hen = document.getElementById('hen');
      function move() {
        var w = arena.clientWidth - 72, h = arena.clientHeight - 72;
        hen.style.left = Math.max(0, rnd(0, w)) + 'px'; hen.style.top = Math.max(0, rnd(0, h)) + 'px';
      }
      move();
      hen.onclick = function () {
        score++; document.getElementById('sc').textContent = 'Очки: ' + score; move();
        if (score % 5 === 0) say(pick(['ко ко ко', 'кукуріку', 'пок пок пок']), 8);
      };
      timer = setInterval(function () {
        left--; document.getElementById('tl').textContent = 'Час: ' + left;
        if (left <= 0) { clearInterval(timer); cleanup = null; finish('kurka', score); }
      }, 1000);
      cleanup = function () { clearInterval(timer); };
      document.getElementById('menu').onclick = function () { show(hub); };
    }
  };

  hub();
})();
