/* SOI blog animations: vanilla JS, no dependencies.
   Two figures share one scene (the coffee run):
   data-fig="qud-pq"      PQs bloom, one becomes the QUD, flip between PQ tree and QUD tree
   data-fig="props"       the five properties on the tree, click a question for the scoreboard at that turn
   data-fig="plots"       two result plots (sufficiency vs actions, handoff cost); "scatter-dr" is a check-only recall version
   Test hooks: ?s1=3&v1=qud&s2=3&p2=lic&instant=1 */
(function () {
  'use strict';
  var Q = new URLSearchParams(location.search);
  var INSTANT = Q.get('instant') === '1';
  var REDUCE = INSTANT || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var SVGNS = 'http://www.w3.org/2000/svg';

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function sv(tag, attrs) { var e = document.createElementNS(SVGNS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  var ICON = {
    user: '<svg class="ico" viewBox="0 0 16 16"><circle cx="8" cy="5.3" r="2.5"/><path d="M3 13.4c.5-2.7 2.5-4 5-4s4.5 1.3 5 4"/></svg>',
    env: '<svg class="ico" viewBox="0 0 16 16"><circle cx="7" cy="7" r="4"/><path d="M10 10l3.6 3.6"/></svg>',
    infer: '<svg class="ico" viewBox="0 0 16 16"><circle class="f" cx="8" cy="3.8" r="1.7"/><circle class="f" cx="3.9" cy="11.6" r="1.7"/><circle class="f" cx="12.1" cy="11.6" r="1.7"/></svg>',
    check: '<svg viewBox="0 0 12 12"><path d="M2.4 6.4l2.3 2.3 4.9-5.1"/></svg>',
    search: '<svg viewBox="0 0 16 16"><circle cx="7" cy="7" r="4"/><path d="M10 10l3.6 3.6"/></svg>'
  };

  /* ---------------- the scene ---------------- */
  var N = {
    q0: { label: 'What coffee do I order?', q: 'What coffee should I order for my friend?', route: 'infer', parent: null, needs: ['q1', 'q6', 'q3', 'q4'] },
    q1: { label: 'Which coffee?', q: 'Which coffee do they want?', route: 'user', parent: 'q0', needs: [] },
    q2: { label: 'Oat milk today?', q: 'Does the café have oat milk today?', route: 'env', parent: 'q1', needs: [] },
    q3: { label: 'Hot or iced?', q: 'Hot or iced?', route: 'user', parent: 'q1', needs: [] },
    q4: { label: 'What size?', q: 'What size?', route: 'user', parent: 'q1', needs: [] },
    q5: { label: 'Another milk?', q: 'Would they take another milk?', route: 'user', parent: 'q2', needs: [] },
    q6: { label: 'Which milk?', q: 'Which milk goes in?', route: 'infer', parent: 'q2', needs: ['q2', 'q5'] },
    g1: { label: 'Why so tired?', parent: 'q0' },
    g2: { label: 'Why can\u2019t they go?', parent: 'q0' },
    g3: { label: 'Is oat their usual?', parent: 'q1' }
  };

  /* ---------------- tree engine ---------------- */
  function Tree(stage, ids, opts) {
    this.stage = stage; this.opts = opts || {}; this.nodes = {}; this.edges = {}; this.view = null; this.raf = 0;
    this.svg = sv('svg', { 'class': 'soi-edges' });
    var defs = sv('defs', {});
    var m1 = sv('marker', { id: 'soi-dot-' + opts.uid, viewBox: '0 0 8 8', refX: 4, refY: 4, markerWidth: 6, markerHeight: 6 });
    m1.appendChild(sv('circle', { cx: 4, cy: 4, r: 3, fill: '#26232e' }));
    var m2 = sv('marker', { id: 'soi-arr-' + opts.uid, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' });
    m2.appendChild(sv('path', { d: 'M1.5 1.8L8 5L1.5 8.2', fill: 'none', stroke: '#8a8596', 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    defs.appendChild(m1); defs.appendChild(m2); this.svg.appendChild(defs);
    stage.appendChild(this.svg);
    var self = this;
    ids.forEach(function (id) {
      var d = N[id], root = id === 'q0';
      var n = el('div', 'node' + (root ? ' root' : ''));
      n.setAttribute('data-id', id); n.setAttribute('data-s', 'hidden');
      if (d.route) n.setAttribute('data-r', d.route);
      var inner = '';
      if (root) inner += '<span class="rtag">the big question</span>';
      if (opts.icons && d.route) inner += ICON[d.route];
      inner += '<span class="t">' + esc(d.label) + '</span><span class="chk">' + ICON.check + '</span>';
      if (root && opts.pips) inner += '<span class="pips">' + d.needs.map(function (x) { return '<i data-need="' + x + '"></i>'; }).join('') + '</span>';
      if (opts.evidence && opts.evidence[id]) inner += '<span class="ev">' + esc(opts.evidence[id]) + '</span>';
      n.innerHTML = inner;
      stage.appendChild(n);
      self.nodes[id] = n;
    });
  }
  Tree.prototype.addEdge = function (from, to, kind) {
    var key = kind + ':' + from + '>' + to;
    if (this.edges[key]) return;
    var p = sv('path', { 'class': 'edge' });
    if (kind === 'qud') p.setAttribute('marker-end', 'url(#soi-arr-' + this.opts.uid + ')');
    else if (kind === 'lic') p.setAttribute('marker-end', 'url(#soi-dot-' + this.opts.uid + ')');
    this.svg.appendChild(p);
    this.edges[key] = { from: from, to: to, kind: kind, el: p, on: false };
  };
  Tree.prototype.layout = function (pos, rowY, rowTop) {
    var self = this;
    Object.keys(this.nodes).forEach(function (id) {
      var n = self.nodes[id], p = pos[id];
      if (p) { n.style.left = p[0] + '%'; n.style.top = (rowTop + p[1] * rowY) + 'px'; n.removeAttribute('data-gone'); }
      else n.setAttribute('data-gone', '1');
    });
  };
  Tree.prototype.tick = function (ms) {
    var self = this, t0 = performance.now(); cancelAnimationFrame(this.raf);
    (function loop(t) { self.draw(); if (t - t0 < (ms || 1000)) self.raf = requestAnimationFrame(loop); })(t0);
  };
  Tree.prototype.draw = function () {
    var hr = this.stage.getBoundingClientRect(), self = this;
    Object.keys(this.edges).forEach(function (k) {
      var e = self.edges[k], a = self.nodes[e.from], b = self.nodes[e.to];
      if (!a || !b) return;
      var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      var ax = ra.left - hr.left + ra.width / 2, ay = ra.top - hr.top + ra.height / 2;
      var bx = rb.left - hr.left + rb.width / 2, by = rb.top - hr.top + rb.height / 2;
      var d, sh = e.kind === 'need' ? 11 : 0;
      if (Math.abs(ay - by) < 10) {
        var dir = bx > ax ? 1 : -1;
        var x1 = ax + dir * ra.width / 2, x2 = bx - dir * rb.width / 2;
        if (e.kind === 'lic') x2 -= dir * 4;
        d = 'M' + x1 + ' ' + ay + ' L' + x2 + ' ' + by;
      } else if (by > ay) {
        var y1 = ra.bottom - hr.top, y2 = rb.top - hr.top - (e.kind === 'lic' ? 3 : 0), m = (y1 + y2) / 2;
        d = 'M' + (ax + sh) + ' ' + y1 + ' C' + (ax + sh) + ' ' + m + ' ' + (bx + sh) + ' ' + m + ' ' + (bx + sh) + ' ' + y2;
      } else {
        var y1u = ra.top - hr.top, y2u = rb.bottom - hr.top + (e.kind === 'qud' ? 4 : 0), mu = (y1u + y2u) / 2;
        d = 'M' + ax + ' ' + y1u + ' C' + ax + ' ' + mu + ' ' + bx + ' ' + mu + ' ' + bx + ' ' + y2u;
      }
      e.el.setAttribute('d', d);
    });
  };
  Tree.prototype.setEdgeOn = function (key, on, faint) {
    var e = this.edges[key]; if (!e) return;
    e.el.classList.toggle('on', !!on); e.el.classList.toggle('faint', !!faint);
    if (e.kind === 'qud') e.el.classList.add('qudE');
    if (e.kind === 'need') e.el.classList.add('need');
  };

  /* ---------------- figure shell ---------------- */
  function Shell(root, o) {
    this.root = root; this.o = o; this.i = 0; this.playing = false; this.timer = 0; this.started = false;
    root.classList.add('soi-fig'); if (INSTANT) root.classList.add('soi-instant');
    this.card = el('div', 'soi-card'); root.appendChild(this.card);
    if (o.title) this.card.appendChild(el('div', 'soi-title', '<b>' + o.title + '</b><span>' + (o.sub || '') + '</span>'));
    this.body = el('div', 'soi-body'); this.card.appendChild(this.body);
    this.cap = el('div', 'soi-cap'); this.cap.setAttribute('aria-live', 'polite'); this.card.appendChild(this.cap);
    var ctl = el('div', 'soi-ctl'); this.card.appendChild(ctl);
    var self = this;
    function btn(label, svg, fn) { var b = el('button', 'btn', svg); b.type = 'button'; b.setAttribute('aria-label', label); b.addEventListener('click', fn); ctl.appendChild(b); return b; }
    this.bReplay = btn('Restart', '<svg viewBox="0 0 16 16"><path d="M8 2.2a5.8 5.8 0 1 0 5.6 4.3h-1.8A4 4 0 1 1 8 4v2.2l3.4-3.1L8 0z"/></svg>', function () { self.restart(); });
    this.bPlay = btn('Play or pause', '', function () { self.playing ? self.pause() : self.play(); });
    this.bPrev = btn('Previous step', '<svg viewBox="0 0 16 16"><path d="M10.5 2.5L5 8l5.5 5.5z"/></svg>', function () { self.pause(); self.go(self.i - 1); });
    this.segs = el('div', 'segs paused'); ctl.appendChild(this.segs);
    this.bNext = btn('Next step', '<svg viewBox="0 0 16 16"><path d="M5.5 2.5L11 8l-5.5 5.5z"/></svg>', function () { self.pause(); self.go(self.i + 1); });
    this.counter = el('div', 'soi-counter'); ctl.appendChild(this.counter);
    this.segBtns = o.steps.map(function (s, idx) {
      var b = el('button'); b.type = 'button'; b.setAttribute('aria-label', 'Go to step ' + (idx + 1));
      b.addEventListener('click', function () { self.pause(); self.go(idx); });
      self.segs.appendChild(b); return b;
    });
    this.setPlayIcon();
  }
  Shell.prototype.setPlayIcon = function () {
    this.bPlay.innerHTML = this.playing
      ? '<svg viewBox="0 0 16 16"><rect x="3.5" y="2.5" width="3" height="11" rx="1"/><rect x="9.5" y="2.5" width="3" height="11" rx="1"/></svg>'
      : '<svg viewBox="0 0 16 16"><path d="M4 2.2v11.6L13.5 8z"/></svg>';
  };
  Shell.prototype.dur = function (i) { var s = this.o.steps[i]; return s.ms || (1900 + 23 * s.cap.replace(/<[^>]+>/g, '').length); };
  Shell.prototype.go = function (i) {
    var n = this.o.steps.length; i = Math.max(0, Math.min(n - 1, i)); var changed = i !== this.i || !this.started; this.i = i; this.started = true;
    this.o.render(i, changed);
    this.cap.innerHTML = this.o.steps[i].cap;
    if (changed && !REDUCE) { this.cap.classList.remove('in'); void this.cap.offsetWidth; this.cap.classList.add('in'); }
    var self = this;
    this.segBtns.forEach(function (b, idx) { b.classList.toggle('done', idx < i); b.classList.toggle('cur', idx === i); });
    this.counter.textContent = (i + 1) + ' / ' + n;
    this.segs.style.setProperty('--dur', this.dur(i) + 'ms');
    var cur = this.segBtns[i]; cur.classList.remove('cur'); void cur.offsetWidth; cur.classList.add('cur');
    this.segs.classList.toggle('playing', this.playing); this.segs.classList.toggle('paused', !this.playing);
    if (this.playing) { clearTimeout(this.timer); if (i < n - 1) this.timer = setTimeout(function () { self.go(i + 1); }, this.dur(i)); else { this.playing = false; this.setPlayIcon(); this.segs.classList.remove('playing'); this.segs.classList.add('paused'); } }
  };
  Shell.prototype.play = function () {
    if (this.i >= this.o.steps.length - 1) this.i = -1;
    this.playing = true; this.setPlayIcon(); this.go(this.i + 1);
  };
  Shell.prototype.pause = function () { this.playing = false; clearTimeout(this.timer); this.setPlayIcon(); this.segs.classList.remove('playing'); this.segs.classList.add('paused'); };
  Shell.prototype.restart = function () { this.pause(); this.go(0); };
  Shell.prototype.autostart = function (startStep, override) {
    var self = this;
    if (override != null) { this.go(override); return; }
    if (REDUCE) { this.go(startStep); return; }
    this.go(0);
    if (!('IntersectionObserver' in window)) { this.play(); return; }
    var io = new IntersectionObserver(function (en) {
      if (en[0].isIntersecting && en[0].intersectionRatio > .55 && !self.autoed) { self.autoed = true; self.play(); io.disconnect(); }
    }, { threshold: [0, .55, .8] });
    io.observe(this.root);
  };

  /* ====================================================================
     FIGURE 1: PQs and QUDs
     ==================================================================== */
  function figQudPq(root) {
    var uid = 'a1';
    var chatMsgs = [
      { k: 'friend', t: 'omg I’m dying today. can you grab me a coffee? 😭', at: 0 },
      { k: 'me', t: 'sure! what do you want?', at: 2 },
      { k: 'friend', t: 'oat latte pls', at: 3 },
      { k: 'sys', t: 'menu: oat milk sold out today', at: 4 },
      { k: 'me', t: 'oat’s sold out. almond or regular?', at: 5 },
      { k: 'friend', t: 'ugh fine, almond', at: 6 },
      { k: 'me', t: 'hot or iced?', at: 6 },
      { k: 'friend', t: 'iced obviously. large pls', at: 7 }
    ];
    var steps = [
      { cap: 'Jo texts you. Before you ask a question, the current state of the conversation already licenses other questions you might choose to ask. The end goal is to answer the big question.', st: { q0: 'root' } },
      { cap: 'Some examples of PQs you might consider.', st: { q1: 'pot', g1: 'pot', g2: 'pot' } },
      { cap: 'The most salient PQ at that point gets picked to ask Jo.', st: { q1: 'qud', g1: 'ghost', g2: 'ghost' } },
      { cap: 'Each answer raises more PQs. They share a parent which licenses this. The structure begins to look like a tree.', st: { q1: 'ans', q2: 'pot', q3: 'pot', q4: 'pot', g3: 'pot' } },
      { cap: 'A lookup can answer a PQ too. The menu says oat is sold out, which raises a question that did not exist a minute ago.', st: { q2: 'ans', q5: 'pot', g3: 'ghost' } },
      { cap: 'Another milk becomes the QUD while you ask it.', st: { q5: 'qud' } },
      { cap: 'Almond. The next QUD is hot or iced.', st: { q5: 'ans', q3: 'qud' } },
      { cap: 'One reply settled two questions. Nobody asked about size. Answers can close PQs that no one took up.', st: { q3: 'ans', q4: 'ans', q0: 'done' } },
      { cap: 'Having a mental model which questions are licensed and how to resolve them is something humans do well. Can we operationalize this to make (smaller) models learn better?', st: {}, ms: 7000 }
    ];
    var pos = {
      pq: { q0: [50, 0], g1: [13, 0], g2: [87, 0], q1: [50, 1], g3: [87, 1], q2: [17, 2], q3: [50, 2], q4: [83, 2], q5: [17, 3] },
      qud: { q0: [50, 0], q1: [14, 1.15], q5: [38, 1.15], q3: [62, 1.15], q4: [86, 1.15] }
    };
    var edges = {
      pq: [['lic', 'q0', 'q1'], ['lic', 'q0', 'g1'], ['lic', 'q0', 'g2'], ['lic', 'q1', 'q2'], ['lic', 'q1', 'q3'], ['lic', 'q1', 'q4'], ['lic', 'q1', 'g3'], ['lic', 'q2', 'q5']],
      qud: [['qud', 'q1', 'q0'], ['qud', 'q5', 'q0'], ['qud', 'q3', 'q0'], ['qud', 'q4', 'q0']]
    };
    var view = 'pq';
    var sh = new Shell(root, { steps: steps, render: render });
    root.setAttribute('data-fig', 'qud-pq');
    // chat
    var cw = el('div', 'soi-chatwrap'); sh.body.appendChild(cw);
    cw.appendChild(el('div', 'chat-head', '<i>J</i><span><b>Jo</b></span>'));
    var chat = el('div', 'soi-chat'); cw.appendChild(chat);
    var chatEls = chatMsgs.map(function (m) {
      var e = el('div', 'msg ' + m.k, m.k === 'sys' ? ICON.search + esc(m.t) : esc(m.t)); chat.appendChild(e); return e;
    });
    // tree
    var tw = el('div', 'soi-treewrap'); sh.body.appendChild(tw);
    var stage = el('div', 'soi-stage'); tw.appendChild(stage);
    var tree = new Tree(stage, ['q0', 'g1', 'g2', 'q1', 'g3', 'q2', 'q3', 'q4', 'q5'], { uid: uid });
    var q2t = tree.nodes.q2.querySelector('.t'); q2t.insertAdjacentHTML('beforebegin', '<span class="foreico">' + ICON.env + '</span>');
    ['pq', 'qud'].forEach(function (v) { edges[v].forEach(function (e) { tree.addEdge(e[1], e[2], e[0]); }); });
    var note = el('div', 'soi-note'); tw.appendChild(note);
    var legend = el('div', 'legend'); note.appendChild(legend);
    var seg = el('div', 'seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Tree view');
    var bPQ = el('button', null, 'PQ tree'), bQ = el('button', null, 'QUD tree'); bPQ.type = bQ.type = 'button';
    seg.appendChild(bPQ); seg.appendChild(bQ); seg.hidden = true; note.appendChild(seg);
    bPQ.addEventListener('click', function () { setView('pq'); });
    bQ.addEventListener('click', function () { setView('qud'); });
    var rowY = 84, rowTop = 22;
    function setView(v) {
      view = v; bPQ.setAttribute('aria-pressed', v === 'pq'); bQ.setAttribute('aria-pressed', v === 'qud');
      sh.root.style.setProperty('--sh', (v === 'pq' ? 4 * rowY + 28 : 2.15 * rowY + 56) + 'px');
      tree.layout(pos[v], rowY, rowTop);
      legend.innerHTML = v === 'pq'
        ? '<span><i class="sw pot"></i>Potential Question</span><span><i class="sw qud"></i>QUD</span><span><i class="sw ans"></i>answered</span><span><i class="sw ghost"></i>Irrelevant</span>'
        : '<span class="wrapnote">An arrow means the question helps answer the one above it. Left out: the menu lookup, the questions that faded, and why each one came up when it did.</span>';
      applyEdges(); tree.tick(1000);
    }
    var cur = 0;
    function states(i) {
      var s = {}; for (var k = 0; k <= i; k++) { var st = steps[k].st; for (var id in st) s[id] = st[id]; }
      return s;
    }
    function applyEdges() {
      var s = states(cur);
      Object.keys(tree.edges).forEach(function (key) {
        var e = tree.edges[key], inView = edges[view].some(function (x) { return x[0] === e.kind && x[1] === e.from && x[2] === e.to; });
        var childId = e.kind === 'qud' ? e.from : e.to, parentId = e.kind === 'qud' ? e.to : e.from;
        var vis = inView && (s[childId] && s[childId] !== 'hidden') && (s[parentId] && s[parentId] !== 'hidden');
        if (view === 'qud') vis = inView && s[e.from] && s[e.to];
        tree.setEdgeOn(key, vis, view === 'pq' && s[childId] === 'ghost');
        e.el.classList.toggle('hot', !!(vis && view === 'pq' && cur === 3 && e.kind === 'lic' && e.from === 'q1'));
      });
    }
    function render(i) {
      cur = i;
      var v = i < 7 ? 'pq' : view;
      var s = states(i);
      chatEls.forEach(function (e, idx) { e.classList.toggle('on', chatMsgs[idx].at <= i); });
      chat.scrollTop = chat.scrollHeight;
      Object.keys(tree.nodes).forEach(function (id) {
        var n = tree.nodes[id], st = s[id] || 'hidden';
        if (id === 'q0') { n.setAttribute('data-s', st === 'root' || st === 'done' ? st : (st === 'hidden' ? 'hidden' : st)); return; }
        n.setAttribute('data-s', st);
        if (id === 'q4' && st === 'ans') n.setAttribute('data-silent', '1'); else n.removeAttribute('data-silent');
      });
      seg.hidden = i < 7;
      tree.nodes.q1.classList.toggle('ring-lic', i === 3);
      tree.nodes.q2.classList.toggle('fore', i === 3);
      if (v !== view) setView(v);
      else { applyEdges(); tree.tick(900); }
    }
    root.style.setProperty('--sh', '364px');
    setView('pq');
    window.addEventListener('resize', function () { tree.draw(); });
    if (window.ResizeObserver) new ResizeObserver(function () { tree.draw(); }).observe(stage);
    var ov = Q.get('s1'); if (Q.get('v1') === 'qud') { view = 'qud'; }
    sh.go(ov != null ? +ov : 0);
    if (Q.get('v1') === 'qud') { setView('qud'); }
    return sh;
  }

  /* ====================================================================
     FIGURE 2: the five properties on the coffee tree, plus the scoreboard turn by turn
     Click a question to see the scoreboard at the turn it joins. Click a property to see an example.
     Rule kept honest: `needs` only lists entries that are already on the board at that turn.
     ==================================================================== */
  function figProps(root) {
    root.classList.add('soi-fig'); if (INSTANT) root.classList.add('soi-instant');
    // c = turn the entry joins the board, r = turn it is resolved, ev = evidence_text
    var E = {
      q0: { c: 1, r: null, ev: null },
      q1: { c: 1, r: 2, ev: 'oat latte pls' },
      q2: { c: 2, r: 3, ev: 'oat milk sold out today' },
      q3: { c: 2, r: 5, ev: 'iced obviously' },
      q4: { c: 2, r: 5, ev: 'large pls' },
      q5: { c: 3, r: 4, ev: 'ugh fine, almond' },
      q6: { c: 3, r: 4, ev: 'oat is sold out, they chose almond' }
    };
    var ORDER = ['q0', 'q1', 'q2', 'q3', 'q4', 'q5', 'q6'], GH = ['g1', 'g2', 'g3'];
    var POS = { g1: [14, 0], q0: [58, 0], g2: [88, 0], q1: [58, 1], g3: [88, 1], q2: [25, 2], q3: [58, 2], q4: [88, 2], q5: [13, 3], q6: [38, 3] };
    var ROWY = [16, 106, 180, 254];
    var TURNS = [null,
      { inp: 'omg I’m dying today. can you grab me a coffee?', act: 'ASK', out: 'sure! what do you want?', tgt: 'q1' },
      { inp: 'oat latte pls', act: 'LOOKUP', out: 'menu: oat milk', tgt: 'q2' },
      { inp: 'menu: oat milk sold out today', act: 'ASK', out: 'oat’s sold out. almond or regular?', tgt: 'q5' },
      { inp: 'ugh fine, almond', act: 'ASK', out: 'hot or iced?', tgt: 'q3' },
      { inp: 'iced obviously. large pls', act: 'SUBMIT', out: 'latte · almond · iced · large', tgt: 'q0' }
    ];
    var PROPS = [
      { id: 'rel', name: 'Relevance', col: '#BBBBBB', turn: 3, sel: null, txt: 'A question gets an entry only if its answer could change the order. “Why so tired?” could not, so it stays off the board.' },
      { id: 'lic', name: 'Licensing', col: '#EDB647', turn: 2, sel: 'q2', txt: 'A question can join the board only when an answer already there raises it. “Oat milk today?” comes from the oat latte answer, so its parent is “Which coffee?”.' },
      { id: 'ans', name: 'Answerhood', col: '#A3CC8F', turn: 5, sel: 'q3', txt: 'An entry counts as resolved only when something actually answers it. One reply settles two entries, and each keeps the words that settled it as its evidence.' },
      { id: 'clo', name: 'Closure', col: '#EEDD88', turn: 5, sel: 'q0', txt: 'The big question is done once everything it needs is resolved. Here that means the coffee, the temperature, the size and the milk.' },
      { id: 'rou', name: 'Routing', col: '#EE8866', turn: 4, sel: 'q6', txt: 'Each entry goes to the user, the environment or the board itself. “Oat milk today?” is a lookup. “Which milk?” is worked out from the board, so nobody gets asked.' }
    ];
    var DEFAULT_TXT = 'Click a question to see the scoreboard from the turn it appears. The five buttons show each property on this tree.';
    var turn = 1, sel = null, prop = null;
    var q2 = Q.get('s2'), p2 = Q.get('p2'); if (q2) turn = +q2;

    function needsAt(id, t) {
      if (id === 'q0') return ['q1', 'q3', 'q4', 'q6'].filter(function (x) { return E[x].c <= t; });
      if (id === 'q6') return ['q2', 'q5'];
      return [];
    }
    function stat(id, t) { var e = E[id]; return t < e.c ? 'future' : (e.r && e.r <= t ? 'res' : 'open'); }

    // ---- DOM
    var card = el('div', 'soi-card pf'); root.appendChild(card);
    var grid = el('div', 'pf-grid'); card.appendChild(grid);
    var left = el('div', 'pf-left'); grid.appendChild(left);
    var bar = el('div', 'pf-props'); card.insertBefore(bar, grid);
    var btns = PROPS.map(function (p) {
      var b = el('button', 'pf-btn', '<i></i>' + p.name); b.type = 'button'; b.style.setProperty('--c', p.col); b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () { setProp(p.id); }); bar.appendChild(b); return b;
    });
    var explain = el('p', 'pf-explain'); explain.setAttribute('aria-live', 'polite'); left.appendChild(explain);
    var stage = el('div', 'pf-stage'); left.appendChild(stage);
    var svg = sv('svg', { 'class': 'pf-edges' });
    var defs = sv('defs', {}), mk = sv('marker', { id: 'pf-dot', viewBox: '0 0 8 8', refX: 4, refY: 4, markerWidth: 6, markerHeight: 6 });
    mk.appendChild(sv('circle', { cx: 4, cy: 4, r: 3, fill: '#4b4756' })); defs.appendChild(mk); svg.appendChild(defs); stage.appendChild(svg);

    var nodes = {};
    ORDER.concat(GH).forEach(function (id) {
      var isRoot = id === 'q0', d = N[id];
      var b = el('button', 'pn' + (isRoot ? ' root' : ''));
      b.type = 'button'; b.setAttribute('data-id', id);
      if (d.route) b.setAttribute('data-r', d.route);
      b.innerHTML = (isRoot ? '<span class="rtag">the big question</span>' : '') + (d.route ? ICON[d.route] : '') +
        '<span class="t">' + esc(d.label) + '</span><span class="chk">' + ICON.check + '</span><span class="tag"></span><span class="ev"></span>';
      b.style.left = POS[id][0] + '%'; b.style.top = ROWY[POS[id][1]] + 'px';
      b.addEventListener('click', function () { if (GH.indexOf(id) >= 0) setProp('rel'); else { sel = id; turn = E[id].c; render(); } });
      stage.appendChild(b); nodes[id] = b;
    });
    var edges = [];
    ORDER.concat(GH).forEach(function (id) {
      var par = N[id].parent; if (!par) return;
      var p = sv('path', { 'class': 'pf-e', 'marker-end': 'url(#pf-dot)' }); svg.appendChild(p);
      edges.push({ from: par, to: id, el: p });
    });

    var board = el('div', 'pf-board'); grid.appendChild(board);
    var bh = el('div', 'pf-bh'); board.appendChild(bh);
    var btitle = el('div', 'pf-bt'); bh.appendChild(btitle);
    var tchips = el('div', 'pf-tc', '<span>Turn</span>'); bh.appendChild(tchips);
    var chips = [1, 2, 3, 4, 5].map(function (t) {
      var b = el('button', null, String(t)); b.type = 'button'; b.setAttribute('aria-label', 'Show the scoreboard at turn ' + t);
      b.addEventListener('click', function () { turn = t; render(); }); tchips.appendChild(b); return b;
    });
    var io = el('div', 'pf-io'); board.appendChild(io);
    var tw = el('div', 'pf-json'); board.appendChild(tw);

    // ---- drawing
    function draw() {
      var hr = stage.getBoundingClientRect();
      edges.forEach(function (e) {
        var ra = nodes[e.from].getBoundingClientRect(), rb = nodes[e.to].getBoundingClientRect();
        var ax = ra.left - hr.left + ra.width / 2, ay = ra.top - hr.top + ra.height / 2, bx = rb.left - hr.left + rb.width / 2, by = rb.top - hr.top + rb.height / 2, d;
        if (Math.abs(ay - by) < 10) { var dir = bx > ax ? 1 : -1; d = 'M' + (ax + dir * ra.width / 2) + ' ' + ay + ' L' + (bx - dir * rb.width / 2 - 4) + ' ' + by; }
        else { var y1 = ra.bottom - hr.top, y2 = rb.top - hr.top - 3, m = (y1 + y2) / 2; d = 'M' + ax + ' ' + y1 + ' C' + ax + ' ' + m + ' ' + bx + ' ' + m + ' ' + bx + ' ' + y2; }
        e.el.setAttribute('d', d);
      });
    }

    function setProp(id) {
      if (prop === id) { prop = null; render(); return; }
      var p = PROPS.filter(function (x) { return x.id === id; })[0];
      prop = id; turn = p.turn; sel = p.sel; render();
    }

    function overlay() {
      function set(id, hl, tag) { var n = nodes[id]; n.setAttribute('data-hl', hl); if (tag) { n.setAttribute('data-tag', tag); n.querySelector('.tag').textContent = tag; } }
      if (prop === 'rel') GH.forEach(function (g) { set(g, 'rel', 'off the board'); });
      if (prop === 'lic') { set('q1', 'lic', 'parent'); set('q2', 'lic', 'raised by q1'); }
      if (prop === 'ans') ['q3', 'q4'].forEach(function (id) { if (stat(id, turn) === 'res') { set(id, 'ans'); nodes[id].setAttribute('data-ev', '1'); nodes[id].querySelector('.ev').textContent = E[id].ev; } });
      if (prop === 'clo') { var nd = needsAt('q0', turn); set('q0', 'clo', 'needs ' + nd.length); nd.forEach(function (x) { set(x, 'clo'); }); }
      if (prop === 'rou') { set('q2', 'rou', 'lookup'); set('q6', 'rou', 'worked out'); }
    }

    function json() {
      var nul = '<span class="vnull">null</span>';
      function K(f) { return '<span class="k" data-f="' + f + '">"' + f + '"</span>'; }
      function S(v, c) { return '<span class="vs' + (c ? ' ' + c : '') + '">"' + esc(v) + '"</span>'; }
      var out = ORDER.filter(function (id) { return E[id].c <= turn; }).map(function (id) {
        var e = E[id], res = e.r && e.r <= turn, nd = needsAt(id, turn), par = N[id].parent;
        var needs = '[' + nd.map(function (x) { return S(x); }).join(', ') + ']';
        var L = ['<span class="ln">{ ' + K('id') + ': ' + S(id) + ',</span>',
          '<span class="ln ind">' + K('question') + ': ' + S(N[id].q) + ',</span>',
          '<span class="ln ind">' + K('route') + ': ' + S(N[id].route, 'vr-' + N[id].route) + ', ' + K('status') + ': ' + S(res ? 'resolved' : 'open') + ',</span>'];
        if (nd.length > 2) { L.push('<span class="ln ind">' + K('parent') + ': ' + (par ? S(par) : nul) + ',</span>'); L.push('<span class="ln ind">' + K('needs') + ': ' + needs + ',</span>'); }
        else L.push('<span class="ln ind">' + K('parent') + ': ' + (par ? S(par) : nul) + ', ' + K('needs') + ': ' + needs + ',</span>');
        L.push('<span class="ln ind">' + K('resolved_turn') + ': ' + (res ? '<span class="vn">' + e.r + '</span>' : nul) + ',</span>');
        L.push('<span class="ln ind">' + K('evidence_text') + ': ' + (res ? S(e.ev) : nul) + ' }</span>');
        return '<div class="ent' + (id === sel ? ' sel' : '') + (e.c === turn ? ' new' : '') + '" data-id="' + id + '">' + (e.c === turn ? '<span class="pf-new">new</span>' : '') + L.join('') + '</div>';
      }).join('');
      tw.innerHTML = out;
      Array.prototype.forEach.call(tw.querySelectorAll('.ent'), function (d) { d.addEventListener('click', function () { sel = d.getAttribute('data-id'); render(); }); });
      var tgt = tw.querySelector('.ent.sel') || tw.querySelector('.ent.new');
      tw.scrollTop = tgt ? Math.max(0, tgt.offsetTop - 8) : 0;
    }

    function render() {
      ORDER.forEach(function (id) { nodes[id].setAttribute('data-s', stat(id, turn)); });
      GH.forEach(function (id) { nodes[id].setAttribute('data-s', 'ghost'); });
      Object.keys(nodes).forEach(function (id) {
        var n = nodes[id]; n.removeAttribute('data-hl'); n.removeAttribute('data-tag'); n.removeAttribute('data-ev'); n.removeAttribute('data-act'); n.removeAttribute('data-ready');
        n.classList.toggle('sel', id === sel);
      });
      var T = TURNS[turn]; if (!prop) nodes[T.tgt].setAttribute('data-act', T.act);
      if (turn === 5 && !prop) { nodes.q0.setAttribute('data-ready', '1'); nodes.q0.setAttribute('data-tag', 'ready to submit'); nodes.q0.querySelector('.tag').textContent = 'ready to submit'; }
      overlay();
      card.setAttribute('data-p', prop || '');
      btns.forEach(function (b, i) { b.setAttribute('aria-pressed', PROPS[i].id === prop ? 'true' : 'false'); });
      var P = PROPS.filter(function (x) { return x.id === prop; })[0];
      explain.innerHTML = P ? '<b>' + P.name + '.</b> ' + P.txt : DEFAULT_TXT;
      edges.forEach(function (e) {
        var gh = GH.indexOf(e.to) >= 0, on = !gh && E[e.to].c <= turn;
        e.el.classList.toggle('on', on); e.el.classList.toggle('g', gh); e.el.classList.toggle('hot', prop === 'lic' && e.from === 'q1' && e.to === 'q2' && turn >= 2);
      });
      btitle.innerHTML = '<b>Scoreboard</b> after turn ' + turn;
      chips.forEach(function (b, i) { b.classList.toggle('on', i + 1 === turn); b.setAttribute('aria-pressed', i + 1 === turn ? 'true' : 'false'); });
      io.innerHTML = '<span class="l">new input</span><span class="v"><q>' + esc(T.inp) + '</q></span>' +
        '<span class="l">action</span><span class="v"><b class="a-' + T.act + '">' + T.act + '</b> ' + esc(T.out) + '</span>';
      json(); draw();
    }

    if (p2) { var pp = PROPS.filter(function (x) { return x.id === p2; })[0]; if (pp) { prop = pp.id; turn = q2 ? +q2 : pp.turn; sel = pp.sel; } }
    render();
    if (window.ResizeObserver) new ResizeObserver(draw).observe(stage); else window.addEventListener('resize', draw);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
  }


  /* ==========================================================================
     FIGURE 3: result plots. Every number is copied from the paper's tables.
     data-fig="plots"      two panels: sufficiency vs actions, handoff cost
     data-fig="scatter-dr" one panel: disclosed recall vs actions (check only)
     ========================================================================== */
  var PL = {
    gpt: '#26232e', qwen: '#db3e75', k2: '#3f6be0',
    // actions per case, metric, 95% CI half width (main_results.tex)
    pts: [
      { id: 'gN', m: 'gpt', name: 'GPT-5.6-Luna, Naive', x: 14.3, suf: 30.6, sufE: 4.0, dr: 68.0, drE: 2.3, hollow: true, lab: ['GPT-5.6-Luna Naive', 0, 28, 'middle'] },
      { id: 'qN', m: 'qwen', name: 'Qwen3-8B, Naive', x: 8.3, suf: 11.2, sufE: 2.8, dr: 45.8, drE: 2.4, hollow: true, lab: ['Qwen3-8B Naive', 9, 4, 'start'] },
      { id: 'qS', m: 'qwen', name: 'Qwen3-8B, SOI', x: 6.7, suf: 33.0, sufE: 2.1, dr: 68.3, drE: 2.0, lab: ['Qwen3-8B + SOI', 4, -15, 'start'] },
      { id: 'kN', m: 'k2', name: 'K2-Horizon-7B, Naive', x: 32.2, suf: 18.9, sufE: 3.5, dr: 59.1, drE: 2.3, hollow: true, lab: null },
      { id: 'kS', m: 'k2', name: 'K2-Horizon-7B, SOI', x: 12.3, suf: 39.3, sufE: 3.1, dr: 69.8, drE: 1.9, lab: ['K2-Horizon-7B + SOI', 11, -9, 'start'] }
    ],
    arrows: [['qN', 'qS'], ['kN', 'kS']],
    // handoff_tex: success %, GPT API cost $
    rows: [
      { name: 'GPT-5.6-Luna alone', sub: 'gathers and executes', succ: 9.9, cost: 7.51, base: true },
      { name: 'Qwen3-8B alone', sub: 'SOI', succ: 11.3, cost: 0, free: true },
      { name: 'Qwen3-8B, then GPT', sub: '1 extra action', succ: 16.8, d: '+6.9', cost: 0.55, hi: true },
      { name: 'Qwen3-8B, then GPT', sub: '2 extra actions', succ: 17.2, d: '+7.3', cost: 0.80 }
    ]
  };

  function figPlots(root, mode) {
    var wrap = el('div', 'pl-grid'); root.appendChild(wrap);
    var tip = el('div', 'pl-tip'); tip.setAttribute('role', 'status'); root.appendChild(tip);
    var charts = [];

    function card(title, sub) {
      var c = el('div', 'soi-card pl'); wrap.appendChild(c);
      c.appendChild(el('div', 'pl-h', '<b>' + title + '</b>'));
      c.appendChild(el('p', 'pl-s', sub));
      var box = el('div', 'pl-box'); c.appendChild(box); return box;
    }
    function showTip(html, ev, host) {
      tip.innerHTML = html; tip.classList.add('on');
      var r = root.getBoundingClientRect(), x, y;
      if (ev && ev.clientX != null && ev.type.indexOf('mouse') === 0) { x = ev.clientX - r.left; y = ev.clientY - r.top; }
      else { var hr = host.getBoundingClientRect(); x = hr.left - r.left + hr.width / 2; y = hr.top - r.top; }
      tip.style.left = Math.min(Math.max(x + 14, 4), r.width - tip.offsetWidth - 4) + 'px'; tip.style.top = (y - tip.offsetHeight - 10) + 'px';
    }
    function hideTip() { tip.classList.remove('on'); }

    /* ---- scatter ---- */
    function scatter(box, metric) {
      var isSuf = metric === 'suf', E = isSuf ? 'sufE' : 'drE';
      var X0 = 4, X1 = 20, XB = 22.6, XV = 23.6, Y0 = isSuf ? 0 : 40, Y1 = isSuf ? 45 : 80, yt = isSuf ? [0, 10, 20, 30, 40] : [40, 50, 60, 70, 80];
      var yname = isSuf ? 'Sufficiency (%)' : 'Disclosed recall (%)';
      function draw() {
        var W = Math.max(box.clientWidth, 260), H = 310, m = { l: 46, r: 16, t: 14, b: 46 };
        var phone = W < 400;
        var svg = sv('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, 'class': 'pl-svg', role: 'img', 'aria-label': yname + ' against actions per case' });
        function X(v) { return m.l + ((v > X1 ? XB : v) - X0) / (XV - X0) * (W - m.l - m.r); }
        function Y(v) { return H - m.b - (v - Y0) / (Y1 - Y0) * (H - m.t - m.b); }
        var defs = sv('defs', {}), mk = sv('marker', { id: 'pl-ar-' + metric, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' });
        mk.appendChild(sv('path', { d: 'M1.5 1.8L8 5L1.5 8.2', fill: 'none', stroke: '#8a8596', 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
        defs.appendChild(mk); svg.appendChild(defs);
        yt.forEach(function (t) {
          svg.appendChild(sv('line', { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t), 'class': 'pl-grid' }));
          var tx = sv('text', { x: m.l - 8, y: Y(t) + 4, 'text-anchor': 'end', 'class': 'pl-tick' }); tx.textContent = t; svg.appendChild(tx);
        });
        for (var t = 4; t <= 20; t += 4) {
          var tx = sv('text', { x: X(t), y: H - m.b + 17, 'text-anchor': 'middle', 'class': 'pl-tick' }); tx.textContent = t; svg.appendChild(tx);
        }
        var tk = sv('text', { x: X(32.2), y: H - m.b + 17, 'text-anchor': 'middle', 'class': 'pl-tick' }); tk.textContent = '32'; svg.appendChild(tk);
        var bx = (X(X1) + X(32.2)) / 2 + 2, by0 = H - m.b;
        svg.appendChild(sv('rect', { x: bx - 5, y: by0 - 3, width: 10, height: 6, fill: '#fcfbf7' }));
        svg.appendChild(sv('path', { d: 'M' + (bx - 6) + ' ' + (by0 + 4) + 'L' + (bx - 1) + ' ' + (by0 - 4) + 'M' + (bx + 1) + ' ' + (by0 + 4) + 'L' + (bx + 6) + ' ' + (by0 - 4), 'class': 'pl-brk' }));
        svg.appendChild(sv('line', { x1: m.l, x2: bx - 5, y1: by0, y2: by0, 'class': 'pl-axis' }));
        svg.appendChild(sv('line', { x1: bx + 5, x2: W - m.r, y1: by0, y2: by0, 'class': 'pl-axis' }));
        var xl = sv('text', { x: (m.l + W - m.r) / 2, y: H - 6, 'text-anchor': 'middle', 'class': 'pl-axl' }); xl.textContent = 'Actions per case (questions + lookups), fewer is better'; svg.appendChild(xl);
        var yl = sv('text', { transform: 'translate(12,' + (m.t + (H - m.t - m.b) / 2) + ') rotate(-90)', 'text-anchor': 'middle', 'class': 'pl-axl' }); yl.textContent = yname; svg.appendChild(yl);
        var P = {}; PL.pts.forEach(function (p) { P[p.id] = p; });
        // reference line at GPT-5.6-Luna with the same prompt
        var g = P.gN;
        svg.appendChild(sv('line', { x1: m.l, x2: W - m.r, y1: Y(g[metric]), y2: Y(g[metric]), 'class': 'pl-ref' }));
        // arrows naive -> SOI
        PL.arrows.forEach(function (a) {
          var p = P[a[0]], q = P[a[1]], x1 = X(p.x), y1 = Y(p[metric]), x2 = X(q.x), y2 = Y(q[metric]);
          var dx = x2 - x1, dy = y2 - y1, L = Math.sqrt(dx * dx + dy * dy) || 1, r1 = 8, r2 = 11;
          svg.appendChild(sv('line', { x1: x1 + dx / L * r1, y1: y1 + dy / L * r1, x2: x2 - dx / L * r2, y2: y2 - dy / L * r2, 'class': 'pl-arrow', 'marker-end': 'url(#pl-ar-' + metric + ')' }));
        });
        // points
        PL.pts.forEach(function (p) {
          var cx = X(p.x), cy = Y(p[metric]), off = p.x > X1, col = PL[p.m], gg = sv('g', { 'class': 'pl-pt', tabindex: 0 });
          gg.appendChild(sv('line', { x1: cx, x2: cx, y1: Y(p[metric] + p[E]), y2: Y(p[metric] - p[E]), stroke: col, 'stroke-width': 1.6, 'stroke-linecap': 'round', opacity: .55 }));
          var shape;
          if (p.m === 'gpt') shape = sv('rect', { x: cx - 6.5, y: cy - 6.5, width: 13, height: 13, rx: 3 });
          else shape = sv('circle', { cx: cx, cy: cy, r: 7 });
          shape.setAttribute('fill', p.hollow ? '#fcfbf7' : col); shape.setAttribute('stroke', col); shape.setAttribute('stroke-width', 2);
          gg.appendChild(shape);
          gg.appendChild(sv('circle', { cx: cx, cy: cy, r: 16, fill: 'transparent' }));
          var html = '<b>' + esc(p.name) + '</b><br>' + p.x + ' actions per case<br>' + yname.replace(' (%)', '') + ': ' + p[metric].toFixed(1) + ' ± ' + p[E].toFixed(1);
          gg.addEventListener('mousemove', function (e) { showTip(html, e, gg); }); gg.addEventListener('mouseleave', hideTip);
          gg.addEventListener('focus', function (e) { showTip(html, e, gg); }); gg.addEventListener('blur', hideTip);
          svg.appendChild(gg);
          if (p.lab) {
            var L = p.lab; if (phone && p.id === 'gN') L = [L[0], 12, 48, 'end']; if (phone && p.id === 'qS') L = [L[0], -6, 33, 'start'];
            var tx = sv('text', { x: cx + L[1], y: cy + L[2], 'text-anchor': L[3], 'class': 'pl-lab', fill: col }); tx.textContent = L[0];
            if (p.hollow) tx.setAttribute('class', 'pl-lab dim'); svg.appendChild(tx);
          } else if (!p.lab) {
            var t2 = sv('text', { x: cx + 4, y: cy + 28, 'text-anchor': 'end', 'class': 'pl-lab dim', fill: col }); t2.textContent = 'K2-Horizon-7B Naive'; svg.appendChild(t2);
          }
        });
        box.innerHTML = ''; box.appendChild(svg);
      }
      draw(); charts.push(draw);
    }

    /* ---- handoff bars ---- */
    function handoff(box) {
      function draw() {
        var W = Math.max(box.clientWidth, 260), phone = W < 400, rowH = phone ? 80 : 66, top = 34, H = top + PL.rows.length * rowH + 6;
        var lw = phone ? 8 : Math.round(W * .31), gap = 10, bw = (W - lw - gap * 2 - 6) / 2;
        var xs = lw + gap, xc = xs + bw + gap, sMax = 20, cMax = 8;
        var svg = sv('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, 'class': 'pl-svg', role: 'img', 'aria-label': 'Handoff success and GPT API cost' });
        var h1 = sv('text', { x: xs, y: 14, 'class': 'pl-axl', 'text-anchor': 'start' }); h1.textContent = 'Success (%)'; svg.appendChild(h1);
        var h2 = sv('text', { x: xc, y: 14, 'class': 'pl-axl', 'text-anchor': 'start' }); h2.textContent = 'GPT cost ($)'; svg.appendChild(h2);
        PL.rows.forEach(function (r, i) {
          var y = top + i * rowH, gg = sv('g', { 'class': 'pl-row', tabindex: 0 });
          if (r.hi) gg.appendChild(sv('rect', { x: 0, y: y - 4, width: W, height: rowH - 4, rx: 12, 'class': 'pl-hi' }));
          var t1 = sv('text', { x: 8, y: y + (phone ? 12 : 19), 'class': 'pl-rn' }); t1.textContent = phone ? r.name + ', ' + r.sub : r.name; gg.appendChild(t1);
          if (!phone) { var t2 = sv('text', { x: 8, y: y + 35, 'class': 'pl-rs' }); t2.textContent = r.sub; gg.appendChild(t2); }
          var by = phone ? 24 : 8;
          var sw = r.succ / sMax * (bw - 56), cw = r.cost / cMax * (bw - 52);
          gg.appendChild(sv('rect', { x: xs, y: y + by, width: sw, height: 22, rx: 6, fill: r.base ? '#b9b5c2' : '#4f9a58' }));
          var sv1 = sv('text', { x: xs + sw + 7, y: y + by + 16, 'class': 'pl-val' }); sv1.textContent = r.succ.toFixed(1) + (r.d ? ' (' + r.d + ')' : ''); gg.appendChild(sv1);
          if (r.cost > 0) gg.appendChild(sv('rect', { x: xc, y: y + by, width: Math.max(cw, 3), height: 22, rx: 6, fill: r.base ? '#b9b5c2' : '#d9830f' }));
          var cv = sv('text', { x: xc + (r.cost > 0 ? Math.max(cw, 3) + 7 : 0), y: y + by + 16, 'class': 'pl-val' }); cv.textContent = r.free ? '$0, runs locally' : '$' + r.cost.toFixed(2); gg.appendChild(cv);
          var html = '<b>' + esc(r.name) + ', ' + esc(r.sub) + '</b><br>Success: ' + r.succ.toFixed(1) + '%' + (r.d ? ' (' + r.d + ' vs GPT alone)' : '') + '<br>GPT API cost over the test set: $' + r.cost.toFixed(2);
          gg.addEventListener('mousemove', function (e) { showTip(html, e, gg); }); gg.addEventListener('mouseleave', hideTip);
          gg.addEventListener('focus', function (e) { showTip(html, e, gg); }); gg.addEventListener('blur', hideTip);
          svg.appendChild(gg);
        });
        box.innerHTML = ''; box.appendChild(svg);
      }
      draw(); charts.push(draw);
    }

    if (mode === 'scatter-dr') scatter(card('Disclosed recall against actions', 'Check only. Same points as the sufficiency plot, metric swapped.'), 'dr');
    else {
      scatter(card('Matches Frontier Models in Fewer Actions', '7-8B models trained with SOI match information-gathering performance of GPT-5.6-Luna in fewer actions.'), 'suf');
      handoff(card('Information Gathering can be Delegated', 'A small model can gather evidence and allow a larger model to execute the task. The result is better performance at lower cost.'));
    }
    if (window.ResizeObserver) { var ro = new ResizeObserver(function () { charts.forEach(function (f) { f(); }); }); ro.observe(wrap); }
    else window.addEventListener('resize', function () { charts.forEach(function (f) { f(); }); });
  }


  /* ==========================================================================
     FIGURE 4: a bag of questions (static). data-fig="bag"
     ========================================================================== */
  function figBag(root) {
    var card = el('div', 'soi-card bg'); root.appendChild(card);
    var grid = el('div', 'bg-grid'); card.appendChild(grid);

    var left = el('div', 'bg-left'); grid.appendChild(left);
    var ask = el('div', 'bg-ask'); left.appendChild(ask);
    ask.appendChild(el('div', 'bg-person', '<svg viewBox="0 0 48 56" aria-hidden="true"><circle cx="24" cy="16" r="9"/><path d="M6 52c1.6-11 9-17 18-17s16.400 6 18 17"/></svg>'));
    ask.appendChild(el('div', 'bg-bubble', 'Create a <b>5-day travel plan</b> for <b>5 individuals</b> starting in <b>Denver</b>. We plan to visit <b>San Diego on day 1</b> and <b>Los Angeles on day 3</b>. Accommodation: <b>an entire room</b>. Cuisines: <b>Italian, Mediterranean, American, Indian</b>. <b>No self-driving.</b>'));
    left.appendChild(el('div', 'bg-lab', 'Questions the agent could ask'));
    left.appendChild(el('div', 'bg-chips', '<span class="bq">Budget?</span><span class="bq">Day 2?</span><span class="bq">Any pets?</span>'));

    grid.appendChild(el('div', 'bg-brace', '<svg viewBox="0 0 24 100" preserveAspectRatio="none" aria-hidden="true"><path d="M3 2C12 2 12 6 12 14L12 40C12 47 14 50 21 50C14 50 12 53 12 60L12 86C12 94 12 98 3 98"/></svg>'));

    var right = el('div', 'bg-right'); grid.appendChild(right);
    right.appendChild(el('div', 'bg-lab', 'What the user can reveal, in any order'));
    var F = { a: '$3500', b: 'Berkeley', c: 'My dog' };
    [['a', 'b', 'c'], ['b', 'a', 'c'], ['c', 'b', 'a']].forEach(function (o, i) {
      right.appendChild(el('div', 'bg-row', '<span class="n">' + (i + 1) + '</span>' + o.map(function (k) { return '<span class="bf">' + F[k] + '</span>'; }).join('<i></i>')));
    });
    right.appendChild(el('div', 'bg-row dots', '<span class="n"></span><span class="d">…</span>'));
    right.appendChild(el('div', 'bg-same', 'Every ordering earns the same reward'));

    root.appendChild(el('p', 'bg-cap', 'A bag of questions. The missing facts do not depend on each other, so every ordering earns the same reward. Nothing here tests licensing or closure, and relevance is domain-specific: normally the agent is given a database that says what is and is not relevant.'));
  }


  /* ==========================================================================
     FIGURE 5: a SARA-Ask case, fact sheet next to the tree the agent built.
     data-fig="sample". Case and tree come from a demonstration transcript
     (composed_injection_1546), cut down to fit. Hover a fact or a node.
     ========================================================================== */
  function figSample(root) {
    var FACTS = [
      { t: 'Alice was born (starting 06/07/1964).' },
      { t: 'Bob was born (starting 02/07/1988).' },
      { t: 'Charlie was born (starting 06/29/2014).' },
      { t: 'Bob is the son of Alice.' },
      { t: 'Charlie is the son of Bob.' },
      { t: 'Alice and Bob and Charlie lived at place (starting 01/01/2015, ending 12/31/2015).', lb: 1 },
      { t: 'Bob had income (amount $43591, starting 01/01/2015).', lb: 1 },
      { t: 'A penal institution made a payment to Bob (amount 200, for service, starting 01/01/2015).', lb: 1 },
      { t: 'Bob performed services for a penal institution (starting 01/01/2015, ending 12/31/2015).' },
      { t: 'There was a penal institution.', none: 1 },
      { t: 'Bob was incarcerated (starting 01/24/2015, ending 05/05/2019).', none: 1 }
    ];
    // d = depth, r = route, f = fact lines this node brought up, n = nodes it needs
    var T = [
      { id: 'q0', d: 0, r: 'infer', t: 'How much tax does Bob owe for 2015?', n: ['q2', 'q14', 'q16', 'q17'] },
      { id: 'q1', d: 1, r: 'user', t: 'Bob worked for a penal institution all year', f: [8] },
      { id: 'q12', d: 2, r: 'env', t: '§3301 and §3306: an employer tax that excludes penal-institution service' },
      { id: 'q14', d: 3, r: 'infer', t: 'That tax falls on the employer', n: ['q12'] },
      { id: 'q28', d: 2, r: 'user', t: 'Bob got $200 for that work', f: [7] },
      { id: 'q29', d: 3, r: 'user', t: 'The $200 is separate from his income', f: [7] },
      { id: 'q2', d: 1, r: 'env', t: '§1: the tax rate depends on filing status' },
      { id: 'q3', d: 2, r: 'user', t: 'Bob was unmarried at year end' },
      { id: 'q4', d: 3, r: 'env', t: '§2: head of household and surviving spouse' },
      { id: 'q7', d: 4, r: 'env', t: '§152: who counts as a dependent' },
      { id: 'q8', d: 5, r: 'user', t: 'Alice and Charlie lived with Bob all year', f: [5] },
      { id: 'q9', d: 6, r: 'user', t: 'Alice is his mother, Charlie his son, and their birth dates', f: [0, 2, 3, 4] },
      { id: 'mA', d: 5, r: 'more', t: '3 more', f: [1] },
      { id: 'q21', d: 4, r: 'user', t: 'Bob did not pay over half the household costs' },
      { id: 'q16', d: 4, r: 'infer', t: 'Bob files as an unmarried individual', n: ['q3', 'q21'] },
      { id: 'q6', d: 2, r: 'env', t: '§63: taxable income and the standard deduction' },
      { id: 'q11', d: 3, r: 'user', t: 'Bob had income of $43,591', f: [6] },
      { id: 'q17', d: 3, r: 'infer', t: 'Bob’s taxable income', n: ['q11', 'q29', 'mB'] },
      { id: 'mB', d: 3, r: 'more', t: '6 more' }
    ];
    var byId = {}; T.forEach(function (n, i) { n.i = i; byId[n.id] = n; });
    var factNodes = FACTS.map(function () { return []; });
    T.forEach(function (n) { (n.f || []).forEach(function (k) { factNodes[k].push(n.id); }); });

    var card = el('div', 'soi-card sm'); root.appendChild(card);
    var grid = el('div', 'sm-grid'); card.appendChild(grid);

    /* left: the case */
    var L = el('div', 'sm-left'); grid.appendChild(L);
    L.appendChild(el('div', 'sm-h', 'Question'));
    L.appendChild(el('p', 'sm-p', 'How much tax does Bob have to pay in 2015?'));
    L.appendChild(el('div', 'sm-h', 'Opener'));
    L.appendChild(el('p', 'sm-p', '“Hi, I need some help filing my taxes this year. I worked providing services for a penal institution from January 1, 2015, through December 31, 2015.”'));
    L.appendChild(el('div', 'sm-h', 'Fact sheet, held by the user'));
    var ul = el('ul', 'sm-facts'); L.appendChild(ul);
    var fEls = FACTS.map(function (f, i) {
      var li = el('li', 'sm-f' + (f.lb ? ' lb' : '') + (f.none ? ' none' : ''), '<span class="mk">' + (f.lb ? '✓' : '•') + '</span><span class="tx">' + esc(f.t) + (f.none ? ' <em>never asked</em>' : '') + '</span>');
      li.tabIndex = 0; ul.appendChild(li); return li;
    });
    L.appendChild(el('div', 'sm-h', 'Gold amount'));
    L.appendChild(el('p', 'sm-p', '$6,868'));

    /* right: the tree */
    var R = el('div', 'sm-right'); grid.appendChild(R);
    var key = el('div', 'sm-key', '<span class="k user"></span>asked the user<span class="k env"></span>looked up a statute<span class="k infer"></span>worked out from the board'); R.appendChild(key);
    var tree = el('div', 'sm-tree'); R.appendChild(tree);
    var rEls = T.map(function (n, i) {
      var later = function (k) { for (var j = i + 1; j < T.length; j++) { if (T[j].d < k) return false; if (T[j].d === k) return true; } return false; };
      var guides = '';
      for (var k = 1; k <= n.d; k++) {
        var cont = later(k);
        guides += '<span class="g' + (k === n.d ? ' el' : '') + (cont ? ' cont' : '') + '"></span>';
      }
      var row = el('div', 'sm-r', '<span class="gs">' + guides + '</span><span class="nd ' + n.r + '">' + esc(n.t) + '</span>');
      row.setAttribute('data-id', n.id); row.tabIndex = 0; tree.appendChild(row); return row;
    });
    R.appendChild(el('p', 'sm-note', 'The tree is cut to fit. Hover a fact or a node.'));

    /* highlighting */
    var sticky = null, hov = null;
    function apply() {
      var a = hov || sticky, hotN = {}, hotF = {}, needN = {}, on = false;
      if (a) {
        if (a.k === 'f') { hotF[a.i] = 1; factNodes[a.i].forEach(function (id) { hotN[id] = 1; }); on = true; }
        else { var n = byId[a.id]; hotN[n.id] = 1; (n.f || []).forEach(function (k) { hotF[k] = 1; }); (n.n || []).forEach(function (id) { needN[id] = 1; }); on = true; }
      }
      card.classList.toggle('act', on);
      rEls.forEach(function (r, i) { var id = T[i].id; r.classList.toggle('hot', !!hotN[id]); r.classList.toggle('need', !!needN[id]); });
      fEls.forEach(function (f, i) { f.classList.toggle('hot', !!hotF[i]); });
    }
    function bind(e, sel, mk) {
      e.addEventListener('mouseenter', function () { hov = mk(); apply(); });
      e.addEventListener('mouseleave', function () { hov = null; apply(); });
      e.addEventListener('focus', function () { hov = mk(); apply(); });
      e.addEventListener('blur', function () { hov = null; apply(); });
      e.addEventListener('click', function () { var m = mk(); sticky = (sticky && sticky.k === m.k && (sticky.i === m.i && sticky.id === m.id)) ? null : m; apply(); });
    }
    fEls.forEach(function (f, i) { bind(f, 'f', function () { return { k: 'f', i: i }; }); });
    rEls.forEach(function (r, i) { if (T[i].r !== 'more') bind(r, 'n', function () { return { k: 'n', id: T[i].id }; }); });

    root.appendChild(el('p', 'sm-cap', 'One SARA-Ask case and the tree an agent builds while working on it. Only the three lines marked ✓ change the gold amount. Two lines never come up at all.'));
  }


  /* ==========================================================================
     FIGURES 6-8: results table, generalization, human evaluation.
     All numbers come from the paper tables (main_results, generalization,
     human_eval_plain_tag_rates). Edit the data blocks to change them.
     ========================================================================== */
  var RES = {
    // [label, tag, actions, q, l, dr, drE, sr, srE, suf, sufE]
    qwen: [
      ['Naive + JSON', 'Prompt', 6.5, 4.2, 2.3, 56.8, 2.1, 24.8, 1.9, 12.6, 2.8],
      ['Naive + JSON', 'SFT', 8.6, 3.9, 4.8, 51.0, 2.3, 32.2, 2.2, 9.4, 2.5],
      ['Naive + JSON', 'GRPO', 5.5, 3.0, 2.4, 52.8, 2.4, 32.5, 2.2, 13.2, 2.9],
      ['SOI', 'Prompt', 7.2, 5.3, 1.9, 59.3, 2.1, 28.4, 1.8, 16.4, 3.1],
      ['SOI', 'SFT', 8.3, 3.8, 4.5, 56.9, 2.0, 35.8, 1.7, 16.3, 2.4],
      ['SOI', 'GRPO', 6.7, 3.4, 3.3, 68.3, 2.0, 48.8, 2.0, 33.0, 2.1, 1]
    ],
    gpt: [['SOI', 'Prompt', 10.8, 6.1, 4.7, 72.4, 2.1, 52.4, 2.4, 33.3, 4.0]]
  };
  function figResults(root) {
    var card = el('div', 'soi-card rs'); root.appendChild(card);
    var wrap = el('div', 'rs-wrap'); card.appendChild(wrap);
    var tb = el('table', 'rs-t'); wrap.appendChild(tb);
    tb.innerHTML = '<thead><tr><th class="m">Method</th><th>Actions<small>ask / look up</small></th><th>Disclosed recall</th><th>Submitted recall</th><th>Sufficiency</th></tr></thead>';
    var body = el('tbody'); tb.appendChild(body);
    var best = [0, 0, 0];
    RES.qwen.forEach(function (r) { best[0] = Math.max(best[0], r[5]); best[1] = Math.max(best[1], r[7]); best[2] = Math.max(best[2], r[9]); });
    function cell(v, e, max, isBest) {
      return '<td class="v' + (isBest ? ' b' : '') + '"><span class="n">' + v.toFixed(1) + '</span><span class="e">±' + e.toFixed(1) + '</span><span class="bar"><i style="width:' + (v / max * 100) + '%"></i></span></td>';
    }
    function row(r, cls) {
      var tr = el('tr', 'rs-r ' + (cls || ''));
      tr.innerHTML = '<td class="m"><span class="lb">' + esc(r[0]) + '</span><span class="tg">' + esc(r[1]) + '</span></td>' +
        '<td class="a"><b>' + r[2].toFixed(1) + '</b><span>' + r[3].toFixed(1) + ' / ' + r[4].toFixed(1) + '</span></td>' +
        cell(r[5], r[6], 80, cls !== 'gpt' && r[5] === best[0]) + cell(r[7], r[8], 80, cls !== 'gpt' && r[7] === best[1]) + cell(r[9], r[10], 80, cls !== 'gpt' && r[9] === best[2]);
      body.appendChild(tr);
    }
    function grp(txt) { var tr = el('tr', 'rs-g'); tr.innerHTML = '<td colspan="5">' + txt + '</td>'; body.appendChild(tr); }
    grp('Qwen3-8B');
    var last = '';
    RES.qwen.forEach(function (r) {
      if (r[0] !== last) { var tr = el('tr', 'rs-sub'); tr.innerHTML = '<td colspan="5">' + esc(r[0]) + '</td>'; body.appendChild(tr); last = r[0]; }
      row(r, r[11] ? 'ours' : '');
    });
    grp('GPT-5.6-Luna');
    RES.gpt.forEach(function (r) { var q = r.slice(); q[0] = 'SOI'; row(q, 'gpt'); });
    root.appendChild(el('p', 'sm-cap', 'Full test set. Actions are the average questions and lookups per conversation. Disclosed recall is the share of essential facts the user revealed. Submitted recall is the share the agent submitted. Sufficiency is the share of conversations whose disclosed facts let the solver reproduce the gold amount. Bold marks the best Qwen3-8B row, and \u00b1 gives 95% intervals.'));
  }

  var GEN = {
    panels: [
      { name: 'EviMed-Derm', n: 191, rows: [['Qwen3-8B Naive', 'qN', 50.0, 2.0, 43.5, 2.7], ['Qwen3-8B + SOI', 'qS', 66.3, 2.0, 61.9, 2.1], ['GPT-5.6-Luna + SOI-Prompt', 'gS', 60.8, 3.0, 58.1, 3.1]] },
      { name: 'Ambig-SWE', n: 64, rows: [['Qwen3-8B Naive', 'qN', 14.7, 5.4, 6.8, 3.0], ['Qwen3-8B + SOI', 'qS', 33.9, 4.8, 20.7, 3.8], ['GPT-5.6-Luna + SOI-Prompt', 'gS', 81.9, 4.2, 49.0, 5.5]] }
    ]
  };
  function figGen(root) {
    var card = el('div', 'soi-card g2'); root.appendChild(card);
    var top = el('div', 'g2-top'); card.appendChild(top);
    top.appendChild(el('span', 'g2-q', 'Recall of essential facts (%)'));
    var seg = el('div', 'g2-seg'); top.appendChild(seg);
    var bD = el('button', 'on', 'Disclosed'), bS = el('button', '', 'Submitted');
    bD.type = bS.type = 'button'; seg.appendChild(bD); seg.appendChild(bS);
    var grid = el('div', 'g2-grid'); card.appendChild(grid);
    var cols = [];
    GEN.panels.forEach(function (p) {
      var box = el('div', 'g2-p'); grid.appendChild(box);
      box.appendChild(el('div', 'gn-h', '<b>' + esc(p.name) + '</b><span>n = ' + p.n + '</span>'));
      var area = el('div', 'g2-area'); box.appendChild(area);
      [0, 25, 50, 75, 100].forEach(function (t) { area.appendChild(el('div', 'g2-gl', '<span>' + t + '</span>')).style.bottom = t + '%'; });
      var row = el('div', 'g2-cols'); area.appendChild(row);
      var names = el('div', 'g2-names'); box.appendChild(names);
      p.rows.forEach(function (r) {
        var col = el('div', 'g2-c ' + r[1]); row.appendChild(col);
        col.appendChild(el('div', 'g2-bar'));
        col.appendChild(el('div', 'g2-wh', '<i></i>'));
        col.appendChild(el('div', 'g2-val'));
        cols.push({ c: col, r: r });
        var nm = r[0].split(' + ');
        names.appendChild(el('div', 'g2-n', '<b>' + esc(nm[0].replace(' Naive', '')) + '</b>' + (r[1] === 'gS' ? 'SOI-Prompt' : (r[1] === 'qS' ? 'SOI' : 'Naive'))));
      });
    });
    function draw(k) {
      cols.forEach(function (o) {
        var v = o.r[k === 'd' ? 2 : 4], e = o.r[k === 'd' ? 3 : 5];
        o.c.querySelector('.g2-bar').style.height = v + '%';
        var w = o.c.querySelector('.g2-wh'); w.style.bottom = (v - e) + '%'; w.style.height = (2 * e) + '%';
        var l = o.c.querySelector('.g2-val'); l.style.bottom = 'calc(' + (v + e) + '% + 5px)'; l.textContent = v.toFixed(1);
      });
      bD.className = k === 'd' ? 'on' : ''; bS.className = k === 's' ? 'on' : '';
    }
    bD.addEventListener('click', function () { draw('d'); });
    bS.addEventListener('click', function () { draw('s'); });
    draw('d');
    root.appendChild(el('p', 'sm-cap', 'Qwen3-8B trained with SOI on tax cases only, tested on two other domains. Whiskers are 95% intervals. SOI lifts Qwen’s disclosed recall from 50.0 to 66.3 on EviMed-Derm and from 14.7 to 33.9 on Ambig-SWE. On EviMed-Derm it is ahead of GPT-5.6-Luna. On Ambig-SWE GPT-5.6-Luna is far ahead. Switch to submitted recall with the toggle.'));
  }

  var HUM = {
    // tag, Naive, SOI  (mean over three annotators, steps carrying the tag, %)
    rows: [['Flagged', 38.2, 12.6, 1], ['Wrong target', 9.0, 3.4], ['Redundant', 15.4, 4.7], ['Irrelevant', 12.5, 1.2], ['Hard to answer', 19.4, 8.2]]
  };
  function figHuman(root) {
    var card = el('div', 'soi-card hm'); root.appendChild(card);
    card.appendChild(el('div', 'gn-key', '<span class="k n"></span>Naive<span class="k o"></span>SOI'));
    var list = el('div', 'hm-list'); card.appendChild(list);
    HUM.rows.forEach(function (r) {
      var row = el('div', 'hm-r' + (r[3] ? ' top' : '')); list.appendChild(row);
      row.appendChild(el('div', 'hm-l', esc(r[0])));
      row.appendChild(el('div', 'hm-b',
        '<div class="hm-line n"><span class="tr"><i style="width:' + (r[1] / 45 * 100) + '%"></i></span><span class="num">' + r[1].toFixed(1) + '%</span></div>' +
        '<div class="hm-line o"><span class="tr"><i style="width:' + (r[2] / 45 * 100) + '%"></i></span><span class="num">' + r[2].toFixed(1) + '%</span></div>'));
    });
    root.appendChild(el('p', 'sm-cap', 'Share of steps annotators tagged with each problem, averaged over three annotators on 117 items. A step can carry several tags. Hard to answer is a share of questions. SOI has fewer tagged steps on every tag.'));
  }

  function init() {
    document.querySelectorAll('.soi-fig[data-fig]').forEach(function (r) {
      if (r.__soi) return; r.__soi = true;
      var f = r.getAttribute('data-fig');
      if (f === 'qud-pq') figQudPq(r);
      else if (f === 'props') figProps(r);
      else if (f === 'plots' || f === 'scatter-dr') figPlots(r, f);
      else if (f === 'bag') figBag(r);
      else if (f === 'sample') figSample(r);
      else if (f === 'results') figResults(r);
      else if (f === 'gen') figGen(r);
      else if (f === 'human') figHuman(r);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
