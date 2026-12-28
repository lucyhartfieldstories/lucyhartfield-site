/* Title reveal. The pages come from the team server, and only once the reveal is open. Nothing about the title lives in this file. */
(function () {
  'use strict';
  var API = window.LH_TEAM_API || 'https://lucy-street-team.lucyhartfieldstories.workers.dev/api';
  function creds() { try { var v = localStorage.getItem('lh_team'); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function when(iso) {
    var d = new Date(iso); if (isNaN(d)) return '';
    try {
      var day = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', weekday: 'long', month: 'long', day: 'numeric' }).format(d);
      var time = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit' }).format(d);
      return day + ' at ' + time + ' Central';
    } catch (e) { return d.toLocaleString(); }
  }
  function ask() {
    var c = creds();
    var body = JSON.stringify({ action: 'reveal', email: c ? c.email : '', code: c ? c.code : '' });
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body })
      .then(function (r) { return r.json(); }).catch(function () { return { ok: false }; });
  }

  /* ---------- banner on My seat ---------- */
  var banner = document.getElementById('lh-reveal-banner');
  if (banner && creds()) {
    ask().then(function (r) {
      if (!r || !r.ok || !r.teamAt) return;
      if (r.open) banner.innerHTML = r.who === 'team'
        ? '<strong>The title is here, a day early.</strong> <a href="/title/">Open Lila\u2019s binder</a>'
        : '<strong>The title is out!</strong> <a href="/title/">See the reveal</a>';
      else if (r.member) banner.innerHTML = '<strong>Title reveal:</strong> Lila\u2019s binder opens for the wedding party on ' + esc(when(r.teamAt)) + '. <a href="/title/">It opens here</a>';
      else return;
      banner.hidden = false;
    });
  }

  /* ---------- the reveal page ---------- */
  var host = document.getElementById('lh-reveal');
  if (!host) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var tick = null;

  function locked(r) {
    var member = !!r.member, signedIn = !!creds();
    var h = '<div class="rv-wait"><div class="rv-lock" aria-hidden="true"><span></span></div>';
    if (!r.teamAt && r.announceAt) {
      var day = when(r.announceAt).split(' at ')[0];
      host.innerHTML = h + '<h2>The binder is still closed</h2><p>My book has a title, and it\u2019s tucked in here for now.</p><p>Stay tuned for <strong>' + esc(day) + '</strong>, when I\u2019ll share the date of the reveal.</p>'
        + '<p class="rv-actions"><a class="btn btn-solid" href="/team/#rsvp">RSVP to the team</a> <a class="btn" href="/letters/">Get my letters</a></p></div>';
      clearInterval(tick); var a = new Date(r.announceAt).getTime();
      tick = setInterval(function () { if (Date.now() >= a) { clearInterval(tick); start(); } }, 30000);
      return;
    }
    if (member) {
      h += '<h2>You\u2019re on the list</h2><p>Lila\u2019s binder opens for the wedding party on <strong>' + esc(when(r.teamAt)) + '</strong>, a full day before everyone else.</p>'
        + '<p class="rv-count" id="rv-count" aria-live="off"></p><p class="rv-fine">Come back to this page then. It opens on its own.</p>';
    } else {
      h += '<h2>The binder is still closed</h2><p>The title comes out on <strong>' + esc(when(r.publicAt)) + '</strong>.</p>'
        + '<p>The wedding party gets to open it a day early, on ' + esc(when(r.teamAt)) + '.</p>'
        + '<p class="rv-actions"><a class="btn btn-solid" href="/team/#rsvp">RSVP to the team</a> <a class="btn" href="/team/hearts/">' + (signedIn ? 'Go to My seat' : 'Already in? Sign in') + '</a></p>';
    }
    host.innerHTML = h + '</div>';
    var target = new Date(member ? r.teamAt : r.publicAt).getTime(), el = document.getElementById('rv-count');
    clearInterval(tick);
    tick = setInterval(function () {
      var left = target - Date.now();
      if (left <= 0) { clearInterval(tick); start(); return; }
      if (!el) return;
      var d = Math.floor(left / 864e5), hh = Math.floor(left % 864e5 / 36e5), m = Math.floor(left % 36e5 / 6e4), s = Math.floor(left % 6e4 / 1e3);
      el.textContent = (d ? d + (d === 1 ? ' day ' : ' days ') : '') + hh + 'h ' + m + 'm ' + s + 's';
    }, 1000);
  }

  function hearts(stage) {
    if (reduce) return;
    var colors = ['#8C2F4B', '#E8A9B8', '#C9A46A', '#F6D6DC', '#F49EBB'];
    for (var i = 0; i < 44; i++) {
      var s = document.createElement('span'); s.className = 'rv-heart'; s.textContent = '\u2665'; s.setAttribute('aria-hidden', 'true');
      var x = (Math.random() * 2 - 1) * 46, y = -(30 + Math.random() * 70), r = (Math.random() * 2 - 1) * 220;
      s.style.cssText = 'color:' + colors[i % colors.length] + ';font-size:' + (14 + Math.random() * 26) + 'px;--x:' + x + 'vw;--y:' + y + 'vh;--r:' + r + 'deg;animation-delay:' + (Math.random() * 0.35) + 's';
      stage.appendChild(s);
      (function (n) { setTimeout(function () { n.remove(); }, 3600); })(s);
    }
  }

  function play(r) {
    var R = r.reveal, n = R.slides.length, at = 0, busy = false;
    var h = '<div class="rv-stage" id="rv-stage"><div class="rv-book" id="rv-book" role="group" aria-roledescription="binder" aria-label="Lila\u2019s binder, ' + n + ' pages">';
    for (var i = n - 1; i >= 0; i--) h += '<div class="rv-page" data-i="' + i + '" style="z-index:' + (n - i) + '"><img src="' + R.slides[i] + '" alt="' + esc(R.alts[i] || '') + '" width="1080" height="1350" draggable="false"><span class="rv-shade" aria-hidden="true"></span></div>';
    h += '</div>'
      + '<p class="rv-hint" id="rv-hint">Tap the page to turn it</p>'
      + '<div class="rv-nav"><button type="button" class="btn" id="rv-back" disabled>Back</button><span class="rv-dots" id="rv-dots" aria-hidden="true"></span><button type="button" class="btn btn-solid" id="rv-next">Turn the page</button></div>'
      + '<div class="rv-done" id="rv-done" hidden><h2>' + esc(R.title) + '</h2><p>' + esc(R.line) + '</p>'
      + (r.who === 'team'
        ? '<p class="rv-secret"><strong>You\u2019re seeing this a day early.</strong> Please keep it between us until ' + esc(when(r.publicAt)) + '. After that, shout it everywhere.</p>'
        : '<p class="rv-actions"><a class="btn btn-solid" href="/team/share/">Share it</a> <a class="btn" href="/books/">About the book</a></p>')
      + '</div><p class="rv-live" aria-live="polite" id="rv-live"></p></div>';
    host.innerHTML = h;
    var book = document.getElementById('rv-book'), pages = [].slice.call(book.querySelectorAll('.rv-page')).sort(function (a, b) { return a.dataset.i - b.dataset.i; });
    var back = document.getElementById('rv-back'), next = document.getElementById('rv-next'), dots = document.getElementById('rv-dots'), done = document.getElementById('rv-done'), hint = document.getElementById('rv-hint'), live = document.getElementById('rv-live'), stage = document.getElementById('rv-stage');
    function paint() {
      var d = ''; for (var i = 0; i < n; i++) d += '<i' + (i === at ? ' class="on"' : '') + '></i>'; dots.innerHTML = d;
      back.disabled = at === 0; next.textContent = at === n - 1 ? 'See it again' : (at === n - 2 ? 'Reveal the title' : 'Turn the page');
      done.hidden = at !== n - 1; hint.hidden = at !== 0;
      live.textContent = 'Page ' + (at + 1) + ' of ' + n + '. ' + (R.alts[at] || '');
    }
    function go(to) {
      if (busy || to === at || to < 0 || to >= n) return;
      busy = true;
      var fwd = to > at, last = fwd && to === n - 1;
      if (to === 0 && at === n - 1) { pages.forEach(function (p) { p.classList.remove('turned', 'slow'); }); at = 0; busy = false; paint(); return; }
      var p = pages[fwd ? at : to];
      p.classList.toggle('slow', last);
      p.classList.toggle('turned', fwd);
      at = to; paint();
      setTimeout(function () { busy = false; if (last) hearts(stage); }, reduce ? 50 : (last ? 1250 : 800));
    }
    function fwd() { go(at === n - 1 ? 0 : at + 1); }
    book.addEventListener('click', fwd);
    next.addEventListener('click', fwd);
    back.addEventListener('click', function () { go(at - 1); });
    document.addEventListener('keydown', function (e) {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); if (at < n - 1) go(at + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(at - 1); }
    });
    var x0 = null;
    book.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    book.addEventListener('touchend', function (e) { if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null; if (dx > 50) { e.preventDefault(); go(at - 1); } }, { passive: false });
    paint();
  }

  function start() {
    ask().then(function (r) {
      if (!r || !r.ok) { host.innerHTML = '<div class="rv-wait"><h2>One moment</h2><p>The binder is being stubborn. Refresh the page to try again.</p></div>'; return; }
      if (r.open && r.reveal && r.reveal.slides && r.reveal.slides.length) play(r); else locked(r);
    });
  }
  start();
})();
