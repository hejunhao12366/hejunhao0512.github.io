'use strict';

/* ============ state ============ */
let DATA = null;
let cards = [];            // sorted by sortOrder
let chapters = [];         // [{name, cards:[...]}]
const state = {
  query: '',
  chapter: '全部',
  open: new Set(),         // sortOrder ids
  selecting: false,
  selected: new Set(),     // sortOrder ids
  pager: {},               // sortOrder -> example index
  chipsOpen: false,
  inPrint: false,
  detailChapter: null,     // tablet detail view: current chapter name
  detailCard: null,        // tablet detail view: selected card sortOrder
};

const $ = (s, r) => (r || document).querySelector(s);

/* ============ text / math ============ */
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function fmtInline(text) {
  let h = esc(text);
  h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  return h.replace(/\n/g, '<br>');
}
/* Format a field: display math $$...$$ kept intact for KaTeX, rest as inline text. */
function fmt(text) {
  const parts = String(text == null ? '' : text).split(/(\$\$[\s\S]*?\$\$)/g);
  return parts.map(p => {
    if (p.startsWith('$$') && p.endsWith('$$') && p.length >= 4) {
      return '<span class="dispmath">' + esc(p) + '</span>';
    }
    return fmtInline(p);
  }).join('');
}
function typeset(root) {
  if (window.renderMathInElement && root) {
    try {
      window.renderMathInElement(root, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '$', right: '$', display: false },
        ],
        throwOnError: false,
      });
    } catch (e) { /* KaTeX unavailable (offline): raw TeX stays readable */ }
  }
}

