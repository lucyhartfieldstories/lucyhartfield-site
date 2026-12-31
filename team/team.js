/* Lucy Hartfield street team front end. Talks to the Google Apps Script web app at API_URL. */
(function () {
  'use strict';

  // Paste the Apps Script web app URL here (ends in /exec).
  var API_URL = 'https://lucy-street-team.lucyhartfieldstories.workers.dev/api';
  var TEAM_HANDLE = 'lucyhartfieldteam';
  var ML_URL = 'https://assets.mailerlite.com/jsonp/2654190/forms/199364718873282166/subscribe';

  if (window.LH_TEAM_API) API_URL = window.LH_TEAM_API; // local testing override

  /* ---------- small helpers ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function store(key, val) {
    try {
      if (val === undefined) { var v = localStorage.getItem(key); return v ? JSON.parse(v) : null; }
      if (val === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(val));
    } catch (e) { return null; }
    return val;
  }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }
  function hearts(n) { return plural(n, 'heart'); }

  // Apps Script sleeps when idle, so the first request can take 20-30s.
  // Read-only calls retry once on a timeout; writes (log, rsvp) never auto-retry
  // so nothing gets submitted twice.
  var RETRYABLE = { me: 1, resend: 0 };
  function fetchJson(url, opts, ms) {
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, ms) : null;
    if (ctl) opts.signal = ctl.signal;
    return fetch(url, opts)
      .then(function (r) { if (timer) clearTimeout(timer); return r.json(); }, function (e) { if (timer) clearTimeout(timer); throw e; });
  }
  function wakeNotice(on) {
    var n = document.getElementById('st-wake');
    if (on && !n) {
      n = document.createElement('p'); n.id = 'st-wake'; n.className = 'st-fine'; n.setAttribute('role', 'status');
      n.style.cssText = 'text-align:center;margin:.75rem 0';
      n.textContent = 'Waking up the team server. This can take a few extra seconds\u2026';
      var host = document.querySelector('#st-log, #st-seat, main'); if (host) host.insertBefore(n, host.firstChild);
    } else if (!on && n) n.remove();
  }
  function api(action, payload) {
    if (!API_URL) return Promise.resolve({ ok: false, error: 'The street team opens very soon. Join the newsletter and you\'ll be the first to know!' });
    var body = JSON.stringify(Object.assign({ action: action }, payload || {}));
    var opts = function () { return { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body, redirect: 'follow' }; };
    var fail = { ok: false, error: 'The team server is taking longer than usual. Give it a moment and try again.' };
    var first = fetchJson(API_URL, opts(), action === 'log' ? 60000 : 25000);
    if (!RETRYABLE[action]) return first.catch(function () { return fail; });
    return first.catch(function () {
      wakeNotice(true);
      return fetchJson(API_URL, opts(), 45000).then(function (r) { wakeNotice(false); return r; }, function () { wakeNotice(false); return fail; });
    });
  }
  function apiGet(action) {
    if (!API_URL) return Promise.resolve({ ok: false });
    var sep = API_URL.indexOf('?') === -1 ? '?' : '&';
    var url = API_URL + sep + 'action=' + encodeURIComponent(action);
    return fetchJson(url, { redirect: 'follow' }, 25000)
      .catch(function () { return fetchJson(url, { redirect: 'follow' }, 45000); })
      .catch(function () { return { ok: false }; });
  }
  function showMsg(el, text, kind) {
    if (!el) return;
    el.textContent = text;
    el.className = 'st-msg st-show ' + (kind === 'ok' ? 'st-ok' : 'st-err');
    el.setAttribute('role', kind === 'ok' ? 'status' : 'alert');
  }
  function hideMsg(el) { if (el) el.className = 'st-msg'; }
  /* Sections above (team totals, giving week, dashboard) appear after the page loads and push
     everything down, so a link like /team/#rsvp would land mid-page. Keep the target in view
     while the page settles, and stop as soon as the reader scrolls or taps. */
  (function holdHash() {
    var id = location.hash.slice(1);
    if (!id || !/^[\w-]+$/.test(id) || !window.ResizeObserver) return;
    var stop = false, quit = function () { stop = true; ro.disconnect(); };
    var snap = function () {
      var el = document.getElementById(id);
      if (stop || !el || el.hidden) return;
      var top = el.getBoundingClientRect().top;
      if (Math.abs(top) > 2) el.scrollIntoView({ block: 'start' });
    };
    var ro = new ResizeObserver(snap);
    ro.observe(document.body);
    ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (ev) { window.addEventListener(ev, quit, { once: true, passive: true }); });
    setTimeout(quit, 4000);
  })();

  function busy(btn, on) { if (btn) { btn.disabled = !!on; btn.setAttribute('aria-busy', on ? 'true' : 'false'); } }

  function burst(x, y, n) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (var i = 0; i < (n || 14); i++) {
      var s = document.createElement('span');
      s.className = 'st-burst';
      s.textContent = '♥';
      var a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 110;
      s.style.left = x + 'px'; s.style.top = y + 'px';
      s.style.setProperty('--dx', Math.cos(a) * d + 'px');
      s.style.setProperty('--dy', Math.sin(a) * d - 40 + 'px');
      s.style.setProperty('--rot', (Math.random() * 80 - 40) + 'deg');
      s.style.fontSize = (0.9 + Math.random() * 1.1) + 'rem';
      document.body.appendChild(s);
      setTimeout(function (el) { return function () { el.remove(); }; }(s), 1200);
    }
  }
  function burstFrom(el) {
    if (!el) return;
    var r = el.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, 18);
  }

  function copyText(text, btn) {
    function done() { if (btn) { var t = btn.textContent; btn.textContent = 'Copied!'; setTimeout(function () { btn.textContent = t; }, 1600); } }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, done);
    else { var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} ta.remove(); done(); }
  }

  /* ---------- referral capture (any team page) ---------- */
  (function () {
    try {
      var ref = new URLSearchParams(location.search).get('ref');
      if (ref && /^[A-Za-z]{2,10}-\d{4}$/.test(ref)) store('lh_team_ref', ref.toUpperCase());
    } catch (e) {}
  })();

  function creds() { return store('lh_team'); }
  function cachedMe(c) { var x = store('lh_me_' + c.code); return x && x.ok ? x : null; }
  function saveMe(c, me) { if (me && me.ok) store('lh_me_' + c.code, me); }
  function cachedTasks() { var x = store('lh_tasks'); return x && x.ok ? x : null; }
  function saveCreds(c) { store('lh_team', c); }
  function signOut() { var c = creds(); if (c) store('lh_me_' + c.code, null); store('lh_team', null); location.reload(); }

  // Instagram's, Facebook's and TikTok's built-in browsers on Android often return nothing when a picker allows several pictures at once.
  var IN_APP = /Instagram|FBAN|FBAV|FB_IAB|musical_ly|Bytedance/i.test(navigator.userAgent || '');
  var MAX_SHOTS = 7;
  var TALLY_SECTION = 'Something good'; // kindness past its cap can still be logged for the tally (no hearts) // screenshots per log on "how many" tasks (the server checks this too)

  /* ---------- times written in Central, shown in the reader's own time zone ---------- */
  function localizeTimes(text) {
    text = String(text || '');
    if (!/ Central\b/.test(text) || !window.Intl) return text;
    var diff;
    try {
      var now = new Date();
      var wall = function (tz) {
        var p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(now);
        var g = function (k) { return +(p.filter(function (x) { return x.type === k; })[0] || {}).value; };
        return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute'));
      };
      diff = Math.round((wall(Intl.DateTimeFormat().resolvedOptions().timeZone) - wall('America/Chicago')) / 60000);
    } catch (e) { return text; }
    if (!diff) return text;
    return text.replace(/((?:\d{1,2}(?::\d{2})? ?[ap]\.m\.(?:,? (?:and )?)?)+) Central\b/g, function (all, times) {
      return times.replace(/(\d{1,2})(?::(\d{2}))? ?([ap])\.m\./g, function (x, h, mm, ap) {
        var mins = ((+h % 12) + (ap === 'p' ? 12 : 0)) * 60 + (+mm || 0) + diff;
        mins = ((mins % 1440) + 1440) % 1440;
        var H = Math.floor(mins / 60), M = mins % 60, h12 = H % 12 || 12;
        return h12 + (M ? ':' + (M < 10 ? '0' : '') + M : '') + ' ' + (H < 12 ? 'a.m.' : 'p.m.');
      }) + ' your time';
    });
  }

  /* ---------- image compression (also strips EXIF/GPS) ---------- */
  function compressImage(file) {
    return new Promise(function (resolve, reject) {
      // Some in-app browsers (Instagram, Facebook) hand over pictures with no type, so only turn away things that are clearly not images.
      if (!file || (file.type && !/^image\//.test(file.type))) { reject(new Error('Please choose an image.')); return; }
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('We couldn\'t read that image.')); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('We couldn\'t open that image. Try a PNG or JPG screenshot.')); };
        img.onload = function () {
          var max = 1280, w = img.naturalWidth, h = img.naturalHeight;
          var scale = Math.min(1, max / Math.max(w, h));
          var c = document.createElement('canvas');
          c.width = Math.round(w * scale); c.height = Math.round(h * scale);
          var ctx = c.getContext('2d');
          ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          var url = c.toDataURL('image/jpeg', 0.75);
          resolve({ mime: 'image/jpeg', data: url.split(',')[1], preview: url });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* ---------- MailerLite (newsletter) ---------- */
  function subscribeNewsletter(name, email) {
    try {
      var fd = new FormData();
      fd.append('fields[name]', name);
      fd.append('fields[email]', email);
      fd.append('ml-submit', '1');
      fd.append('anticsrf', 'true');
      fetch(ML_URL, { method: 'POST', mode: 'no-cors', body: fd }).catch(function () {});
    } catch (e) {}
  }

  /* ---------- copy for caps ---------- */
  function capText(t) {
    if (t.capGroup === 'good') return 'Shared: 4 good deeds a month';
    if (t.capGroup === 'creator') return 'Shared: 5 posts or videos a month';
    var each = t.unit === 'count' ? 'each' : '';
    if (t.period === 'once') return 'Once';
    if (t.period === 'week') return 'Up to ' + t.max + ' a week';
    if (t.period === 'month') return 'Up to ' + t.max + ' a month';
    if (t.period === 'total') return t.max ? 'Up to ' + t.max + ' total' : 'No limit';
    return each;
  }
  function ptsText(t) { return t.unit === 'count' ? t.hearts + (t.id === 'volunteer_hours' ? ' an hour' : ' each') : '+' + t.hearts; }


  /* ---------- countdowns (dates live on the sheet's Settings tab) ---------- */
  var DEADLINE_NAMES = { saveTheDate: 'Save the Date', saveYourSeat: 'Save Your Seat' };
  function timeLeft(ms) {
    if (!ms) return { text: 'Date announced soon', state: 'tbd' };
    var d = ms - Date.now();
    if (d <= 0) return { text: 'Closed', state: 'closed' };
    var days = Math.floor(d / 86400000), hrs = Math.floor(d % 86400000 / 3600000), mins = Math.floor(d % 3600000 / 60000);
    if (days >= 2) return { text: days + ' days left', state: days <= 7 ? 'soon' : 'open', days: days };
    return { text: (days ? days + 'd ' : '') + hrs + 'h ' + mins + 'm left', state: 'soon', days: days };
  }
  var cdData = null, cdTimer = null;
  function fillCountdowns(deadlines) {
    if (deadlines) cdData = deadlines;
    if (!cdData) return;
    $all('[data-deadline]').forEach(function (el) {
      var t = timeLeft(cdData[el.getAttribute('data-deadline')]);
      var out = el.querySelector('[data-left]') || el;
      out.textContent = t.state === 'closed' && el.hasAttribute('data-closed') ? el.getAttribute('data-closed') : t.text;
      el.classList.toggle('st-urgent', t.state === 'soon');
      el.classList.toggle('st-tbd', t.state === 'tbd');
    });
    if (!cdTimer) cdTimer = setInterval(function () { fillCountdowns(); }, 30000);
  }
  function nextDeadline(dl) {
    var now = Date.now();
    if (dl && dl.saveTheDate && dl.saveTheDate > now) return 'saveTheDate';
    if (dl && dl.saveYourSeat && dl.saveYourSeat > now) return 'saveYourSeat';
    return dl && !dl.saveTheDate ? 'saveTheDate' : 'saveYourSeat';
  }


  /* ---------- "Good we've put into the world" tally ---------- */
  var lastGood = null; // team-wide good things, kept for the share card
  function renderGood(g) {
    if (!g || !g.acts) return;
    lastGood = g;
    var tiles = g.tiles.filter(function (x) { return x.value > 0; });
    var reach = g.countries > 1 ? 'From a wedding party in ' + plural(g.countries, 'country').replace('countrys', 'countries') + (g.states ? ' and ' + plural(g.states, 'state') : '') + '.' : '';
    var sec = $('#good');
    if (sec) {
      sec.hidden = false;
      countUp($('#st-good-total'), g.acts);
      $('#st-good-tiles').innerHTML = tiles.map(function (x) {
        return '<li><strong>' + esc(x.prefix || '') + x.value.toLocaleString('en-US') + '</strong><span>' + esc(x.label) + '</span></li>';
      }).join('');
      $('#st-good-reach').textContent = reach;
      var acts = $('#st-good-actions');
      if (acts && !acts.getAttribute('data-ready')) {
        acts.hidden = false; acts.setAttribute('data-ready', '1');
        $('#st-good-post').addEventListener('click', function (e) { shareTeamGood(false, e.currentTarget); });
        $('#st-good-story').addEventListener('click', function (e) { shareTeamGood(true, e.currentTarget); });
      }
      // The section is hidden until the numbers arrive, so a link to #good can't scroll there on its own.
      if (location.hash === '#good') setTimeout(function () { sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
    }
    var strip = $('#st-good-strip');
    if (strip) {
      var top = g.tiles.filter(function (x) { return x.value > 0; }).slice(0, 2); // the tally arrives in display order, most tangible first
      strip.hidden = false;
      strip.innerHTML = '<span class="st-good-heart" aria-hidden="true">♥</span><p><strong>Together we\'ve put ' + g.acts.toLocaleString('en-US') + ' good things into the world.</strong> ' +
        top.map(function (x) { return esc(x.prefix || '') + x.value.toLocaleString('en-US') + ' ' + esc(x.label); }).join(' &middot; ') +
        ' &middot; <a href="/kindness/#good">See it all</a></p>';
    }
  }

  /* ---------- giving week (team-wide donation meter) ---------- */
  function renderGiving(g) {
    if (!g) return;
    var pct = Math.min(100, g.raised / g.cap * 100);
    var need = 100 - (g.hearts % 100);
    var line = g.state === 'soon' ? 'Starts ' + fmtStamp(g.start) + '. For every 100 hearts the whole team earns that week, I\'ll donate $' + g.rate + ' to ' + g.charity + ', up to $' + g.cap + '.'
      : g.state === 'live' ? 'For every 100 hearts the whole team earns this week, I\'m donating $' + g.rate + ' to ' + g.charity + ', up to $' + g.cap + '. Every task you log counts.'
      : 'Thank you! Together we raised $' + g.raised + ' for ' + g.charity + '.';
    var sub = g.state === 'live' ? (g.raised >= g.cap ? 'We hit the cap! Thank you!' : g.hearts + ' team hearts so far &middot; ' + need + ' more for the next $' + g.rate + ' &middot; ends ' + fmtStamp(g.end))
      : g.state === 'soon' ? 'Get ready!' : g.hearts + ' team hearts';
    var sec = $('#giving');
    if (sec) {
      sec.hidden = false;
      $('#st-give-p').textContent = line;
      $('#st-give-raised').textContent = '$' + g.raised;
      $('#st-give-cap').textContent = ' of $' + g.cap;
      $('#st-give-sub').innerHTML = sub;
      setTimeout(function () { $('#st-give-fill').style.width = pct + '%'; }, 100);
    }
    var slot = $('#st-give-panel');
    if (slot) {
      slot.hidden = false;
      slot.innerHTML = '<h2>💝 Giving week</h2><p>' + esc(line) + '</p><p class="st-give-big" style="text-align:left"><span>$' + g.raised + '</span><small> of $' + g.cap + '</small></p>' +
        '<div class="st-bar"><span style="width:' + pct + '%"></span></div><p class="st-fine" style="margin-top:.5rem">' + sub + '</p>';
    }
  }
  function fmtStamp(ms) {
    var d = new Date(ms);
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'America/Chicago' });
  }

  /* ---------- Lila's to-do list: show a preview, unfold on request ---------- */
  function foldTodo() {
    var body = $('#st-clip-body'), btn = $('#st-clip-more');
    if (!body || !btn) return;
    var n = $all('li.st-task', body).length;
    var label = 'See all ' + n + ' ways to earn hearts';
    body.classList.add('st-folded');
    btn.hidden = false;
    btn.textContent = label;
    btn.addEventListener('click', function () {
      var open = body.classList.toggle('st-folded') === false;
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.textContent = open ? 'Fold the list back up' : label;
      if (!open) $('#todo').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  /* ================= PUBLIC GOOD THINGS PAGE ================= */
  /* ---------- kindness board (post-it notes) ---------- */
  var PIN_COLORS = [['yellow', 'Yellow'], ['pink', 'Pink'], ['green', 'Green'], ['blue', 'Blue'], ['peach', 'Peach']];
  function pinField(state) {
    var nm = state.me && state.me.member ? (state.me.member.displayName || state.me.member.firstName) : '';
    return '<div class="st-field st-pinbox"><label for="lg-board">Pin what you did to the kindness board <span class="st-hint">(optional)</span></label>' +
      '<p class="st-fine" style="margin:0 0 .5rem">Tell everyone the good thing you just did, in a line or two. It goes up on the <a href="/kindness/#board" target="_blank">kindness board</a> for everyone to see, so leave out names, places, and anything private.</p>' +
      '<textarea id="lg-board" name="board" maxlength="200" rows="3" placeholder="Example: Paid for the coffee of the person behind me"></textarea>' +
      '<button type="button" class="st-linkbtn" id="lg-board-copy" hidden>Use what I wrote above</button>' +
      '<div class="st-pinopts"><div class="st-swatches" role="radiogroup" aria-label="Note color">' +
      PIN_COLORS.map(function (c, i) { return '<label class="st-swatch st-pn-' + c[0] + '"><input type="radio" name="pincolor" value="' + c[0] + '"' + (i === 0 ? ' checked' : '') + '><span class="st-sr">' + c[1] + '</span></label>'; }).join('') +
      '</div><span class="st-fine" id="lg-board-n">200 left</span></div>' +
      (nm ? '<label class="st-check"><input type="checkbox" name="pinsign" checked> Sign it as ' + esc(nm) + '</label>' : '') +
      '</div>';
  }
  function bindPin(f) {
    if (!f.board) return;
    var n = $('#lg-board-n'), box = f.board;
    var tint = function () { var c = f.querySelector('input[name=pincolor]:checked'); box.className = box.value.trim() && c ? 'st-pn-' + c.value : ''; };
    var count = function () { n.textContent = (200 - box.value.length) + ' left'; tint(); };
    box.addEventListener('input', count);
    var cp = $('#lg-board-copy'), src = f.note;
    if (cp && src) {
      var showCp = function () { cp.hidden = !src.value.trim() || !!box.value.trim(); };
      src.addEventListener('input', showCp); box.addEventListener('input', showCp);
      cp.addEventListener('click', function () { box.value = src.value.trim().replace(/\s+/g, ' ').slice(0, 200); count(); showCp(); box.focus(); });
    }
    $all('input[name=pincolor]', f).forEach(function (r) { r.addEventListener('change', tint); });
  }
  function noteTilt(id) { var h = 0; for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0; return ((Math.abs(h) % 7) - 3) * 0.9; }
  function renderNotes(res) {
    var sec = $('#board');
    if (!sec || !res || !res.ok) return;
    sec.hidden = false;
    var wall = $('#st-kboard'), more = $('#st-kboard-more'), shown = 0, notes = res.notes || [];
    $('#st-kboard-count').textContent = notes.length ? plural(notes.length, 'note') + ' and counting' : '';
    if (!notes.length) { wall.innerHTML = '<p class="st-kboard-empty">No notes yet. Log something good and be the first to pin one!</p>'; more.hidden = true; return; }
    var batch = function () {
      var next = notes.slice(shown, shown + (window.innerWidth <= 600 ? 12 : 24));
      wall.insertAdjacentHTML('beforeend', next.map(function (n) {
        return '<li class="st-pnote st-pn-' + esc(n.color) + '" style="--tilt:' + noteTilt(n.id) + 'deg"><p>' + esc(n.text) + '</p>' +
          '<span class="st-pnote-by">' + (n.name ? esc(n.name) : 'A wedding party member') + (n.date ? ' \u00b7 ' + esc(n.date) : '') + '</span></li>';
      }).join(''));
      shown += next.length;
      more.hidden = shown >= notes.length;
    };
    batch();
    more.onclick = batch;
    lastNotes = res;
    var acts = $('#st-kboard-actions');
    if (acts && !acts.getAttribute('data-ready')) {
      acts.hidden = false; acts.setAttribute('data-ready', '1');
      $('#st-kboard-post').addEventListener('click', function (e) { shareBoard(false, e.currentTarget); });
      $('#st-kboard-story').addEventListener('click', function (e) { shareBoard(true, e.currentTarget); });
    }
  }
  var lastNotes = null;
  var PN_HEX = { yellow: '#FFF1A8', pink: '#FFD3DE', green: '#D4F0C8', blue: '#CFE6F7', peach: '#FFDCC2' };
  /* The board as an Instagram post (1080x1350, 9 notes) or story (1080x1920, 12 notes). Shorter, newer notes first so they read well. */
  function drawBoard(res, story) {
    var W = 1080, H = story ? 1920 : 1350, rows = story ? 4 : 3, c = document.createElement('canvas');
    c.width = W; c.height = H;
    var x = c.getContext('2d');
    var C = { blush: '#F6D6DC', berry: '#8C2F4B', gold: '#C9A46A', ink: '#2A2440', soft: '#564E6B' };
    function rr(px, py, w, h, r) { x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r); x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath(); }
    function wrap(text, maxW) {
      var words = String(text).split(' '), lines = [], cur = '';
      words.forEach(function (w) { var t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
      if (cur) lines.push(cur);
      return lines;
    }
    var want = rows * 3, all = res.notes || [];
    var pick = all.filter(function (n) { return n.text.length <= 110; }).slice(0, want);
    if (pick.length < want) pick = pick.concat(all.filter(function (n) { return n.text.length > 110; }).slice(0, want - pick.length));
    x.fillStyle = C.blush; x.fillRect(0, 0, W, H);
    if (story) x.translate(0, 170);
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.fillStyle = C.gold; x.font = '700 30px Karla, sans-serif';
    x.fillText('THE KINDNESS BOARD'.split('').join(String.fromCharCode(8202)), W / 2, 92);
    x.font = '96px Parisienne, cursive'; var a = 'Notes ', aw = x.measureText(a).width;
    x.font = '64px Gloock, Georgia, serif'; var b = 'from the wedding party', bw = x.measureText(b).width;
    var sx = (W - aw - bw) / 2;
    x.textAlign = 'left';
    x.fillStyle = C.berry; x.font = '96px Parisienne, cursive'; x.fillText(a, sx, 190);
    x.fillStyle = C.ink; x.font = '64px Gloock, Georgia, serif'; x.fillText(b, sx + aw, 190);
    x.textAlign = 'center'; x.fillStyle = C.berry; x.font = '700 32px Karla, sans-serif';
    x.fillText(res.count.toLocaleString('en-US') + (res.count === 1 ? ' note' : ' notes') + ' and counting', W / 2, 250);
    // cork board
    var bx = 50, by = 290, bwid = 980, bh = rows * 262 + 70;
    rr(bx, by, bwid, bh, 26); x.fillStyle = '#A87A4E'; x.fill();
    rr(bx + 14, by + 14, bwid - 28, bh - 28, 16); x.fillStyle = '#C89F72'; x.fill();
    x.save(); rr(bx + 14, by + 14, bwid - 28, bh - 28, 16); x.clip();
    x.fillStyle = 'rgba(90,60,30,.16)';
    for (var dy = by + 20; dy < by + bh; dy += 16) for (var dx = bx + 20; dx < bx + bwid; dx += 16) { x.beginPath(); x.arc(dx, dy, 1.4, 0, Math.PI * 2); x.fill(); }
    x.restore();
    var nw = 280, nh = 232, gx = (bwid - 3 * nw) / 4;
    pick.forEach(function (n, i) {
      var cx = bx + gx + (i % 3) * (nw + gx) + nw / 2, cy = by + 50 + Math.floor(i / 3) * 262 + nh / 2;
      x.save(); x.translate(cx, cy); x.rotate(noteTilt(n.id) * Math.PI / 180);
      x.shadowColor = 'rgba(42,36,64,.35)'; x.shadowBlur = 14; x.shadowOffsetY = 7;
      x.fillStyle = PN_HEX[n.color] || PN_HEX.yellow; x.fillRect(-nw / 2, -nh / 2, nw, nh);
      x.shadowColor = 'transparent';
      x.textAlign = 'left'; x.fillStyle = C.ink;
      var size = 34, lines;
      do { x.font = '600 ' + size + 'px Caveat, cursive'; lines = wrap(n.text, nw - 40); size -= 2; } while (lines.length * (size + 2) * 1.05 > nh - 80 && size > 20);
      var lh = (size + 2) * 1.05;
      lines.forEach(function (l, k) { x.fillText(l, -nw / 2 + 20, -nh / 2 + 44 + k * lh); });
      x.fillStyle = C.soft; x.font = '20px Karla, sans-serif';
      x.fillText(n.name || 'A wedding party member', -nw / 2 + 20, nh / 2 - 20);
      // pin
      var g = x.createRadialGradient(-3, -nh / 2 - 3, 1, 0, -nh / 2, 12); g.addColorStop(0, '#E26A8C'); g.addColorStop(1, C.berry);
      x.fillStyle = g; x.beginPath(); x.arc(0, -nh / 2 + 2, 11, 0, Math.PI * 2); x.fill();
      x.restore();
    });
    var fy = by + bh + 95;
    x.textAlign = 'center';
    x.fillStyle = C.ink; x.font = '60px Gloock, Georgia, serif'; x.fillText('Want to pin one?', W / 2, fy);
    x.fillStyle = C.berry; x.font = '700 34px Karla, sans-serif'; x.fillText('Join Lucy\u2019s street team \u00b7 lucyhartfield.com/team', W / 2, fy + 56);
    return c;
  }
  function shareBoard(story, btn) {
    if (!lastNotes || !lastNotes.count) return;
    var ready = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('600 34px Caveat'), document.fonts.load('96px Parisienne'), document.fonts.load('64px Gloock'), document.fonts.load('700 30px Karla')]).catch(function () {}) : Promise.resolve();
    busy(btn, true);
    ready.then(function () {
      drawBoard(lastNotes, story).toBlob(function (blob) {
        busy(btn, false);
        if (blob) shareFile(blob, story ? 'kindness-board-story.png' : 'kindness-board-post.png', 'The kindness board');
      }, 'image/png');
    });
  }
  function initKindness() {
    var wt = $('#st-why-toggle');
    if (wt) wt.addEventListener('click', function () { $('#why').classList.add('open'); wt.setAttribute('aria-expanded', 'true'); });
    apiGet('tasks').then(function (t) { if (t && t.ok) renderGood(t.good); });
    if ($('#board')) apiGet('notes').then(renderNotes);
  }

  /* ================= LANDING ================= */
  function initLanding() {
    foldTodo();
    var form = $('#st-rsvp-form');
    if (!form) return;
    apiGet('tasks').then(function (t) {
      if (!t || !t.ok) return;
      fillCountdowns(t.deadlines);
      renderGiving(t.giving);
      renderGood(t.good);
      var live = {};
      t.tasks.forEach(function (x) { if (x.kind) (live[x.kind] = live[x.kind] || []).push(x.label); });
      Object.keys(live).forEach(function (k) { $all('[data-challenge="' + k + '"]').forEach(function (el) { el.textContent = 'Right now: ' + live[k].join(' · '); }); });
    });
    var msg = $('#st-rsvp-msg');
    var saved = creds();
    if (saved && saved.code) {
      var back = $('#st-welcome-back');
      if (back) {
        back.hidden = false; $('#st-wb-name').textContent = saved.firstName || 'friend';
        // members don't need the RSVP pitch up top
        ['#st-hero-actions', '#st-hero-trust'].forEach(function (sel) { var el = $(sel); if (el) el.hidden = true; });
      }
    }
    var ref = store('lh_team_ref');
    if (ref) { var rn = $('#st-ref-note'); if (rn) { rn.hidden = false; } if (form.ref) form.ref.value = ref; }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      hideMsg(msg);
      var btn = $('button[type=submit]', form);
      var data = {
        firstName: form.firstName.value.trim(),
        email: form.email.value.trim(),
        displayName: form.displayName.value.trim(),
        instagram: form.instagram.value.trim(),
        tiktok: form.tiktok.value.trim(),
        platforms: $all('input[name=platforms]:checked', form).map(function (i) { return i.value; }).join(', '),
        trope: form.trope.value.trim(),
        region: form.region.value.trim(),
        showOnBoard: form.showOnBoard.checked,
        age18: form.age18.checked,
        agree: form.agree.checked,
        website: form.website.value,
        ref: (form.ref && form.ref.value.trim().toUpperCase()) || store('lh_team_ref') || ''
      };
      if (data.ref && !/^[A-Z]{2,10}-\d{4}$/.test(data.ref)) { showMsg(msg, 'That friend code doesn\'t look quite right. It looks like CANDLE-1705. You can also leave it blank.'); form.ref.focus(); return; }
      if (!data.firstName) { showMsg(msg, 'Please add your first name.'); form.firstName.focus(); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) { showMsg(msg, 'That email doesn\'t look quite right.'); form.email.focus(); return; }
      if (!data.age18) { showMsg(msg, 'The street team is for readers 18 and older.'); return; }
      if (!data.agree) { showMsg(msg, 'Please agree to the street team rules.'); return; }
      busy(btn, true);
      api('rsvp', data).then(function (res) {
        busy(btn, false);
        if (!res.ok) { showMsg(msg, res.error || 'Something went wrong. Please try again.'); return; }
        if (form.newsletter.checked) subscribeNewsletter(data.firstName, data.email);
        saveCreds({ email: data.email.toLowerCase(), code: res.code, firstName: res.firstName });
        store('lh_team_ref', null);
        showPlaceCard(res);
      });
    });
  }

  function showPlaceCard(res) {
    var card = $('#st-rsvp-card');
    card.innerHTML =
      '<div class="st-placecard" aria-live="polite">' +
      '<span class="st-script">You\'re on the guest list!</span>' +
      '<p style="margin:.6rem 0 0">Welcome to the wedding party, ' + esc(res.firstName) + '. Here\'s your member code. We emailed it to you too.</p>' +
      '<div class="st-code" id="st-newcode">' + esc(res.code) + '</div>' +
      '<p class="st-fine">Your code is a little easter egg from the book. You\'ll know it when you read it!</p>' +
      '<p class="st-fine">You just earned your first ' + hearts(res.hearts || 0) + ' for RSVPing.</p>' +
      '<p style="margin:1.3rem 0 .2rem;font-weight:700">Bring a plus-one</p>' +
      '<p class="st-fine">Share your link. When a friend joins and logs their first task, you earn hearts.</p>' +
      '<div class="st-copy"><input readonly value="' + esc(res.refLink) + '" aria-label="Your plus-one link"><button type="button" class="st-btn st-small" id="st-copyref">Copy</button></div>' +
      '<div class="actions"><a class="st-btn" href="/team/log/">Log your first hearts</a><a class="st-btn st-line" href="/team/hearts/">See your seat</a></div>' +
      '</div>';
    $('#st-copyref').addEventListener('click', function (e) { copyText(res.refLink, e.currentTarget); });
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(function () { burstFrom($('#st-newcode')); }, 350);
  }

  /* ================= SIGN IN (log + hearts) ================= */
  function signInFlow(container, onReady) {
    var c = creds();
    if (c && c.email && c.code) { onReady(c); return; }
    container.innerHTML =
      '<div class="st-signin st-sheet">' +
      '<div class="st-sheet-top"><h2>Find your seat</h2></div>' +
      '<p class="st-help">Use the email you RSVP\'d with and the member code from your welcome email (it looks like <strong>TANK-1234</strong>).</p>' +
      '<form class="st-form" id="st-signin-form" novalidate>' +
      '<div class="st-field"><label for="si-email">Email</label><input id="si-email" name="email" type="email" autocomplete="email" required></div>' +
      '<div class="st-field"><label for="si-code">Member code</label><input id="si-code" name="code" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="TANK-1234" required></div>' +
      '<div class="st-msg" id="si-msg"></div>' +
      '<button class="st-btn st-wide" type="submit"><span class="st-spinner"></span>Find my seat</button>' +
      '<p class="st-fine" style="text-align:center">Lost your code? <button type="button" class="st-linkbtn" id="si-resend">Email it to me again</button> &middot; Not on the team yet? <a href="/team/#rsvp">RSVP here</a></p>' +
      '</form></div>';
    var f = $('#st-signin-form'), m = $('#si-msg');
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      hideMsg(m);
      var email = f.email.value.trim().toLowerCase(), code = f.code.value.trim().toUpperCase();
      if (!email || !code) { showMsg(m, 'Add your email and member code.'); return; }
      var btn = $('button[type=submit]', f);
      busy(btn, true);
      api('me', { email: email, code: code }).then(function (res) {
        busy(btn, false);
        if (!res.ok) { showMsg(m, res.error); return; }
        var cc = { email: email, code: code, firstName: res.member.firstName };
        saveCreds(cc);
        onReady(cc, res);
      });
    });
    $('#si-resend').addEventListener('click', function () {
      var email = f.email.value.trim();
      if (!email) { showMsg(m, 'Type your email above first, then tap resend.'); f.email.focus(); return; }
      api('resend', { email: email }).then(function (res) { showMsg(m, res.ok ? res.message : res.error, res.ok ? 'ok' : 'err'); });
    });
  }

  function signedBar(c, total) {
    return '<div class="st-signed"><span>Signed in as <strong>' + esc(c.firstName || c.email) + '</strong> &middot; ' + esc(c.code) + '</span>' +
      '<span class="st-total" id="st-total">' + (total == null ? '' : '♥ ' + total) + '</span>' +
      '<button type="button" class="st-linkbtn" data-signout>Not you?</button></div>';
  }

  /* The text box on "tell us where" tasks. Most want a place; a few want a book or a film. */
  var LOC_FIELDS = {
    indie_read: { label: 'Book title and author', ph: 'Example: Title by Author Name', ask: 'Add the book title and author.' },
    romcom_night: { label: 'Which book or film?', ph: 'Example: Title by Author Name', ask: 'Add which book or film.' },
    indie_library: { label: 'Your library and the book you asked for', ph: 'Example: Main Street Library, Title by Author Name', ask: 'Add your library and the book you asked for.' },
    kind_cards: { label: 'Where are they going?', ph: 'Example: a local senior home', ask: 'Add where your cards are going.' },
    lfl_drop: { label: 'Where is it? <span class="st-hint">(neighborhood and city is plenty)</span>', ph: 'Example: Linden Hills, Minneapolis', ask: 'Add where the Little Free Library is.' }
  };
  function locField(t) {
    return LOC_FIELDS[t.id] || { label: 'Name of the place <span class="st-hint">(the place and the city)</span>', ph: 'Example: Pages &amp; Co, Duluth', ask: 'Add the name of the place.' };
  }

  /* ================= LOG HEARTS ================= */
  function initLog() {
    var root = $('#st-log');
    if (!root) return;
    var tasksP = apiGet('tasks').then(function (t) { if (t && t.ok) store('lh_tasks', t); return t; });
    signInFlow(root, function (c, meRes) {
      root.innerHTML = signedBar(c) + '<div id="st-log-body"><div class="st-skel" style="height:8rem"></div></div>';
      $('[data-signout]', root).addEventListener('click', signOut);
      var want = null;
      try { want = new URLSearchParams(location.search).get('task'); } catch (e) {}
      var state = null;
      function show(tasks, me, fresh) {
        $('#st-total').textContent = '\u2665 ' + me.hearts;
        var busy = $('#st-log-form') || $('.st-yay');
        if (state && busy) {
          state.tasks = tasks.tasks; state.me = me;
          // the saved task list can be from before an update: redraw an open form if its extra fields just arrived
          var nt = state.openId && state.tasks.filter(function (x) { return x.id === state.openId; })[0];
          if (nt && $('#st-log-form') && !state.openHasFields && nt.fields) renderTaskForm(state, nt);
          return;
        }
        state = { c: c, tasks: tasks.tasks, me: me };
        var t = want && state.tasks.filter(function (x) { return x.id === want && x.active; })[0];
        if (t) { want = null; renderTaskForm(state, t); } else renderPicker(state);
      }
      var cm = cachedMe(c), ct = cachedTasks();
      if (cm && ct) show(ct, cm, false); else slowNotice('#st-log-body');
      Promise.all([tasksP, meRes ? Promise.resolve(meRes) : api('me', { email: c.email, code: c.code })]).then(function (r) {
        var tasks = r[0], me = r[1];
        if (!me.ok) {
          if (/couldn't find/i.test(me.error || '')) { store('lh_team', null); location.reload(); return; }
          if (!state) $('#st-log-body').innerHTML = '<p class="st-empty">' + esc(me.error || 'Something went wrong.') + ' <a href="">Try again</a></p>';
          return;
        }
        saveMe(c, me);
        if (!tasks.ok) { if (!state) $('#st-log-body').innerHTML = '<p class="st-empty">We couldn\'t load the to-do list. <a href="">Try again</a></p>'; return; }
        show(tasks, me, true);
      });
    });
  }

  var SECTION_EMOJI = { 'Challenges': '🥂', 'Getting started': '🎀', 'Spreading the word': '📣', 'In-person shelves': '📚', 'Something good': '🌷', 'Early readers': '📖', 'Launch': '💍', 'Reception extras': '🎬', 'Monthly bonuses': '🏆' };


  function challengeMeta(t, done) {
    var tl = timeLeft(t.endsAt);
    var kind = t.kind === 'daily' ? 'Daily' : 'Weekly';
    var when = tl.state === 'closed' ? 'refresh for a new one' : 'new one in ' + tl.text.replace(' left', '');
    return '<span class="st-chal-tag">' + kind + '</span> ' + (done ? '<span class="st-left">✓ Done! </span>' : '') + esc(when.charAt(0).toUpperCase() + when.slice(1));
  }

  function renderPicker(state) {
    var body = $('#st-log-body');
    // Open tasks first (in sheet order, with "Something good" right after the challenges); anything not open yet goes under "Coming soon".
    var groups = {}, order = [], soon = {}, soonOrder = [];
    var finished = [];
    state.tasks.forEach(function (t) {
      var left = state.me.remaining[t.id];
      var fsEarned = t.needs === 'auto_bonus' && ((state.me.progress || {}).firstSteps || {}).earned;
      if (t.active && !t.kind && ((left === 0 && (t.period === 'once' || t.period === 'total')) || fsEarned)) { finished.push(t); return; }
      var g = t.active ? groups : soon, o = t.active ? order : soonOrder;
      if (!g[t.section]) { g[t.section] = []; o.push(t.section); }
      g[t.section].push(t);
    });
    var gi = order.indexOf('Something good');
    if (gi > 0) { order.splice(gi, 1); order.splice(order[0] === 'Challenges' ? 1 : 0, 0, 'Something good'); }
    function card(t) {
      var left = state.me.remaining[t.id];
      var done = left === 0;
      var tallyOpen = done && t.section === TALLY_SECTION && t.active && !t.kind;
      if (t.needs === 'auto_bonus') {
        var fp = (state.me.progress || {}).firstSteps || { done: 0, goal: 3, earned: false };
        var am = fp.earned ? '<span class="st-left">\u2713 Earned!</span>' : 'Automatic &middot; <span class="st-left">' + Math.min(fp.done, fp.goal) + ' of ' + fp.goal + ' tasks</span>';
        return '<button type="button" class="st-pick st-auto' + (fp.earned ? ' st-done' : '') + '" disabled><span class="st-name">' + esc(t.label) + '</span><span class="st-pts">' + esc(ptsText(t)) + '</span><span class="st-meta">' + am + '</span></button>';
      }
      var meta = t.kind ? challengeMeta(t, done) : !t.active ? esc(t.opens || 'Opens later') :
        tallyOpen ? '<span class="st-left">\u2713 Hearts maxed ' + periodWord(t.period) + '</span> &middot; still counts for the tally' :
        done ? '<span class="st-left">✓ ' + (t.period === 'once' || t.period === 'total' ? 'Done!' : 'Maxed ' + periodWord(t.period)) + '</span>' :
        esc(capText(t)) + (left != null && t.period !== 'once' ? ' &middot; <span class="st-left">' + left + ' left</span>' : '');
      return '<button type="button" class="st-pick' + (done ? ' st-done' : '') + (t.kind ? ' st-chal' : '') + '" data-task="' + esc(t.id) + '"' + (!t.active || (done && !tallyOpen) ? ' disabled' : '') + '>' +
        '<span class="st-name">' + esc(t.label) + '</span><span class="st-pts">' + esc(ptsText(t)) + '</span><span class="st-meta">' + meta + '</span></button>';
    }
    function monthCard() {
      var mp = (state.me.progress || {}).monthly;
      if (!mp) return '';
      var meta = '<span class="st-chal-tag">Monthly</span> ' + (mp.earned ? '<span class="st-left">\u2713 Earned this month!</span>'
        : '<span class="st-left">' + Math.min(mp.days, mp.goal) + ' of ' + mp.goal + ' days</span> &middot; automatic');
      return '<button type="button" class="st-pick st-chal st-auto' + (mp.earned ? ' st-done' : '') + '" disabled><span class="st-name">Log hearts on ' + mp.goal + ' different days this month</span><span class="st-pts">+' + mp.bonus + '</span><span class="st-meta">' + meta + '</span></button>';
    }
    function favorCard() {
      var fv = (state.me.progress || {}).favors;
      if (!fv) return '';
      var inIt = fv.hearts >= fv.goal;
      if (fv.open === false) {
        return '<button type="button" class="st-pick st-chal st-auto" disabled><span class="st-name">Wedding favors: earn ' + fv.goal + ' hearts in a month to enter</span><span class="st-pts">\uD83C\uDF81</span><span class="st-meta"><span class="st-chal-tag">Drawing</span> Opens ' + esc(fmtStamp(fv.opensAt)) + '</span></button>';
      }
      var meta = '<span class="st-chal-tag">Drawing</span> ' + (fv.wonBefore ? '<span class="st-left">\u2713 You won a favor box!</span>'
        : inIt ? '<span class="st-left">\u2713 You\'re in this month\'s drawing!</span>' : '<span class="st-left">' + fv.hearts + ' of ' + fv.goal + ' hearts</span> this month');
      return '<button type="button" class="st-pick st-chal st-auto' + (inIt || fv.wonBefore ? ' st-done' : '') + '" disabled><span class="st-name">Wedding favors: earn ' + fv.goal + ' hearts this month to enter</span><span class="st-pts">\uD83C\uDF81</span><span class="st-meta">' + meta + '</span></button>';
    }
    function bonusCards() {
      var bx = (state.me.progress || {}).bonuses;
      if (!bx) return '';
      function auto(name, pts, meta, done, href) {
        var tag = href ? 'a' : 'button';
        return '<' + tag + (href ? ' href="' + href + '"' : ' type="button" disabled') + ' class="st-pick st-chal st-auto' + (done ? ' st-done' : '') + '"><span class="st-name">' + name + '</span><span class="st-pts">' + pts + '</span><span class="st-meta">' + meta + '</span></' + tag + '>';
      }
      var out = '', bg = bx.bingo;
      if (bg) {
        var bm = bg.fullEarned ? '\u2713 Full card! Both bonuses earned' : bg.lineEarned ? '\u2713 Line earned &middot; ' + (25 - bg.marked) + ' squares to a full card' : bg.toLine + ' ' + (bg.toLine === 1 ? 'square' : 'squares') + ' from a line';
        out += auto('Wedding Bingo: a line, then the full card', '+' + bg.lineBonus + ' / +' + bg.fullBonus, '<span class="st-chal-tag">Monthly</span> <span class="st-left">' + bm + '</span> &middot; see your card', bg.fullEarned, '/team/hearts/#bingo');
      }
      Object.keys(bx.sweeps || {}).forEach(function (k) {
        var sw = bx.sweeps[k];
        out += auto(esc(sw.section) + ' sweep: ' + sw.goal + ' different tasks this month', '+' + sw.bonus,
          '<span class="st-chal-tag">Monthly</span> ' + (sw.earned ? '<span class="st-left">\u2713 Earned this month!</span>' : '<span class="st-left">' + Math.min(sw.done, sw.goal) + ' of ' + sw.goal + '</span> &middot; automatic'), sw.earned);
      });
      var ff = bx.four;
      if (ff) out += auto('Four for four: hearts in 4 weeks in a row', '+' + ff.bonus, '<span class="st-chal-tag">Streak</span> ' + (ff.earnedThisWeek ? '<span class="st-left">\u2713 Earned this week!</span>' : '<span class="st-left">' + ff.weeks + ' of 4 weeks</span> &middot; automatic'), ff.earnedThisWeek);
      var sq = bx.squad;
      if (sq) out += auto('Plus-one squad: ' + sq.size + ' friends who each log ' + sq.tasks + ' tasks', '+' + sq.bonus, '<span class="st-chal-tag">Monthly</span> ' + (sq.earnedThisMonth ? '<span class="st-left">\u2713 Earned this month!</span>' : '<span class="st-left">' + sq.toNext + ' more active ' + (sq.toNext === 1 ? 'friend' : 'friends') + '</span> &middot; automatic'), sq.earnedThisMonth);
      return out;
    }
    var bcards = bonusCards();
    var ci = order.indexOf('Challenges');
    if (bcards) { order.splice(ci + 1, 0, 'Monthly bonuses'); groups['Monthly bonuses'] = []; }
    var html = '<div class="st-picker">';
    order.forEach(function (sec) {
      var secTitle = sec === 'Challenges' ? 'Today\'s challenges' : sec;
      html += '<div class="st-pick-group' + (sec === 'Challenges' ? ' st-chal-group' : '') + '"><h2><span aria-hidden="true">' + (SECTION_EMOJI[sec] || '♥') + '</span>' + esc(secTitle) + '</h2><div class="st-pick-grid">' +
        groups[sec].map(card).join('') + (sec === 'Challenges' ? monthCard() + favorCard() : '') + (sec === 'Monthly bonuses' ? bcards : '') + '</div></div>';
    });
    if (finished.length) {
      html += '<details class="st-finished"><summary><span class="st-badge st-gold">\u2713 ' + finished.length + ' finished</span> Tasks you\'ve completed for good</summary><div class="st-pick-grid">' +
        finished.map(card).join('') + '</div></details>';
    }
    if (soonOrder.length) {
      html += '<div class="st-soon"><div class="st-soon-head"><span class="st-badge st-soft">Coming soon</span><h2>Unlocks closer to launch</h2>' +
        '<p>These open as early copies, preorders, and launch day arrive. Watch the team account for the heads-up.</p></div>';
      soonOrder.forEach(function (sec) {
        html += '<div class="st-pick-group"><h3><span aria-hidden="true">' + (SECTION_EMOJI[sec] || '♥') + '</span> ' + esc(sec) + '</h3><div class="st-pick-grid">' + soon[sec].map(card).join('') + '</div></div>';
      });
      html += '</div>';
    }
    html += '</div>';
    body.innerHTML = html;
    $all('.st-pick[data-task]', body).forEach(function (b) {
      b.addEventListener('click', function () {
        var t = state.tasks.filter(function (x) { return x.id === b.getAttribute('data-task'); })[0];
        renderTaskForm(state, t);
        window.scrollTo({ top: $('#st-log').offsetTop - 20, behavior: 'smooth' });
      });
    });
  }
  function periodWord(p) { return p === 'week' ? 'this week' : p === 'month' ? 'this month' : p === 'day' ? 'today' : ''; }

  function renderTaskForm(state, t) {
    state.openId = t.id; state.openHasFields = !!t.fields;
    var body = $('#st-log-body');
    var left = state.me.remaining[t.id];
    var needsLink = t.needs === 'link' || t.needs === 'link_or_screenshot' || t.needs === 'location_screenshot';
    var needsShot = t.needs === 'screenshot' || t.needs === 'link_or_screenshot' || t.needs === 'location_screenshot';
    var needsLoc = t.needs === 'location_screenshot';
    var tallyOk = t.section === TALLY_SECTION && !t.kind;
    var maxCount = left == null ? 99 : tallyOk ? Math.max(left, 20) : left;
    var html = '<div class="st-sheet">' +
      '<button type="button" class="st-linkbtn" id="st-back" style="padding-left:0;margin-bottom:.6rem">← Back to the to-do list</button>' +
      '<div class="st-sheet-top"><h2>' + esc(t.label) + '</h2><span class="st-pts">' + esc(ptsText(t)) + '</span></div>' +
      (t.help ? '<p class="st-help">' + esc(localizeTimes(t.help)) + '</p>' : '') +
      (tallyOk && left === 0 ? '<p class="st-tally-note">You\'ve earned all the hearts for this one ' + periodWord(t.period) + '. Log it anyway and it counts toward the team\'s good things tally and your bingo card. No hearts, just good.</p>' : '') +
      '<form class="st-form" id="st-log-form" novalidate>';
    if (t.unit === 'count') {
      html += '<div class="st-field"><label for="lg-count">' + (t.id === 'volunteer_hours' ? 'How many hours?' : (t.fields && t.fields.countLabel) || 'How many?') + ' <span class="st-hint">(' + esc(capText(t)) + (left != null ? ', ' + left + ' left' : '') + ')</span></label>' +
        '<div class="st-stepper"><button type="button" data-step="-1" aria-label="One fewer">−</button><input id="lg-count" name="count" type="number" inputmode="numeric" min="1" max="' + maxCount + '" value="1"><button type="button" data-step="1" aria-label="One more">+</button></div></div>';
    }
    if (needsLoc) {
            html += t.id === 'game_share'
        ? '<div class="st-field"><label for="lg-loc">Which game?</label><select id="lg-loc" name="location"><option value="">Pick one</option><option>Lila or Nate quiz</option><option>Cake tasting</option><option>Seating chart puzzle</option></select></div>'
        : '<div class="st-field"><label for="lg-loc">' + locField(t).label + '</label><input id="lg-loc" name="location" type="text" maxlength="120" placeholder="' + locField(t).ph + '"></div>';
    }
    var fx = t.needs === 'details' ? (t.fields || {}) : null;
    if (fx && fx.who) {
      html += '<div class="st-field"><span class="st-legend">' + esc(fx.who.label) + '</span><div class="st-chips" role="radiogroup">' +
        fx.who.options.map(function (o, i) { return '<label class="st-chip"><input type="radio" name="who" value="' + esc(o) + '"><span>' + esc(o) + '</span></label>'; }).join('') + '</div></div>';
    }
    // Photo tasks can ask for a number too (books left, dollars given), so the amount doesn't depend on the task being a quick one.
    var ax = (t.fields && t.fields.amount) || null;
    if (ax) {
      var dollars = ax.kind === 'dollars', books = ax.kind === 'books';
      html += '<div class="st-field"><label for="lg-amount">' + esc(ax.label) + '</label><div class="st-amount">' + (dollars ? '<span aria-hidden="true">$</span>' : '') +
        '<input id="lg-amount" name="amount" type="number" inputmode="' + (dollars ? 'decimal' : 'numeric') + '" min="0" step="' + (dollars ? '0.01' : '1') + '" placeholder="' + (dollars ? '5' : books ? '1' : '20') + '">' + (dollars ? '' : '<span>' + (books ? 'books' : 'minutes') + '</span>') + '</div></div>';
    }
    if (needsShot) {
      var multi = t.unit === 'count' && maxCount > 1;
      html += '<div class="st-field"><span class="st-legend">' + (t.needs === 'link_or_screenshot' ? 'Screenshot <span class="st-hint">(or add a link below)</span>' : multi ? 'Screenshots <span class="st-hint">(one per item if you can, up to ' + Math.min(MAX_SHOTS, maxCount) + ')</span>' : 'Photo or screenshot') + '</span>' +
        '<div class="st-shots" id="lg-shots"></div>' +
        '<label class="st-drop" id="lg-drop"><input type="file" accept="image/*" id="lg-file"' + (multi && !IN_APP ? ' multiple' : '') + '><span class="st-emoji" aria-hidden="true">📸</span><strong id="lg-drop-t">' + (multi ? 'Tap to add pictures' : 'Tap to add a picture') + '</strong><small>' + (multi ? (IN_APP ? 'Add them one at a time. ' : 'You can pick several at once. ') : '') + 'We shrink them and remove location data before they upload.</small></label>' +
        '<p class="st-fine" id="lg-shot-note" hidden></p></div>';
    }
    if (needsLink) {
      html += '<div class="st-field"><label for="lg-link">Link' + (t.needs === 'link' ? '' : ' <span class="st-hint">(optional if you added a picture)</span>') + '</label><input id="lg-link" name="link" type="url" inputmode="url" placeholder="https://"></div>';
    }
    var noteReq = fx && fx.note && fx.note.required;
    html += (noteReq ? '<div class="st-field"><label for="lg-note">' + esc(fx.note.label) + ' <span class="st-hint">(a sentence is plenty, no names)</span></label><textarea id="lg-note" name="note" maxlength="300"></textarea></div>'
        : t.needs === 'note' ? '<div class="st-field"><label for="lg-note">Tell us what you did <span class="st-hint">(a sentence or two, no names)</span></label><textarea id="lg-note" name="note" maxlength="300" placeholder="I paid for the coffee of the person behind me..."></textarea></div>'
        : '<div class="st-field"><label for="lg-note">Anything we should know? <span class="st-hint">(optional)</span></label><textarea id="lg-note" name="note" maxlength="300"></textarea></div>') +
      (t.section === TALLY_SECTION ? pinField(state) : '') +
      (tallyOk && left > 0 ? '<p class="st-fine" id="lg-tally" hidden></p>' : '') +
      '<div class="st-msg" id="lg-msg"></div>' +
      '<button class="st-btn st-wide" type="submit"><span class="st-spinner"></span>' + (tallyOk && left === 0 ? 'Add it to the tally' : 'Add my hearts') + '</button>' +
      '<p class="st-fine" style="text-align:center">Most hearts appear right away. Lucy\'s team spot-checks posts and in-person claims.</p>' +
      '</form></div>';
    body.innerHTML = html;
    $('#st-back').addEventListener('click', function () { renderPicker(state); });

    var f = $('#st-log-form'), m = $('#lg-msg'), shots = [], busyShots = 0, tallyConfirmed = false;
    bindPin(f);
    var shotCap = function () { return t.unit === 'count' ? Math.min(MAX_SHOTS, maxCount) : 1; };
    $all('[data-step]', f).forEach(function (b) {
      b.addEventListener('click', function () {
        var inp = f.count, v = Math.max(1, Math.min(maxCount, (parseInt(inp.value, 10) || 1) + Number(b.getAttribute('data-step'))));
        inp.value = v;
        if (fileInp) drawShots();
      });
    });
    var fileInp = $('#lg-file');
    function drawShots() {
      var box = $('#lg-shots'), cap = shotCap(), multi = cap > 1;
      box.innerHTML = shots.map(function (s, i) {
        return '<div class="st-shot"><img alt="Screenshot ' + (i + 1) + '" src="' + s.preview + '"><button type="button" data-rm="' + i + '" aria-label="Remove screenshot ' + (i + 1) + '">×</button></div>';
      }).join('') + (busyShots ? '<div class="st-shot st-shot-busy"><span>Getting ' + (busyShots === 1 ? 'it' : 'them') + ' ready…</span></div>' : '');
      $all('[data-rm]', box).forEach(function (b) {
        b.addEventListener('click', function () { shots.splice(Number(b.getAttribute('data-rm')), 1); drawShots(); });
      });
      var full = shots.length + busyShots >= cap;
      $('#lg-drop').hidden = full;
      $('#lg-drop-t').textContent = shots.length ? (multi ? '+ Add another' : 'Swap picture') : (multi ? 'Tap to add pictures' : 'Tap to add a picture');
      var note = $('#lg-shot-note');
      note.hidden = !multi || !shots.length;
      note.textContent = plural(shots.length, 'screenshot') + ' added' + (full ? '. That\'s the most for this one.' : '.');
    }
    if (fileInp) {
      var drop = $('#lg-drop');
      ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.add('st-over'); }); });
      ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.remove('st-over'); }); });
      fileInp.addEventListener('change', function () {
        var list = Array.prototype.slice.call(fileInp.files || []);
        fileInp.value = '';
        if (!list.length) { showMsg(m, 'That picture didn\'t come through. Try adding one at a time, or open this page in Chrome or Safari.'); return; }
        hideMsg(m);
        var cap = shotCap();
        if (cap === 1) shots = [];
        var room = cap - shots.length - busyShots;
        if (list.length > room) { showMsg(m, room > 0 ? 'Only ' + room + ' more will fit, so we added the first ' + room + '.' : 'That\'s the most screenshots for this one.'); list = list.slice(0, Math.max(0, room)); }
        busyShots += list.length;
        drawShots();
        list.forEach(function (fl) {
          compressImage(fl).then(function (img) { busyShots--; shots.push(img); drawShots(); },
            function (err) { busyShots--; drawShots(); showMsg(m, err.message); });
        });
      });
    }
    var tallyLine = $('#lg-tally');
    function drawTally() {
      if (!tallyLine) return;
      var n = parseInt(f.count.value, 10) || 0;
      tallyLine.hidden = n <= left;
      tallyLine.textContent = 'The first ' + left + ' earn hearts. The other ' + Math.max(0, n - left) + ' count toward the team\'s good things tally.';
    }
    $all('[data-step]', f).forEach(function (b) { b.addEventListener('click', drawTally); });
    if (f.count) f.count.addEventListener('input', function () { if (fileInp) drawShots(); drawTally(); });

    f.addEventListener('submit', function (e) {
      e.preventDefault();
      hideMsg(m);
      var link = f.link ? f.link.value.trim() : '';
      var loc = f.location ? f.location.value.trim() : '';
      var count = f.count ? parseInt(f.count.value, 10) : 1;
      if (t.unit === 'count' && (!count || count < 1)) { showMsg(m, 'How many did you do?'); return; }
      if (t.needs === 'note' && f.note.value.trim().length < 15) { showMsg(m, 'Tell us a little about what you did (a sentence or two).'); f.note.focus(); return; }
      if (needsLoc && !loc) { showMsg(m, locField(t).ask); f.location.focus(); return; }
      if (t.needs === 'link' && !link) { showMsg(m, 'Paste the link to your post.'); f.link.focus(); return; }
      var who = f.querySelector('input[name=who]:checked');
      if (fx && fx.who && !who) { showMsg(m, 'Pick an answer for "' + fx.who.label + '"'); return; }
      var amt = f.amount ? f.amount.value.trim() : '';
      if (fx && fx.amount && fx.amount.required && !(Number(amt) > 0)) { showMsg(m, fx.amount.kind === 'minutes' ? 'About how many minutes did you talk?' : 'About how much did you give?'); f.amount.focus(); return; }
      if (noteReq && f.note.value.trim().length < 8) { showMsg(m, 'Tell us a little about it (a sentence is plenty).'); f.note.focus(); return; }
      var pin = f.board ? f.board.value.trim().replace(/\s+/g, ' ') : '';
      if (pin && pin.length < 3) { showMsg(m, 'Your board note looks empty. Add a few words, or clear the box.'); f.board.focus(); return; }
      if (busyShots) { showMsg(m, 'One sec, your pictures are still getting ready.'); return; }
      if (t.needs === 'screenshot' && !shots.length) { showMsg(m, 'Add a screenshot first.'); return; }
      if ((t.needs === 'link_or_screenshot' || needsLoc) && !link && !shots.length) { showMsg(m, 'Add a picture or a link.'); return; }
      if (t.unit === 'count' && shots.length > count) { showMsg(m, 'You added ' + shots.length + ' screenshots for ' + count + '. Remove one, or raise the number.'); return; }
      if (link && !/^https?:\/\//i.test(link)) link = 'https://' + link;
      var btn = $('button[type=submit]', f);
      busy(btn, true);
      var tally = tallyOk && left != null && (left === 0 || count > left || tallyConfirmed);
      api('log', { tally: tally, email: state.c.email, code: state.c.code, taskId: t.id, count: count, link: link, location: who ? who.value : loc, amount: amt, note: f.note.value.trim(),
        boardNote: pin, boardColor: pin ? (f.querySelector('input[name=pincolor]:checked') || {}).value : '', boardSign: pin ? !!(f.pinsign && f.pinsign.checked) : true,
        files: shots.map(function (x) { return { mime: x.mime, data: x.data }; }) }).then(function (res) {
        busy(btn, false);
        if (!res.ok) { if (res.tallyOffer) tallyConfirmed = true; showMsg(m, res.error); return; }
        renderSuccess(state, t, res);
      });
    });
  }

  function renderSuccess(state, t, res) {
    var body = $('#st-log-body');
    $('#st-total').textContent = '♥ ' + res.total;
    body.innerHTML = '<div class="st-sheet"><div class="st-yay" aria-live="polite">' +
      '<span class="st-script" style="font-size:2.2rem">' + (res.status === 'Tally' ? 'Counted!' : res.status === 'Approved' ? 'Hearts added!' : 'Got it!') + '</span>' +
      '<p class="st-big" id="st-plus">' + (res.status === 'Tally' ? '\u2665' : '+' + res.hearts) + '</p>' +
      '<p>' + esc(res.status === 'Tally' || res.tally ? res.message : res.status === 'Approved' ? 'You now have ' + hearts(res.total) + '.' : res.message) + '</p>' +
      '<p class="st-fine">' + esc(t.label) + '</p>' +
      (res.pinned ? '<p class="st-pinned">\ud83d\udccc Your note is on the <a href="/kindness/#board">kindness board</a>.</p>' : '') +
      '<div class="actions" style="justify-content:center;margin-top:1.3rem"><button type="button" class="st-btn" id="st-again">Log something else</button><a class="st-btn st-line" href="/team/hearts/">See my seat</a></div>' +
      '</div></div>';
    setTimeout(function () { burstFrom($('#st-plus')); }, 120);
    $('#st-again').addEventListener('click', function () {
      $('#st-log-body').innerHTML = '<div class="st-skel" style="height:8rem"></div>';
      api('me', { email: state.c.email, code: state.c.code }).then(function (me) { if (me.ok) { state.me = me; saveMe(state.c, me); } renderPicker(state); });
    });
  }

  /* ================= HEARTS DASHBOARD ================= */
  function initHearts() {
    var root = $('#st-hearts');
    if (!root) return;
    var boardP = apiGet('board');
    var tasksP = apiGet('tasks');
    boardP.then(function (b) { renderBoard(b, null); });
    signInFlow(root, function (c, meRes) {
      root.innerHTML = signedBar(c) + '<div id="st-dash"><div class="st-skel" style="height:14rem"></div></div>';
      $('[data-signout]', root).addEventListener('click', signOut);
      var cm = cachedMe(c), shown = false;
      if (cm) { try { $('#st-total').textContent = '♥ ' + cm.hearts; renderDash(cm); shown = true; } catch (e) { shown = false; } }
      if (!shown) slowNotice('#st-dash');
      (meRes ? Promise.resolve(meRes) : api('me', { email: c.email, code: c.code })).then(function (me) {
        if (!me.ok) {
          if (/couldn't find/i.test(me.error || '')) { store('lh_team', null); location.reload(); return; }
          if (!shown) $('#st-dash').innerHTML = '<p class="st-empty">' + esc(me.error || 'Something went wrong.') + ' <a href="">Try again</a></p>';
          return;
        }
        saveMe(c, me);
        $('#st-total').textContent = '♥ ' + me.hearts;
        try { renderDash(me); } catch (err) { $('#st-dash').innerHTML = '<p class="st-empty">We couldn\'t show your seat just now. <a href="">Refresh</a> to try again.</p>'; if (window.console) console.error(err); return; }
        boardP.then(function (b) { renderBoard(b, me); });
        tasksP.then(function (t) { renderChallengePanel(t, me); if (t && t.ok) { renderGiving(t.giving); renderGood(t.good); } });
      });
    });
  }


  function renderChallengePanel(t, me) {
    var slot = $('#st-chal-panel');
    if (!slot || !t || !t.ok) return;
    var ch = t.tasks.filter(function (x) { return x.kind; });
    if (!ch.length) { slot.remove(); return; }
    slot.innerHTML = '<h2>🥂 Today\'s challenges</h2>' + ch.map(function (x) {
      var done = me.remaining[x.id] === 0;
      return '<a class="st-chal-row' + (done ? ' st-done' : '') + '" href="/team/log/?task=' + esc(x.id) + '"><span><span class="st-chal-tag">' + (x.kind === 'daily' ? 'Daily' : 'Weekly') + '</span> ' + esc(x.label) +
        '<small>' + (done ? '✓ Done! ' : '') + 'New one in ' + esc(timeLeft(x.endsAt).text.replace(' left', '')) + '</small></span><b>+' + x.hearts + '</b></a>';
    }).join('');
  }


  function slowNotice(sel) {
    setTimeout(function () {
      var el = $(sel);
      if (el && el.querySelector('.st-skel')) el.insertAdjacentHTML('afterbegin', '<p class="st-fine" style="text-align:center;margin-bottom:.8rem">Still loading. The team server can take a few extra seconds to wake up.</p>');
    }, 8000);
  }

  function tierClass(t) { return t === 'Guest' ? 'st-t-guest' : t === 'Head Table' ? 'st-t-head' : ''; }
  function tierEmoji(t) { return t === 'Head Table' ? '👑' : t === 'Planning Committee' ? '📋' : t === 'Wedding Party' ? '💐' : '💌'; }

  function progressFor(me) {
    var h = me.hearts, th = me.thresholds;
    if (me.tier === 'Guest') {
      return { pct: Math.min(100, h / th.weddingParty * 100), text: (th.weddingParty - h) + ' more ' + (th.weddingParty - h === 1 ? 'heart' : 'hearts') + ' to join the Wedding Party (and unlock first pick for early copies and a postcard from Lucy).' };
    }
    if (me.tier === 'Wedding Party') {
      var cut = Math.max(th.weddingParty, th.planningCommitteeCut + 1);
      return { pct: Math.min(100, h / cut * 100), text: 'You\'re in the Wedding Party! About ' + hearts(Math.max(1, cut - h)) + ' more would put you in the top ' + th.planningCommitteeSize + ' right now.' };
    }
    if (me.tier === 'Planning Committee') {
      var hc = th.headTableCut + 1;
      return { pct: Math.min(100, h / hc * 100), text: 'You\'re on the Planning Committee! About ' + hearts(Math.max(1, hc - h)) + ' more would seat you at the Head Table right now.' };
    }
    return { pct: 100, text: 'You\'re at the Head Table. Keep logging to hold your seat until launch!' };
  }


  /* Unlock ladder: what you have, and how far each next step is (hearts and spots). */
  function ladderHtml(me) {
    var h = me.hearts, r = me.rank, th = me.thresholds, wp = th.weddingParty;
    var inWP = h >= wp;
    function gap(cutHearts, size) {
      // hearts needed to pass whoever holds the last seat right now (and reach the Wedding Party floor)
      var needCut = me.members >= size ? cutHearts + 1 - h : 0;
      return Math.max(wp - h, needCut, 1);
    }
    function stepState(unlocked) { return unlocked ? 'st-done' : 'st-lock'; }
    var steps = [];
    steps.push({ cls: 'st-done', name: 'Guest', perks: 'Team account, sneak peeks, bouquet toss entries', status: 'Unlocked' });
    steps.push({ cls: stepState(inWP), name: 'Wedding Party', perks: 'First pick for early copies and a postcard from Lucy',
      status: inWP ? 'Unlocked' : hearts(wp - h) + ' to go' });
    var pcHold = inWP && r <= th.planningCommitteeSize;
    steps.push({ cls: stepState(pcHold), name: 'Planning Committee', perks: 'Top ' + th.planningCommitteeSize + ': a gift box, and your name in the book at Save the Date',
      status: pcHold ? 'Holding seat #' + r : (r <= th.planningCommitteeSize ? 'Top ' + th.planningCommitteeSize + ' now, ' + hearts(wp - h) + ' to qualify' : 'About ' + hearts(gap(th.planningCommitteeCut, th.planningCommitteeSize)) + (r > th.planningCommitteeSize ? ' (' + plural(r - th.planningCommitteeSize, 'spot') + ') away' : ' away')) });
    var htHold = inWP && r <= th.headTableSize;
    steps.push({ cls: stepState(htHold), name: 'Head Table', perks: 'Top ' + th.headTableSize + ': the big box, a giveaway on your account, and prize picks, plus your own page in the book',
      status: htHold ? 'Holding seat #' + r : (r <= th.headTableSize ? 'Top ' + th.headTableSize + ' now, ' + hearts(wp - h) + ' to qualify' : 'About ' + hearts(gap(th.headTableCut, th.headTableSize)) + (r > th.headTableSize ? ' (' + plural(r - th.headTableSize, 'spot') + ') away' : ' away')) });
    // mark the first locked step as "next"
    for (var i = 0; i < steps.length; i++) { if (steps[i].cls === 'st-lock') { steps[i].cls = 'st-next'; break; } }
    return '<div class="st-panel st-ladder-panel"><h2>Your unlocks</h2><p>Seats above Wedding Party are based on rank right now and lock in at the end.</p><ol class="st-ladder">' +
      steps.map(function (s) {
        return '<li class="' + s.cls + '"><span class="st-dot" aria-hidden="true">' + (s.cls === 'st-done' ? '✓' : s.cls === 'st-next' ? '♥' : '🔒') + '</span>' +
          '<div><strong>' + esc(s.name) + '</strong><span class="st-perk">' + esc(s.perks) + '</span></div><span class="st-stat">' + esc(s.status) + '</span></li>';
      }).join('') + '</ol>' +
      '<p class="st-fine st-ship-note">\uD83D\uDC8C <strong>Nothing to claim yet.</strong> Postcards go out closer to launch, after the title and cover are revealed, and gift boxes ship once final seats are set. We\'ll email you for your mailing address when it\'s time. Anything you unlock is saved for good.</p></div>';
  }


  function milestoneHtml(ref) {
    var list = ref.milestones || [];
    if (!list.length) return '';
    var next = null;
    for (var i = 0; i < list.length; i++) { if (!list[i].reached) { next = list[i]; break; } }
    var prev = 0;
    for (var j = 0; j < list.length; j++) { if (list[j].reached) prev = list[j].count; }
    var pct = next ? Math.max(4, (ref.credited - prev) / (next.count - prev) * 100) : 100;
    var head = next ? '<p class="st-ms-next"><strong>' + plural(next.count - ref.credited, 'more plus-one') + '</strong> to <strong>' + esc(next.name) + '</strong> (+' + next.hearts + ' bonus hearts)</p>'
      : '<p class="st-ms-next"><strong>You booked the whole venue.</strong> Every milestone unlocked!</p>';
    return '<div class="st-ms-mini">' + head +
      '<div class="st-bar" style="height:.6rem;background:#fff;border:1px solid var(--st-line);border-radius:999px;overflow:hidden"><span style="display:block;height:100%;width:' + pct + '%;background:linear-gradient(90deg,var(--st-rose),var(--berry))"></span></div>' +
      '<ul class="st-ms-chips">' + list.map(function (m) {
        return '<li class="' + (m.reached ? 'st-got' : '') + '" title="' + esc(m.name) + ': +' + m.hearts + ' hearts">' + (m.reached ? '✓ ' : '') + m.count + '</li>';
      }).join('') + '</ul><p class="st-fine">' + plural(ref.credited, 'plus-one') + ' so far &middot; ' + (ref.perPlusOne || 10) + ' hearts each &middot; <a href="/team/#plus-ones">See milestones</a></p></div>';
  }


  function favorHtml(me) {
    var fv = (me.progress || {}).favors;
    if (!fv) return '';
    if (fv.open === false) {
      return '<div class="st-panel"><h2>\uD83C\uDF81 Wedding favors</h2><p>Starting ' + esc(fmtStamp(fv.opensAt)) + ', earn ' + fv.goal + ' hearts in a month and you\'re entered to win a little favor box. Hearts count from that day on.</p></div>';
    }
    var pct = Math.min(100, fv.hearts / fv.goal * 100), inIt = fv.hearts >= fv.goal;
    var line = fv.wonBefore ? 'You already won a favor box. Thank you for being here! Your hearts still count everywhere else.'
      : inIt ? 'You\'re in this month\'s drawing! \uD83D\uDC90 Winner drawn on the 1st.'
      : (fv.goal - fv.hearts) + ' more hearts this month to enter the drawing.';
    return '<div class="st-panel"><h2>\uD83C\uDF81 Wedding favors</h2><p>Earn ' + fv.goal + ' hearts in a month and you\'re entered to win a little favor box.</p>' +
      '<p class="st-ms-next"><strong>' + Math.min(fv.hearts, fv.goal) + ' of ' + fv.goal + ' hearts</strong></p>' +
      '<div class="st-bar" style="height:.6rem;background:#fff;border:1px solid var(--st-line);border-radius:999px;overflow:hidden"><span style="display:block;height:100%;width:' + pct + '%;background:linear-gradient(90deg,var(--st-rose),var(--berry))"></span></div>' +
      '<p class="st-fine" style="margin-top:.5rem">' + esc(line) + '</p></div>';
  }
  function monthHtml(me) {
    var mp = (me.progress || {}).monthly;
    if (!mp) return '';
    var pct = Math.min(100, mp.days / mp.goal * 100);
    var line = mp.earned ? '✓ Goal hit! +' + mp.bonus + ' bonus hearts are yours this month.'
      : (mp.goal - mp.days) + ' more ' + (mp.goal - mp.days === 1 ? 'day' : 'days') + ' with hearts this month for +' + mp.bonus + ' bonus hearts.';
    return '<div class="st-panel"><h2>📅 Monthly goal</h2><p>Log hearts on ' + mp.goal + ' different days this month.</p>' +
      '<p class="st-ms-next"><strong>' + Math.min(mp.days, mp.goal) + ' of ' + mp.goal + ' days</strong></p>' +
      '<div class="st-bar" style="height:.6rem;background:#fff;border:1px solid var(--st-line);border-radius:999px;overflow:hidden"><span style="display:block;height:100%;width:' + pct + '%;background:linear-gradient(90deg,var(--st-rose),var(--berry))"></span></div>' +
      '<p class="st-fine" style="margin-top:.5rem">' + esc(line) + ' Resets on the 1st.</p></div>';
  }

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function monthName(ym) { return MONTHS[(+String(ym).slice(5, 7) || 1) - 1]; }

  function bingoHtml(me) {
    var bg = ((me.progress || {}).bonuses || {}).bingo;
    if (!bg) return '';
    var status = bg.fullEarned ? '✓ Full card! You earned both bonuses this month.'
      : bg.lineEarned ? '✓ Line earned (+' + bg.lineBonus + '). Fill every square for +' + bg.fullBonus + ' more.'
      : bg.toLine + ' ' + (bg.toLine === 1 ? 'square' : 'squares') + ' from your first line (+' + bg.lineBonus + '). Fill the whole card for +' + bg.fullBonus + '.';
    return '<div class="st-panel st-bingo-panel" id="bingo" style="margin-top:1.2rem"><h2>💍 Wedding Bingo &middot; ' + esc(monthName(bg.month)) + '</h2>' +
      '<p>Squares fill in on their own as your hearts are approved. Tap an empty square to log it. Same card for everyone, and it resets on the 1st.</p>' +
      '<div class="st-bingo" role="list">' + bg.squares.map(function (q) {
        var open = !q.free && !q.done && q.task, tag = open ? 'a' : 'div';
        return '<' + tag + ' role="listitem" class="st-bsq' + (q.free ? ' st-bfree' : q.done ? ' st-bon' : '') + (open ? ' st-bgo' : '') + '"' +
          (open ? ' href="/team/log/?task=' + encodeURIComponent(q.task) + '" title="Log this"' : '') + '>' + (q.done && !q.free ? '<i aria-hidden="true">♥</i>' : '') +
          '<span>' + (q.free ? 'Free' : esc(q.label).replace(/-/g, '\u2011')) + '</span>' + (q.done && !q.free ? '<em class="st-sr"> (done)</em>' : open ? '<em class="st-sr"> (log it)</em>' : '') + '</' + tag + '>';
      }).join('') + '</div>' +
      '<p class="st-ms-next" style="margin-top:.8rem"><strong>' + bg.marked + ' of 25 squares</strong> &middot; ' + esc(status) + '</p>' +
      '<div class="st-share"><button type="button" class="st-btn st-small" id="st-bingo-dl">Download my card</button>' +
      '<a class="st-btn st-small st-line" href="/team/log/?task=bingo_share">Shared it? Log +2</a></div></div>';
  }

  function bonusHtml(me) {
    var bx = (me.progress || {}).bonuses;
    if (!bx) return '';
    var rows = [];
    Object.keys(bx.sweeps || {}).forEach(function (k) {
      var sw = bx.sweeps[k];
      rows.push([sw.section + ' sweep', sw.earned ? '✓ Earned' : Math.min(sw.done, sw.goal) + ' of ' + sw.goal + ' tasks', '+' + sw.bonus]);
    });
    if (bx.four) rows.push(['Four for four', bx.four.earnedThisWeek ? '✓ Earned this week' : bx.four.weeks + ' of 4 weeks', '+' + bx.four.bonus]);
    if (bx.squad) rows.push(['Plus-one squad', bx.squad.earnedThisMonth ? '✓ Earned this month' : bx.squad.toNext + ' more active ' + (bx.squad.toNext === 1 ? 'friend' : 'friends'), '+' + bx.squad.bonus]);
    return '<div class="st-panel"><h2>🏆 Monthly bonuses</h2><p>Added on their own when you get there.</p><ul class="st-bonus-list">' +
      rows.map(function (r) { return '<li><span>' + esc(r[0]) + '<small>' + esc(r[1]) + '</small></span><b>' + esc(r[2]) + '</b></li>'; }).join('') + '</ul>' +
      '<p class="st-fine">Sweeps: ' + (bx.sweeps.sweep_good ? bx.sweeps.sweep_good.goal : 4) + ' different tasks in one category in a month. Four for four: at least one task each week. Plus-one squad: friends who joined with your link and logged ' + (bx.squad ? bx.squad.tasks : 3) + ' tasks each.</p></div>';
  }

  /* Draws the member's bingo card as a 1080x1350 image for sharing. */
  function drawBingo(bg) {
    var W = 1080, H = 1350, c = document.createElement('canvas');
    c.width = W; c.height = H;
    var x = c.getContext('2d');
    var C = { paper: '#FFF7F8', berry: '#8C2F4B', gold: '#C9A46A', ink: '#2A2440', soft: '#564E6B', cream: '#FFFBF5', line: '#EFC3CD', blush: '#F6D6DC', goldSoft: '#EBD9B8' };
    function rr(px, py, w, h, r) { x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r); x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath(); }
    function wrap(text, maxW) {
      var words = String(text).split(' '), lines = [], cur = '';
      words.forEach(function (w) { var t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
      if (cur) lines.push(cur);
      return lines;
    }
    x.fillStyle = C.paper; x.fillRect(0, 0, W, H);
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.fillStyle = C.gold; x.font = '700 22px Karla, sans-serif';
    var kicker = 'LUCY HARTFIELD STREET TEAM'.split('').join(String.fromCharCode(8202));
    x.fillText(kicker, W / 2, 82);
    x.fillStyle = C.berry; x.font = '84px Gloock, Georgia, serif'; x.fillText('Wedding Bingo', W / 2, 178);
    x.fillStyle = C.soft; x.font = '26px Karla, sans-serif';
    x.fillText(monthName(bg.month) + ' · ' + bg.marked + ' of 25 squares' + (bg.fullEarned ? ' · Full card!' : bg.lineEarned ? ' · Bingo!' : ''), W / 2, 222);
    var S = 180, G = 12, X0 = (W - (5 * S + 4 * G)) / 2, Y0 = 272;
    bg.squares.forEach(function (q, i) {
      var px = X0 + (i % 5) * (S + G), py = Y0 + Math.floor(i / 5) * (S + G);
      rr(px + 1.5, py + 1.5, S - 3, S - 3, 18);
      x.fillStyle = q.free ? C.berry : q.done ? C.blush : C.cream; x.fill();
      x.lineWidth = 3; x.strokeStyle = q.free || q.done ? C.berry : C.line; x.stroke();
      if (q.free) {
        x.fillStyle = C.gold; x.font = '44px sans-serif'; x.fillText('♥', px + S / 2, py + 70);
        x.fillStyle = C.cream; x.font = '36px Gloock, Georgia, serif'; x.fillText('Free', px + S / 2, py + 116);
        x.fillStyle = C.goldSoft; x.font = '18px Karla, sans-serif'; x.fillText('On the house', px + S / 2, py + 144);
        return;
      }
      x.fillStyle = C.ink; x.font = '700 21px Karla, sans-serif';
      var lines = wrap(String(q.label).replace(/-/g, '\u2011'), S - 30), lh = 26, top = py + S / 2 - (lines.length * lh) / 2 + 19;
      lines.forEach(function (l, k) { x.fillText(l, px + S / 2, top + k * lh); });
      if (q.done) { x.save(); x.translate(px + S - 32, py + 34); x.rotate(0.2); x.fillStyle = C.berry; x.font = '40px sans-serif'; x.fillText('♥', 0, 12); x.restore(); }
    });
    x.fillStyle = C.berry; x.font = '700 24px Karla, sans-serif';
    x.fillText('First line: +' + bg.lineBonus + ' hearts  ·  Full card: +' + bg.fullBonus + ' hearts', W / 2, 1270);
    x.fillStyle = C.soft; x.font = '24px Karla, sans-serif'; x.fillText('lucyhartfield.com/team', W / 2, 1302);
    return c;
  }

  function downloadBingo(bg, btn) {
    var fontsReady = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('84px Gloock'), document.fonts.load('700 21px Karla'), document.fonts.load('26px Karla')]).catch(function () {}) : Promise.resolve();
    busy(btn, true);
    fontsReady.then(function () {
      var c = drawBingo(bg), name = 'lucy-wedding-bingo-' + bg.month + '.png';
      c.toBlob(function (blob) {
        busy(btn, false);
        if (!blob) return;
        var file = window.File ? new File([blob], name, { type: 'image/png' }) : null;
        if (file && navigator.canShare && navigator.canShare({ files: [file] }) && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) {
          navigator.share({ files: [file], title: 'My Wedding Bingo card' }).catch(function () {});
          return;
        }
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = name;
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      }, 'image/png');
    });
  }

  /* ---------- "my good things" share card ---------- */
  function goodHtml(me) {
    var n = me.good ? me.good.acts : 0;
    if (!n) return '';
    return '<div class="st-panel st-mygood" style="margin-top:1.2rem"><h2>\u2665 Your good things</h2>' +
      '<span class="st-mygood-n">' + n.toLocaleString('en-US') + '</span><p>' + (n === 1 ? 'good thing' : 'good things') + ' you\'ve put into the world with the team</p>' +
      '<div class="st-share"><button type="button" class="st-btn st-small" id="st-good-dl">Make my share card</button><a class="st-btn st-small st-line" href="/kindness/#good">See the team\'s</a></div></div>';
  }

  /* ---------- the member's own kindness board notes, with a way to take one down ---------- */
  function myNotesHtml(notes) {
    if (!notes || !notes.length) return '';
    return '<div class="st-panel st-mynotes" style="margin-top:1.2rem"><h2>\ud83d\udccc Your notes on the board</h2>' +
      '<p class="st-fine">Changed your mind about one? Take it down and it comes off the <a href="/kindness/#board">kindness board</a> within a couple of minutes.</p><ul>' +
      notes.map(function (n) {
        return '<li class="st-pn-' + esc(n.color) + '"><p>' + esc(n.text) + '</p><div><span class="st-fine">' + esc(n.date) + '</span>' +
          '<button type="button" class="st-linkbtn" data-unpin="' + esc(n.id) + '">Take it down</button></div></li>';
      }).join('') + '</ul></div>';
  }
  function bindUnpin(c) {
    var box = $('#st-mynotes');
    if (!box) return;
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-unpin]');
      if (!b) return;
      if (b.getAttribute('data-sure') !== '1') { b.setAttribute('data-sure', '1'); b.textContent = 'Tap again to take it down'; return; }
      busy(b, true); b.textContent = 'Taking it down...';
      api('unpin', { email: c.email, code: c.code, noteId: b.getAttribute('data-unpin') }).then(function (res) {
        if (!res.ok) { busy(b, false); b.removeAttribute('data-sure'); b.textContent = 'Take it down'; alertMsg(b, res.error || 'Something went wrong.'); return; }
        box.innerHTML = myNotesHtml(res.notes) || '<div class="st-panel" style="margin-top:1.2rem"><p class="st-fine" style="margin:0">Your note is down. \u2665</p></div>';
        var cm = cachedMe(c); if (cm) { cm.notes = res.notes; saveMe(c, cm); }
      });
    });
  }
  function alertMsg(el, text) { var p = document.createElement('p'); p.className = 'st-fine'; p.style.color = 'var(--berry)'; p.textContent = text; el.parentNode.appendChild(p); }

  /* Draws a 1080x1920 story image of the member's good things. */
  function drawGood(n) {
    var W = 1080, H = 1920, c = document.createElement('canvas');
    c.width = W; c.height = H;
    var x = c.getContext('2d');
    var C = { blush: '#F6D6DC', paper: '#FFF7F8', berry: '#8C2F4B', gold: '#C9A46A', ink: '#2A2440', soft: '#564E6B', line: '#EFC3CD' };
    function rr(px, py, w, h, r) { x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r); x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath(); }
    x.fillStyle = C.blush; x.fillRect(0, 0, W, H);
    [[120, 170, 64, -0.3], [960, 260, 48, 0.25], [140, 1700, 52, 0.2], [930, 1760, 70, -0.2], [880, 120, 30, 0.1]].forEach(function (h) {
      x.save(); x.translate(h[0], h[1]); x.rotate(h[3]); x.fillStyle = 'rgba(140,47,75,.22)'; x.font = h[2] + 'px sans-serif'; x.textAlign = 'center'; x.fillText('\u2665', 0, 0); x.restore();
    });
    rr(90, 300, W - 180, 1300, 48); x.fillStyle = C.paper; x.fill();
    x.lineWidth = 4; x.strokeStyle = C.line; x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.fillStyle = C.gold; x.font = '700 30px Karla, sans-serif';
    x.fillText('LUCY HARTFIELD STREET TEAM'.split('').join(String.fromCharCode(8202)), W / 2, 420);
    x.fillStyle = C.ink; x.font = '80px Gloock, Georgia, serif'; x.fillText('I\'ve put', W / 2, 600);
    var num = n.toLocaleString('en-US'), size = num.length > 3 ? 260 : 340;
    x.fillStyle = C.berry; x.font = size + 'px Gloock, Georgia, serif'; x.fillText(num, W / 2, 600 + size * 0.95);
    var y = 600 + size * 0.95 + 120;
    x.fillStyle = C.ink; x.font = '76px Gloock, Georgia, serif';
    x.fillText(n === 1 ? 'good thing' : 'good things', W / 2, y); x.fillText('into the world', W / 2, y + 92);
    x.fillStyle = C.berry; x.font = '60px sans-serif'; x.fillText('\u2665', W / 2, y + 200);
    if (lastGood && lastGood.acts) {
      x.fillStyle = C.soft; x.font = '38px Karla, sans-serif';
      x.fillText('Together, our team is at ' + lastGood.acts.toLocaleString('en-US') + ' and counting.', W / 2, y + 300);
    }
    x.fillStyle = C.berry; x.font = '700 40px Karla, sans-serif'; x.fillText('Join us: lucyhartfield.com/kindness', W / 2, 1520);
    return c;
  }

  /* Team-wide good things as an Instagram post (1080x1350) or story (1080x1920), in the style of the weekly graphic. */
  function drawTeamGood(g, story) {
    var W = 1080, H = story ? 1920 : 1350, c = document.createElement('canvas');
    c.width = W; c.height = H;
    var x = c.getContext('2d');
    var C = { blush: '#F6D6DC', paper: '#FFF7F8', berry: '#8C2F4B', gold: '#C9A46A', ink: '#2A2440', soft: '#564E6B', line: '#EFC3CD', tile: '#F3D3DA' };
    function rr(px, py, w, h, r) { x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r); x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath(); }
    function wrap(text, maxW) {
      var words = String(text).split(' '), lines = [], cur = '';
      words.forEach(function (w) { var t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
      if (cur) lines.push(cur);
      return lines;
    }
    function fmt(v, pre) { return (pre || '') + Number(v).toLocaleString('en-US'); }
    x.fillStyle = C.blush; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(255,255,255,.75)';
    x.beginPath(); x.arc(-40, 120, 300, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.arc(W + 20, H - 140, 280, 0, Math.PI * 2); x.fill();
    x.save();
    if (story) x.translate(0, 285);
    rr(60, 60, 960, 1230, 52); x.fillStyle = C.paper; x.fill(); x.lineWidth = 12; x.strokeStyle = C.line; x.stroke();
    var d = new Date(), mon = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][d.getMonth()];
    x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    // Same words as the "Something good" section on the site
    x.fillStyle = C.gold; x.font = '700 32px Karla, sans-serif';
    x.fillText(('SOMETHING GOOD · AS OF ' + mon + ' ' + d.getDate()).split('').join(String.fromCharCode(8202)), 125, 140);
    x.fillStyle = C.berry; x.font = '128px Parisienne, cursive'; x.fillText('So far', 118, 255);
    x.fillStyle = C.ink; x.font = '72px Gloock, Georgia, serif'; x.fillText('the team has done', 125, 360);
    // "Kindness Ahead" road sign, like Lucy's graphic
    x.save(); x.translate(880, 235); x.rotate(Math.PI / 4);
    rr(-88, -88, 176, 176, 22); x.fillStyle = C.ink; x.fill();
    rr(-78, -78, 156, 156, 16); x.fillStyle = C.gold; x.fill();
    x.restore();
    x.save(); x.translate(880, 235); x.rotate(0.12); x.textAlign = 'center'; x.fillStyle = C.ink; x.font = '700 34px Karla, sans-serif';
    x.fillText('Kindness', 0, -4); x.fillText('Ahead', 0, 36); x.restore();
    // big number
    var big = fmt(g.acts);
    x.fillStyle = C.berry; x.font = '176px Gloock, Georgia, serif'; x.fillText(big, 120, 540);
    var bw = x.measureText(big).width;
    x.fillStyle = C.soft; x.font = '40px Karla, sans-serif';
    var lines = wrap('good things and counting', 900 - bw - 30);
    lines.slice(0, 3).forEach(function (l, i) { x.fillText(l, 120 + bw + 28, 530 - (lines.length - 1 - i) * 46); });
    // every tile the site shows, in the site's order
    var tiles = g.tiles.filter(function (t) { return t.value > 0; });
    var top = 580, bottom = 1060;
    if (tiles.length <= 4) {
      var cols = tiles.length === 1 ? 1 : 2, rows = Math.ceil(tiles.length / cols), gap = 24;
      var th = Math.min(220, (bottom - top - (rows - 1) * gap) / rows), tw = cols === 1 ? 840 : 408;
      tiles.forEach(function (t, i) {
        var tx = 120 + (i % cols) * (tw + gap), ty = top + Math.floor(i / cols) * (th + gap);
        rr(tx, ty, tw, th, 40); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 8; x.strokeStyle = C.tile; x.stroke();
        x.fillStyle = C.berry; x.font = '84px Gloock, Georgia, serif'; x.fillText(fmt(t.value, t.prefix), tx + 36, ty + 100);
        x.fillStyle = C.soft; x.font = '34px Karla, sans-serif';
        wrap(t.label, tw - 72).slice(0, 2).forEach(function (l, k) { x.fillText(l, tx + 36, ty + 148 + k * 38); });
      });
      top = top + rows * (th + gap) - gap;
    } else {
      // more tiles than fit as cards: one white card holding two columns of number + label rows
      var per = Math.ceil(tiles.length / 2), rh = Math.min(140, (bottom - top - 40) / per);
      var nf = Math.round(Math.min(58, rh * 0.56)), lf = Math.round(Math.min(29, rh * 0.3));
      rr(120, top, 840, per * rh + 40, 40); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 8; x.strokeStyle = C.tile; x.stroke();
      x.beginPath(); x.moveTo(540, top + 30); x.lineTo(540, top + per * rh + 10); x.lineWidth = 2; x.strokeStyle = C.tile; x.stroke();
      // line the labels up within each column, after that column's widest number
      x.font = nf + 'px Gloock, Georgia, serif';
      var lxOff = [0, 0];
      tiles.forEach(function (t, i) { var col = i < per ? 0 : 1; lxOff[col] = Math.max(lxOff[col], x.measureText(fmt(t.value, t.prefix)).width + 20); });
      tiles.forEach(function (t, i) {
        var col = i < per ? 0 : 1, row = col ? i - per : i;
        var tx = 155 + col * 420, ty = top + 20 + row * rh, mid = ty + rh / 2;
        x.fillStyle = C.berry; x.font = nf + 'px Gloock, Georgia, serif';
        x.fillText(fmt(t.value, t.prefix), tx, mid + nf * 0.35);
        var lx = tx + lxOff[col];
        x.fillStyle = C.soft; x.font = lf + 'px Karla, sans-serif';
        var ls = wrap(t.label, 375 - lxOff[col]).slice(0, 3);
        ls.forEach(function (l, k) { x.fillText(l, lx, mid + lf * 0.35 + (k - (ls.length - 1) / 2) * lf * 1.12); });
      });
      top = top + per * rh + 40;
    }
    // reach line, same sentence as the site, numbers in berry
    var y = top + 58;
    if (g.countries > 1) {
      var parts = [['From a wedding party in ', C.ink, '400'], [g.countries + ' countries', C.berry, '700']];
      if (g.states) parts.push([' and ', C.ink, '400'], [g.states + (g.states === 1 ? ' state' : ' states'), C.berry, '700']);
      parts.push(['.', C.ink, '400']);
      var tot = 0;
      parts.forEach(function (p) { x.font = p[2] + ' 36px Karla, sans-serif'; p.push(x.measureText(p[0]).width); tot += p[3]; });
      var px = (W - tot) / 2;
      parts.forEach(function (p) { x.font = p[2] + ' 36px Karla, sans-serif'; x.fillStyle = p[1]; x.fillText(p[0], px, y); px += p[3]; });
    }
    x.textAlign = 'center';
    x.fillStyle = C.ink; x.font = '66px Gloock, Georgia, serif'; x.fillText('Want a seat at the table?', W / 2, 1200);
    x.fillStyle = C.berry; x.font = '700 36px Karla, sans-serif'; x.fillText('Join Lucy’s street team · lucyhartfield.com/team', W / 2, 1255);
    x.restore();
    return c;
  }

  function shareTeamGood(story, btn) {
    if (!lastGood) return;
    var fontsReady = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('128px Parisienne'), document.fonts.load('72px Gloock'), document.fonts.load('700 32px Karla'), document.fonts.load('38px Karla')]).catch(function () {}) : Promise.resolve();
    busy(btn, true);
    fontsReady.then(function () {
      var name = story ? 'good-things-story.png' : 'good-things-post.png';
      drawTeamGood(lastGood, story).toBlob(function (blob) {
        busy(btn, false);
        if (blob) shareFile(blob, name, 'Good things we put into the world');
      }, 'image/png');
    });
  }

  function shareFile(blob, name, title) {
    var file = window.File ? new File([blob], name, { type: 'image/png' }) : null;
    if (file && navigator.canShare && navigator.canShare({ files: [file] }) && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) {
      navigator.share({ files: [file], title: title }).catch(function () {});
      return;
    }
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }

  function shareGood(n, btn) {
    var fontsReady = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('80px Gloock'), document.fonts.load('700 30px Karla'), document.fonts.load('38px Karla')]).catch(function () {}) : Promise.resolve();
    busy(btn, true);
    fontsReady.then(function () {
      var name = 'my-good-things.png';
      drawGood(n).toBlob(function (blob) {
        busy(btn, false);
        if (!blob) return;
        var file = window.File ? new File([blob], name, { type: 'image/png' }) : null;
        if (file && navigator.canShare && navigator.canShare({ files: [file] }) && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) {
          navigator.share({ files: [file], title: 'My good things' }).catch(function () {});
          return;
        }
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = name;
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      }, 'image/png');
    });
  }

  function renderDash(me) {
    var p = progressFor(me);
    var HIST_FIRST = 10;
    var hist = me.logs.length ? me.logs.map(function (l, i) {
      var cls = (l.status === 'Revoked' || l.status === 'Rejected' ? 'st-revoked' : '') + (i >= HIST_FIRST ? ' st-hist-more' : '');
      cls = cls.trim() ? ' class="' + cls.trim() + '"' + (i >= HIST_FIRST ? ' hidden' : '') : '';
      return '<tr' + cls + '><td>' + esc(fmtDate(l.date)) + '</td><td>' + esc(l.task) + (l.count > 1 ? ' &times;' + l.count : '') +
        (l.status !== 'Approved' ? '<span class="st-status">' + esc(l.status === 'Pending' ? 'checking' : l.status === 'Tally' ? 'for the tally' : l.status.toLowerCase()) + '</span>' : '') +
        '</td><td class="st-h">' + (l.status === 'Tally' ? '\u2665' : '+' + l.hearts) + '</td></tr>';
    }).join('') : '<tr><td colspan="3" class="st-empty">No hearts yet. Your first task is waiting!</td></tr>';
    var shareText = 'I joined Lucy Hartfield\'s street team for her debut wedding rom-com. Come be my plus-one!';
    $('#st-dash').innerHTML =
      '<div class="st-clocks">' +
      '<div class="st-clock" data-deadline="saveTheDate" data-closed="Names are locked in"><span class="st-clock-l">\uD83D\uDCC5 Save the Date</span><strong data-left></strong><span class="st-clock-s">Top 25 get printed in the book</span></div>' +
      '<div class="st-clock" data-deadline="saveYourSeat" data-closed="Final seats are set"><span class="st-clock-l">\uD83E\uDE91 Save Your Seat</span><strong data-left></strong><span class="st-clock-s">Final seats and prizes</span></div>' +
      '</div>' +
      '<div class="st-good-strip" id="st-good-strip" hidden></div>' +
      '<div class="st-dash"><div>' +
      '<div class="st-seat"><p class="st-hi">Hi, ' + esc(me.member.firstName) + '!</p>' +
      '<p class="st-count" id="st-count">0</p><span class="st-count-l">hearts</span><br>' +
      '<span class="st-tierpill ' + tierClass(me.tier) + '"><span aria-hidden="true">' + tierEmoji(me.tier) + '</span>' + esc(me.tier) + '</span>' +
      '<div class="st-progress"><div class="st-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(p.pct) + '"><span id="st-barfill"></span></div><p>' + esc(p.text) + '</p></div>' +
      '<div class="st-stats"><div><strong>#' + me.rank + '</strong><span>of ' + me.members + '</span></div><div><strong>' + me.referrals.credited + '</strong><span>plus-ones</span></div><div data-deadline="' + nextDeadline(me.deadlines) + '" data-closed="Done"><strong data-left>&nbsp;</strong><span>to ' + DEADLINE_NAMES[nextDeadline(me.deadlines)] + '</span></div></div>' +
      '<div class="actions" style="justify-content:center;margin-top:1.3rem"><a class="st-btn" href="/team/log/">Log hearts</a></div></div>' +
      bingoHtml(me) + goodHtml(me) + '<div id="st-mynotes">' + myNotesHtml(me.notes) + '</div>' +
      '<div style="margin-top:1.2rem">' + ladderHtml(me) + '</div>' +
      '<div class="st-panel" style="margin-top:1.2rem"><h2>Your hearts</h2><table class="st-history"><thead><tr><th>Date</th><th>Task</th><th style="text-align:right">Hearts</th></tr></thead><tbody>' + hist + '</tbody></table>' +
        (me.logs.length > HIST_FIRST ? '<p class="st-hist-foot"><button type="button" class="st-btn st-small st-line" id="st-hist-more">See more (' + (me.logs.length - HIST_FIRST) + ')</button></p>' : '') +
        (me.logs.length >= 60 ? '<p class="st-fine st-hist-note" hidden>Showing your latest 60. Your total counts everything.</p>' : '') + '</div>' +
      '</div><div class="st-side-stack">' +
      '<div class="st-panel st-give-panel" id="st-give-panel" hidden></div>' +
      monthHtml(me) + bonusHtml(me) + favorHtml(me) +
      '<div class="st-panel" id="st-chal-panel"><h2>🥂 Today\'s challenges</h2><div class="st-skel"></div></div>' +
      '<div class="st-panel"><h2>Bring a plus-one</h2><p>Share your link. You earn hearts when a friend RSVPs and logs their first task. Each person can only be brought once.</p>' +
      '<div class="st-copy"><input readonly value="' + esc(me.member.refLink) + '" aria-label="Your plus-one link"><button type="button" class="st-btn st-small" id="st-copyref">Copy</button></div>' +
      '<div class="st-share">' + (navigator.share ? '<button type="button" class="st-btn st-small st-line" id="st-shareref">Share</button>' : '') +
      '<a class="st-btn st-small st-line" href="sms:?&body=' + encodeURIComponent(shareText + ' ' + me.member.refLink) + '">Text a friend</a><a class="st-btn st-small st-line" href="/team/share/">Share a story</a></div>' +
      milestoneHtml(me.referrals) +
      raceHtml(me.race) +
      (me.referrals.waiting ? '<p style="margin-top:.8rem">' + plural(me.referrals.waiting, 'friend') + ' joined with your link and ' + (me.referrals.waiting === 1 ? 'hasn\'t' : 'haven\'t') + ' logged a task yet. Give them a nudge!</p>' : '') +
      '</div>' +
      '<div class="st-panel"><h2>The heart board</h2><p>Top guests who chose to be listed.</p><div id="st-board-mine"></div></div>' +
      '<div class="st-panel"><h2>Your name on the board</h2><form class="st-form st-name-form" id="st-name-form" novalidate>' +
        '<label for="st-dname">Board name <span class="st-hint">(what everyone sees)</span></label>' +
        '<div class="st-field st-row"><input id="st-dname" type="text" maxlength="40" value="' + esc(me.member.displayName) + '"><button class="st-btn st-small" type="submit"><span class="st-spinner"></span>Save</button></div>' +
        '<label class="st-check"><input type="checkbox" id="st-dshow"' + (me.member.showOnBoard ? ' checked' : '') + '><span>Show my name and hearts on the heart board</span></label>' +
        '<div class="st-msg" id="st-name-msg"></div></form></div>' +
      '</div></div>';
    $('#st-copyref').addEventListener('click', function (e) { copyText(me.member.refLink, e.currentTarget); });
    var hm = $('#st-hist-more');
    if (hm) hm.addEventListener('click', function () {
      var rest = $all('#st-dash .st-hist-more[hidden]'), show = rest.slice(0, 15);
      show.forEach(function (r) { r.hidden = false; });
      var left = rest.length - show.length;
      if (left > 0) hm.textContent = 'See more (' + left + ')';
      else { hm.parentNode.remove(); var n = $('#st-dash .st-hist-note'); if (n) n.hidden = false; }
    });
    var nf = $('#st-name-form');
    if (nf) nf.addEventListener('submit', function (e) {
      e.preventDefault();
      var c = creds(), btn = $('button[type=submit]', nf), nm = $('#st-name-msg');
      hideMsg(nm); busy(btn, true);
      api('profile', { email: c.email, code: c.code, displayName: $('#st-dname').value.trim(), showOnBoard: $('#st-dshow').checked }).then(function (res) {
        busy(btn, false);
        if (!res.ok) { showMsg(nm, res.error || 'Something went wrong.'); return; }
        $('#st-dname').value = res.displayName;
        me.member.displayName = res.displayName; me.member.showOnBoard = res.showOnBoard; saveMe(c, me);
        showMsg(nm, 'Saved!', 'ok');
      });
    });
    var gdl = $('#st-good-dl');
    if (gdl) gdl.addEventListener('click', function () { shareGood(me.good.acts, gdl); });
    bindUnpin(creds());
    var bdl = $('#st-bingo-dl');
    if (bdl) bdl.addEventListener('click', function () { downloadBingo(me.progress.bonuses.bingo, bdl); });
    if (location.hash === '#bingo' && $('#bingo')) setTimeout(function () { $('#bingo').scrollIntoView({ behavior: 'smooth' }); }, 300);
    var sh = $('#st-shareref');
    if (sh) sh.addEventListener('click', function () { navigator.share({ title: 'Lucy Hartfield street team', text: shareText, url: me.member.refLink }).catch(function () {}); });
    var pub = $('#st-board-public'); if (pub) pub.closest('section').hidden = true;
    fillCountdowns(me.deadlines);
    countUp($('#st-count'), me.hearts);
    setTimeout(function () { $('#st-barfill').style.width = p.pct + '%'; }, 80);
  }

  function countUp(el, to) {
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || to < 3) { el.textContent = to; return; }
    var start = null, dur = 900;
    function step(ts) { if (!start) start = ts; var k = Math.min(1, (ts - start) / dur); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); }
    requestAnimationFrame(step);
  }
  function fmtDate(d) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || '');
    if (!m) return d;
    return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m[2]) - 1] + ' ' + Number(m[3]);
  }

  // January-style recruiter race: only sent by the server once it has started and has a prize.
  function raceHtml(r) {
    if (!r || !r.prize) return '';
    var top = (r.top || []).map(function (x, i) { return '<li><span class="st-rk">' + (i + 1) + '</span><span class="st-bn">' + esc(x.name) + '</span><span class="st-bh">' + plural(x.plusOnes, 'plus-one') + '</span></li>'; }).join('');
    return '<div class="st-race"><p class="st-race-h">💐 Bring your bridesmaids</p><p>' + esc(r.prize) + '</p>' +
      '<p><strong>You: ' + plural(r.plusOnes, 'plus-one') + ' this month.</strong> They count once your friend logs their first task.</p>' +
      (top ? '<ol class="st-board">' + top + '</ol>' : '') + '</div>';
  }

  function renderBoard(b, me) {
    var target = $('#st-board-mine') || $('#st-board-public');
    if (!target) return;
    if (!b || !b.ok) { target.innerHTML = '<p class="st-empty">The heart board opens with the street team.</p>'; return; }
    if (!b.board.length) { target.innerHTML = '<p class="st-empty">No one is on the board yet. The first hearts could be yours!</p>'; return; }
    var html = '<ol class="st-board">';
    var cut = false;
    b.board.forEach(function (row, i) {
      if (!cut && i > 0 && row.rank > 5) { cut = true; html += '<li class="st-board-cut">Top 5 above &middot; Top 25 below</li>'; }
      var mine = me && me.rank === row.rank;
      html += '<li class="' + (row.rank <= 5 ? 'st-top' : '') + (mine ? ' st-me' : '') + '"><span class="st-rk">' + row.rank + '</span><span class="st-bn">' + esc(row.name) + (mine ? ' (you)' : '') + '</span><span class="st-bh">♥ ' + row.hearts + '</span></li>';
    });
    html += '</ol><p class="st-fine" style="margin-top:.7rem">' + plural(b.members, 'guest') + ' on the team. Ties go to whoever joined first.</p>';
    target.innerHTML = html;
  }

  /* ================= SHARE (creator kit) ================= */
  var KIT = [
    { id: 'save-the-date', name: 'Save the date', group: 'Invite your people' },
    { id: 'plus-one', name: 'Be my plus-one', group: 'Invite your people' },
    { id: 'bridesmaid', name: 'Will you be my bridesmaid?', group: 'Invite your people' },
    { id: 'admit-one', name: 'Admit one', group: 'Invite your people' },
    { id: 'why-i-joined', name: 'Why I joined', group: 'Invite your people' },
    { id: 'to-do-list', name: 'My to-do list', group: 'Invite your people' },
    { id: 'debut-author', name: "I'm backing a debut author", group: 'Invite your people' },
    { id: 'table-for-two', name: 'Table for two', group: 'Invite your people' },
    { id: 'saved-seat', name: 'I saved you a seat', group: 'Invite your people' },
    { id: 'head-table', name: "The view from the head table", group: 'Invite your people' },
    { id: 'kindly-reply', name: "Kindly reply", group: 'Invite your people' },
    { id: 'guest-list', name: "The guest list", group: 'Invite your people' },
    { id: 'bouquet', name: "Catch the bouquet", group: 'Invite your people' },
    { id: 'maid-of-honor', name: "Maid of honor duties", group: 'Invite your people' },
    { id: 'missing-one', name: "Missing one person", group: 'Invite your people' },
    { id: 'group-chat', name: "The group chat", group: 'Invite your people' },
    { id: 'youre-invited', name: "You're invited", group: 'Invite your people' },
    { id: 'mark-calendar', name: "Mark your calendar", group: 'Hype the book' },
    { id: 'whats-inside', name: "What's inside", group: 'Hype the book' },
    { id: 'meet-cute', name: "The messy meet-cute", group: 'Hype the book' },
    { id: 'lilas-binder', name: "Lila's binder", group: 'Hype the book' },
    { id: 'just-cake', name: "It's just cake", group: 'Hype the book' },
    { id: 'carrot-cake', name: "The best carrot cake", group: 'Hype the book' },
    { id: 'holloway', name: "Welcome to Holloway", group: 'Hype the book' },
    { id: 'uaq', name: "Un-frequently asked questions", group: 'Hype the book' },
    { id: 'two-sides', name: "Two sides to every love story", group: 'Hype the book' },
    { id: 'ocd-rep', name: "A heroine with OCD", group: 'Hype the book' },
    { id: 'summer-read', name: "My summer read", group: 'Hype the book' },
    { id: 'checklist', name: "I'm reading it for", group: 'Hype the book' },
    { id: 'closed-door', name: 'Closed door, open hearts', group: 'Hype the book' },
    { id: 'book-update', name: 'Book update', group: 'Hype the book' },
    { id: 'rom-com-ahead', name: 'Rom-com ahead', group: 'Hype the book' },
    { id: 'counting-down', name: 'Counting down', group: 'Hype the book' },
    { id: 'shelf', name: 'A spot on my shelf', group: 'Hype the book' },
    { id: 'sign-spotted', name: 'Sign spotted', group: 'Hype the book' },
    { id: 'my-order', name: 'My order at Holloway Hearth', group: 'Hype the book' },
    { id: 'q-layers', name: "I have layers", group: 'Quotes from the book' },
    { id: 'q-okay-cake', name: "It's okay. It's just cake.", group: 'Quotes from the book' },
    { id: 'q-statistic', name: "A feeling vs. a statistic", group: 'Quotes from the book' },
    { id: 'q-risk', name: "Marriage is risk management", group: 'Quotes from the book' },
    { id: 'q-work-talk', name: "Zero work talk", group: 'Quotes from the book' },
    { id: 'q-tank', name: "A sticky note from Nate", group: 'Quotes from the book' },
    { id: 'q-quitters', name: "We don't take quitters", group: 'Quotes from the book' },
    { id: 'q-trivet', name: "It's a terrible trivet", group: 'Quotes from the book' },
    { id: 'q-pasta', name: "Game night pasta", group: 'Quotes from the book' },
    { id: 'q-judge-judy', name: "Judge Judy reruns", group: 'Quotes from the book' },
    { id: 'q-born', name: "You were born for this", group: 'Quotes from the book' },
    { id: 'q-signs', name: "There are signs along the way", group: 'Quotes from the book' },
    { id: 'new-here', name: "New here: day one", group: 'Celebrate a milestone' },
    { id: 'first-heart', name: "I earned my first heart", group: 'Celebrate a milestone' },
    { id: 'plus-one-yes', name: "My plus-one said yes", group: 'Celebrate a milestone' },
    { id: 'bingo-win', name: "Bingo!", group: 'Celebrate a milestone' },
    { id: 'hundred-hearts', name: "100 hearts", group: 'Celebrate a milestone' },
    { id: 'hearts-250', name: "250 hearts", group: 'Celebrate a milestone' },
    { id: 'hearts-500', name: "500 hearts", group: 'Celebrate a milestone' },
    { id: 'hearts-750', name: "750 hearts", group: 'Celebrate a milestone' },
    { id: 'hearts-1000', name: "1,000 hearts", group: 'Celebrate a milestone' },
    { id: 'your-turn', name: "One kind thing: your turn", group: 'Spread kindness' },
    { id: 'dress-code', name: "Kindness is the dress code", group: 'Spread kindness' },
    { id: 'book-club', name: "Books and good deeds", group: 'Spread kindness' },
    { id: 'pay-it-forward', name: "Pay it forward", group: 'Spread kindness' },
    { id: 'call-to-chat', name: "Call someone just to chat", group: 'Spread kindness' },
    { id: 'by-the-numbers', name: "By the numbers", group: 'Spread kindness' },
    { id: 'note-to-self', name: "A note to self", group: 'Spread kindness' },
    { id: 'kind-to-do', name: "Today's to-do list", group: 'Spread kindness' },
    { id: 'book-for-stranger', name: "I left a book for a stranger", group: 'Spread kindness' },
    { id: 'deeds-receipt', name: "Good deeds receipt", group: 'Spread kindness' },
    { id: 'thank-you-note', name: "Thank-you note", group: 'Spread kindness' },
    { id: 'january-theme', name: "January theme: help a neighbor", group: 'Spread kindness' },
    { id: 'team-lila', name: 'Team Lila', group: 'Pick your team' },
    { id: 'team-nate', name: 'Team Nate', group: 'Pick your team' },
    { id: 'team-henry', name: 'Team Henry', group: 'Pick your team' },
    { id: 'team-juliette', name: 'Team Juliette', group: 'Pick your team' },
    { id: 'team-trish', name: 'Team Trish', group: 'Pick your team' },
    { id: 'team-kat', name: "Team Kat", group: 'Pick your team' },
    { id: 'team-joel', name: "Team Joel", group: 'Pick your team' },
    { id: 'team-sarah', name: "Team Sarah", group: 'Pick your team' },
    { id: 'team-tank', name: "Team Tank", group: 'Pick your team' },
    { id: 'lila-or-nate', name: "Are you a Lila or a Nate?", group: 'Pick your team' },
    { id: 'pick-your-slice', name: "Pick your slice", group: 'Pick your team' }
  ];
  function initShare() {
    $all('[data-copy]').forEach(function (b) { b.addEventListener('click', function () { copyText(b.getAttribute('data-copy'), b); }); });
    var root = $('#st-share');
    if (!root) return;
    var c = creds(), me = c ? cachedMe(c) : null, link = me && me.member ? me.member.refLink : '';
    if (link) $('#st-share-link').innerHTML = 'Your plus-one link gets copied when you tap share: <strong>' + esc(link) + '</strong>';
    var blobs = {}, live = {}, livePrev = {};
    // Sections in the order members reach for them: recruiting first, then hype and kindness, then the book extras.
    var ORDER = ['Invite your people', 'Hype the book', 'Spread kindness', 'Celebrate a milestone', 'Quotes from the book', 'Pick your team'];
    var groups = {};
    KIT.forEach(function (k) { (groups[k.group] = groups[k.group] || []).push(k); });
    // Ellie's cards lead each section, newest first. The original set goes last until her versions replace them.
    var LEGACY = ['save-the-date', 'plus-one', 'bridesmaid', 'admit-one', 'why-i-joined', 'to-do-list', 'book-update', 'rom-com-ahead', 'counting-down', 'shelf', 'sign-spotted', 'my-order', 'team-lila', 'team-nate', 'team-henry', 'team-juliette', 'team-trish'];
    Object.keys(groups).forEach(function (g) {
      var fresh = groups[g].filter(function (k) { return LEGACY.indexOf(k.id) === -1; }).reverse();
      groups[g] = fresh.concat(groups[g].filter(function (k) { return LEGACY.indexOf(k.id) !== -1; }));
    });
    var names = ORDER.filter(function (g) { return groups[g]; }).concat(Object.keys(groups).filter(function (g) { return ORDER.indexOf(g) === -1; }));
    var LIMIT = window.innerWidth <= 520 ? 4 : 6;
    function slug(g) { return 'kit-' + g.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, ''); }
    function card(k, i) {
      return '<figure class="st-kit"' + (i >= LIMIT ? ' hidden data-extra' : '') + '><div class="st-kit-prev"><img src="/images/kit/' + k.id + '-story-thumb.webp?v=9" alt="' + esc(k.name) + ' story graphic" loading="lazy" decoding="async" width="480" height="853" data-prev="' + k.id + '"></div>' +
        '<figcaption><strong>' + esc(k.name) + '</strong><span class="st-kit-btns">' +
        '<button type="button" class="st-btn st-small" data-kit="' + k.id + '" data-fmt="story">Story</button>' +
        '<button type="button" class="st-btn st-small st-line" data-kit="' + k.id + '" data-fmt="post">Post</button></span></figcaption></figure>';
    }
    // The two cards drawn live from the team's numbers and the kindness board sit first under Spread kindness.
    var liveCards = '<figure class="st-kit" id="st-kit-good" hidden><div class="st-kit-prev"><img alt="The team\'s good things so far" data-kprev="good"></div><figcaption><strong>Good things so far</strong><span class="st-kit-btns"><button type="button" class="st-btn st-small" data-kshare="good" data-fmt="story">Story</button><button type="button" class="st-btn st-small st-line" data-kshare="good" data-fmt="post">Post</button></span></figcaption></figure>' +
      '<figure class="st-kit" id="st-kit-board" hidden><div class="st-kit-prev"><img alt="Notes from the kindness board" data-kprev="board"></div><figcaption><strong>The kindness board</strong><span class="st-kit-btns"><button type="button" class="st-btn st-small" data-kshare="board" data-fmt="story">Story</button><button type="button" class="st-btn st-small st-line" data-kshare="board" data-fmt="post">Post</button></span></figcaption></figure>';
    root.innerHTML = names.map(function (g) {
      var list = groups[g], more = list.length > LIMIT;
      return '<section class="st-kit-sec" id="' + slug(g) + '"><h2 class="st-kit-group">' + esc(g) + '</h2>' +
        '<div class="st-share-grid">' + (g === 'Spread kindness' ? liveCards : '') + list.map(card).join('') + '</div>' +
        (more ? '<button type="button" class="st-btn st-line st-kit-more" data-open="">Show all ' + list.length + '</button>' : '') + '</section>';
    }).join('');
    function openSec(sec, open) {
      $all('[data-extra]', sec).forEach(function (f) { f.hidden = !open; });
      var b = $('.st-kit-more', sec);
      if (b) { b.setAttribute('data-open', open ? '1' : ''); label(sec); }
    }
    // The count on the button is every card in the section, the live kindness cards included once they load.
    function label(sec) {
      var b = $('.st-kit-more', sec);
      if (!b) return;
      var n = $all('.st-kit', sec).length - $all('.st-kit[id][hidden]', sec).length;
      b.textContent = b.getAttribute('data-open') === '1' ? 'Show fewer' : 'Show all ' + n;
    }
    $all('.st-kit-more', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var sec = b.parentNode, open = b.getAttribute('data-open') !== '1';
        openSec(sec, open);
        if (!open) sec.scrollIntoView({ block: 'start' });
      });
    });
    var jump = $('#st-share-jump');
    if (jump) {
      jump.innerHTML = names.map(function (g) { return '<a href="#' + slug(g) + '">' + esc(g) + ' <span>' + groups[g].length + '</span></a>'; }).join('') +
        '<button type="button" class="st-jump-all" data-open="">Show everything</button>';
      var all = $('.st-jump-all', jump);
      all.addEventListener('click', function () {
        var open = all.getAttribute('data-open') !== '1';
        $all('.st-kit-sec', root).forEach(function (s) { openSec(s, open); });
        all.setAttribute('data-open', open ? '1' : ''); all.textContent = open ? 'Show less' : 'Show everything';
      });
    }
    // A "Sections" button follows the member down the page and brings them back to the jump links.
    if (jump) {
      var up = document.createElement('button');
      up.type = 'button'; up.className = 'st-totop'; up.hidden = true; up.innerHTML = '\u2191 Sections';
      up.addEventListener('click', function () { jump.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
      document.body.appendChild(up);
      var onScroll = function () { up.hidden = jump.getBoundingClientRect().bottom > 0; };
      window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
    }
    // A link straight to a section opens it in full.
    if (location.hash) { var target = document.getElementById(location.hash.slice(1)); if (target && target.classList.contains('st-kit-sec')) { openSec(target, true); target.scrollIntoView(); } }
    initShareKindness(link, function () { var s = $('#kit-spread-kindness'); if (s) label(s); });
    // Fetch the full images only for cards on or near the screen, so the share sheet still opens right away when tapped.
    function warm(id) { ['story', 'post'].forEach(function (fmt) {
      if (blobs[id + fmt] !== undefined) return;
      blobs[id + fmt] = null;
      fetch('/images/kit/' + id + '-' + fmt + '.png?v=8').then(function (r) { return r.ok ? r.blob() : null; }).then(function (b) { if (live[id + fmt]) return; if (b) blobs[id + fmt] = b; else delete blobs[id + fmt]; }).catch(function () { if (!live[id + fmt]) delete blobs[id + fmt]; });
    }); }
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          var t = e.target;
          clearTimeout(t._warm);
          // Wait a beat so cards that only fly past during a scroll are skipped.
          if (e.isIntersecting) t._warm = setTimeout(function () { io.unobserve(t); warm(t.getAttribute('data-warm')); }, 350);
        });
      }, { rootMargin: '200px 0px' });
      $all('.st-kit', root).forEach(function (f) { var b = $('[data-kit]', f); if (b) { f.setAttribute('data-warm', b.getAttribute('data-kit')); io.observe(f); } });
    }
    $all('[data-kit]', root).forEach(function (btn) {
      var id = btn.getAttribute('data-kit'), fmt = btn.getAttribute('data-fmt');
      btn.addEventListener('mouseenter', function () { $('[data-prev="' + id + '"]').src = livePrev[id + fmt] || '/images/kit/' + id + '-' + fmt + '-thumb.webp?v=9'; });
      btn.addEventListener('click', function () {
        if (link) copyText(link);
        var name = 'lucy-' + id + '-' + fmt + '.png', b = blobs[id + fmt];
        if (b) { shareFile(b, name, 'Lucy Hartfield\'s wedding party'); return; }
        busy(btn, true);
        fetch('/images/kit/' + id + '-' + fmt + '.png?v=8').then(function (r) { return r.blob(); })
          .then(function (bl) { busy(btn, false); shareFile(bl, name, 'Lucy Hartfield\'s wedding party'); })
          .catch(function () { busy(btn, false); });
      });
    });
    liveNumbers(blobs, live, livePrev);
  }

  /* "By the numbers": Ellie's card with today's team numbers drawn in. If anything fails, the card stays as the saved image. */
  function liveNumbers(blobs, live, livePrev) {
    var id = 'by-the-numbers';
    if (!$('[data-prev="' + id + '"]')) return;
    var L = {
      story: { w: 1080, h: 1920, size: 92, max: 350, cx: [309.5, 769.5], base: [591, 900] },
      post: { w: 1080, h: 1350, size: 65, max: 310, cx: [339.5, 739.5], base: [420, 641] }
    };
    var order = [['dollars', 'strangers'], ['hours', 'checked']];
    function img(src) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = no; i.src = src; }); }
    var font = window.FontFace && document.fonts ? new FontFace('LH Numbers', 'url(/fonts/dm-serif-numbers.woff2)').load().then(function (f) { document.fonts.add(f); }) : Promise.reject();
    Promise.all([apiGet('tasks'), img('/images/kit/' + id + '-story-blank.png?v=1'), img('/images/kit/' + id + '-post-blank.png?v=1'), font]).then(function (r) {
      var g = r[0] && r[0].ok && r[0].good, vals = {};
      if (!g || !g.tiles) return;
      g.tiles.forEach(function (t) { vals[t.id] = (t.prefix || '') + Math.round(Number(t.value) || 0).toLocaleString('en-US'); });
      if (order.some(function (row) { return row.some(function (k) { return !vals[k]; }); })) return;
      [['story', r[1]], ['post', r[2]]].forEach(function (p) {
        var fmt = p[0], l = L[fmt], c = document.createElement('canvas');
        c.width = l.w; c.height = l.h;
        var x = c.getContext('2d');
        x.drawImage(p[1], 0, 0, l.w, l.h);
        x.fillStyle = '#8C2F4B'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
        order.forEach(function (row, ri) { row.forEach(function (k, ci) {
          var s = l.size;
          x.font = s + 'px "LH Numbers"';
          var w = x.measureText(vals[k]).width;
          if (w > l.max) { s = Math.floor(s * l.max / w); x.font = s + 'px "LH Numbers"'; }
          x.fillText(vals[k], l.cx[ci], l.base[ri]);
        }); });
        live[id + fmt] = true;
        livePrev[id + fmt] = c.toDataURL('image/jpeg', 0.8);
        if (fmt === 'story') $('[data-prev="' + id + '"]').src = livePrev[id + fmt];
        c.toBlob(function (b) { if (b) blobs[id + fmt] = b; }, 'image/png');
      });
    }).catch(function () {});
  }

  // Kindness cards on the Share page: drawn live from the team's numbers and the newest board notes.
  function initShareKindness(link, shown) {
    if (!$('#st-kit-good')) return;
    var fonts = document.fonts && document.fonts.load ? Promise.all(['128px Parisienne', '72px Gloock', '700 32px Karla', '38px Karla', '600 34px Caveat'].map(function (f) { return document.fonts.load(f); })).catch(function () {}) : Promise.resolve();
    function preview(kind, draw) {
      fonts.then(function () { var img = $('[data-kprev="' + kind + '"]'); if (img) img.src = draw(true).toDataURL('image/jpeg', 0.7); });
    }
    function wire(kind, fn) {
      $all('[data-kshare="' + kind + '"]').forEach(function (btn) {
        btn.addEventListener('click', function () { if (link) copyText(link); fn(btn.getAttribute('data-fmt') === 'story', btn); });
      });
    }
    apiGet('tasks').then(function (t) {
      if (!t || !t.ok || !t.good || !t.good.acts) return;
      lastGood = t.good; $('#st-kit-good').hidden = false; if (shown) shown();
      preview('good', function (story) { return drawTeamGood(lastGood, story); });
      wire('good', shareTeamGood);
    });
    apiGet('notes').then(function (n) {
      if (!n || !n.ok || !n.count) return;
      lastNotes = n; $('#st-kit-board').hidden = false; if (shown) shown();
      preview('board', function (story) { return drawBoard(lastNotes, story); });
      wire('board', shareBoard);
    });
  }

  /* Signed-in members: "Street team" in the main menu goes to My seat, and the RSVP button becomes Log hearts. */
  function memberNav() {
    if (!creds()) return;
    // Every plain "Street team" link (menu, breadcrumbs, footer) except the landing tab itself.
    $all('a[href="/team/"]').forEach(function (a) { if (!a.closest('.st-tabs') && !a.classList.contains('btn')) a.href = '/team/hearts/'; });
    $all('.topnav a.btn[href^="/team/#rsvp"]').forEach(function (a) { a.href = '/team/log/'; a.textContent = 'Log hearts'; });
  }

  /* ---------- boot ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    $all('[data-team-handle]').forEach(function (el) { el.textContent = '@' + TEAM_HANDLE; if (el.tagName === 'A') el.href = 'https://www.instagram.com/' + TEAM_HANDLE; });
    memberNav();
    var page = document.body.getAttribute('data-st');
    // "New" tag on the Share graphics tab until this browser has opened the Share page once
    try {
      if (page === 'share') localStorage.setItem('st_seen_share', '1');
      else if (!localStorage.getItem('st_seen_share')) $all('.st-tabs .st-new').forEach(function (n) { n.hidden = false; });
    } catch (e) {}
    if (page === 'landing') initLanding();
    if (page === 'log') initLog();
    if (page === 'hearts') initHearts();
    if (page === 'kindness') initKindness();
    if (page === 'share') initShare();
  });
})();
