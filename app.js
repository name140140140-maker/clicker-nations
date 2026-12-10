(function () {
  var tg = window.Telegram && window.Telegram.WebApp;
  if (tg) { try { tg.ready(); tg.expand(); } catch (e) {} }

  function $(id) { return document.getElementById(id); }
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('bal_' + k); return v === null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('bal_' + k, v); } catch (e) {} }
  };

  /* ---------- Локації ---------- */
  var ARROW = '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#ffe14d" stroke="#000" stroke-width="5"/><path d="M62 24 34 50l28 26" fill="none" stroke="#000" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var LOC = {
    living: { img: 'living', r: 736 / 552, zones: [
      { text: 'Вийти на двір', snd: 'to-yard', x: 0, y: 36, w: 19, h: 39, go: 'yard', door: 1, a: 'l' },
      { text: 'Подивитися телевізор', snd: 'tv', x: 49.5, y: 51.5, w: 8.5, h: 9.5, go: 'tv', a: 'c' },
      { text: 'Вийти на вулицю', snd: 'to-street', x: 90.5, y: 36, w: 9.5, h: 30, go: 'street', door: 1, a: 'r' }
    ] },
    yard: { img: 'yard', r: 736 / 315, zones: [
      { text: 'Повернутися в дім', snd: 'home', x: 6.5, y: 36, w: 8, h: 36, go: 'living', door: 1, a: 'l' }
    ] },
    street: { img: 'street', r: 1, zones: [
      { text: 'Повернутися в дім', snd: 'home', x: 37, y: 53, w: 7.5, h: 17, go: 'living', door: 1, a: 'c' }
    ] },
    tv: { img: 'tv', r: 736 / 414, zones: [
      { text: 'Повернутися в дім', snd: 'home', x: 2, y: 78, w: 12, h: 20, go: 'living', arrow: 1, a: 'l' }
    ] }
  };
  var SOUNDS = ['to-yard', 'to-street', 'tv', 'home', 'door'];

  /* ---------- Звук (Web Audio: миттєвий старт і стоп) ---------- */
  var ac = null, bufs = {}, cur = null;
  function initAudio() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    if (ac.state === 'suspended') ac.resume();
    SOUNDS.forEach(function (n) {
      fetch('assets/audio/' + n + '.mp3').then(function (r) { return r.arrayBuffer(); })
        .then(function (b) { return new Promise(function (res, rej) { ac.decodeAudioData(b, res, rej); }); })
        .then(function (buf) { bufs[n] = buf; }).catch(function () {});
    });
  }
  function stopSnd() {
    if (!cur) return;
    var c = cur; cur = null;
    try { c.g.gain.setTargetAtTime(0, ac.currentTime, 0.004); c.s.stop(ac.currentTime + 0.03); } catch (e) {}
  }
  function start(n) {
    if (!ac || !bufs[n]) return null;
    if (ac.state === 'suspended') ac.resume();
    var s = ac.createBufferSource(), g = ac.createGain();
    s.buffer = bufs[n]; s.connect(g); g.connect(ac.destination); s.start();
    return { s: s, g: g };
  }
  function playSnd(n) { stopSnd(); cur = start(n); }

  /* ---------- Гра ---------- */
  var stage = $('stage'), zonesEl = $('zones'), fade = $('fade');
  var loc = 'living', active = null, down = null, busy = false, paused = false, zoneEls = [];

  function render(id) {
    loc = id; active = null;
    var L = LOC[id];
    stage.style.setProperty('--r', L.r);
    $('bg').src = 'assets/img/' + L.img + '.jpg';
    zonesEl.innerHTML = ''; zoneEls = [];
    L.zones.forEach(function (z) {
      var d = document.createElement('div');
      d.className = 'zone a-' + z.a + (z.arrow ? ' arrow' : '');
      d.style.cssText = 'left:' + z.x + '%;top:' + z.y + '%;width:' + z.w + '%;height:' + z.h + '%';
      if (z.arrow) d.innerHTML = ARROW;
      var l = document.createElement('span'); l.className = 'lbl'; l.textContent = z.text; d.appendChild(l);
      zonesEl.appendChild(d); zoneEls.push(d);
    });
    $('hint').hidden = !(id === 'living' && !store.get('hint', ''));
  }

  function hit(e) {
    var r = stage.getBoundingClientRect();
    var px = (e.clientX - r.left) / r.width * 100, py = (e.clientY - r.top) / r.height * 100;
    var zs = LOC[loc].zones;
    for (var i = 0; i < zs.length; i++) {
      var z = zs[i];
      if (px >= z.x - 2 && px <= z.x + z.w + 2 && py >= z.y - 3 && py <= z.y + z.h + 3) return i;
    }
    return -1;
  }
  function setActive(i) {
    if (i === active) return;
    if (active !== null && active >= 0 && zoneEls[active]) zoneEls[active].classList.remove('on');
    stopSnd();
    active = i;
    if (i >= 0) { zoneEls[i].classList.add('on'); playSnd(LOC[loc].zones[i].snd); }
  }

  function go(z) {
    busy = true; setActive(-1);
    store.set('hint', '1'); $('hint').hidden = true;
    if (z.door) cur = start('door');
    fade.classList.add('on');
    setTimeout(function () {
      render(z.go);
      setTimeout(function () {
        fade.classList.remove('on');
        setTimeout(function () { busy = false; }, 350);
      }, 200);
    }, 380);
  }

  stage.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  stage.addEventListener('pointerdown', function (e) {
    if (busy || paused) return;
    initAudio();
    if (e.pointerType !== 'mouse') { try { stage.setPointerCapture(e.pointerId); } catch (x) {} }
    down = { t: Date.now(), x: e.clientX, y: e.clientY, moved: false };
    setActive(hit(e));
  });
  stage.addEventListener('pointermove', function (e) {
    if (busy || paused) return;
    if (down) {
      if (Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y) > 12) down.moved = true;
      setActive(hit(e));
    } else if (e.pointerType === 'mouse') setActive(hit(e));
  });
  stage.addEventListener('pointerup', function (e) {
    if (busy || paused) return;
    var tap = down && !down.moved && Date.now() - down.t < 300, i = active;
    down = null;
    if (tap && i >= 0) { go(LOC[loc].zones[i]); return; }
    setActive(e.pointerType === 'mouse' ? hit(e) : -1);
  });
  function cancel() { down = null; setActive(-1); }
  stage.addEventListener('pointercancel', cancel);
  stage.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') cancel(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) cancel(); });

  /* ---------- Нікнейм і налаштування ---------- */
  function cleanName(v) { return v.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 16); }
  var nick = store.get('name', '') || (tg && tg.initDataUnsafe && tg.initDataUnsafe.user && cleanName(tg.initDataUnsafe.user.first_name || '')) || '';
  $('nick').value = nick;

  function begin() {
    $('who').textContent = nick;
    $('start').hidden = true; $('game').hidden = false;
    render('living');
  }
  $('play').onclick = function () {
    var n = cleanName($('nick').value);
    if (!n) { $('err').textContent = 'Введіть нікнейм.'; return; }
    nick = n; store.set('name', n); initAudio(); begin();
  };
  $('nick').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('play').click(); });

  $('gear').onclick = function () {
    cancel(); paused = true; $('nick2').value = nick; $('err2').textContent = '';
    $('settings').hidden = false;
  };
  $('close').onclick = function () { $('settings').hidden = true; paused = false; };
  $('save').onclick = function () {
    var n = cleanName($('nick2').value);
    if (!n) { $('err2').textContent = 'Нікнейм не може бути порожнім.'; return; }
    nick = n; store.set('name', n); $('who').textContent = n;
    $('settings').hidden = true; paused = false;
  };
})();
