/* Report picker: Daily / Weekly / Monthly switch, previous/next arrows and a calendar.
   Only dates that have a published report can be opened. Reads data/archive/index.json. */
(function () {
  var bar = document.getElementById('report-bar');
  if (!bar || !window.dash) return;

  var MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var MS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var IDX = { daily: [], weekly: [], monthly: [] }, idxLoaded = false, view = null, cur = dash.report();

  // ---------- small helpers (all dates handled in UTC to avoid time-zone drift) ----------
  function h(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = String(text); return n; }
  function D(iso) { var p = String(iso).split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +(p[2] || 1))); }
  function I(d) { return d.toISOString().slice(0, 10); }
  function add(d, n) { return new Date(d.getTime() + n * 864e5); }
  function monday(d) { return add(d, -((d.getUTCDay() + 6) % 7)); }
  function todayIST() { return I(new Date(Date.now() + 330 * 60000)); }
  function dm(d) { return d.getUTCDate() + ' ' + MS[d.getUTCMonth()]; }
  function dayLabel(iso) { var d = D(iso); return WD[d.getUTCDay()] + ', ' + dm(d) + ' ' + d.getUTCFullYear(); }
  function weekEnd(id) { for (var i = 0; i < IDX.weekly.length; i++) if (IDX.weekly[i].id === id) return D(IDX.weekly[i].end); return add(D(id), 4); }
  function weekLabel(id) {
    var a = D(id), b = weekEnd(id);
    return a.getUTCMonth() === b.getUTCMonth() ? a.getUTCDate() + '–' + dm(b) + ' ' + b.getUTCFullYear() : dm(a) + ' – ' + dm(b) + ' ' + b.getUTCFullYear();
  }
  function monthLabel(id) { var d = D(id + '-01'); return MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); }
  function ids(kind) { return (IDX[kind] || []).map(function (r) { return r.id; }); }
  function has(kind, id) { return ids(kind).indexOf(id) > -1; }
  function firstSaturdayAfterMonth(monthId) {
    var d = D(monthId + '-01'); var n = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
    while (n.getUTCDay() !== 6) n = add(n, 1);
    return n;
  }
  function param(kind, id) { return kind === 'weekly' ? 'w' + id : kind === 'monthly' ? 'm' + id : id; }
  function latestDailyId() { var a = ids('daily'); return a.length ? a[a.length - 1] : null; }
  function isLatestDaily() { return cur.kind === 'daily' && (cur.latest || cur.id === latestDailyId()); }
  function go(kind, id) {
    close();
    if (kind === 'daily' && id && id === latestDailyId()) dash.open(null);
    else dash.open(id ? param(kind, id) : null);
  }

  // ---------- bar skeleton ----------
  var kindsBox = h('div', 'rb-kinds'); kindsBox.setAttribute('role', 'group'); kindsBox.setAttribute('aria-label', 'Report type');
  var kindBtn = {};
  [['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']].forEach(function (k) {
    var b = h('button', 'rb-kind'); b.type = 'button'; b.setAttribute('data-kind', k[0]);
    b.append(h('span', null, k[1]), h('span', 'rb-count', ''));
    b.addEventListener('click', function () {
      var list = ids(k[0]); if (!list.length) return;
      if (k[0] === 'daily') go('daily', null); else go(k[0], list[list.length - 1]);
    });
    kindBtn[k[0]] = b; kindsBox.append(b);
  });

  var nav = h('div', 'rb-nav');
  var prev = h('button', 'rb-step'); prev.type = 'button'; prev.setAttribute('aria-label', 'Previous report'); prev.textContent = '‹';
  var next = h('button', 'rb-step'); next.type = 'button'; next.setAttribute('aria-label', 'Next report'); next.textContent = '›';
  var pick = h('button', 'rb-current'); pick.type = 'button'; pick.setAttribute('aria-haspopup', 'dialog'); pick.setAttribute('aria-expanded', 'false');
  pick.innerHTML = '<svg class="rb-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
  var pickLabel = h('span', 'rb-label', 'Loading…'), pickTag = h('span', 'rb-tag', ''), caret = h('span', 'rb-caret', '▾');
  pick.append(pickLabel, pickTag, caret);
  nav.append(prev, pick, next);

  var latest = h('button', 'rb-latest', 'Latest ↗'); latest.type = 'button';
  latest.addEventListener('click', function () { go('daily', null); });

  var pop = h('div', 'rb-pop'); pop.hidden = true; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Report calendar');
  bar.append(kindsBox, nav, latest, pop);

  function step(delta) {
    var list = ids(cur.kind), id = cur.id || (cur.kind === 'daily' ? latestDailyId() : null);
    var i = list.indexOf(id), j = i + delta;
    if (i < 0) { // current report not listed: find the nearest one in that direction
      j = -1;
      for (var k = 0; k < list.length; k++) { if (delta < 0 ? list[k] < id : list[k] > id) { if (delta < 0) j = k; else { j = k; break; } } }
    }
    if (j >= 0 && j < list.length) go(cur.kind, list[j]);
  }
  prev.addEventListener('click', function () { step(-1); });
  next.addEventListener('click', function () { step(1); });

  // ---------- popover ----------
  function open() {
    var id = cur.id || latestDailyId() || todayIST();
    view = cur.kind === 'monthly' ? id : (cur.kind === 'weekly' ? I(weekEnd(id)).slice(0, 7) : String(id).slice(0, 7));
    renderCal(); pop.hidden = false; pick.setAttribute('aria-expanded', 'true'); bar.classList.add('is-open');
    var f = pop.querySelector('.is-selected') || pop.querySelector('.cal-day.has') || pop.querySelector('button');
    if (f) f.focus({ preventScroll: true });
  }
  function close() { if (pop.hidden) return; pop.hidden = true; pick.setAttribute('aria-expanded', 'false'); bar.classList.remove('is-open'); }
  pick.addEventListener('click', function () { if (pop.hidden) open(); else close(); });
  document.addEventListener('click', function (e) { if (!pop.hidden && !bar.contains(e.target)) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pop.hidden) { close(); pick.focus(); } });

  function monthBounds() {
    var all = ids('daily').concat(ids('weekly'), ids('monthly').map(function (m) { return m + '-01'; }));
    all.sort();
    var min = all.length ? all[0].slice(0, 7) : todayIST().slice(0, 7);
    var max = todayIST().slice(0, 7);
    if (all.length && all[all.length - 1].slice(0, 7) > max) max = all[all.length - 1].slice(0, 7);
    return [min, max];
  }
  function shiftMonth(m, n) { var d = D(m + '-01'); return I(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1))).slice(0, 7); }

  function renderCal() {
    var b = monthBounds(), today = todayIST();
    pop.replaceChildren();

    var head = h('div', 'cal-head');
    var pm = h('button', 'cal-arrow', '‹'); pm.type = 'button'; pm.setAttribute('aria-label', 'Previous month'); pm.disabled = view <= b[0];
    var nm = h('button', 'cal-arrow', '›'); nm.type = 'button'; nm.setAttribute('aria-label', 'Next month'); nm.disabled = view >= b[1];
    pm.addEventListener('click', function (e) { e.stopPropagation(); view = shiftMonth(view, -1); renderCal(); });
    nm.addEventListener('click', function (e) { e.stopPropagation(); view = shiftMonth(view, 1); renderCal(); });
    head.append(pm, h('div', 'cal-title', monthLabel(view)), nm);
    pop.append(head);

    // Monthly report chip for the month on view
    var mchip;
    if (has('monthly', view)) {
      mchip = h('button', 'cal-month has'); mchip.type = 'button';
      mchip.append(h('span', 'cal-diamond', '◆'), document.createTextNode(' ' + MON[D(view + '-01').getUTCMonth()] + ' monthly report'));
      if (cur.kind === 'monthly' && cur.id === view) mchip.classList.add('is-selected');
      mchip.addEventListener('click', function () { go('monthly', view); });
    } else {
      var due = firstSaturdayAfterMonth(view);
      mchip = h('div', 'cal-month');
      mchip.append(h('span', 'cal-diamond', '◆'), document.createTextNode(I(due) > today
        ? ' Monthly report out Sat ' + dm(due) + ', 2 AM IST'
        : ' No monthly report for this month'));
    }
    pop.append(mchip);

    var grid = h('div', 'cal-grid'); grid.setAttribute('role', 'grid');
    grid.append(h('div', 'cal-dow wk', 'Week'));
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach(function (d) { grid.append(h('div', 'cal-dow', d)); });

    var first = D(view + '-01'), start = monday(first);
    var lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
    for (var w = start; w <= lastDay; w = add(w, 7)) {
      var wid = I(w), sat = add(w, 5), wk;
      if (has('weekly', wid)) {
        wk = h('button', 'cal-week has'); wk.type = 'button';
        wk.setAttribute('aria-label', 'Weekly report, ' + weekLabel(wid)); wk.title = 'Weekly report · ' + weekLabel(wid);
        wk.textContent = 'W';
        if (cur.kind === 'weekly' && cur.id === wid) wk.classList.add('is-selected');
        (function (x) { wk.addEventListener('click', function () { go('weekly', x); }); })(wid);
      } else {
        wk = h('span', 'cal-week', 'W');
        wk.title = I(sat) >= today ? 'Weekly report out Sat ' + dm(sat) + ', 1 AM IST' : 'No weekly report for this week';
      }
      grid.append(wk);
      for (var i = 0; i < 7; i++) {
        var d = add(w, i), id = I(d), out = d.getUTCMonth() !== first.getUTCMonth(), cell;
        var cls = 'cal-day' + (out ? ' out' : '') + (i >= 5 ? ' wkend' : '') + (id === today ? ' today' : '');
        if (cur.kind === 'weekly' && cur.id === wid) cls += ' in-week';
        if (has('daily', id)) {
          cell = h('button', cls + ' has'); cell.type = 'button';
          cell.setAttribute('aria-label', 'Daily report, ' + dayLabel(id));
          cell.title = dayLabel(id);
          if (cur.kind === 'daily' && (cur.id === id)) { cell.classList.add('is-selected'); cell.setAttribute('aria-current', 'date'); }
          (function (x) { cell.addEventListener('click', function () { go('daily', x); }); })(id);
        } else {
          cell = h('span', cls);
        }
        cell.append(h('span', 'n', d.getUTCDate()));
        if (has('daily', id)) cell.append(h('span', 'dot'));
        grid.append(cell);
      }
    }
    pop.append(grid);

    var leg = h('div', 'cal-legend');
    leg.append(h('span', 'lg-d', 'Daily'), h('span', 'lg-w', 'Weekly'), h('span', 'lg-m', 'Monthly'));
    pop.append(leg);
    pop.append(h('p', 'cal-note', 'Only highlighted dates have a published report. Daily reports land at 7 PM IST on weekdays, weekly reports on Saturdays at 1 AM, monthly reports on the first Saturday of the next month at 2 AM.'));
  }

  // ---------- sync with the loaded report ----------
  function update() {
    var k = cur.kind;
    ['daily', 'weekly', 'monthly'].forEach(function (x) {
      var b = kindBtn[x], n = (IDX[x] || []).length;
      b.setAttribute('aria-pressed', x === k ? 'true' : 'false');
      b.querySelector('.rb-count').textContent = idxLoaded ? String(n) : '';
      b.disabled = idxLoaded && !n && x !== 'daily';
      if (b.disabled) {
        if (x === 'weekly') { var s = add(monday(D(todayIST())), 5); b.title = 'First weekly report: Sat ' + dm(s) + ', 1 AM IST'; }
        else { var m = firstSaturdayAfterMonth(todayIST().slice(0, 7)); b.title = 'First monthly report: Sat ' + dm(m) + ', 2 AM IST'; }
      } else b.title = x === 'daily' ? 'Latest daily report' : 'Latest ' + x + ' report';
    });
    var id = cur.id;
    pickLabel.textContent = !id ? 'Latest report' : k === 'weekly' ? weekLabel(id) : k === 'monthly' ? monthLabel(id) : dayLabel(id);
    pickTag.textContent = k === 'weekly' ? 'Weekly' : k === 'monthly' ? 'Monthly' : 'Daily';
    pickTag.className = 'rb-tag t-' + k;
    var list = ids(k), i = list.indexOf(id || latestDailyId());
    prev.disabled = !idxLoaded || !list.length || (i === 0) || (i < 0 && !list.some(function (x) { return x < id; }));
    next.disabled = !idxLoaded || !list.length || (i === list.length - 1) || (i < 0 && !list.some(function (x) { return x > id; }));
    latest.hidden = isLatestDaily();
    if (!pop.hidden) renderCal();
  }

  dash.onReport(function (spec) { cur = spec; update(); });
  fetch('data/archive/index.json', { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (j) { IDX = { daily: j.daily || [], weekly: j.weekly || [], monthly: j.monthly || [] }; })
    .catch(function () {})
    .then(function () { idxLoaded = true; update(); });
})();
