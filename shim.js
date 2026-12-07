/* Loads data.json and provides the small `dash` API that app.js draws with. */
window.dash = (function () {
  var DATA = null, status = 'loading', draws = {}, calcs = {}, widths = new WeakMap();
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
  function load() {
    fetch('data.json', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) { DATA = j; status = 'ok'; runAll(); })
      .catch(function () { status = 'error'; runAll(); });
  }
  document.addEventListener('DOMContentLoaded', function () {
    if (ro) document.querySelectorAll('[data-draw]').forEach(function (el) { ro.observe(el); });
    runAll(); load();
  });
  return {
    colors: ['#06b6d4', '#8b5cf6', '#f472b6', '#f59e0b'],
    data: rowsFor,
    calc: function (id, o) { calcs[id] = o; },
    draw: function (name, fn) { if (fn) draws[name] = fn; else run(name); },
    onData: function () {},
    setLink: function (n) { try { history.replaceState(null, '', '#' + n); } catch (e) {} }
  };
})();
