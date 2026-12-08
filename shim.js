/* Loads a report (latest daily by default, or an archived daily/weekly/monthly one chosen with ?r=)
   and provides the small `dash` API that app.js draws with.
   ?r=2026-12-07   daily report for that date
   ?r=w2026-12-07  weekly report for the week starting Monday 7 Dec 2026
   ?r=m2026-12     monthly report for December 2026 */
window.dash = (function () {
  var DATA = null, status = 'loading', draws = {}, calcs = {}, widths = new WeakMap();
  var current = { kind: 'daily', id: null, url: 'data.json', latest: true }, listeners = [], seq = 0;

  function rowsFor(id) {
    if (calcs[id]) {
      if (status !== 'ok') return { status: status, data: null };
      var c = calcs[id];
      try { return { status: 'ok', data: c.fn.apply(null, c.inputs.map(function (i) { return DATA[i] || []; })) }; }
      catch (e) { return { status: 'error', data: null }; }
    }
    if (status !== 'ok') return { status: status, data: [] };
    return DATA[id] ? { status: 'ok', data: DATA[id] } : { status: 'missing', data: [] };
  }
  function run(name) {
    var fn = draws[name]; if (!fn) return;
    document.querySelectorAll('[data-draw="' + name + '"]').forEach(function (el) {
      try { fn(el); } catch (e) { if (window.console) console.error('draw ' + name, e); }
    });
  }
  function runAll() { Object.keys(draws).forEach(run); }
  var ro = ('ResizeObserver' in window) ? new ResizeObserver(function (entries) {
    entries.forEach(function (en) {
      var el = en.target, w = Math.round(en.contentRect.width), prev = widths.get(el);
      if (w > 0 && prev !== undefined && Math.abs(prev - w) > 4) { widths.set(el, w); var n = el.getAttribute('data-draw'); var fn = draws[n]; if (fn) { try { fn(el); } catch (e) {} } }
      else if (prev === undefined) widths.set(el, w);
    });
  }) : null;

  function parse(r) {
    var m;
    if (r && (m = /^(\d{4}-\d{2}-\d{2})$/.exec(r))) return { kind: 'daily', id: m[1], url: 'data/archive/daily/' + m[1] + '.json' };
    if (r && (m = /^w(\d{4}-\d{2}-\d{2})$/.exec(r))) return { kind: 'weekly', id: m[1], url: 'data/archive/weekly/' + m[1] + '.json' };
    if (r && (m = /^m(\d{4}-\d{2})$/.exec(r))) return { kind: 'monthly', id: m[1], url: 'data/archive/monthly/' + m[1] + '.json' };
    return { kind: 'daily', id: null, url: 'data.json', latest: true };
  }
  function param(spec) {
    if (!spec || spec.latest) return null;
    return (spec.kind === 'weekly' ? 'w' : spec.kind === 'monthly' ? 'm' : '') + spec.id;
  }
  function fromLocation() {
    var r = null;
    try { r = new URLSearchParams(location.search).get('r'); } catch (e) {}
    return parse(r);
  }
  function applyKind(kind) {
    document.documentElement.setAttribute('data-report', kind);
    // Swap period-specific wording: elements carry data-weekly / data-monthly alternatives.
    document.querySelectorAll('[data-kind-text]').forEach(function (el) {
      if (el.__daily === undefined) el.__daily = el.innerHTML;
      var alt = kind === 'weekly' ? el.getAttribute('data-weekly') : kind === 'monthly' ? el.getAttribute('data-monthly') : null;
      if (alt != null) el.textContent = alt; else el.innerHTML = el.__daily;
    });
  }
  function load(spec) {
    var my = ++seq;
    current = spec; status = 'loading'; DATA = null;
    applyKind(spec.kind);
    runAll(); notify();
    fetch(spec.url, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) {
        if (my !== seq) return;
        DATA = j; status = 'ok';
        var s = j && j.summary && j.summary[0];
        if (spec.latest && s && s.date) current.id = s.date;
        runAll(); notify();
      })
      .catch(function () { if (my !== seq) return; status = 'error'; runAll(); notify(); });
  }
  function notify() { listeners.forEach(function (fn) { try { fn(current, status, DATA); } catch (e) {} }); }
  function open(r) {
    var spec = parse(r);
    var p = param(spec);
    try {
      var u = new URL(location.href);
      if (p) u.searchParams.set('r', p); else u.searchParams.delete('r');
      history.pushState(null, '', u.pathname + u.search + u.hash);
    } catch (e) {}
    load(spec);
  }
  window.addEventListener('popstate', function () { load(fromLocation()); });

  document.addEventListener('DOMContentLoaded', function () {
    if (ro) document.querySelectorAll('[data-draw]').forEach(function (el) { ro.observe(el); });
    load(fromLocation());
  });
  return {
    colors: ['#06b6d4', '#8b5cf6', '#f472b6', '#f59e0b'],
    data: rowsFor,
    calc: function (id, o) { calcs[id] = o; },
    draw: function (name, fn) { if (fn) draws[name] = fn; else run(name); },
    onData: function () {},
    report: function () { return current; },
    reportParam: function () { return param(current); },
    open: open,
    onReport: function (fn) { listeners.push(fn); try { fn(current, status, DATA); } catch (e) {} },
    setLink: function (n) { try { history.replaceState(null, '', location.pathname + location.search + '#' + n); } catch (e) {} }
  };
})();