/* ============ data ============ */
async function load() {
  try {
    const res = await fetch('data.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    DATA = await res.json();
  } catch (e) {
    $('#content').innerHTML = '<div id="emptyState">数据加载失败：请确认 data.json 与本页在同一目录。</div>';
    return;
  }
  cards = (DATA.cards || []).slice().sort((a, b) => a.sortOrder - b.sortOrder);
  const map = new Map();
  for (const c of cards) {
    if (!map.has(c.chapter)) map.set(c.chapter, []);
    map.get(c.chapter).push(c);
  }
  chapters = Array.from(map, ([name, cs]) => ({ name, cards: cs }));
  buildNav();
  render();
}

function matchesQuery(c) {
  if (!state.query) return true;
  const q = state.query.toLowerCase();
  const hay = [c.title, c.mnemonic, c.template, c.essence, c.features, c.pitfalls, c.example]
    .join('\n').toLowerCase();
  return hay.includes(q);
}
function cardMatches(c) {
  if (state.chapter !== '全部' && c.chapter !== state.chapter) return false;
  return matchesQuery(c);
}

/* ============ tablet detail view (master-detail, >=768px) ============ */
function isTablet() {
  return !!(window.matchMedia && window.matchMedia('(min-width: 768px)').matches);
}
function ensureDetailSelection() {
  if (!chapters.length) return;
  if (!state.detailChapter || !chapters.some(ch => ch.name === state.detailChapter)) {
    state.detailChapter = chapters[0].name;
  }
  const ch = chapters.find(x => x.name === state.detailChapter);
  if (ch && ch.cards.length && !ch.cards.some(c => c.sortOrder === state.detailCard)) {
    state.detailCard = ch.cards[0].sortOrder;
  }
}
function detailListCards() {
  const ch = chapters.find(x => x.name === state.detailChapter) || chapters[0];
  if (!ch) return [];
  if (!state.query) return ch.cards;
  return ch.cards.filter(matchesQuery);
}
function setDetailChapter(name) {
  state.detailChapter = name;
  state.chapter = name;
  const ch = chapters.find(x => x.name === name);
  if (ch && ch.cards.length) state.detailCard = ch.cards[0].sortOrder;
  render();
}

/* ============ nav (sidebar: chapter switcher + card list; phone: chips) ============ */
function buildSideChapter() {
  const el = $('#sideChapter');
  if (!el) return;
  el.innerHTML = '';
  if (chapters.length <= 1) {
    const d = document.createElement('div');
    d.className = 'side-ch-name';
    d.textContent = state.detailChapter || (chapters[0] ? chapters[0].name : '');
    el.appendChild(d);
    return;
  }
  const wrap = document.createElement('div');
  wrap.className = 'side-ch-tabs';
  for (const ch of chapters) {
    const b = document.createElement('button');
    b.className = 'side-ch-tab' + (ch.name === state.detailChapter ? ' on' : '');
    b.textContent = ch.name;
    b.onclick = () => setDetailChapter(ch.name);
    wrap.appendChild(b);
  }
  el.appendChild(wrap);
}
function buildCardNav() {
  const nav = $('#cardNav');
  if (!nav) return;
  nav.innerHTML = '';
  for (const c of detailListCards()) {
    const ch = chapters.find(x => x.name === c.chapter);
    const num = ch ? ch.cards.indexOf(c) + 1 : 0;
    const picked = state.selected.has(c.sortOrder);
    const b = document.createElement('button');
    b.className = 'cnav-item' + (c.sortOrder === state.detailCard ? ' on' : '');
    let h = '<span class="num">' + String(num).padStart(2, '0') + '</span>' +
      '<span class="ttl">' + esc(c.title) + '</span>';
    if (state.selecting) h += '<span class="pick' + (picked ? ' on' : '') + '"></span>';
    b.innerHTML = h;
    b.onclick = () => {
      if (state.selecting) {
        picked ? state.selected.delete(c.sortOrder) : state.selected.add(c.sortOrder);
        render();
      } else {
        state.detailCard = c.sortOrder;
        render();
      }
    };
    nav.appendChild(b);
  }
}
function buildNav() {
  ensureDetailSelection();
  buildSideChapter();
  buildCardNav();
  const chips = $('#chapterChips');
  chips.innerHTML = '';
  const mk = (label, count, val) => {
    const b = document.createElement('button');
    b.className = 'chip' + (state.chapter === val ? ' on' : '');
    b.innerHTML = esc(label) + '<span class="n">' + count + '</span>';
    b.onclick = () => setChapter(val);
    chips.appendChild(b);
  };
  mk('全部', cards.length, '全部');
  for (const ch of chapters) mk(ch.name, ch.cards.length, ch.name);
}
function setChapter(name) {
  state.chapter = name;
  buildNav();
  render();
}
/* ============ card rendering ============ */
function sectionHTML(label, bodyHTML, cls) {
  return '<div class="sec ' + (cls || '') + '"><div class="sec-label">' + esc(label) +
    '</div><div class="sec-body">' + bodyHTML + '</div></div>';
}
function methodsHTML(methods) {
  return String(methods || '').split('\n').filter(l => l.trim()).map(l => {
    const cls = /^\s*\d+[.、]/.test(l) ? 'mline step' : 'mline';
    const style = /^\s*\d+[.、]/.test(l) ? '' : ' style="font-weight:700;margin-top:6px;"';
    return '<p class="' + cls + '"' + style + '>' + fmt(l) + '</p>';
  }).join('');
}
function examplesOf(c) {
  if (Array.isArray(c.examples) && c.examples.length) return c.examples;
  return [{ title: '', body: c.example || '' }];
}
function exampleHTML(c) {
  const exs = examplesOf(c);
  const idx = Math.min(state.pager[c.sortOrder] || 0, exs.length - 1);
  const ex = exs[idx];
  let h = '<div class="example-box" data-card="' + c.sortOrder + '">';
  h += '<div class="example-head"><span class="t">例题 · 完整过程</span>';
  if (ex.title) h += '<span class="method">' + esc(ex.title) + '</span>';
  h += '</div>';
  h += '<div class="example-body">' + fmt(ex.body) + '</div>';
  if (exs.length > 1) {
    h += '<div class="pager-nav"><button class="pager-arrow" data-pager="-1" aria-label="上一道">‹</button><div class="pager-dots">';
    exs.forEach((_, i) => { h += '<span class="dot' + (i === idx ? ' on' : '') + '"></span>'; });
    h += '</div><button class="pager-arrow" data-pager="1" aria-label="下一道">›</button></div>';
  }
  return h + '</div>';
}
function cardBodyHTML(c) {
  let h = '';
  h += sectionHTML('题型总述', fmt(c.template));
  h += sectionHTML('本质', fmt(c.essence));
  h += sectionHTML('题干特征', fmt(c.features));
  h += sectionHTML('固定套路', methodsHTML(c.methods));
  if (c.preconditions) h += sectionHTML('前提条件', fmt(c.preconditions));
  h += sectionHTML('例题', exampleHTML(c));
  h += sectionHTML('易错点', fmt(c.pitfalls), 'warn');
  h += '<div class="sec"><div class="sec-label">口诀</div><div class="mnemonic-banner">' + fmt(c.mnemonic) + '</div></div>';
  return h;
}
function renderList() {
  const content = $('#content');
  content.innerHTML = '';
  let visible = 0;
  for (const ch of chapters) {
    const vis = ch.cards.filter(cardMatches);
    if (!vis.length) continue;
    const head = document.createElement('div');
    head.className = 'chapter-head';
    let hh = '<h2>' + esc(ch.name) + '</h2><span class="ccount">' + ch.cards.length + ' 张</span><span class="spacer"></span>';
    hh += '<button class="link-btn" data-expand="' + esc(ch.name) + '">展开本章</button>';
    if (state.selecting) hh += '<button class="link-btn" data-selall="' + esc(ch.name) + '">全选本章</button>';
    head.innerHTML = hh;
    content.appendChild(head);
    const grid = document.createElement('div');
    grid.className = 'cards';
    vis.forEach((c) => {
      visible++;
      const idxInChapter = ch.cards.indexOf(c) + 1;
      const el = document.createElement('article');
      el.className = 'card' + (state.open.has(c.sortOrder) ? ' open' : '') + (state.selected.has(c.sortOrder) ? ' selected' : '');
      el.id = 'card-' + c.sortOrder;
      let h = '<div class="card-head">';
      h += '<span class="card-check' + (state.selected.has(c.sortOrder) ? ' on' : '') + '"></span>';
      h += '<span class="card-num">' + String(idxInChapter).padStart(2, '0') + '</span>';
      h += '<div class="card-titles"><div class="card-title">' + esc(c.title) + '</div>';
      h += '<div class="card-mnemonic">口诀：' + fmt(c.mnemonic) + '</div>';
      h += '<div class="card-meta"><span>' + esc(c.source || '') + '</span>';
      if (examplesOf(c).length) h += '<span class="tag">含例题</span>';
      h += '</div></div><span class="card-chev">▾</span></div>';
      if (state.open.has(c.sortOrder)) h += '<div class="card-body">' + cardBodyHTML(c) + '</div>';
      el.innerHTML = h;
      el.addEventListener('click', (ev) => onCardClick(ev, c));
      grid.appendChild(el);
    });
    content.appendChild(grid);
  }
  $('#emptyState').hidden = visible > 0;
  updateChrome();
  typeset(content);
}
function updateChrome() {
  const st = $('#statsText');
  if (state.selecting) {
    st.innerHTML = '共 ' + cards.length + ' 张卡 · ' + chapters.length + ' 章&nbsp;&nbsp;·&nbsp;&nbsp;已勾选 <span class="cnt">' +
      state.selected.size + '</span> 张待打印';
  } else {
    st.textContent = '共 ' + cards.length + ' 张卡 · ' + chapters.length + ' 章';
  }
  $('#btnSelectMode').hidden = state.selecting;
  $('#selectTools').hidden = !state.selecting;
  const bb = $('#bottomBar');
  bb.hidden = !state.selecting;
  if (state.selecting) {
    $('#bottomCount').innerHTML = '已选 <span class="cnt">' + state.selected.size + '</span> 张';
  }
}
function renderDetail() {
  ensureDetailSelection();
  const list = detailListCards();
  if (list.length && !list.some(c => c.sortOrder === state.detailCard)) {
    state.detailCard = list[0].sortOrder;
  }
  const content = $('#content');
  content.innerHTML = '';
  const c = cards.find(x => x.sortOrder === state.detailCard);
  if (!c || !list.length) {
    $('#emptyState').hidden = false;
    updateChrome();
    return;
  }
  $('#emptyState').hidden = true;
  const ch = chapters.find(x => x.name === c.chapter);
  const num = ch ? ch.cards.indexOf(c) + 1 : 0;
  const el = document.createElement('article');
  el.className = 'detail';
  let h = '<div class="detail-head"><span class="card-num">' + String(num).padStart(2, '0') + '</span><div class="card-titles">';
  h += '<div class="detail-title">' + esc(c.title) + '</div>';
  h += '<div class="card-mnemonic">口诀：' + fmt(c.mnemonic) + '</div>';
  h += '<div class="card-meta"><span>' + esc(c.source || '') + '</span>';
  if (examplesOf(c).length) h += '<span class="tag">含例题</span>';
  h += '</div></div></div>';
  h += '<div class="detail-body">' + cardBodyHTML(c) + '</div>';
  el.innerHTML = h;
  el.addEventListener('click', (ev) => {
    const pb = ev.target.closest('[data-pager]');
    if (pb) pagerStep(ev.target.closest('.example-box'), parseInt(pb.dataset.pager, 10));
  });
  content.appendChild(el);
  updateChrome();
  typeset(content);
}
let lastTablet = null;
function render() {
  const t = isTablet();
  if (lastTablet === null) lastTablet = t;
  buildNav();
  if (t && !state.selecting) renderDetail();
  else renderList();
}
window.addEventListener('resize', () => {
  const t = isTablet();
  if (lastTablet !== null && t !== lastTablet) render();
  lastTablet = t;
});
function pagerStep(box, d) {
  if (!box) return;
  const id = parseInt(box.dataset.card, 10);
  const c = cards.find(x => x.sortOrder === id);
  if (!c) return;
  const exs = examplesOf(c);
  let idx = (state.pager[id] || 0) + d;
  idx = Math.max(0, Math.min(exs.length - 1, idx));
  if (idx !== (state.pager[id] || 0)) { state.pager[id] = idx; render(); }
}
function onCardClick(ev, c) {
  if (ev.target.closest('[data-pager]')) {
    pagerStep(ev.target.closest('.example-box'),
      parseInt(ev.target.closest('[data-pager]').dataset.pager, 10));
    return;
  }
  if (state.selecting) {
    state.selected.has(c.sortOrder) ? state.selected.delete(c.sortOrder) : state.selected.add(c.sortOrder);
    render();
    return;
  }
  state.open.has(c.sortOrder) ? state.open.delete(c.sortOrder) : state.open.add(c.sortOrder);
  render();
}

/* swipe on example bodies (delegated) */
let touchX = null;
document.addEventListener('touchstart', (e) => {
  const b = e.target.closest('.example-body');
  touchX = b ? e.touches[0].clientX : null;
}, { passive: true });
document.addEventListener('touchend', (e) => {
  if (touchX == null) return;
  const box = e.target.closest('.example-box');
  const dx = e.changedTouches[0].clientX - touchX;
  touchX = null;
  if (!box || Math.abs(dx) < 42) return;
  const id = parseInt(box.dataset.card, 10);
  const c = cards.find(x => x.sortOrder === id);
  if (!c) return;
  const exs = examplesOf(c);
  let idx = (state.pager[id] || 0) + (dx < 0 ? 1 : -1);
  idx = Math.max(0, Math.min(exs.length - 1, idx));
  if (idx !== (state.pager[id] || 0)) { state.pager[id] = idx; render(); }
}, { passive: true });

/* chapter head buttons (delegated) */
document.addEventListener('click', (e) => {
  const ex = e.target.closest('[data-expand]');
  if (ex) {
    const ch = chapters.find(x => x.name === ex.dataset.expand);
    if (ch) ch.cards.forEach(c => state.open.add(c.sortOrder));
    render(); return;
  }
  const sa = e.target.closest('[data-selall]');
  if (sa) {
    const ch = chapters.find(x => x.name === sa.dataset.selall);
    if (ch) ch.cards.forEach(c => state.selected.add(c.sortOrder));
    render(); return;
  }
  const pc = e.target.closest('[data-pchip]');
  if (pc) {
    state.selected.delete(parseInt(pc.dataset.pchip, 10));
    buildPrint();
  }
});

/* ============ search / filter ============ */
function bindSearch(inputEl, clearEl, otherInput, otherClear) {
  if (!inputEl) return;
  inputEl.addEventListener('input', () => {
    state.query = inputEl.value.trim();
    clearEl.hidden = !inputEl.value;
    if (otherInput) { otherInput.value = inputEl.value; otherClear.hidden = !inputEl.value; }
    render();
  });
  clearEl.addEventListener('click', () => {
    inputEl.value = ''; state.query = ''; clearEl.hidden = true;
    if (otherInput) { otherInput.value = ''; otherClear.hidden = true; }
    render();
  });
}

/* ============ selection mode ============ */
function enterSelect() {
  state.selecting = true;
  state.selected.clear();
  document.body.classList.add('selecting');
  render();
}
function exitSelect() {
  state.selecting = false;
  document.body.classList.remove('selecting');
  render();
}

/* ============ print view ============ */
function fmtDate(iso) {
  if (!iso) return '';
  const p = String(iso).split('-');
  if (p.length !== 3) return iso;
  return p[0] + '年' + parseInt(p[1], 10) + '月' + parseInt(p[2], 10) + '日';
}
function enterPrint() {
  state.inPrint = true;
  $('#app').style.display = 'none';
  $('#bottomBar').hidden = true;
  $('#printView').hidden = false;
  state.chipsOpen = false;
  buildPrint();
  window.scrollTo(0, 0);
}
function exitPrint() {
  state.inPrint = false;
  $('#app').style.display = '';
  $('#printView').hidden = true;
  render();
}
function buildPrint() {
  const sel = cards.filter(c => state.selected.has(c.sortOrder));
  $('#printCount').innerHTML = '已选 <b>' + sel.length + '</b> / ' + cards.length + ' 张';
  const t = $('#chipsToggle');
  t.textContent = '已选卡片清单（' + sel.length + ' 张）· 点开可逐张移除 ' + (state.chipsOpen ? '▴' : '▾');
  t.setAttribute('aria-expanded', state.chipsOpen ? 'true' : 'false');
  const chipsEl = $('#printChips');
  chipsEl.hidden = !state.chipsOpen;
  chipsEl.innerHTML = sel.map((c, i) =>
    '<span class="pchip">' + String(i + 1).padStart(2, '0') + ' ' + esc(c.title) +
    '<button data-pchip="' + c.sortOrder + '" aria-label="移除">×</button></span>').join('');
  const bk = $('#booklet');
  if (!sel.length) {
    bk.innerHTML = '<div id="emptyState">还没有选中的卡片。</div>';
    return;
  }
  const chNames = [...new Set(sel.map(c => c.chapter))].join(' · ');
  let h = '<div class="booklet-cover"><div class="bch">' + esc(chNames) + '</div>' +
    '<div class="bmeta">共 ' + sel.length + ' 张题型卡 · skill v' + esc(DATA.skillVersion || '') +
    ' · ' + fmtDate(DATA.generatedAt) + '</div></div>';
  h += '<div class="toc"><div class="tt">本册目录</div>' + sel.map((c, i) =>
    '<div class="ti"><span class="no">' + String(i + 1).padStart(2, '0') + '</span>' + esc(c.title) + '</div>').join('') + '</div>';
  sel.forEach((c, i) => {
    h += '<div class="bcard"><h3><span class="no">' + String(i + 1).padStart(2, '0') + '</span>' + esc(c.title) + '</h3>';
    h += sectionHTML('题型总述', fmt(c.template));
    h += sectionHTML('本质', fmt(c.essence));
    h += sectionHTML('题干特征', fmt(c.features));
    h += sectionHTML('固定套路', methodsHTML(c.methods));
    if (c.preconditions) h += sectionHTML('前提条件', fmt(c.preconditions));
    const exs = examplesOf(c);
    let exH = '';
    exs.forEach((ex, j) => {
      exH += '<div class="ex-title">例题' + ['一', '二', '三', '四', '五'][j] + (ex.title ? ' · ' + esc(ex.title) : '') + '</div>' + fmt(ex.body);
    });
    h += sectionHTML('例题 · 完整过程', exH);
    h += sectionHTML('易错点', fmt(c.pitfalls), 'warn');
    h += '<div class="sec"><div class="sec-label">口诀</div><div class="mnemonic-banner">' + fmt(c.mnemonic) + '</div></div>';
    h += '</div>';
  });
  bk.innerHTML = h;
  typeset(bk);
}

/* ============ wire up ============ */
function togglePanel(panel) {
  panel.hidden = !panel.hidden;
}
document.addEventListener('DOMContentLoaded', () => {
  bindSearch($('#searchInput'), $('#searchClear'), $('#searchInputM'), $('#searchClearM'));
  bindSearch($('#searchInputM'), $('#searchClearM'), $('#searchInput'), $('#searchClear'));
  const printAll = () => { state.selected = new Set(cards.map(c => c.sortOrder)); enterPrint(); };
  $('#btnPrintAll').onclick = printAll;
  $('#btnPrintAllM').onclick = printAll;
  $('#btnSkill').onclick = () => togglePanel($('#skillPanel'));
  $('#btnSkillM').onclick = () => togglePanel($('#skillPanelM'));
  $('#btnSelectMode').onclick = enterSelect;
  $('#btnSelectDone').onclick = exitSelect;
  $('#btnBottomDone').onclick = exitSelect;
  $('#btnSelectAll').onclick = () => { cards.forEach(c => state.selected.add(c.sortOrder)); render(); };
  $('#btnSelectNone').onclick = () => { state.selected.clear(); render(); };
  const goPrintFromBar = () => { if (state.selected.size) enterPrint(); };
  $('#btnBottomPrint').onclick = goPrintFromBar;
  $('#btnBack').onclick = exitPrint;
  $('#btnPrintClear').onclick = () => { state.selected.clear(); buildPrint(); };
  $('#chipsToggle').onclick = () => { state.chipsOpen = !state.chipsOpen; buildPrint(); };
  $('#btnDoPrint').onclick = () => { if (state.selected.size) window.print(); };
  load();
});
