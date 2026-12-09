/* مُراجِع — بطاقات مراجعة بالتكرار المتباعد (SM-2)
   كل البيانات في المتصفح: لا حساب، لا خادم، لا شبكة. */
(function () {
  'use strict';
  var KEY = 'muraje.v1';
  var DAY = 86400000;

  var db = load();
  var ui = { view: 'decks', deckId: null, reviewing: false, queue: [], pos: 0, showBack: false, undo: null, session: { reviewed: 0, correct: 0, started: 0 } };

  function load() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) {}
    if (raw) { try { return JSON.parse(raw); } catch (e) {} }
    var seeded = { decks: [], settings: { newPerDay: 20, dark: false }, log: [], created: Date.now() };
    seeded.decks.push(starterDeck());
    save(seeded);
    return seeded;
  }
  function save(d) {
    try { localStorage.setItem(KEY, JSON.stringify(d || db)); } catch (e) {}
  }
  function uid() { return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function ar(n) { return Number(n).toLocaleString('ar-EG'); }
  function $(s, r) { return (r || document).querySelector(s); }
  function el(t, c, x) { var n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }
  function todayStart() { var d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }

  function starterDeck() {
    var words = [
      ['improve', 'يُحسّن، يُطوّر'], ['achieve', 'يُحقّق، يُنجز'], ['require', 'يستلزم، يتطلّب'],
      ['provide', 'يوفّر، يقدّم'], ['consider', 'يعتبر، يفكّر في'], ['increase', 'يزيد'],
      ['decrease', 'ينقص، يقلّل'], ['support', 'يدعم'], ['include', 'يشمل'],
      ['suggest', 'يقترح'], ['explain', 'يشرح'], ['compare', 'يقارن'],
      ['avoid', 'يتجنّب'], ['accept', 'يقبل'], ['refuse', 'يرفض'],
      ['receive', 'يستقبل، يتلقّى'], ['deliver', 'يُسلّم، يوصّل'], ['prepare', 'يُعدّ، يحضّر'],
      ['arrange', 'يرتّب، ينظّم'], ['develop', 'يُطوّر'], ['manage', 'يدير'],
      ['measure', 'يقيس'], ['decide', 'يقرّر'], ['depend', 'يعتمد'],
      ['attend', 'يحضر'], ['participate', 'يشارك'], ['estimate', 'يُقدّر'],
      ['describe', 'يصف'], ['discuss', 'يناقش'], ['solve', 'يحلّ']
    ];
    return {
      id: 'd' + Date.now().toString(36), name: 'مفردات إنجليزية — المستوى الأول', created: Date.now(),
      cards: words.map(function (w) {
        return { id: uid(), front: w[0], back: w[1], reps: 0, interval: 0, ease: 2.5, due: null, lapses: 0, created: Date.now() };
      })
    };
  }

  /* ---------- الجدولة (SM-2) ---------- */
  function previewIntervals(card) {
    var ease = card.ease || 2.5;
    var iv = card.interval || 0;
    return {
      again: '١٠ د',
      hard: iv < 1 ? '١ ي' : Math.max(1, Math.round(iv * 1.2)) + ' ي',
      good: iv < 1 ? '١ ي' : Math.max(1, Math.round(iv * ease)) + ' ي',
      easy: iv < 1 ? '٣ ي' : Math.max(2, Math.round(iv * ease * 1.3)) + ' ي'
    };
  }
  function gradeCard(card, grade) {
    var now = Date.now();
    var ease = card.ease || 2.5;
    var iv = card.interval || 0;
    if (grade === 'again') {
      card.lapses = (card.lapses || 0) + 1;
      card.reps = 0;
      card.interval = 0;
      card.ease = Math.max(1.3, ease - 0.2);
      card.due = now + 10 * 60000;
    } else if (grade === 'hard') {
      card.reps = (card.reps || 0) + 1;
      card.interval = iv < 1 ? 1 : Math.max(1, Math.round(iv * 1.2));
      card.ease = Math.max(1.3, ease - 0.15);
      card.due = now + card.interval * DAY;
    } else if (grade === 'good') {
      card.reps = (card.reps || 0) + 1;
      card.interval = iv < 1 ? 1 : Math.max(1, Math.round(iv * ease));
      card.due = now + card.interval * DAY;
    } else {
      card.reps = (card.reps || 0) + 1;
      card.interval = iv < 1 ? 3 : Math.max(2, Math.round(iv * ease * 1.3));
      card.ease = Math.min(2.8, ease + 0.15);
      card.due = now + card.interval * DAY;
    }
    card.last = now;
    return card;
  }
  function isNew(c) { return !c.reps && !c.due; }
  function isDue(c) { return c.due && c.due <= Date.now(); }
  function dueLabel(c) {
    if (isNew(c)) return 'جديدة';
    if (!c.due) return '—';
    var diff = c.due - Date.now();
    if (diff <= 0) return 'مستحقة';
    var d = Math.ceil(diff / DAY);
    if (diff < 3600000) {
      var mins = Math.max(1, Math.round(diff / 60000));
      return 'بعد ' + (mins === 1 ? 'دقيقة' : mins === 2 ? 'دقيقتين' : mins <= 10 ? ar(mins) + ' دقائق' : ar(mins) + ' دقيقة');
    }
    if (d <= 1) return 'غدًا';
    return 'بعد ' + (d === 2 ? 'يومين' : d <= 10 ? ar(d) + ' أيام' : ar(d) + ' يومًا');
  }

  /* ---------- الهيكل ---------- */
  function shell() {
    document.body.innerHTML = '';
    var app = el('div', 'app');
    var head = el('header', 'top');
    var brand = el('div', 'brand');
    var lg = el('span', 'logo');
    lg.innerHTML = '<svg viewBox="0 0 32 32" width="46" height="46" aria-hidden="true"><defs><linearGradient id="mj" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7b74ee"/><stop offset="1" stop-color="#372fa8"/></linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#mj)"/><rect x="6.4" y="11.2" width="13" height="10.4" rx="2.6" fill="none" stroke="#fff" stroke-width="2" opacity=".55" transform="rotate(-9 13 16.4)"/><rect x="11.6" y="12.6" width="13.6" height="10.8" rx="2.8" fill="#fff"/><path d="M14.6 16.6h7.6M14.6 20.2h4.6" stroke="#372fa8" stroke-width="1.9" stroke-linecap="round" opacity=".6"/></svg>';
    brand.appendChild(lg);
    var bt = el('div');
    bt.appendChild(el('h1', null, 'مُراجِع'));
    bt.appendChild(el('p', null, 'بطاقات مراجعة بالتكرار المتباعد'));
    brand.appendChild(bt);
    head.appendChild(brand);
    var nav = el('nav', 'nav');
    [['decks', 'البطاقات'], ['stats', 'إحصاءات'], ['settings', 'إعدادات']].forEach(function (x) {
      var b = el('button', 'navbtn' + (ui.view === x[0] ? ' on' : ''), x[1]);
      b.addEventListener('click', function () { ui.view = x[0]; ui.reviewing = false; render(); });
      nav.appendChild(b);
    });
    head.appendChild(nav);
    app.appendChild(head);
    var main = el('main', 'main'); main.id = 'main';
    app.appendChild(main);
    document.body.appendChild(app);
    document.body.classList.toggle('dark', !!db.settings.dark);
  }

  function render() {
    shell();
    var m = $('#main');
    if (ui.view === 'decks') renderDecks(m);
    else if (ui.view === 'stats') renderStats(m);
    else if (ui.view === 'settings') renderSettings(m);
    else if (ui.view === 'deck') renderDeck(m);
    else if (ui.view === 'review') renderReview(m);
  }

  /* ---------- قائمة المجموعات ---------- */
  function renderDecks(m) {
    var wrap = el('div', 'decks');
    var intro = el('div', 'hero');
    var due = 0, news = 0;
    db.decks.forEach(function (d) {
      d.cards.forEach(function (c) { if (isDue(c)) due++; else if (isNew(c)) news++; });
    });
    intro.appendChild(el('h2', null, due + news > 0 ? 'عندك ' + ar(due + news) + ' بطاقة للمراجعة' : 'كل شيء مُراجَع'));
    intro.appendChild(el('p', null, 'المراجعة المتباعدة تعرض البطاقة قبل أن تنساها بقليل: كل مرة تجيب صح، يبعد الموعد أكثر.'));
    if (due + news > 0) {
      var go = el('button', 'primary', 'ابدأ المراجعة');
      go.addEventListener('click', function () { startReview(null); });
      intro.appendChild(go);
    }
    wrap.appendChild(intro);

    db.decks.forEach(function (d) {
      var card = el('section', 'deck');
      var row = el('div', 'deckrow');
      var info = el('div', 'dekinfo');
      info.appendChild(el('h3', null, d.name));
      var dDue = 0, dNew = 0, mature = 0;
      d.cards.forEach(function (c) {
        if (isDue(c)) dDue++; else if (isNew(c)) dNew++;
        if (c.interval >= 21) mature++;
      });
      info.appendChild(el('p', 'meta', 'مستحقة: ' + ar(dDue) + ' · جديدة: ' + ar(dNew) + ' · محفوظة: ' + ar(mature) + ' · الكل: ' + ar(d.cards.length)));
      row.appendChild(info);
      var acts = el('div', 'deckacts');
      var b1 = el('button', 'primary small', 'مراجعة');
      b1.addEventListener('click', function () { startReview(d.id); });
      acts.appendChild(b1);
      var b2 = el('button', 'ghost small', 'البطاقات');
      b2.addEventListener('click', function () { ui.view = 'deck'; ui.deckId = d.id; render(); });
      acts.appendChild(b2);
      row.appendChild(acts);
      card.appendChild(row);
      wrap.appendChild(card);
    });

    var add = el('section', 'deck add');
    var name = el('input');
    name.placeholder = 'اسم مجموعة جديدة (مثال: تاريخ — الوحدة ٢)';
    name.className = 'input';
    add.appendChild(name);
    var btn = el('button', 'ghost', 'أضف مجموعة');
    btn.addEventListener('click', function () {
      var v = name.value.trim();
      if (!v) { name.focus(); return; }
      var d = { id: 'd' + Date.now().toString(36), name: v, created: Date.now(), cards: [] };
      db.decks.push(d); save();
      ui.view = 'deck'; ui.deckId = d.id; render();
    });
    add.appendChild(btn);
    wrap.appendChild(add);
    m.appendChild(wrap);
  }

  /* ---------- مجموعة واحدة ---------- */
  function getDeck(id) { for (var i = 0; i < db.decks.length; i++) if (db.decks[i].id === id) return db.decks[i]; return null; }

  function renderDeck(m) {
    var d = getDeck(ui.deckId);
    if (!d) { ui.view = 'decks'; render(); return; }
    var wrap = el('div', 'deckpage');
    var bar = el('div', 'deckbar');
    var back = el('button', 'ghost small', 'رجوع');
    back.addEventListener('click', function () { ui.view = 'decks'; render(); });
    bar.appendChild(back);
    bar.appendChild(el('h2', null, d.name));
    var rn = el('button', 'ghost small', 'إعادة تسمية');
    rn.addEventListener('click', function () {
      var v = prompt('اسم المجموعة', d.name);
      if (v && v.trim()) { d.name = v.trim(); save(); render(); }
    });
    bar.appendChild(rn);
    var del = el('button', 'ghost small danger', 'حذف المجموعة');
    del.addEventListener('click', function () {
      if (!confirm('حذف المجموعة وكل بطاقاتها؟')) return;
      db.decks = db.decks.filter(function (x) { return x.id !== d.id; });
      save(); ui.view = 'decks'; render();
    });
    bar.appendChild(del);
    wrap.appendChild(bar);

    // إضافة بطاقة
    var form = el('div', 'addcard');
    var f = el('textarea'); f.placeholder = 'الوجه (السؤال)'; f.rows = 2;
    var b = el('textarea'); b.placeholder = 'الظهر (الجواب)'; b.rows = 2;
    form.appendChild(f); form.appendChild(b);
    var addBtn = el('button', 'primary small', 'أضف البطاقة');
    function addCard() {
      var fv = f.value.trim(), bv = b.value.trim();
      if (!fv || !bv) { (fv ? b : f).focus(); return; }
      d.cards.unshift({ id: uid(), front: fv, back: bv, reps: 0, interval: 0, ease: 2.5, due: null, lapses: 0, created: Date.now() });
      save(); f.value = ''; b.value = ''; render();
      var again = document.querySelector('.addcard textarea'); if (again) again.focus();
    }
    addBtn.addEventListener('click', addCard);
    form.appendChild(addBtn);
    form.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); addCard(); }
    });
    wrap.appendChild(form);

    var tools = el('div', 'tools');
    var exp = el('button', 'ghost small', 'تصدير نسخة');
    exp.addEventListener('click', function () {
      download('muraje-backup-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(db, null, 1), 'application/json');
    });
    tools.appendChild(exp);
    var imp = el('button', 'ghost small', 'استيراد نسخة');
    imp.addEventListener('click', function () { importFile(function (text) { try { var data = JSON.parse(text); if (data.decks) { db = data; save(); render(); } } catch (e) { alert('الملف غير صالح'); } }); });
    tools.appendChild(imp);
    var csv = el('button', 'ghost small', 'استيراد CSV');
    csv.addEventListener('click', function () { importFile(function (text) { importCSV(text, d); }); });
    tools.appendChild(csv);
    wrap.appendChild(tools);

    var search = el('input'); search.className = 'input'; search.placeholder = 'بحث في البطاقات…';
    wrap.appendChild(search);

    var list = el('div', 'cards');
    function paint() {
      list.innerHTML = '';
      var q = search.value.trim();
      var items = d.cards.filter(function (c) { return !q || (c.front + ' ' + c.back).indexOf(q) !== -1; });
      items.forEach(function (c) {
        var row = el('div', 'cardrow');
        var txt = el('div', 'cardtxt');
        txt.appendChild(el('b', null, c.front));
        txt.appendChild(el('span', 'back', c.back));
        row.appendChild(txt);
        var st = el('span', 'status ' + (isDue(c) ? 'due' : (isNew(c) ? 'new' : 'ok')), dueLabel(c));
        row.appendChild(st);
        var ed = el('button', 'icon', '✎');
        ed.title = 'تعديل';
        ed.addEventListener('click', function () {
          var nf = prompt('الوجه', c.front); if (nf === null) return;
          var nb = prompt('الظهر', c.back); if (nb === null) return;
          c.front = nf.trim() || c.front; c.back = nb.trim() || c.back; save(); paint();
        });
        row.appendChild(ed);
        var rm = el('button', 'icon danger', '✕');
        rm.title = 'حذف';
        rm.addEventListener('click', function () {
          if (!confirm('حذف البطاقة؟')) return;
          d.cards = d.cards.filter(function (x) { return x.id !== c.id; });
          save(); paint();
        });
        row.appendChild(rm);
        list.appendChild(row);
      });
      if (!items.length) list.appendChild(el('p', 'empty', 'لا بطاقات بعد. أضف أول بطاقة من الأعلى.'));
    }
    search.addEventListener('input', paint);
    wrap.appendChild(list);
    paint();
    m.appendChild(wrap);
  }

  function importCSV(text, d) {
    var lines = text.split(/\r?\n/).filter(function (l) { return l.trim(); });
    var n = 0;
    lines.forEach(function (line) {
      var parts = line.split(/\t|,|;/).map(function (s) { return s.trim(); });
      if (parts.length < 2) return;
      var front = parts[0], back = parts.slice(1).join('، ');
      if (!front || !back) return;
      d.cards.push({ id: uid(), front: front, back: back, reps: 0, interval: 0, ease: 2.5, due: null, lapses: 0, created: Date.now() });
      n++;
    });
    save(); render();
    setTimeout(function () { alert('أُضيفت ' + ar(n) + ' بطاقة'); }, 50);
  }
  function importFile(cb) {
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json,.csv,.txt,text/plain';
    inp.addEventListener('change', function () {
      var file = inp.files[0]; if (!file) return;
      var r = new FileReader();
      r.onload = function () { cb(String(r.result)); };
      r.readAsText(file);
    });
    inp.click();
  }
  function download(name, text, type) {
    var blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ---------- المراجعة ---------- */
  function startReview(deckId) {
    var cards = [];
    var newAllowed = db.settings.newPerDay || 20;
    var newToday = db.log.filter(function (e) { return e.ts >= todayStart() && e.isNew; }).length;
    db.decks.forEach(function (d) {
      if (deckId && d.id !== deckId) return;
      d.cards.forEach(function (c) {
        if (isDue(c)) cards.push({ deck: d, card: c });
      });
    });
    db.decks.forEach(function (d) {
      if (deckId && d.id !== deckId) return;
      d.cards.forEach(function (c) {
        if (isNew(c) && newToday + cards.length < newAllowed) cards.push({ deck: d, card: c, fresh: true });
      });
    });
    if (!cards.length) { alert('لا بطاقات مستحقة الآن. أضف بطاقات أو ارجع لاحقًا.'); return; }
    ui.queue = cards;
    ui.pos = 0;
    ui.showBack = false;
    ui.undo = null;
    ui.session = { reviewed: 0, correct: 0, started: Date.now() };
    ui.view = 'review';
    render();
  }

  function renderReview(m) {
    if (ui.pos >= ui.queue.length) return renderDone(m);
    var item = ui.queue[ui.pos];
    var wrap = el('div', 'review');
    var top = el('div', 'revtop');
    var bar = el('div', 'progress');
    var fill = el('div', 'fill');
    fill.style.width = Math.round(100 * ui.pos / ui.queue.length) + '%';
    bar.appendChild(fill);
    top.appendChild(bar);
    top.appendChild(el('span', 'counter', ar(ui.pos + 1) + ' من ' + ar(ui.queue.length)));
    var quit = el('button', 'ghost small', 'إنهاء');
    quit.addEventListener('click', function () { ui.view = 'decks'; render(); });
    top.appendChild(quit);
    wrap.appendChild(top);

    var face = el('div', 'face');
    face.appendChild(el('span', 'deckname', item.deck.name));
    face.appendChild(el('div', 'front', item.card.front));
    if (ui.showBack) {
      face.appendChild(el('div', 'sep'));
      face.appendChild(el('div', 'backface', item.card.back));
    }
    wrap.appendChild(face);

    if (!ui.showBack) {
      var show = el('button', 'primary wide', 'إظهار الجواب  (مسافة)');
      show.addEventListener('click', function () { ui.showBack = true; render(); });
      wrap.appendChild(show);
      var hint = el('p', 'hint', 'فكّر في الجواب قبل أن تفتحه.');
      wrap.appendChild(hint);
    } else {
      var pv = previewIntervals(item.card);
      var grades = el('div', 'grades');
      [['again', 'لم أتذكر', pv.again, 'g0'], ['hard', 'صعب', pv.hard, 'g1'], ['good', 'جيد', pv.good, 'g2'], ['easy', 'سهل', pv.easy, 'g3']].forEach(function (g) {
        var b = el('button', 'grade ' + g[3]);
        b.appendChild(el('b', null, g[1]));
        b.appendChild(el('span', null, g[2]));
        b.addEventListener('click', function () { applyGrade(g[0]); });
        grades.appendChild(b);
      });
      wrap.appendChild(grades);
      var hint2 = el('p', 'hint', 'اختصارات: ١ لم أتذكر · ٢ صعب · ٣ جيد · ٤ سهل');
      wrap.appendChild(hint2);
    }
    if (ui.undo) {
      var u = el('button', 'ghost small', 'تراجع عن آخر تقييم (Ctrl+Z)');
      u.addEventListener('click', undoLast);
      wrap.appendChild(u);
    }
    m.appendChild(wrap);
  }

  function applyGrade(grade) {
    var item = ui.queue[ui.pos];
    if (!item) return;
    var snapshot = JSON.parse(JSON.stringify(item.card));
    var wasNew = isNew(item.card);
    gradeCard(item.card, grade);
    db.log.push({ ts: Date.now(), deckId: item.deck.id, cardId: item.card.id, grade: grade, isNew: wasNew });
    ui.undo = { card: item.card, snapshot: snapshot, logIndex: db.log.length - 1, grade: grade };
    ui.session.reviewed++;
    if (grade !== 'again') ui.session.correct++;
    if (grade === 'again') {
      // أعد البطاقة لآخر الطابور
      ui.queue.push({ deck: item.deck, card: item.card });
      ui.undo.requeued = true;
    }
    save();
    ui.pos++;
    ui.showBack = false;
    render();
  }

  function undoLast() {
    if (!ui.undo) return;
    var c = ui.undo.card, s = ui.undo.snapshot;
    ['reps', 'interval', 'ease', 'due', 'lapses', 'last'].forEach(function (k) { c[k] = s[k]; });
    if (ui.undo.requeued) ui.queue.pop();
    db.log.splice(ui.undo.logIndex, 1);
    ui.session.reviewed = Math.max(0, ui.session.reviewed - 1);
    if (ui.undo.grade !== 'again') ui.session.correct = Math.max(0, ui.session.correct - 1);
    ui.undo = null;
    save();
    ui.pos = Math.max(0, ui.pos - 1);
    ui.showBack = true;
    render();
  }

  function renderDone(m) {
    var box = el('div', 'done');
    box.appendChild(el('h2', null, 'خلصت المراجعة'));
    var pct = ui.session.reviewed ? Math.round(100 * ui.session.correct / ui.session.reviewed) : 0;
    var grid = el('div', 'rgrid');
    [['البطاقات', ar(ui.session.reviewed)], ['إجابات صح', ar(pct) + '٪'], ['الوقت', ar(Math.max(1, Math.round((Date.now() - ui.session.started) / 60000))) + ' د']].forEach(function (p) {
      var c = el('div', 'rcell');
      c.appendChild(el('b', null, p[1]));
      c.appendChild(el('i', null, p[0]));
      grid.appendChild(c);
    });
    box.appendChild(grid);
    var b = el('button', 'primary', 'رجوع للبطاقات');
    b.addEventListener('click', function () { ui.view = 'decks'; render(); });
    box.appendChild(b);
    m.appendChild(box);
  }

  /* ---------- إحصاءات ---------- */
  function renderStats(m) {
    var wrap = el('div', 'stats');
    var total = 0, mature = 0, due = 0;
    db.decks.forEach(function (d) { d.cards.forEach(function (c) { total++; if (c.interval >= 21) mature++; if (isDue(c)) due++; }); });
    var today = db.log.filter(function (e) { return e.ts >= todayStart(); });
    var correct = today.filter(function (e) { return e.grade !== 'again'; }).length;
    var grid = el('div', 'rgrid');
    [['بطاقات', ar(total)], ['مستحقة الآن', ar(due)], ['مراجعات اليوم', ar(today.length)],
     ['دقة اليوم', today.length ? ar(Math.round(100 * correct / today.length)) + '٪' : '—'],
     ['محفوظة (٢١ يوم+)', ar(mature)]].forEach(function (p) {
      var c = el('div', 'rcell');
      c.appendChild(el('b', null, p[1]));
      c.appendChild(el('i', null, p[0]));
      grid.appendChild(c);
    });
    wrap.appendChild(grid);

    // آخر ٧ أيام
    var bars = el('div', 'chart');
    var counts = [];
    for (var i = 6; i >= 0; i--) {
      var start = todayStart() - i * DAY;
      var end = start + DAY;
      counts.push(db.log.filter(function (e) { return e.ts >= start && e.ts < end; }).length);
    }
    var max = Math.max.apply(null, counts.concat([1]));
    counts.forEach(function (n, idx) {
      var col = el('div', 'col');
      var bar = el('div', 'bar');
      bar.style.height = Math.round(100 * n / max) + '%';
      col.appendChild(bar);
      col.appendChild(el('span', null, idx === 6 ? 'اليوم' : '−' + ar(6 - idx)));
      col.title = ar(n) + ' مراجعة';
      bars.appendChild(col);
    });
    wrap.appendChild(el('h3', null, 'آخر ٧ أيام'));
    wrap.appendChild(bars);

    // أكثر البطاقات صعوبة
    var hard = [];
    db.decks.forEach(function (d) { d.cards.forEach(function (c) { if (c.lapses > 0) hard.push({ d: d, c: c }); }); });
    hard.sort(function (a, b) { return b.c.lapses - a.c.lapses; });
    if (hard.length) {
      wrap.appendChild(el('h3', null, 'بطاقات تحتاج تركيزًا'));
      var list = el('div', 'cards');
      hard.slice(0, 8).forEach(function (x) {
        var row = el('div', 'cardrow');
        var t = el('div', 'cardtxt');
        t.appendChild(el('b', null, x.c.front));
        t.appendChild(el('span', 'back', x.c.back));
        row.appendChild(t);
        row.appendChild(el('span', 'status due', ar(x.c.lapses) + ' تعثّر'));
        list.appendChild(row);
      });
      wrap.appendChild(list);
    }
    m.appendChild(wrap);
  }

  /* ---------- إعدادات ---------- */
  function renderSettings(m) {
    var wrap = el('div', 'settings');
    wrap.appendChild(el('h2', null, 'إعدادات'));
    var lab = el('label', 'row');
    lab.appendChild(el('span', null, 'أقصى عدد بطاقات جديدة في اليوم'));
    var inp = el('input'); inp.type = 'number'; inp.min = '1'; inp.max = '200'; inp.value = db.settings.newPerDay || 20; inp.className = 'input small';
    inp.addEventListener('change', function () { db.settings.newPerDay = Math.max(1, Math.min(200, +inp.value || 20)); save(); });
    lab.appendChild(inp);
    wrap.appendChild(lab);

    var lab2 = el('label', 'row');
    lab2.appendChild(el('span', null, 'الوضع الليلي'));
    var chk = el('input'); chk.type = 'checkbox'; chk.checked = !!db.settings.dark;
    chk.addEventListener('change', function () { db.settings.dark = chk.checked; save(); document.body.classList.toggle('dark', chk.checked); });
    lab2.appendChild(chk);
    wrap.appendChild(lab2);

    var info = el('div', 'panel');
    info.appendChild(el('h3', null, 'نسخة احتياطية'));
    info.appendChild(el('p', null, 'كل شيء محفوظ في هذا المتصفح فقط. خُد نسخة قبل تغيير الجهاز أو مسح بيانات المتصفح.'));
    var lic = el('p', null, ''); lic.innerHTML = 'مفتوح المصدر (رخصة MIT) · <a href="LICENSE">الرخصة</a> · <a href="NOTICE.txt">الإشعارات</a>'; info.appendChild(lic);
    var exp = el('button', 'primary small', 'نزّل نسخة JSON');
    exp.addEventListener('click', function () { download('muraje-backup-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(db, null, 1), 'application/json'); });
    info.appendChild(exp);
    var imp = el('button', 'ghost small', 'استورد نسخة');
    imp.addEventListener('click', function () { importFile(function (text) { try { var data = JSON.parse(text); if (data.decks) { db = data; save(); render(); } } catch (e) { alert('الملف غير صالح'); } }); });
    info.appendChild(imp);
    wrap.appendChild(info);

    var reset = el('button', 'ghost small danger', 'امسح كل البيانات');
    reset.addEventListener('click', function () {
      if (!confirm('حذف كل المجموعات والبطاقات من هذا المتصفح؟')) return;
      localStorage.removeItem(KEY); db = load(); render();
    });
    wrap.appendChild(reset);
    m.appendChild(wrap);
  }

  /* ---------- لوحة المفاتيح ---------- */
  document.addEventListener('keydown', function (e) {
    if (ui.view !== 'review') return;
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); undoLast(); return; }
    if (e.key === ' ') { e.preventDefault(); if (!ui.showBack) { ui.showBack = true; render(); } return; }
    if (!ui.showBack) return;
    var map = { '1': 'again', '2': 'hard', '3': 'good', '4': 'easy', '١': 'again', '٢': 'hard', '٣': 'good', '٤': 'easy' };
    if (map[e.key]) { e.preventDefault(); applyGrade(map[e.key]); }
  });

  function init() {
    render();
    if ('serviceWorker' in navigator) {
      var hadCtl = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        if (hadCtl) navigator.serviceWorker.addEventListener('controllerchange', function () { window.location.reload(); });
        setInterval(function () { reg.update().catch(function () {}); }, 60 * 60 * 1000);
      }).catch(function () {});
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
