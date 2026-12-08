(function () {
  // ---------- helpers ----------
  var animated = window.__mpAnimated = window.__mpAnimated || {};
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }
  function mark(n, src, field, row) {
    n.setAttribute('data-source', src);
    n.setAttribute('data-field', field);
    if (row !== undefined) n.setAttribute('data-row', String(row));
    return n;
  }
  function num(v) { var x = typeof v === 'number' ? v : parseFloat(v); return isFinite(x) ? x : null; }
  function inr(v, d) {
    var x = num(v); if (x === null) return '—';
    d = d === undefined ? 2 : d;
    return x.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function signed(v, d) { var x = num(v); if (x === null) return '—'; return (x > 0 ? '+' : x < 0 ? '-' : '') + inr(Math.abs(x), d); }
  function pct(v) { var x = num(v); if (x === null) return '—'; return signed(x, 2) + '%'; }
  function dir(v) { var x = num(v); return x === null ? '' : x > 0 ? 'up' : x < 0 ? 'down' : ''; }
  function safeUrl(u) { return typeof u === 'string' && /^https?:\/\//i.test(u) ? u : null; }
  function srcLink(u) {
    var url = safeUrl(u); if (!url) return null;
    var a = h('a', 's-src', 'Source ↗'); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    try { a.textContent = 'Source: ' + new URL(url).hostname.replace(/^www\./, '') + ' ↗'; } catch (e) {}
    return a;
  }
  // Returns rows when ready; otherwise renders a state into el and returns null.
  function rows(id, el, placeholder) {
    var r = dash.data(id);
    if (r.status === 'ok') { el.classList.remove('dash-skeleton'); return Array.isArray(r.data) ? r.data : []; }
    el.replaceChildren();
    if (r.status === 'loading') { el.classList.add('dash-skeleton'); return null; }
    el.classList.remove('dash-skeleton');
    if (r.status === 'error' || r.status === 'missing') { el.append(h('div', 'mp-fail', 'This part failed to load. The report file may be missing.')); }
    else if (placeholder !== false) { el.textContent = '—'; }
    return null;
  }
  function field(id, el, f, fallback) {
    var r = dash.data(id);
    if (r.status !== 'ok') { el.textContent = '—'; if (r.status === 'loading') el.classList.add('dash-skeleton'); else el.classList.remove('dash-skeleton'); return; }
    el.classList.remove('dash-skeleton');
    var v = r.data && r.data[0] ? r.data[0][f] : null;
    el.textContent = v == null ? (fallback || '—') : String(v);
  }
  function tipFor(container) {
    var t = h('div', 'mp-tip'); t.hidden = true; container.append(t); return t;
  }
  function placeTip(tip, container, evt, nodes) {
    tip.replaceChildren.apply(tip, nodes);
    tip.hidden = false;
    var r = container.getBoundingClientRect();
    var x = evt.clientX - r.left + 14, y = evt.clientY - r.top + 14;
    var w = tip.offsetWidth || 200;
    if (x + w > r.width) x = Math.max(4, evt.clientX - r.left - w - 14);
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  function kind() { try { return dash.report().kind || 'daily'; } catch (e) { return 'daily'; } }
  var PER = {
    daily: { when: 'today', prev: 'prev', vol: 'Number of shares traded on NSE today.',
      deliv: 'Share of traded quantity taken into demat accounts rather than squared off the same day. Low = mostly speculative day trading; high = shares actually changed hands.' },
    weekly: { when: 'over the week', prev: 'prev week', vol: 'Total shares traded on NSE over the week.',
      deliv: 'Delivery % for the whole week: shares taken into demat ÷ shares traded, across all sessions. Low = mostly day trading; high = shares actually changed hands.' },
    monthly: { when: 'over the month', prev: 'prev month', vol: 'Total shares traded on NSE over the month.',
      deliv: 'Delivery % for the whole month: shares taken into demat ÷ shares traded, across all sessions. Low = mostly day trading; high = shares actually changed hands.' }
  };
  function per() { return PER[kind()] || PER.daily; }
  function basisClass(b) {
    b = String(b || '').toLowerCase();
    if (b.indexOf('confirmed') > -1) return 'b-news';
    if (b.indexOf('f&o') > -1) return 'b-fno';
    if (b.indexOf('no ') === 0 || b.indexOf('no specific') > -1 || b.indexOf('no positive') > -1) return 'b-none';
    return 'b-sector';
  }

  // ---------- calcs ----------
  dash.calc('flow_totals', {
    inputs: ['flows'],
    title: 'FII / DII net over the sessions shown',
    description: 'Sum of daily provisional net cash-market flows across all sessions in the flows file.',
    fn: function (flows) {
      var f = 0, d = 0;
      (flows || []).forEach(function (r) { f += +r.fii_net || 0; d += +r.dii_net || 0; });
      return [{ fii_total: Math.round(f * 100) / 100, dii_total: Math.round(d * 100) / 100, sessions: (flows || []).length }];
    }
  });

  // ---------- hero ----------
  dash.draw('hero-date', function (el) { field('summary', el, 'day'); });
  dash.draw('hero-kind', function (el) {
    var k = kind(); el.textContent = k === 'weekly' ? 'Weekly report' : k === 'monthly' ? 'Monthly report' : 'Daily report';
    el.className = 'mp-kindtag k-' + k;
  });
  dash.draw('hero-headline', function (el) { field('summary', el, 'headline'); });
  dash.draw('hero-mood', function (el) { field('summary', el, 'mood'); });
  dash.draw('concept-title', function (el) { field('summary', el, 'concept_title'); });
  dash.draw('concept-body', function (el) { field('summary', el, 'concept'); });
  dash.draw('method', function (el) { field('summary', el, 'method'); });

  dash.draw('breadth', function (el) {
    var d = rows('summary', el); if (!d || !d[0]) return;
    var up = num(d[0].breadth_up) || 0, dn = num(d[0].breadth_down) || 0, tot = up + dn || 1;
    var bar = h('div', 'mp-bbar');
    var g = h('span', 'g'); g.style.width = (up / tot * 100) + '%';
    var r = h('span', 'r'); r.style.width = (dn / tot * 100) + '%';
    bar.append(g, r);
    var lab = h('div', 'mp-blabels');
    var l1 = h('span'); l1.append(mark(h('b', 'num', up), 'summary', 'breadth_up', 0), document.createTextNode(' advanced'));
    var l2 = h('span'); l2.append(mark(h('b', 'num', dn), 'summary', 'breadth_down', 0), document.createTextNode(' declined'));
    lab.append(l1, l2);
    el.replaceChildren(bar, lab);
  });

  dash.draw('story', function (el) {
    var d = rows('summary', el); if (!d || !d[0]) return;
    var s = d[0].story;
    if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { s = [s]; } }
    el.replaceChildren.apply(el, (s || []).map(function (t) { return h('li', null, t); }));
  });

  // ---------- index tiles ----------
  dash.draw('index-tiles', function (el) {
    var d = rows('indices', el); if (!d) return;
    el.replaceChildren.apply(el, d.map(function (r, i) {
      var t = h('div', 'mp-tile'); t.tabIndex = 0; t.id = 'idx-' + i;
      t.style.setProperty('--tile-accent', num(r.pct) >= 0 ? 'var(--up)' : 'var(--down)');
      t.append(h('span', 't-hint', 'why? ⓘ'));
      t.append(mark(h('div', 't-name', r.index), 'indices', 'index', i));
      t.append(mark(h('div', 't-val', inr(r.close, 2)), 'indices', 'close', i));
      var c = h('div', 't-chg ' + dir(r.pct));
      c.append(mark(h('span', null, signed(r.chg, 2)), 'indices', 'chg', i), document.createTextNode('  ('), mark(h('span', null, pct(r.pct)), 'indices', 'pct', i), document.createTextNode(')'));
      t.append(c);
      t.append(mark(h('div', 't-why', r.why), 'indices', 'why', i));
      return t;
    }));
  });

  // ---------- drivers ----------
  dash.draw('drivers', function (el) {
    var d = rows('drivers', el); if (!d) return;
    el.replaceChildren.apply(el, d.map(function (r, i) {
      var c = h('article', 'mp-driver'); c.id = 'driver-' + (r.id || i);
      c.append(mark(h('span', 'd-kind', r.kind), 'drivers', 'kind', i));
      c.append(mark(h('h3', null, r.title), 'drivers', 'title', i));
      c.append(mark(h('p', null, r.what), 'drivers', 'what', i));
      var wl = h('div', 'd-wl');
      var w = h('div', 'd-w'); w.append(h('b', 'up', '▲ Winners'), mark(h('span', null, r.winners), 'drivers', 'winners', i));
      var l = h('div', 'd-l'); l.append(h('b', 'down', '▼ Losers'), mark(h('span', null, r.losers), 'drivers', 'losers', i));
      wl.append(w, l); c.append(wl);
      var det = h('details'); det.append(h('summary', null, 'The mechanism (why)'), mark(h('p', null, r.why), 'drivers', 'why', i));
      c.append(det);
      var s = srcLink(r.source); if (s) c.append(s);
      return c;
    }));
  });

  // ---------- sector chart ----------
  dash.draw('sector-chart', function (el) {
    var d = rows('sectors', el); if (!d) return;
    d = d.slice().sort(function (a, b) { return num(b.pct) - num(a.pct); });
    var W = Math.max(280, el.clientWidth - 2), rowH = 24, m = { t: 8, r: 52, b: 24, l: 0 };
    var labelW = Math.min(150, W * 0.36); m.l = labelW;
    var H = d.length * rowH + m.t + m.b;
    var ext = d3.max(d, function (r) { return Math.abs(num(r.pct)); }) || 1;
    var x = d3.scaleLinear().domain([-ext, ext]).range([m.l, W - m.r]).nice();
    var y = d3.scaleBand().domain(d.map(function (r) { return r.sector; })).range([m.t, H - m.b]).padding(0.25);
    el.replaceChildren();
    var svg = d3.select(el).append('svg').attr('viewBox', '0 0 ' + W + ' ' + H).attr('height', H).attr('role', 'img')
      .attr('aria-label', 'Sector index % change, best to worst');
    svg.append('g').attr('class', 'grid').attr('transform', 'translate(0,' + (H - m.b) + ')')
      .call(d3.axisBottom(x).ticks(Math.max(3, Math.floor(W / 110))).tickSize(-(H - m.t - m.b)).tickFormat(function (v) { return v + '%'; }))
      .call(function (g) { g.select('.domain').remove(); });
    svg.append('line').attr('class', 'zero').attr('x1', x(0)).attr('x2', x(0)).attr('y1', m.t).attr('y2', H - m.b);
    var tip = tipFor(el);
    var first = !animated.sector && !reduce; animated.sector = true;
    var bars = svg.selectAll('rect.bar').data(d).join('rect').attr('class', 'bar')
      .attr('y', function (r) { return y(r.sector); }).attr('height', y.bandwidth()).attr('rx', 3)
      .style('fill', function (r) { return num(r.pct) >= 0 ? 'var(--up)' : 'var(--down)'; })
      .attr('x', x(0)).attr('width', 0)
      .on('mousemove', function (e, r) { placeTip(tip, el, e, [h('b', null, 'Nifty ' + r.sector), h('span', null, pct(r.pct))]); })
      .on('mouseleave', function () { tip.hidden = true; });
    (first ? bars.transition().duration(700).ease(d3.easeCubicOut) : bars)
      .attr('x', function (r) { return Math.min(x(0), x(num(r.pct))); })
      .attr('width', function (r) { return Math.abs(x(num(r.pct)) - x(0)); });
    svg.selectAll('text.lab').data(d).join('text').attr('class', 'lab')
      .attr('x', m.l - 8).attr('y', function (r) { return y(r.sector) + y.bandwidth() / 2; }).attr('dy', '0.35em')
      .attr('text-anchor', 'end').text(function (r) { return r.sector; });
    svg.selectAll('text.val').data(d).join('text').attr('class', 'val')
      .attr('x', function (r) { return num(r.pct) >= 0 ? x(num(r.pct)) + 4 : x(num(r.pct)) - 4; })
      .attr('text-anchor', function (r) { return num(r.pct) >= 0 ? 'start' : 'end'; })
      .attr('y', function (r) { return y(r.sector) + y.bandwidth() / 2; }).attr('dy', '0.35em')
      .style('font-weight', 600).text(function (r) { return pct(r.pct); });
  });

  // ---------- stock bar chart + cards ----------
  function moverChart(id, side) {
    return function (el) {
      var d = rows(id, el); if (!d) return;
      var W = Math.max(280, el.clientWidth - 2), rowH = 22, m = { t: 6, r: 64, b: 8, l: 96 };
      var H = d.length * rowH + m.t + m.b;
      var mx = d3.max(d, function (r) { return Math.abs(num(r.pct)); }) || 1;
      var x = d3.scaleLinear().domain([0, mx]).range([m.l, W - m.r]);
      var y = d3.scaleBand().domain(d.map(function (r, i) { return i; })).range([m.t, H - m.b]).padding(0.22);
      var tmax = d3.max(d, function (r) { return num(r.turnover_cr) || 0; }) || 1;
      el.replaceChildren();
      var svg = d3.select(el).append('svg').attr('viewBox', '0 0 ' + W + ' ' + H).attr('height', H).attr('role', 'img')
        .attr('aria-label', (side === 'up' ? 'Biggest gainers' : 'Biggest losers') + ' by % move. Brighter bars had more turnover.');
      var tip = tipFor(el);
      var key = id + 'chart'; var first = !animated[key] && !reduce; animated[key] = true;
      var col = side === 'up' ? 'var(--up)' : 'var(--down)';
      var bars = svg.selectAll('rect').data(d).join('rect').attr('class', 'bar')
        .attr('x', m.l).attr('y', function (r, i) { return y(i); }).attr('height', y.bandwidth()).attr('rx', 3)
        .style('fill', col).style('opacity', function (r) { return 0.35 + 0.65 * Math.sqrt((num(r.turnover_cr) || 0) / tmax); })
        .attr('width', 0)
        .on('mousemove', function (e, r) {
          placeTip(tip, el, e, [h('b', null, r.symbol + ' · ' + pct(r.pct)), h('span', null, 'Turnover ₹' + inr(r.turnover_cr, 1) + ' Cr'), h('div', null, r.theme), h('div', 'mp-note', 'Click to jump to the card')]);
        })
        .on('mouseleave', function () { tip.hidden = true; })
        .on('click', function (e, r) {
          var card = document.getElementById(id + '-card-' + r.rank);
          if (card) { card.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }); card.classList.add('flash'); setTimeout(function () { card.classList.remove('flash'); }, 1600); }
        });
      (first ? bars.transition().duration(700).delay(function (r, i) { return i * 25; }).ease(d3.easeCubicOut) : bars)
        .attr('width', function (r) { return Math.max(1, x(Math.abs(num(r.pct))) - m.l); });
      svg.selectAll('text.sym').data(d).join('text').attr('class', 'sym').attr('x', m.l - 8)
        .attr('y', function (r, i) { return y(i) + y.bandwidth() / 2; }).attr('dy', '0.35em').attr('text-anchor', 'end').text(function (r) { return r.symbol; });
      svg.selectAll('text.val').data(d).join('text').attr('class', 'val')
        .attr('x', function (r) { return x(Math.abs(num(r.pct))) + 6; })
        .attr('y', function (r, i) { return y(i) + y.bandwidth() / 2; }).attr('dy', '0.35em').style('font-weight', 600)
        .text(function (r) { return pct(r.pct); });
      var note = h('div', 'mp-note', 'Bar length = % move. Brighter = more rupee turnover, i.e. more conviction behind the move.');
      el.append(note);
    };
  }
  function moverCards(id, side) {
    return function (el) {
      var d = rows(id, el); if (!d) return;
      el.replaceChildren.apply(el, d.map(function (r, i) {
        var c = h('article', 'mp-stock ' + (side === 'up' ? 'is-up' : 'is-down')); c.id = id + '-card-' + r.rank;
        var top = h('div', 's-top');
        top.append(mark(h('div', 's-rank', '#' + r.rank), id, 'rank', i));
        var idb = h('div', 's-id');
        idb.append(mark(h('div', 's-sym', r.symbol), id, 'symbol', i), mark(h('div', 's-name', r.name), id, 'name', i));
        var mv = h('div', 's-move');
        mv.append(mark(h('div', 's-pct ' + dir(r.pct), pct(r.pct)), id, 'pct', i));
        var pr = h('div', 's-price'); pr.append(document.createTextNode('₹'), mark(h('span', null, inr(r.close, 2)), id, 'close', i), document.createTextNode(' · ' + per().prev + ' ₹'), mark(h('span', null, inr(r.prev_close, 2)), id, 'prev_close', i));
        mv.append(pr);
        top.append(idb, mv); c.append(top);
        var tags = h('div', 's-tags');
        tags.append(mark(h('span', 'mp-badge ' + basisClass(r.basis), r.basis), id, 'basis', i), mark(h('span', 's-chip', r.sector), id, 'sector', i));
        c.append(tags);
        c.append(mark(h('div', 's-theme', r.theme), id, 'theme', i));
        c.append(mark(h('p', 's-why', r.why), id, 'why', i));
        var tech = h('div', 's-tech'); tech.append(h('b', null, 'Technical read: '), mark(h('span', null, r.tech), id, 'tech', i));
        c.append(tech);
        var met = h('div', 's-metrics');
        var m1 = h('div', 's-metric'); m1.tabIndex=0;m1.setAttribute('data-tip', 'Rupee value traded ' + per().when + '. Higher turnover = more money behind the move, so it is less likely to be noise.');
        var v1 = h('div', 'm-v'); v1.append(document.createTextNode('₹'), mark(h('span', null, inr(r.turnover_cr, 1)), id, 'turnover_cr', i), document.createTextNode(' Cr'));
        m1.append(h('div', 'm-k', 'Turnover ⓘ'), v1);
        var m2 = h('div', 's-metric'); m2.tabIndex=0;m2.setAttribute('data-tip', per().vol);
        m2.append(h('div', 'm-k', 'Volume ⓘ'), mark(h('div', 'm-v', inr(r.volume, 0)), id, 'volume', i));
        var m3 = h('div', 's-metric'); m3.tabIndex=0;m3.setAttribute('data-tip', per().deliv);
        var dv = num(r.delivery_pct);
        var v3 = dv === null ? h('div', 'm-v', 'n/a') : mark(h('div', 'm-v', inr(dv, 2) + '%'), id, 'delivery_pct', i);
        var bar = h('div', 's-dbar'); var bs = h('span'); bs.style.width = (dv || 0) + '%'; bar.append(bs);
        m3.append(h('div', 'm-k', 'Delivery ⓘ'), v3, bar);
        met.append(m1, m2, m3); c.append(met);
        var s = srcLink(r.source); if (s) c.append(s);
        return c;
      }));
    };
  }
  dash.draw('buy-chart', moverChart('buying', 'up'));
  dash.draw('sell-chart', moverChart('selling', 'down'));
  dash.draw('buy-cards', moverCards('buying', 'up'));
  dash.draw('sell-cards', moverCards('selling', 'down'));

  // ---------- flows ----------
  dash.draw('flow-latest', function (el) {
    var d = rows('flows', el); if (!d || !d.length) return;
    var i = d.length - 1, r = d[i];
    var tot = dash.data('flow_totals');
    function box(label, fieldName, v, who) {
      var b = h('div', 'mp-flowbox');
      b.append(h('div', 'f-k', label + ' · ' + r.date));
      var fv = h('div', 'f-v ' + dir(v)); fv.append(document.createTextNode('₹'), mark(h('span', null, signed(v, 2)), 'flows', fieldName, i), document.createTextNode(' Cr'));
      b.append(fv);
      var s = h('div', 'f-s');
      if (tot.status === 'ok' && tot.data && tot.data[0]) {
        var tv = tot.data[0][who];
        s.append(document.createTextNode('Across the ' + tot.data[0].sessions + ' sessions shown: ₹'), mark(h('b', dir(tv), signed(tv, 2)), 'flow_totals', who, 0), document.createTextNode(' Cr'));
      }
      b.append(s);
      return b;
    }
    el.replaceChildren(box('FII net', 'fii_net', r.fii_net, 'fii_total'), box('DII net', 'dii_net', r.dii_net, 'dii_total'));
  });

  dash.draw('flow-chart', function (el) {
    var d = rows('flows', el); if (!d) return;
    var W = Math.max(280, el.clientWidth - 2), H = 260, m = { t: 16, r: 10, b: 34, l: 58 };
    var keys = ['fii_net', 'dii_net'], names = { fii_net: 'FII', dii_net: 'DII' };
    var colors = { fii_net: dash.colors[0], dii_net: dash.colors[1] || dash.colors[0] };
    var x0 = d3.scaleBand().domain(d.map(function (r) { return r.date; })).range([m.l, W - m.r]).padding(0.25);
    var x1 = d3.scaleBand().domain(keys).range([0, x0.bandwidth()]).padding(0.12);
    var vals = []; d.forEach(function (r) { keys.forEach(function (k) { vals.push(num(r[k]) || 0); }); });
    var y = d3.scaleLinear().domain([Math.min(0, d3.min(vals)), Math.max(0, d3.max(vals))]).nice().range([H - m.b, m.t]);
    el.replaceChildren();
    var legend = h('div', 'mp-note');
    keys.forEach(function (k) { var sw = h('span'); sw.style.display = 'inline-block'; sw.style.width = '10px'; sw.style.height = '10px'; sw.style.borderRadius = '2px'; sw.style.background = colors[k]; sw.style.margin = '0 6px 0 12px'; legend.append(sw, document.createTextNode(names[k] + ' net (₹ Cr)')); });
    el.append(legend);
    var svg = d3.select(el).append('svg').attr('viewBox', '0 0 ' + W + ' ' + H).attr('height', H).attr('role', 'img').attr('aria-label', 'Daily FII and DII net cash-market flows in rupees crore');
    svg.append('g').attr('class', 'grid').attr('transform', 'translate(' + m.l + ',0)')
      .call(d3.axisLeft(y).ticks(5).tickSize(-(W - m.l - m.r)).tickFormat(function (v) { return d3.format(',')(v); }))
      .call(function (g) { g.select('.domain').remove(); });
    svg.append('line').attr('class', 'zero').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0));
    var fmtD = d3.utcFormat('%d %b');
    svg.append('g').attr('class', 'axis').attr('transform', 'translate(0,' + (H - m.b) + ')')
      .call(d3.axisBottom(x0).tickFormat(function (s) { var dt = new Date(s + 'T00:00:00Z'); return isNaN(dt) ? s : fmtD(dt); }))
      .call(function (g) { g.select('.domain').remove(); });
    var tip = tipFor(el);
    var first = !animated.flow && !reduce; animated.flow = true;
    var g = svg.selectAll('g.day').data(d).join('g').attr('class', 'day').attr('transform', function (r) { return 'translate(' + x0(r.date) + ',0)'; });
    var bars = g.selectAll('rect').data(function (r) { return keys.map(function (k) { return { k: k, v: num(r[k]) || 0, date: r.date }; }); }).join('rect')
      .attr('class', 'bar').attr('x', function (p) { return x1(p.k); }).attr('width', x1.bandwidth()).attr('rx', 3)
      .style('fill', function (p) { return colors[p.k]; })
      .attr('y', y(0)).attr('height', 0)
      .on('mousemove', function (e, p) { placeTip(tip, el, e, [h('b', null, names[p.k] + ' · ' + p.date), h('span', dir(p.v), '₹' + signed(p.v, 2) + ' Cr')]); })
      .on('mouseleave', function () { tip.hidden = true; });
    (first ? bars.transition().duration(700).ease(d3.easeCubicOut) : bars)
      .attr('y', function (p) { return y(Math.max(0, p.v)); }).attr('height', function (p) { return Math.abs(y(p.v) - y(0)); });
  });

  // ---------- F&O ----------
  function findRow(d, name) { for (var i = 0; i < d.length; i++) if (d[i].metric === name) return i; return -1; }
  dash.draw('buildup-quad', function (el) {
    var d = rows('fno', el); if (!d) return;
    var spec = [
      ['Long build-up stocks', 'lb', 'Long build-up', 'Price ▲ · OI ▲'],
      ['Short covering stocks', 'sc', 'Short covering', 'Price ▲ · OI ▼'],
      ['Short build-up stocks', 'sb', 'Short build-up', 'Price ▼ · OI ▲'],
      ['Long unwinding stocks', 'lu', 'Long unwinding', 'Price ▼ · OI ▼']
    ];
    el.replaceChildren.apply(el, spec.map(function (s) {
      var i = findRow(d, s[0]); var q = h('div', 'mp-q ' + s[1]); q.id = 'quad-' + s[1];
      q.append(h('div', 'q-k', s[2]), h('div', 'q-arrows', s[3]));
      if (i > -1) { q.append(mark(h('div', 'q-v', d[i].value), 'fno', 'value', i), mark(h('div', 'q-n', d[i].note), 'fno', 'note', i)); }
      else q.append(h('div', 'q-v', '—'));
      return q;
    }));
  });
  dash.draw('pcr', function (el) {
    var d = rows('fno', el); if (!d) return;
    var out = [];
    [['Nifty PCR (8 Dec expiry)', 'Nifty', 'Nifty max call OI strike', 'Nifty max put OI strike'],
     ['Bank Nifty PCR', 'Bank Nifty', 'Bank Nifty max call OI strike', 'Bank Nifty max put OI strike']].forEach(function (s) {
      var i = findRow(d, s[0]); if (i < 0) return;
      var v = num(d[i].value) || 0;
      var mm = h('div', 'mp-meter');
      var head = h('div', 'mm-head'); head.append(h('span', 'mm-name', s[1] + ' PCR'), mark(h('span', 'mm-val', inr(v, 2)), 'fno', 'value', i));
      var track = h('div', 'mm-track'); var pin = h('span', 'mm-pin'); pin.style.left = Math.max(0, Math.min(100, v / 2 * 100)) + '%'; track.append(pin);
      var scale = h('div', 'mm-scale'); ['0 · call-heavy', '1 · balanced', '2 · put-heavy'].forEach(function (t) { scale.append(h('span', null, t)); });
      mm.append(head, track, scale);
      out.push(mm);
      var walls = h('div', 'mp-walls');
      var ci = findRow(d, s[2]), pi = findRow(d, s[3]);
      if (ci > -1) { var w1 = h('div', 'mp-wall'); w1.setAttribute('data-tip', d[ci].note || ''); w1.append(mark(h('b', 'down', inr(d[ci].value, 0)), 'fno', 'value', ci), h('span', null, 'Call wall (resistance) ⓘ')); walls.append(w1); }
      if (pi > -1) { var w2 = h('div', 'mp-wall'); w2.setAttribute('data-tip', d[pi].note || ''); w2.append(mark(h('b', 'up', inr(d[pi].value, 0)), 'fno', 'value', pi), h('span', null, 'Put wall (support) ⓘ')); walls.append(w2); }
      out.push(walls);
      out.push(mark(h('div', 'mp-note', d[i].note), 'fno', 'note', i));
    });
    el.replaceChildren.apply(el, out);
  });
  dash.draw('fno-ban', function (el) {
    var d = rows('fno', el); if (!d) return;
    var out = [];
    ['Stocks in F&O ban', 'Near the ban'].forEach(function (n) {
      var i = findRow(d, n); if (i < 0) return;
      var b = h('div'); b.append(h('div', 'ban-k', '⚠ ' + n), mark(h('div', 'ban-v', d[i].value), 'fno', 'value', i), mark(h('div', 'ban-n', d[i].note), 'fno', 'note', i));
      out.push(b);
    });
    el.replaceChildren.apply(el, out);
  });
  dash.draw('participants-chart', function (el) {
    var d = rows('participants', el); if (!d) return;
    var W = Math.max(260, el.clientWidth - 2), rowH = 40, m = { t: 6, r: 12, b: 26, l: 60 };
    var H = d.length * rowH + m.t + m.b;
    var mx = d3.max(d, function (r) { return Math.abs(num(r.net)); }) || 1;
    var x = d3.scaleLinear().domain([-mx, mx]).nice().range([m.l, W - m.r]);
    var y = d3.scaleBand().domain(d.map(function (r) { return r.participant; })).range([m.t, H - m.b]).padding(0.3);
    el.replaceChildren();
    var svg = d3.select(el).append('svg').attr('viewBox', '0 0 ' + W + ' ' + H).attr('height', H).attr('role', 'img').attr('aria-label', 'Net index futures position by participant type');
    svg.append('g').attr('class', 'grid').attr('transform', 'translate(0,' + (H - m.b) + ')')
      .call(d3.axisBottom(x).ticks(Math.max(3, Math.floor(W / 120))).tickSize(-(H - m.t - m.b)).tickFormat(d3.format('~s')))
      .call(function (g) { g.select('.domain').remove(); });
    svg.append('line').attr('class', 'zero').attr('x1', x(0)).attr('x2', x(0)).attr('y1', m.t).attr('y2', H - m.b);
    var tip = tipFor(el);
    svg.selectAll('rect').data(d).join('rect').attr('class', 'bar')
      .attr('y', function (r) { return y(r.participant); }).attr('height', y.bandwidth()).attr('rx', 3)
      .attr('x', function (r) { return Math.min(x(0), x(num(r.net))); }).attr('width', function (r) { return Math.abs(x(num(r.net)) - x(0)); })
      .style('fill', function (r) { return num(r.net) >= 0 ? 'var(--up)' : 'var(--down)'; })
      .on('mousemove', function (e, r) { placeTip(tip, el, e, [h('b', null, r.participant + ': ' + signed(r.net, 0) + ' contracts'), h('span', null, 'Long share ' + r.long_share + '% · day change ' + signed(r.day_change, 0)), h('div', null, r.note)]); })
      .on('mouseleave', function () { tip.hidden = true; });
    svg.selectAll('text.lab').data(d).join('text').attr('class', 'lab').attr('x', m.l - 8)
      .attr('y', function (r) { return y(r.participant) + y.bandwidth() / 2; }).attr('dy', '0.35em').attr('text-anchor', 'end').style('font-weight', 600)
      .text(function (r) { return r.participant; });
    var list = h('div', 'mp-note');
    d.forEach(function (r, i) {
      var line = h('div'); line.append(h('b', null, r.participant + ': '), mark(h('span', dir(r.net), signed(r.net, 0)), 'participants', 'net', i), document.createTextNode(' net · '), mark(h('span', null, r.long_share + '% long'), 'participants', 'long_share', i));
      list.append(line);
    });
    el.append(list);
  });
  dash.draw('buildup-list', function (el) {
    var d = rows('buildup', el); if (!d) return;
    var colorFor = { 'Long build-up': 'up', 'Short covering': 'up', 'Short build-up': 'down', 'Long unwinding': 'down' };
    el.replaceChildren.apply(el, d.map(function (r, i) {
      var c = h('div', 'mp-bu');
      c.append(mark(h('div', 'bu-sym', r.symbol), 'buildup', 'symbol', i), mark(h('div', 'bu-cat ' + (colorFor[r.category] || ''), r.category), 'buildup', 'category', i));
      var a = h('div', 'bu-row'); a.append(h('span', null, 'Price'), mark(h('span', dir(r.price_pct), pct(r.price_pct)), 'buildup', 'price_pct', i));
      var b = h('div', 'bu-row'); b.append(h('span', null, 'Open interest'), mark(h('span', null, pct(r.oi_pct)), 'buildup', 'oi_pct', i));
      c.append(a, b);
      return c;
    }));
  });

  // ---------- global ----------
  dash.draw('global-tiles', function (el) {
    var d = rows('global_cues', el); if (!d) return;
    var cls = { Positive: 'up', Negative: 'down' };
    el.replaceChildren.apply(el, d.map(function (r, i) {
      var t = h('div', 'mp-tile'); t.tabIndex = 0; t.id = 'glob-' + i;
      t.style.setProperty('--tile-accent', r.impact === 'Positive' ? 'var(--up)' : r.impact === 'Negative' ? 'var(--down)' : 'var(--neon2)');
      t.append(h('span', 't-hint', 'why? ⓘ'));
      t.append(mark(h('div', 't-name', r.asset), 'global_cues', 'asset', i));
      t.append(mark(h('div', 't-val', r.value), 'global_cues', 'value', i));
      if (num(r.pct) !== null) t.append(mark(h('div', 't-chg ' + dir(r.pct), pct(r.pct)), 'global_cues', 'pct', i));
      t.append(mark(h('span', 't-impact ' + (cls[r.impact] || ''), 'Impact on India: ' + r.impact), 'global_cues', 'impact', i));
      t.append(mark(h('div', 't-why', r.note), 'global_cues', 'note', i));
      return t;
    }));
  });

  // ---------- tabs (listeners only: set hidden / aria-selected) ----------
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.mp-tab'));
  var sections = Array.prototype.slice.call(document.querySelectorAll('.mp-section'));
  function show(name, push) {
    var found = false;
    sections.forEach(function (s) { var on = s.getAttribute('data-section') === name; if (on) found = true; s.hidden = !on; });
    if (!found) return;
    tabs.forEach(function (t) { t.setAttribute('aria-selected', t.getAttribute('data-tab') === name ? 'true' : 'false'); });
    if (push !== false) { try { dash.setLink(name); } catch (e) {} }
  }
  tabs.forEach(function (t) { t.addEventListener('click', function () { show(t.getAttribute('data-tab')); }); });
  var hash = (location.hash || '').replace('#', '');
  if (hash) show(hash, false);
  var hiddenBeforePrint = null;
  window.addEventListener('beforeprint', function () {
    if (hiddenBeforePrint) return;
    hiddenBeforePrint = sections.filter(function (s) { return s.hidden; });
    hiddenBeforePrint.forEach(function (s) { s.hidden = false; });
  });
  window.addEventListener('afterprint', function () {
    if (!hiddenBeforePrint) return;
    hiddenBeforePrint.forEach(function (s) { s.hidden = true; });
    hiddenBeforePrint = null;
  });
})();
