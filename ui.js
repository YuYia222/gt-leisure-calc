'use strict';
/* GT 量化计算器 · 界面层 */
(function () {
const E = window.GTEngine;
const ITEMS = E.ITEMS, FLUIDS = E.FLUIDS, RECIPES = E.RECIPES, TYPES = E.TYPES;
const itemName = E.itemName, itemId = E.itemId, fluidName = E.fluidName, fluidId = E.fluidId;
const $ = s => document.querySelector(s), $$ = s => Array.prototype.slice.call(document.querySelectorAll(s));

const S = {
  target: null, amount: 1, mode: 'total', pane: 'items', last: null, whole: true,
  itemFocus: null, typeFocus: null, theme: 'light', nodeList: [], treeState: new Map(), treeAll: null
};

/* ---------- 文本 / 数字 ---------- */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function cut(s, n) { s = String(s); return s.length > n ? s.slice(0, n - 1) + '\u2026' : s; }
function fmt(n) {
  if (n === null || n === undefined || isNaN(n)) return '?';
  if (!isFinite(n)) return '\u221e';
  const a = Math.abs(n);
  if (a === 0) return '0';
  if (a < 0.001) return String(Number(n.toFixed(6)));
  if (a < 0.01) return String(Number(n.toFixed(4)));
  if (a < 1) return String(Number(n.toFixed(3)));
  if (a < 1000) return String(Number(n.toFixed(2)));
  return n.toLocaleString('en-US', { maximumFractionDigits: 1 });
}
function fmtInt(n) { return isFinite(n) ? Math.ceil(n - 1e-9).toLocaleString('en-US') : '?'; }
function fmtEU(n) {
  if (!isFinite(n)) return '\u221e';
  const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(2) + 'G';
  if (a >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (a >= 1e4) return (n / 1e3).toFixed(1) + 'k';
  return n.toLocaleString('en-US', { maximumFractionDigits: 0 });
}
function fmtDur(sec) {
  if (!isFinite(sec)) return '?';
  if (sec < 1) return fmt(sec) + ' \u79d2';
  if (sec < 60) return fmt(sec) + ' \u79d2';
  if (sec < 3600) return fmt(sec / 60) + ' \u5206';
  if (sec < 86400) return fmt(sec / 3600) + ' \u5c0f\u65f6';
  return fmt(sec / 86400) + ' \u5929';
}
const nameOf = (k, i) => k ? fluidName(i) : itemName(i);
const idOf = (k, i) => k ? fluidId(i) : itemId(i);

/* ---------- 图标（没有贴图，用首字色块） ---------- */
function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
function mono(name) {
  let s = String(name || '?').replace(/^(\u6db2\u6001|\u6c14\u6001|\u56fa\u6001|\u7b49\u79bb\u5b50\u6001)/, '');
  s = s.replace(/^(\u57fa\u7840|\u5c0f\u578b|\u4e2d\u578b|\u5927\u578b|\u5de8\u578b|\u5fae\u578b|\u666e\u901a|\u91cd\u5ea6|\u8f7b\u5ea6|\u9ad8\u7ea7|\u8fdb\u9636|\u7cbe\u82f1|\u7ec8\u6781|\u5f3a\u5316|\u84b8\u6c7d\u88c2\u5316|\u52a0\u6c22\u88c2\u5316)/, '');
  if (/^[A-Za-z0-9]/.test(s)) return s.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || '?';
  return s.slice(0, 2) || String(name || '?').slice(0, 2);
}
function iconHtml(k, i, cls) {
  const nm = nameOf(k, i), id = idOf(k, i);
  const hue = hash(id) % 360;
  const style = k ? '' : 'background:hsl(' + hue + ' 36% 45%)';
  return '<span class="ico ' + (k ? 'fluid ' : '') + (cls || '') + '" style="' + style + '">' + esc(mono(nm)) + '</span>';
}

/* ---------- 主题 / 视图 ---------- */
function applyTheme(t) {
  S.theme = t;
  document.documentElement.setAttribute('data-theme', t);
  try { localStorage.setItem('gtcalc.theme', t); } catch (e) {}
}
function switchView(name) {
  $$('.mainnav button').forEach(b => b.classList.toggle('on', b.dataset.view === name));
  $$('.view').forEach(v => v.classList.toggle('on', v.id === 'view-' + name));
  if (name === 'mach') renderTypeList();
}

/* ---------- 弹窗 / 提示 ---------- */
const dlg = document.getElementById('dlg');
let dlgOk = null;
function openDialog(html, ok, okLabel) {
  document.getElementById('dlgBody').innerHTML = html;
  document.getElementById('dlgClose').textContent = ok ? '\u53d6\u6d88' : '\u5173\u95ed';
  dlgOk = ok;
  const foot = dlg.querySelector('.dlgfoot');
  let apply = document.getElementById('dlgApply');
  if (ok) {
    if (!apply) { apply = document.createElement('button'); apply.id = 'dlgApply'; apply.className = 'btn primary'; foot.appendChild(apply); }
    apply.textContent = okLabel || '\u5e94\u7528';
    apply.onclick = () => { ok(); dlg.close(); };
  } else if (apply) apply.remove();
  dlg.showModal();
}
document.getElementById('dlgClose').onclick = () => dlg.close();
let toastTimer = null;
function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 1600);
}

/* ---------- 搜索面板 ---------- */
const palette = document.getElementById('palette');
const pInput = document.getElementById('pInput');
const pBody = document.getElementById('pBody');
let pCur = [], pSel = 0;
function hl(text, q) {
  if (!q) return esc(text);
  const i = String(text).toLowerCase().indexOf(q);
  if (i < 0) return esc(text);
  return esc(String(text).slice(0, i)) + '<mark>' + esc(String(text).slice(i, i + q.length)) + '</mark>' + esc(String(text).slice(i + q.length));
}
function renderPalette() {
  const q = pInput.value.trim().toLowerCase();
  pCur = q ? E.search(q, 80) : [];
  pSel = 0;
  if (!q) {
    const rec = loadRecent().filter(x => x && (x.k === 0 || x.k === 1));
    pCur = rec;
    pBody.innerHTML = rec.length
      ? '<div class="pgroup">\u6700\u8fd1\u4f7f\u7528</div>' + rec.map((x, n) => pitemHtml(x.k, x.i, '', n)).join('')
      : '<div class="pempty">\u8f93\u5165\u4e2d\u6587\u540d\u3001\u82f1\u6587\u540d\u6216\u6ce8\u518c\u540d\uff0c\u4f8b\u5982\u300c\u94c1\u952d\u300d\u300c\u6db2\u6001\u805a\u4e59\u70ef\u300d\u300cemachine_hull\u300d</div>';
    document.getElementById('pHint').textContent = '\u652f\u6301\u7269\u54c1\u4e0e\u6d41\u4f53';
    return;
  }
  if (!pCur.length) { pBody.innerHTML = '<div class="pempty">\u6ca1\u627e\u5230\u300c' + esc(pInput.value) + '\u300d</div>'; return; }
  const out = [];
  let group = -1;
  pCur.forEach((e, n) => {
    if (e.k !== group) { group = e.k; out.push('<div class="pgroup">' + (group ? '\u6d41\u4f53' : '\u7269\u54c1') + '</div>'); }
    out.push(pitemHtml(e.k, e.i, q, n));
  });
  pBody.innerHTML = out.join('');
  document.getElementById('pHint').textContent = pCur.length + ' \u4e2a\u7ed3\u679c';
}
function pitemHtml(k, i, q, n) {
  const nm = nameOf(k, i), id = idOf(k, i);
  return '<div class="pitem' + (n === pSel ? ' sel' : '') + '" data-k="' + k + '" data-i="' + i + '" data-n="' + n + '">' +
    iconHtml(k, i) +
    '<div style="min-width:0"><div class="nm">' + hl(nm, q) + '</div><div class="id">' + hl(id, q) + '</div></div>' +
    '<span class="meta">' + recipeCount(k, i) + '</span></div>';
}
function recipeCount(k, i) {
  const n = k ? (E.outFluid.get(i) || []).length : (E.outItem.get(i) || []).length;
  return n ? n + ' \u6761\u914d\u65b9' : '\u57fa\u7840\u539f\u6599';
}
function moveSel(d) {
  if (!pCur.length) return;
  pSel = Math.max(0, Math.min(pCur.length - 1, pSel + d));
  $$('#pBody .pitem').forEach((el, n) => el.classList.toggle('sel', n === pSel));
  const el = $$('#pBody .pitem')[pSel];
  if (el) el.scrollIntoView({ block: 'nearest' });
}
function openPalette() {
  palette.classList.add('on');
  pInput.value = '';
  renderPalette();
  setTimeout(() => pInput.focus(), 10);
}
function closePalette() { palette.classList.remove('on'); }
function choosePalette(k, i) {
  closePalette();
  switchView('calc');
  setTarget(k, i, true);
}
document.getElementById('openSearch').onclick = openPalette;
document.getElementById('pClose').onclick = closePalette;
palette.addEventListener('mousedown', e => { if (e.target === palette) closePalette(); });
pInput.addEventListener('input', renderPalette);
pInput.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown') { e.preventDefault(); moveSel(1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); moveSel(-1); }
  else if (e.key === 'Enter') {
    const e2 = pCur[pSel];
    if (!e2) return;
    if (e.ctrlKey || e.metaKey) { closePalette(); switchView('item'); openItem(e2.k, e2.i); }
    else choosePalette(e2.k, e2.i);
  } else if (e.key === 'Escape') closePalette();
});
pBody.addEventListener('click', e => {
  const it = e.target.closest('.pitem');
  if (!it) return;
  if (e.ctrlKey || e.metaKey) { closePalette(); switchView('item'); openItem(Number(it.dataset.k), Number(it.dataset.i)); }
  else choosePalette(Number(it.dataset.k), Number(it.dataset.i));
});
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); palette.classList.contains('on') ? closePalette() : openPalette(); }
  else if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); openPalette(); }
  else if (e.key === 'Escape' && palette.classList.contains('on')) closePalette();
});

/* ---------- 最近使用 ---------- */
function loadRecent() {
  try { return JSON.parse(localStorage.getItem('gtcalc.recent') || '[]'); } catch (e) { return []; }
}
function pushRecent(k, i) {
  const list = loadRecent().filter(x => !(x.k === k && x.i === i));
  list.unshift({ k, i });
  try { localStorage.setItem('gtcalc.recent', JSON.stringify(list.slice(0, 8))); } catch (e) {}
}

/* ---------- 目标 ---------- */
function setTarget(k, i, autoCalc) {
  const changed = !S.target || S.target.k !== k || S.target.i !== i;
  if (changed) { S.treeState.clear(); S.treeAll = null; }
  S.target = { k, i };
  pushRecent(k, i);
  document.getElementById('tIcon').innerHTML = iconHtml(k, i);
  document.getElementById('tName').textContent = nameOf(k, i);
  document.getElementById('tId').textContent = idOf(k, i);
  document.getElementById('unit').textContent = k ? 'mB' : '\u4e2a';
  const input = document.getElementById('camt');
  const prevKey = input.dataset.key || '';
  if (prevKey !== k + ':' + i) { input.value = k ? 1000 : 1; input.dataset.key = k + ':' + i; }
  S.amount = Number(input.value) || 0;
  updateRoutes();
  if (autoCalc) runCalc();
}
function updateRoutes() {
  if (!S.target) { document.getElementById('routeCnt').textContent = ''; return; }
  const cands = S.target.k ? E.fluidCandidates(S.target.i) : E.candidates(S.target.i);
  document.getElementById('routeCnt').textContent = cands.length ? cands.length + ' \u6761\u53ef\u9009' : '\u65e0\u914d\u65b9';
}

/* ---------- 计算 ---------- */
function runCalc() {
  if (!S.target) { toast('\u5148\u9009\u4e00\u4e2a\u76ee\u6807'); return; }
  const amount = Math.max(0, Number(document.getElementById('camt').value) || 0);
  if (!amount) { toast('\u6570\u91cf\u8981\u5927\u4e8e 0'); return; }
  S.amount = amount;
  S.mode = document.querySelector('#cmode button.on').dataset.mode;
  const k = S.target.k, i = S.target.i;
  E.costReset();
  const perSec = S.mode === 'rate';
  const t0 = performance.now();
  const root = E.expand(i, perSec ? amount / 60 : amount, {
    path: [], depth: 0, frac: perSec, isFluid: k === 1, budget: { n: 0 }
  });
  E.wholePass(root, perSec);
  const acc = E.newAcc();
  E.collect(root, acc, { whole: S.whole, rate: perSec });
  let accW = acc;
  if (!S.whole) { accW = E.newAcc(); E.collect(root, accW, { whole: true, rate: perSec }); }
  const ms = performance.now() - t0;
  S.last = { root, acc, accW, whole: S.whole, k, i, amount, mode: S.mode, ms };
  renderResults();
}

/* ---------- 结果渲染 ---------- */
function renderResults() {
  const L = S.last;
  if (!L) return;
  const { root, acc, k, i, amount, mode } = L;
  const rate = mode === 'rate';
  const isWhole = !!L.whole;
  const accW = L.accW || acc;
  const scale = rate ? 60 : 1;
  const wholeOut = root.wholeOut !== undefined ? root.wholeOut * scale : 0;
  const wholeShort = root.short !== undefined ? root.short * scale : 0;
  const wholeOver = root.over !== undefined ? root.over * scale : 0;
  const unit = k ? 'mB' : '\u4e2a';
  S.nodeList = [];
  const out = [];

  const rawN = acc.item.size + acc.fluid.size;
  const stats = [];
  stats.push(['\u57fa\u7840\u539f\u6599', rawN + ' \u79cd', acc.item.size + ' \u7269\u54c1 \u00b7 ' + acc.fluid.size + ' \u6d41\u4f53']);
  if (rate) {
    stats.push(['\u673a\u5668\u603b\u53f0\u6570', fmt(acc.time) + ' \u53f0', '\u6ee1\u901f\u8fd0\u884c\u624d\u80fd\u8fbe\u5230\u4ea7\u80fd']);
    stats.push(['每秒耗电', fmtEU(acc.eu) + ' EU/s', (isWhole ? '整批产能 ' + fmt(wholeOut) + ' ' + unit + '/分钟' : '产能 ' + fmt(amount) + ' ' + unit + '/分钟')]);
    stats.push(['\u6bcf\u79d2\u8017\u7535', fmtEU(acc.eu) + ' EU/s', '\u4ea7\u80fd ' + fmt(amount) + ' ' + unit + '/\u5206\u949f']);
  } else {
    stats.push([isWhole ? '\u6574\u6279\u52a0\u5de5\u6b21\u6570' : '\u52a0\u5de5\u6b21\u6570', fmt(acc.crafts) + ' \u6b21', isWhole ? '\u53ea\u8ba1\u5b8c\u6574\u6279\u6b21' : '\u5c0f\u6570\uff1d\u6309\u6bd4\u4f8b\u6298\u7b97']);
    stats.push(['\u673a\u5668\u5360\u7528', fmtDur(acc.time), '\u6240\u6709\u673a\u5668\u7d2f\u8ba1\u8fd0\u884c\u65f6\u957f']);
    stats.push(['\u603b\u8017\u7535', fmtEU(acc.eu) + ' EU', '\u542b\u6240\u6709\u73af\u8282']);
  }
  out.push('<div class="summary">');
  if (isWhole && root.whole !== undefined) {
    out.push('<div class="stat acc' + (wholeShort > 1e-6 ? ' warn' : '') + '"><div class="l">整批实际产出</div><div class="v">' + fmt(wholeOut) + ' <span style="font-size:12px;font-weight:500">' + unit + (rate ? '/分' : '') + '</span></div><div class="s">目标 ' + fmt(amount) + ' ' + unit + (rate ? '/分' : '') + (wholeShort > 1e-6 ? ' · 少 ' + fmt(wholeShort) + ' ' + unit : (wholeOver > 1e-6 ? ' · 多 ' + fmt(wholeOver) + ' ' + unit : ' · 已达成')) + '</div></div>');
  } else {
    out.push('<div class="stat acc"><div class="l">\u76ee\u6807\u4ea7\u91cf</div><div class="v">' + fmt(amount) + ' <span style="font-size:12px;font-weight:500">' + unit + (rate ? '/\u5206' : '') + '</span></div><div class="s">' + esc(nameOf(k, i)) + '</div></div>');
  }
  stats.forEach(s => out.push('<div class="stat"><div class="l">' + s[0] + '</div><div class="v">' + s[1] + '</div><div class="s">' + s[2] + '</div></div>'));
  out.push('</div>');
  out.push(wholeBar(root, accW, isWhole, rate, unit));

  const tabs = [
    ['items', '\u7269\u6599\u6e05\u5355', acc.item.size + acc.fluid.size],
    ['mach', '\u673a\u5668\u8bbe\u5907', new Set(Array.from(acc.mach.values()).map(m => RECIPES[m.ri][0])).size],
    ['recipes', '\u914d\u65b9\u660e\u7ec6', acc.mach.size],
    ['tree', '\u751f\u4ea7\u6811', countNodes(root)]
  ];
  out.push('<div class="restabs">' + tabs.map(t => '<button data-pane="' + t[0] + '" class="' + (S.pane === t[0] ? 'on' : '') + '">' + t[1] + ' <b>' + t[2] + '</b></button>').join('') +
    '<div class="tools"><button class="btn sm" id="copyList">\u590d\u5236\u6e05\u5355</button><button class="btn sm" id="resetCalc">\u91cd\u7f6e\u624b\u52a8\u9009\u62e9</button></div></div>');
  out.push('<div class="pane ' + (S.pane !== 'items' ? 'off' : '') + '" id="pane-items">' + itemsPane(acc, rate) + '</div>');
  out.push('<div class="pane ' + (S.pane !== 'mach' ? 'off' : '') + '" id="pane-mach">' + machPane(acc, rate) + '</div>');
  out.push('<div class="pane ' + (S.pane !== 'recipes' ? 'off' : '') + '" id="pane-recipes">' + recipesPane(acc, rate) + '</div>');
  out.push('<div class="pane ' + (S.pane !== 'tree' ? 'off' : '') + '" id="pane-tree">' + treePane(root, k) + '</div>');
  document.getElementById('calcOut').innerHTML = out.join('');
  bindResults();
}
function countNodes(n) { let c = 1; for (const ch of n.children) c += countNodes(ch); return c; }

function leftoverRows(acc, rate) {
  const rows = [];
  if (!acc || !acc.leftover) return rows;
  acc.leftover.forEach((amount, key) => {
    const k = key[0] === 'f' ? 1 : 0, i = Number(key.slice(1));
    rows.push({ k, i, n: rate ? amount * 60 : amount });
  });
  rows.sort((a, b) => b.n - a.n);
  return rows;
}
function wholeBar(root, accW, isWhole, rate, unit) {
  if (!root || root.whole === undefined) return '';
  const scale = rate ? 60 : 1;
  const craft = root.whole;
  const outAmt = root.wholeOut * scale;
  const short = root.short * scale;
  const over = root.over !== undefined ? root.over * scale : 0;
  if (!isWhole && short <= 1e-6 && over <= 1e-6) return '';
  const rows = leftoverRows(accW, rate);
  const leave = rows.length ? rows.slice(0, 3).map(r => nameOf(r.k, r.i) + ' ' + fmt(r.n) + (r.k ? ' mB' : '')).join('\u3001') + (rows.length > 3 ? ' \u7b49 ' + rows.length + ' \u79cd' : '') : '';
  const btn = isWhole ? '<button class="btn sm" data-act="wholeOff">\u5207\u56de\u6309\u6bd4\u4f8b</button>' : '<button class="btn sm" data-act="wholeOn">\u6309\u6574\u6279\u91cd\u7b97</button>';
  const head = isWhole ? '<b>\u6574\u6279\u6a21\u5f0f</b>' : '<b>\u6574\u6279\u63d0\u793a</b>';
  const desc = '<span>' + (isWhole ? '只跑完整批次：' : '目标不是完整批次；按整批只跑 ') + fmt(craft) + (rate ? ' 批/分' : ' 批') + ' → ' + fmt(outAmt) + ' ' + unit + (rate ? '/分' : '') + (short > 1e-6 ? '，差 ' + fmt(short) + ' ' + unit : (over > 1e-6 ? '，多 ' + fmt(over) + ' ' + unit : '，达成目标')) + '</span>';
  const lv = leave ? '<span class="wl">剩余：' + leave + '</span>' : '';
  return '<div class="wholebar' + (isWhole ? ' on' : '') + '">' + head + desc + lv + '<span class="grow"></span>' + btn + '</div>';
}

/* ---------- 物料清单 ---------- */
function itemRow(k, i, need, total, rate, note) {
  const val = rate ? need * 60 : need;
  const unit = k ? ' mB' : '';
  const pct = total > 0 ? need / total : 0;
  return '<tr data-detail="' + k + ':' + i + '">' +
    '<td><div class="nameline">' + iconHtml(k, i) + '<div style="min-width:0"><div class="nm">' + esc(nameOf(k, i)) + '</div><div class="idline">' + esc(idOf(k, i)) + '</div></div></div></td>' +
    '<td class="n num">' + fmt(val) + '<span class="unit-s">' + unit + '</span></td>' +
    '<td class="n"><span class="bar ' + (k ? 'fluid' : '') + '"><i style="width:' + Math.max(1, Math.min(100, pct * 100)).toFixed(1) + '%"></i></span><span class="pct">' + (pct * 100).toFixed(pct < 0.01 ? 2 : 0) + '%</span></td>' +
    '<td class="muted" style="font-size:12px">' + note + '</td></tr>';
}
function itemsPane(acc, rate) {
  const items = Array.from(acc.item.entries()).sort((a, b) => b[1] - a[1]);
  const fluids = Array.from(acc.fluid.entries()).sort((a, b) => b[1] - a[1]);
  const ti = items.reduce((a, x) => a + x[1], 0) || 1;
  const tf = fluids.reduce((a, x) => a + x[1], 0) || 1;
  const out = [];
  out.push('<div class="panehead"><span>\u57fa\u7840\u539f\u6599\uff0c\u4e0d\u518d\u5411\u4e0b\u62c6\u89e3</span><span class="grow"></span><span>' + (S.last && S.last.whole ? '\u6574\u6279\u6a21\u5f0f\uff1a\u53ea\u8ba1\u5b9e\u9645\u88ab\u6d88\u8017\u7684\u539f\u6599' : (rate ? '\u6570\u91cf\u4e3a\u6bcf\u5206\u949f\u6d88\u8017' : '\u5c0f\u6570\uff1d\u6309\u6bd4\u4f8b\u6298\u7b97\u7684\u7cbe\u786e\u503c')) + '</span></div>');
  out.push('<div class="tbl-wrap"><table><thead><tr><th>\u7269\u6599</th><th class="n">\u9700\u6c42\u91cf</th><th class="n" style="width:170px">\u5360\u6bd4</th><th>\u6765\u6e90</th></tr></thead><tbody>');
  if (!items.length && !fluids.length) out.push('<tr><td colspan="4" class="empty">\u6ca1\u6709\u57fa\u7840\u539f\u6599\uff08\u76ee\u6807\u672c\u8eab\u5c31\u662f\u539f\u6599\uff0c\u6216\u6574\u6279\u6a21\u5f0f\u4e0b\u672a\u6d88\u8017\uff09</td></tr>');
  items.forEach(([i, n]) => out.push(itemRow(0, i, n, ti, rate, hasRecipe(0, i) ? '\u6309\u539f\u6599\u8ba1\u5165\uff08\u5df2\u505c\u6b62\u5c55\u5f00\uff09' : '\u57fa\u7840\u539f\u6599')));
  if (items.length && fluids.length) out.push('<tr><td colspan="4" style="padding:5px 12px;background:var(--surface2);font-size:11px;color:var(--dim2)">\u6d41\u4f53</td></tr>');
  fluids.forEach(([i, n]) => out.push(itemRow(1, i, n, tf, rate, hasRecipe(1, i) ? '\u6309\u539f\u6599\u8ba1\u5165\uff08\u5df2\u505c\u6b62\u5c55\u5f00\uff09' : '\u57fa\u7840\u6d41\u4f53')));
  out.push('</tbody></table></div>');
  out.push(leftoversHtml(acc, rate));
  out.push(intermediatesHtml(acc, rate));
  return out.join('');
}
function hasRecipe(k, i) { return k ? E.outFluid.has(i) : E.outItem.has(i); }
function intermediatesHtml(acc, rate) {
  const rows = [];
  acc.produced.forEach((need, key) => {
    const k = key[0] === 'f' ? 1 : 0, i = Number(key.slice(1));
    if (acc.item.has(i) && k === 0) return;
    if (acc.fluid.has(i) && k === 1) return;
    const ri = acc.src.get(key);
    rows.push({ k, i, need, ri });
  });
  if (!rows.length) return '';
  rows.sort((a, b) => b.need - a.need);
  return '<details class="pane-pad" open style="border-top:1px solid var(--line2)"><summary style="cursor:pointer;font-size:12.5px;color:var(--dim)">\u5168\u90e8\u7269\u6599\uff08\u542b\u4e2d\u95f4\u4ea7\u7269\uff0c' + rows.length + ' \u79cd\uff09</summary>' +
    '<div class="tbl-wrap" style="max-height:420px;margin-top:8px"><table><thead><tr><th>\u7269\u6599</th><th class="n">' + (rate ? '\u6bcf\u5206\u949f' : '\u9700\u6c42') + '</th><th>\u751f\u4ea7\u8bbe\u5907</th></tr></thead><tbody>' +
    rows.map(r => '<tr data-detail="' + r.k + ':' + r.i + '"><td><div class="nameline">' + iconHtml(r.k, r.i) + '<span class="nm">' + esc(nameOf(r.k, r.i)) + '</span></div></td><td class="n num">' + fmt(rate ? r.need * 60 : r.need) + (r.k ? ' mB' : '') + '</td><td class="muted" style="font-size:12px">' + (r.ri !== undefined ? esc(TYPES[RECIPES[r.ri][0]].name) : '\u539f\u6599') + '</td></tr>').join('') +
    '</tbody></table></div></details>';
}
function leftoversHtml(acc, rate) {
  const rows = leftoverRows(acc, rate);
  if (!rows.length) return '';
  return '<details class="pane-pad" open style="border-top:1px solid var(--line2)"><summary style="cursor:pointer;font-size:12.5px;color:var(--warn)">\u672a\u6d88\u8017 / \u526f\u4ea7\u7269\uff08' + rows.length + ' \u79cd\uff09</summary>' +
    '<div class="panehead" style="padding:6px 0 2px"><span>上游已按整批生产出来，但下游实际消耗不完；这些剩余不计入耗电，也不会变成目标产物</span></div>' +
    '<div class="tbl-wrap" style="max-height:300px"><table><thead><tr><th>\u526f\u4ea7\u7269</th><th class="n">' + (rate ? '\u5269\u4f59/\u5206\u949f' : '\u5269\u4f59\u91cf') + '</th><th>\u8bf4\u660e</th></tr></thead><tbody>' +
    rows.map(r => '<tr data-detail="' + r.k + ':' + r.i + '"><td><div class="nameline">' + iconHtml(r.k, r.i) + '<span class="nm">' + esc(nameOf(r.k, r.i)) + '</span></div></td><td class="n num warnv">' + fmt(r.n) + (r.k ? ' mB' : '') + '</td><td class="muted" style="font-size:12px">\u5df2\u751f\u4ea7\u4f46\u672a\u88ab\u6d88\u8017</td></tr>').join('') +
    '</tbody></table></div></details>';
}

/* ---------- 机器 ---------- */
function machPane(acc, rate) {
  const agg = new Map();
  acc.mach.forEach(m => {
    const r = RECIPES[m.ri], t = TYPES[r[0]];
    const key = t.id + '|' + (m.lv >= 0 ? m.lv : -1);
    let o = agg.get(key);
    if (!o) { o = { name: t.name, lv: m.lv, recipes: 0, crafts: 0, secs: 0, eu: 0, maxEu: 0 }; agg.set(key, o); }
    o.recipes += 1; o.crafts += m.craft;
    o.secs += m.craft * m.dur / 20;
    o.eu += m.craft * m.dur * m.eut;
    o.maxEu = Math.max(o.maxEu, m.eut);
  });
  const list = Array.from(agg.values()).sort((a, b) => b.secs - a.secs);
  const out = [];
  out.push('<div class="panehead"><span>' + (rate ? '台数＝满足产能所需的并联机器数（满速）；' : '占用时间＝所有这类机器的累计运行时长；') + '同一机器可用不同电压超频，分开统计。</span></div>');
  out.push('<div class="tbl-wrap"><table><thead><tr><th>机器</th><th class="n">电压</th><th class="n">配方</th><th class="n">' + (rate ? '加工/分' : '加工次数') + '</th><th class="n">' + (rate ? '台数' : '占用时间') + '</th><th class="n">单次功率</th><th class="n">' + (rate ? '耗电/分' : '总耗电') + '</th></tr></thead><tbody>');
  list.forEach(m => {
    out.push('<tr><td><span class="nm" style="font-weight:550">' + esc(m.name) + '</span></td>' +
      '<td class="n"><span class="lvchip">' + (m.lv >= 0 ? E.VOLT_NAMES[m.lv] : '—') + '</span></td>' +
      '<td class="n">' + m.recipes + '</td>' +
      '<td class="n num">' + fmt(rate ? m.crafts * 60 : m.crafts) + '</td>' +
      '<td class="n num">' + (rate ? fmt(m.secs) + ' 台' : fmtDur(m.secs)) + '</td>' +
      '<td class="n muted">' + (m.maxEu ? m.maxEu + ' EU/t' : '—') + '</td>' +
      '<td class="n">' + (rate ? fmtEU(m.eu * 60) + ' EU/分' : fmtEU(m.eu) + ' EU') + '</td></tr>');
  });
  if (!list.length) out.push('<tr><td colspan="7" class="empty">目标本身就是原料，不需要机器</td></tr>');
  out.push('</tbody></table></div>');
  return out.join('');
}

/* ---------- 配方明细 ---------- */
function recipesPane(acc, rate) {
  const rows = Array.from(acc.mach.values()).map(m => {
    const r = RECIPES[m.ri];
    return { ri: m.ri, lv: m.lv, r, craft: m.craft, secs: m.craft * m.dur / 20, eu: m.craft * m.dur * m.eut, dur: m.dur, eut: m.eut };
  }).sort((a, b) => b.secs - a.secs);
  const out = [];
  out.push('<div class="panehead"><span>本次计算用到的配方</span></div>');
  out.push('<div class="tbl-wrap"><table><thead><tr><th>配方</th><th class="n">电压</th><th class="n">' + (rate ? '次/分' : '次数') + '</th><th class="n">单次</th><th class="n">' + (rate ? '台数' : '总时长') + '</th><th class="n">' + (rate ? '耗电/分' : '总耗电') + '</th></tr></thead><tbody>');
  rows.forEach(x => {
    const r = x.r;
    const ins = r[3].map(plainEntry).join(' + ') || '无';
    const outs = r[4].map(plainEntry).join(' + ') || '无';
    out.push('<tr><td style="max-width:640px"><div class="rmach" style="display:inline-block;margin-bottom:3px">' + esc(TYPES[r[0]].name) + '</div>' +
      '<div style="font-size:12px;color:var(--dim)">' + esc(cut(ins, 120)) + ' <span class="arrow">→</span> ' + esc(cut(outs, 90)) + '</div></td>' +
      '<td class="n"><span class="lvchip">' + (x.lv >= 0 ? E.VOLT_NAMES[x.lv] : '—') + '</span></td>' +
      '<td class="n num">' + fmt(rate ? x.craft * 60 : x.craft) + '</td>' +
      '<td class="n muted">' + (x.dur / 20).toFixed(2).replace(/\.?0+$/, '') + 's · ' + fmt(x.eut) + ' EU/t</td>' +
      '<td class="n">' + (rate ? fmt(x.secs) + ' 台' : fmtDur(x.secs)) + '</td>' +
      '<td class="n">' + (rate ? fmtEU(x.eu * 60) + ' EU/分' : fmtEU(x.eu)) + '</td></tr>');
  });
  if (!rows.length) out.push('<tr><td colspan="6" class="empty">无</td></tr>');
  out.push('</tbody></table></div>');
  return out.join('');
}
function plainEntry(e) {
  if (e[0] === 2) return '\u7f16\u7a0b\u7535\u8def ' + e[1];
  const ids = E.entryIds(e);
  if (!ids.length) return '?';
  const nm = nameOf(e[0], ids[0]) + (ids.length > 1 ? '\u7b49' + ids.length + '\u79cd' : '');
  return nm + ' \u00d7' + fmt(e[2]) + (e[0] ? 'mB' : '') + (e[3] !== undefined && e[3] < 100 ? ' (' + e[3] + '%)' : '');
}

/* ---------- 生产树 ---------- */
function treePane(root, k) {
  const n = countNodes(root);
  return '<div class="panehead"><span>' + n + ' \u4e2a\u8282\u70b9</span><span class="grow"></span>' +
    '<button class="btn sm" data-act="expandAll">\u5c55\u5f00\u5168\u90e8</button>' +
    '<button class="btn sm" data-act="collapseAll">\u6298\u53e0\u5168\u90e8</button></div>' +
    '<div class="tree" id="treeRoot">' + nodeHtml(root, 0, k) + '</div>';
}
const LEAF_NOTE = {
  raw: '\u57fa\u7840\u539f\u6599',
  rawFluid: '\u57fa\u7840\u6d41\u4f53',
  marked: '\u5df2\u6807\u8bb0\u4e3a\u539f\u6599',
  tool: '\u5de5\u5177\uff08\u4e0d\u6d88\u8017\uff09',
  deep: '\u5c42\u6570\u8fc7\u6df1\uff0c\u505c\u6b62\u5c55\u5f00',
  limit: '\u8282\u70b9\u4e0a\u9650',
  cycle: '\u5faa\u73af'
};
function nodeHtml(node, depth, rootK, key) {
  if (!key) key = (node.isFluid ? 'f' : 'i') + node.idx;
  const nid = S.nodeList.push(node) - 1;
  const k = node.isFluid ? 1 : 0;
  const nm = nameOf(k, node.idx);
  const rm = !!(S.last && S.last.mode === 'rate');
  const wm = !!(S.last && S.last.whole);
  const mul = rm ? 60 : 1;
  const unit = k ? ' mB' : '';
  const per = rm ? '/\u5206' : '';
  const hasKids = node.children.length > 0;
  let open;
  if (S.treeState.has(key)) open = S.treeState.get(key);
  else if (S.treeAll !== null) open = S.treeAll;
  else open = depth < 2;
  const collapsed = hasKids && !open;
  let head = '<div class="trow">';
  head += '<button class="texp' + (hasKids ? '' : ' leaf') + '" data-act="toggle" title="\u5c55\u5f00/\u6298\u53e0"><svg viewBox="0 0 24 24" width="12" height="12"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button>';
  head += iconHtml(k, node.idx);
  head += '<span class="tname" data-detail="' + k + ':' + node.idx + '" title="' + esc(nameOf(k, node.idx)) + '">' + esc(nm) + '</span>';
  const used = wm && node.usedIn !== undefined ? node.usedIn : node.need;
  head += '<span class="tqty"' + (wm && node.usedIn !== undefined ? ' title="整批实际投入（含被下游消耗的部分）"' : '') + '>×' + fmt(used * mul) + unit + per + '</span>';
  if (wm && node.recipe !== undefined && node.wholeOut !== undefined && Math.abs(node.wholeOut - used) > 1e-6) head += '<span class="tqty ok" title="整批实际产出">产 ×' + fmt(node.wholeOut * mul) + unit + per + '</span>';
  if (node.recipe !== undefined) {
    const r = RECIPES[node.recipe];
    const lv = node.lv !== undefined ? node.lv : -1;
    const dur = lv >= 0 ? E.effDur(node.recipe, lv) : r[1];
    const eut = lv >= 0 ? E.effEut(node.recipe, lv) : r[2];
    const craftDisp = wm && node.whole !== undefined ? node.whole : node.craft;
    head += '<span class="tchip">' + esc(TYPES[r[0]].name) + '</span>';
    if (E.baseLevelOf(node.recipe) >= 0) head += '<button class="lvchip" data-act="lv" data-nid="' + nid + '" title="机器电压 ' + E.VOLT_NAMES[lv] + '，点击切换超频等级">' + E.VOLT_NAMES[lv] + (lv > E.baseLevelOf(node.recipe) ? ' ↑' + (lv - E.baseLevelOf(node.recipe)) : '') + '</button>';
    head += '<span class="tmeta" title="每次产出 ' + fmt(node.outN) + unit + '">' + fmt(craftDisp * mul) + ' 批' + per + ' · ' + (dur / 20).toFixed(dur / 20 < 10 ? 2 : 1).replace(/\.?0+$/, '') + 's · ' + fmt(eut) + ' EU/t</span>';
    if (E.store.choice.get((k ? 'f' : 'i') + node.idx) !== undefined) head += '<span class="badge">手动路线</span>';
    if (node.anyN) head += '<span class="badge" title="输入来自标签，共 ' + node.anyN + ' 种等价物，任选其一；这里取了其中一种代表计算">输入任选 ' + node.anyN + ' 种</span>';
    if (node.chance !== undefined && node.chance < 100) head += '<span class="leafnote">产出 ' + node.chance + '%</span>';
    if (wm && node.whole === 0) head += '<span class="leafnote">原料不足，无法整批运行</span>';
    if (wm && depth === 0 && node.short > 1e-6) head += '<span class="badge warn" title="整批只跑完整批次，剩余原料凑不满一批">缺口 ' + fmt(node.short * mul) + unit + per + '</span>';
    if (wm && depth === 0 && node.short <= 1e-6 && node.over > 1e-6) head += '<span class="badge ok" title="整批会多生产，避免只跑零批">多产 ' + fmt(node.over * mul) + unit + per + '</span>';
    head += '<span class="tacts">';
    head += '<button class="btn sm" data-act="rec" data-nid="' + nid + '">换配方</button>';
    head += '<button class="btn sm" data-act="excl" data-nid="' + nid + '">视为原料</button>';
    head += '</span>';
  } else {
    const note = LEAF_NOTE[node.leaf] || '\u539f\u6599';
    head += '<span class="leafnote">' + note + '</span>';
    if (node.anyN) head += '<span class="badge" title="\u8f93\u5165\u6765\u81ea\u6807\u7b7e\uff0c\u5171 ' + node.anyN + ' \u79cd\u7b49\u4ef7\u7269">\u8f93\u5165\u4efb\u9009 ' + node.anyN + ' \u79cd</span>';
    head += '<span class="tacts">';
    if (node.leaf === 'marked') head += '<button class="btn sm" data-act="unexcl" data-nid="' + nid + '">\u53d6\u6d88\u6807\u8bb0</button>';
    head += '</span>';
  }
  head += '</div>';
  let kids = '';
  if (hasKids) {
    const seen = {};
    kids = '<div class="tchildren">' + node.children.map(c => {
      const base = (c.isFluid ? 'f' : 'i') + c.idx;
      const n = seen[base] || 0;
      seen[base] = n + 1;
      return nodeHtml(c, depth + 1, rootK, key + '/' + base + (n ? '~' + n : ''));
    }).join('') + '</div>';
  }
  return '<div class="tnode' + (collapsed ? ' collapsed' : '') + (node.recipe === undefined ? ' raw' : '') + '" data-nid="' + nid + '" data-key="' + esc(key) + '" data-depth="' + depth + '">' + head + kids + '</div>';
}

/* ---------- 结果交互 ---------- */
function bindResults() {
  $$('#calcOut .restabs button[data-pane]').forEach(b => {
    b.onclick = () => {
      S.pane = b.dataset.pane;
      $$('#calcOut .pane').forEach(p => p.classList.toggle('off', p.id !== 'pane-' + S.pane));
      $$('#calcOut .restabs button[data-pane]').forEach(x => x.classList.toggle('on', x === b));
    };
  });
  document.getElementById('copyList').onclick = copyList;
  document.getElementById('resetCalc').onclick = () => {
    E.store.choice.clear(); E.store.excl.clear(); E.store.lv.clear(); E.store.save();
    S.treeState.clear(); S.treeAll = null;
    if (S.target) { runCalc(); updateRoutes(); }
    toast('\u5df2\u6e05\u9664\u624b\u52a8\u9009\u62e9');
  };
}
function copyList() {
  const L = S.last;
  if (!L) return;
  const { acc, accW, k, i, amount, mode, whole, root } = L;
  const scale = mode === 'rate' ? 60 : 1;
  const unit = k ? ' mB' : '';
  const lines = ['\u76ee\u6807: ' + nameOf(k, i) + ' x' + fmt(amount) + unit + (mode === 'rate' ? ' /\u5206\u949f' : '')];
  if (whole && root && root.whole !== undefined) lines.push('\u6574\u6279\u5b9e\u9645\u4ea7\u51fa: ' + fmt(root.wholeOut * scale) + unit + (mode === 'rate' ? '/\u5206\u949f' : '') + '\uff08\u76ee\u6807 ' + fmt(amount) + unit + '\uff09');
  lines.push('', '\u57fa\u7840\u539f\u6599:');
  Array.from(acc.item.entries()).sort((a, b) => b[1] - a[1]).forEach(([x, n]) => lines.push('  ' + itemName(x) + ' x' + fmt(mode === 'rate' ? n * 60 : n)));
  if (acc.fluid.size) {
    lines.push('\u6d41\u4f53:');
    Array.from(acc.fluid.entries()).sort((a, b) => b[1] - a[1]).forEach(([x, n]) => lines.push('  ' + fluidName(x) + ' ' + fmt(mode === 'rate' ? n * 60 : n) + ' mB'));
  }
  const left = leftoverRows(accW, mode === 'rate');
  if (whole && left.length) {
    lines.push('', '\u672a\u6d88\u8017 / \u526f\u4ea7\u7269:');
    left.forEach(r => lines.push('  ' + nameOf(r.k, r.i) + ' x' + fmt(r.n) + (r.k ? ' mB' : '')));
  }
  if (acc.mach.size) {
    const mm = new Map();
    acc.mach.forEach(m => { const n = TYPES[RECIPES[m.ri][0]].name + (m.lv >= 0 ? '（' + E.VOLT_NAMES[m.lv] + '）' : ''); mm.set(n, (mm.get(n) || 0) + m.craft); });
    lines.push('', '\u673a\u5668\u8bbe\u5907:');
    Array.from(mm.entries()).sort((a, b) => b[1] - a[1]).forEach(([n, c]) => lines.push('  ' + n + ' x' + fmt(mode === 'rate' ? c * 60 : c) + (mode === 'rate' ? ' \u6b21/\u5206\u949f' : ' \u6b21')));
  }
  lines.push('', '\u52a0\u5de5\u6b21\u6570: ' + fmt(mode === 'rate' ? acc.crafts * 60 : acc.crafts) + (mode === 'rate' ? ' \u6b21/\u5206\u949f' : '') + '\uff0c\u603b\u8017\u7535: ' + fmtEU(mode === 'rate' ? acc.eu * 60 : acc.eu) + (mode === 'rate' ? ' EU/\u5206\u949f' : ' EU'));
  const txt = lines.join('\n');
  const done = () => toast('\u5df2\u590d\u5236\u5230\u526a\u8d34\u677f');
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, () => fallbackCopy(txt, done));
  else fallbackCopy(txt, done);
}
function fallbackCopy(txt, done) {
  const ta = document.createElement('textarea');
  ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); done(); } catch (e) {}
  ta.remove();
}

document.addEventListener('click', e => {
  const det = e.target.closest('[data-detail]');
  if (det) {
    const parts = det.dataset.detail.split(':');
    openItem(Number(parts[0]), Number(parts[1]));
    return;
  }
  const act = e.target.closest('[data-act]');
  if (!act) return;
  const a = act.dataset.act;
  if (a === 'wholeOn' || a === 'wholeOff') { setWhole(a === 'wholeOn'); return; }
  if (a === 'toggle') {
    const n = act.closest('.tnode');
    if (n && n.querySelector('.tchildren')) {
      const willOpen = n.classList.contains('collapsed');
      n.classList.toggle('collapsed');
      if (n.dataset.key) S.treeState.set(n.dataset.key, willOpen);
    }
  } else if (a === 'expandAll') {
    S.treeAll = true; S.treeState.clear();
    $$('#treeRoot .tnode').forEach(n => n.classList.remove('collapsed'));
  } else if (a === 'collapseAll') {
    S.treeAll = false; S.treeState.clear();
    $$('#treeRoot .tnode').forEach(n => { if (n.querySelector('.tchildren')) n.classList.add('collapsed'); });
  } else {
    const node = S.nodeList[Number(act.dataset.nid)];
    if (!node) return;
    const key = (node.isFluid ? 'f' : 'i') + node.idx;
    const markKey = node.isFluid ? 'f' + node.idx : node.idx;
    if (a === 'excl') { E.store.excl.add(markKey); E.store.save(); runCalc(); updateRoutes(); }
    else if (a === 'unexcl') { E.store.excl.delete(markKey); E.store.save(); runCalc(); updateRoutes(); }
    else if (a === 'rec') showRecipeChooser(node.isFluid ? 1 : 0, node.idx, node.recipe);
    else if (a === 'lv' && node.recipe !== undefined) showLevelChooser(node.recipe);
  }
});

/* ---------- 配方路线弹窗 ---------- */
function showRecipeChooser(k, i, cur) {
  const all = k ? E.fluidCandidates(i) : E.candidates(i);
  const key = (k ? 'f' : 'i') + i;
  const manual = E.store.choice.get(key);
  const active = cur !== undefined ? cur : manual;
  const cands = active !== undefined && all.indexOf(active) >= 0 ? [active].concat(all.filter(x => x !== active)) : all;
  if (!cands.length) { openDialog('<h2>没有可选配方</h2><div class="dlgsub">' + esc(nameOf(k, i)) + '（' + esc(idOf(k, i)) + '）在当前数据里没有生产配方。</div>'); return; }
  const rows = cands.map(ri => {
    const r = RECIPES[ri];
    const ins = r[3].map(plainEntry).join(' + ') || '无';
    const outs = r[4].map(plainEntry).join(' + ') || '无';
    const base = E.baseLevelOf(ri);
    const total = base >= 0 ? E.effDur(ri, base) * E.effEut(ri, base) : 0;
    const search = (TYPES[r[0]].name + ' ' + TYPES[r[0]].id + ' ' + ins + ' ' + outs + ' #' + ri).toLowerCase();
    return '<label class="opt" data-search="' + esc(search) + '"><input type="radio" name="pk" value="' + ri + '"' + (ri === active ? ' checked' : '') + '>' +
      '<div style="min-width:0"><div><span class="on">' + esc(TYPES[r[0]].name) + '</span>' +
      (base >= 0 ? '<span class="lvchip" style="margin-left:6px">' + E.VOLT_NAMES[base] + '</span>' : '') +
      (ri === cur ? '<span class="optcur">当前</span>' : '') +
      '<span class="muted" style="font-size:12px;margin-left:8px">' + (r[1] ? (r[1] / 20).toFixed(2).replace(/\.?0+$/, '') + 's' : '瞬发') + ' · ' + (r[2] ? fmt(r[2]) + ' EU/t' : '无能耗') + (total ? ' · 单次 ' + fmtEU(total) + ' EU' : '') + '</span></div>' +
      '<div class="flow">' + esc(cut(ins, 110)) + ' <span class="arrow">→</span> ' + esc(cut(outs, 80)) + '</div></div></label>';
  }).join('');
  const auto = !manual;
  openDialog('<h2>选择配方</h2><div class="dlgsub">' + esc(nameOf(k, i)) + ' · ' + esc(idOf(k, i)) + ' · 共 ' + cands.length + ' 条可选路线</div>' +
    '<div class="rcsearch"><input id="rcSearch" placeholder="搜索机器名、物品名或配方号…" autocomplete="off"><span id="rcCount">' + cands.length + ' 条</span></div>' +
    '<label class="opt" data-search=""><input type="radio" name="pk" value="auto"' + (auto ? ' checked' : '') + '><div><div class="on">自动选择</div><div class="flow">由算法挑最简单的路线（默认）</div></div></label>' +
    '<div class="scroll" style="max-height:46vh;overflow:auto;margin-top:6px" id="rcList">' + rows + '</div>',
    () => {
      const sel = document.querySelector('#dlgBody input[name=pk]:checked');
      if (!sel) return;
      if (sel.value === 'auto') E.store.choice.delete(key);
      else E.store.choice.set(key, Number(sel.value));
      E.store.save();
      runCalc(); updateRoutes();
    }, '应用');
  const inp = document.getElementById('rcSearch');
  const cnt = document.getElementById('rcCount');
  inp.addEventListener('input', () => {
    const q = inp.value.trim().toLowerCase();
    let n = 0;
    $$('#rcList .opt').forEach(o => {
      const hit = !q || (o.dataset.search || '').indexOf(q) >= 0;
      o.style.display = hit ? '' : 'none';
      if (hit) n += 1;
    });
    cnt.textContent = n + ' / ' + cands.length + ' 条';
  });
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); const b = document.getElementById('dlgApply'); if (b) b.click(); }
    else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const vis = $$('#rcList .opt').filter(o => o.style.display !== 'none');
      if (vis.length) { const r = vis[0].querySelector('input'); r.checked = true; }
    }
  });
  setTimeout(() => inp.focus(), 30);
}

/* 电压（超频）选择 */
function showLevelChooser(ri) {
  const r = RECIPES[ri];
  const base = E.baseLevelOf(ri);
  if (base < 0) { toast('这个配方不耗电，无法超频'); return; }
  const cur = E.levelOf(ri);
  const override = E.store.lv.get(ri);
  const rows = [];
  for (let lv = base; lv < E.VOLT_NAMES.length; lv++) {
    const d = lv - base;
    const dur = E.effDur(ri, lv), eut = E.effEut(ri, lv);
    rows.push('<label class="opt"><input type="radio" name="lvl" value="' + lv + '"' + (lv === cur ? ' checked' : '') + '>' +
      '<div style="min-width:0"><div><span class="on">' + E.VOLT_NAMES[lv] + '</span>' +
      (lv === base ? '<span class="optcur">配方最低</span>' : '<span class="badge" style="margin-left:6px">超频 ' + d + ' 级</span>') +
      '<span class="muted" style="font-size:12px;margin-left:8px">' + (dur / 20).toFixed(dur / 20 < 10 ? 2 : 1).replace(/\.?0+$/, '') + 's · ' + fmt(eut) + ' EU/t · 单次 ' + fmtEU(dur * eut) + ' EU</span></div>' +
      '<div class="flow">' + esc(TYPES[r[0]].name) + (d > 0 ? ' · 耗时减半 ' + d + ' 次，EU/t 乘 ' + Math.pow(4, d) : ' · 配方本身所需的最低电压') + '</div></div></label>');
  }
  const autoSel = override === undefined;
  openDialog('<h2>机器电压</h2><div class="dlgsub">' + esc(TYPES[r[0]].name) + ' · ' + esc(nameOfFromRecipe(ri)) + ' · 每升一级：时间 ÷ 2，EU/t × 4，总耗电 × 2</div>' +
    '<label class="opt"><input type="radio" name="lvl" value="auto"' + (autoSel ? ' checked' : '') + '><div><div class="on">跟随全局设置</div><div class="flow">当前全局：' + (E.store.lvDefault === null ? '按配方自动' : E.VOLT_NAMES[E.store.lvDefault]) + '</div></div></label>' +
    '<div class="scroll" style="max-height:50vh;overflow:auto;margin-top:6px">' + rows.join('') + '</div>',
    () => {
      const sel = document.querySelector('#dlgBody input[name=lvl]:checked');
      if (!sel) return;
      if (sel.value === 'auto') E.store.lv.delete(ri);
      else E.store.lv.set(ri, Number(sel.value));
      E.store.save();
      runCalc(); updateRoutes();
    }, '应用');
}
function nameOfFromRecipe(ri) {
  const r = RECIPES[ri];
  const e = (r[4] && r[4][0]) || (r[3] && r[3][0]);
  if (!e) return '';
  const ids = E.entryIds(e);
  return ids.length ? nameOf(e[0], ids[0]) : '';
}

/* ---------- 物品详情 ---------- */
function recipeCard(ri, focus) {
  const r = RECIPES[ri], t = TYPES[r[0]];
  const ins = r[3].map(e => entryChip(e, true)).join('<span class="arrow">+</span>') || '<span class="muted">\u65e0</span>';
  const outs = r[4].map(e => entryChip(e, false)).join('<span class="arrow">+</span>') || '<span class="muted">\u65e0</span>';
  const rows = [];
  r[3].forEach(e => rows.push('<tr><td>' + esc(plainEntry(e)) + '</td><td class="n">' + (e[0] === 2 ? '\u2014' : fmt(e[2])) + '</td><td class="n">' + (e[3] === 0 ? '\u4e0d\u6d88\u8017' : (e[3] === undefined ? 100 : e[3]) + '%') + '</td></tr>'));
  const irows = [];
  r[4].forEach(e => irows.push('<tr><td>' + esc(plainEntry(e)) + '</td><td class="n">' + (e[0] === 2 ? '\u2014' : fmt(e[2])) + '</td><td class="n">' + (e[3] === undefined ? 100 : e[3]) + '%</td></tr>'));
  return '<div class="rcard">' +
    '<div class="rhead"><span class="rmach">' + esc(t.name) + '</span>' +
    '<span class="rrate">' + (r[1] ? (r[1] / 20).toFixed(2).replace(/\.?0+$/, '') + ' \u79d2' : '\u77ac\u53d1') + ' \u00b7 ' + (r[2] ? r[2] + ' EU/t' : '\u65e0\u80fd\u8017') + '</span>' +
    '<span class="rrate" style="margin-left:auto">#' + ri + '</span></div>' +
    '<div class="rflow">' + ins + '<span class="arrow">\u2192</span>' + outs + '</div>' +
    '<details class="rmore"><summary>\u914d\u65b9\u660e\u7ec6</summary>' +
    '<table><thead><tr><th>\u8f93\u5165</th><th class="n">\u6570\u91cf</th><th class="n">\u6982\u7387</th></tr></thead><tbody>' + rows.join('') + '</tbody>' +
    '<thead><tr><th>\u8f93\u51fa</th><th class="n">\u6570\u91cf</th><th class="n">\u6982\u7387</th></tr></thead><tbody>' + irows.join('') + '</tbody></table></details></div>';
}
function entryChip(e, isIn) {
  if (e[0] === 2) return '<span class="ent">\u7f16\u7a0b\u7535\u8def ' + e[1] + '</span>';
  const ids = E.entryIds(e);
  if (!ids.length) return '<span class="ent">?</span>';
  const k = e[0], i = ids[0];
  let nm = nameOf(k, i);
  if (nm.length > 14) nm = nm.slice(0, 13) + '\u2026';
  nm += (ids.length > 1 ? ' \u7b49' + ids.length + '\u79cd' : '');
  const ch = (e[3] === 0 && isIn) ? '<span class="ch">\u4e0d\u6d88\u8017</span>' : ((e[3] !== undefined && e[3] < 100) ? '<span class="ch">' + e[3] + '%</span>' : '');
  return '<span class="ent' + (k ? ' f' : '') + '">' + iconHtml(k, i, 'sm') + '<span>' + esc(nm) + '</span><span class="q">\u00d7' + fmt(e[2]) + (k ? ' mB' : '') + '</span>' + ch + '</span>';
}
function openItem(k, i) {
  S.itemFocus = { k, i };
  switchView('item');
  const prod = k ? E.fluidCandidates(i) : E.candidates(i);
  const cons = k ? (E.inFluid.get(i) || []).slice() : (E.inItem.get(i) || []).slice();
  const head = [];
  head.push('<div class="ihead">' + iconHtml(k, i, 'lg') +
    '<div class="info"><h1>' + esc(nameOf(k, i)) + '</h1><div class="iid">' + esc(idOf(k, i)) + '</div></div>' +
    '<div class="acts"><button class="btn primary" data-use="' + k + ':' + i + '">\u7528\u5b83\u8ba1\u7b97</button>' +
    '<button class="btn" data-back="1">\u8fd4\u56de\u8ba1\u7b97\u5668</button></div></div>');
  const tags = [k ? '\u6d41\u4f53' : '\u7269\u54c1'];
  if (!k) tags.push('\u6700\u5927\u5806\u53e0 ' + (ITEMS[i] ? ITEMS[i][2] : '?'));
  tags.push('\u751f\u4ea7\u914d\u65b9 ' + prod.length + ' \u6761');
  tags.push('\u6d88\u8017\u914d\u65b9 ' + cons.length + ' \u6761');
  head.push('<div class="tags">' + tags.map(t => '<span>' + esc(t) + '</span>').join('') + '</div>');
  document.getElementById('itemHead').innerHTML = head.join('');
  document.getElementById('prodCnt').textContent = '(' + prod.length + ')';
  document.getElementById('consCnt').textContent = '(' + cons.length + ')';
  const lim = 200;
  document.getElementById('prodList').innerHTML = prod.length
    ? prod.slice(0, lim).map(ri => recipeCard(ri, i)).join('') + (prod.length > lim ? '<div class="hint">\u4ec5\u663e\u793a\u524d ' + lim + ' \u6761\uff0c\u5171 ' + prod.length + ' \u6761</div>' : '')
    : '<div class="empty">\u6ca1\u6709\u751f\u4ea7\u914d\u65b9\uff0c\u5c5e\u4e8e\u57fa\u7840\u539f\u6599\u6216\u4e0d\u53ef\u5408\u6210</div>';
  document.getElementById('consList').innerHTML = cons.length
    ? cons.slice(0, lim).map(ri => recipeCard(ri, i)).join('') + (cons.length > lim ? '<div class="hint">\u4ec5\u663e\u793a\u524d ' + lim + ' \u6761\uff0c\u5171 ' + cons.length + ' \u6761</div>' : '')
    : '<div class="empty">\u6ca1\u6709\u6d88\u8017\u914d\u65b9</div>';
}
document.addEventListener('click', e => {
  const u = e.target.closest('[data-use]');
  if (u) {
    const p = u.dataset.use.split(':');
    switchView('calc');
    setTarget(Number(p[0]), Number(p[1]), true);
    return;
  }
  const b = e.target.closest('[data-back]');
  if (b) switchView('calc');
});

/* ---------- 配方库 ---------- */
let byType = null;
function buildByType() {
  if (byType) return;
  byType = new Map();
  RECIPES.forEach((r, ri) => {
    let a = byType.get(r[0]);
    if (!a) { a = []; byType.set(r[0], a); }
    a.push(ri);
  });
}
function renderTypeList() {
  buildByType();
  const q = (document.getElementById('typeFilter').value || '').trim().toLowerCase();
  const list = TYPES.map((t, i) => ({ i, t, n: (byType.get(i) || []).length }))
    .filter(x => !q || x.t.name.toLowerCase().indexOf(q) >= 0 || x.t.id.toLowerCase().indexOf(q) >= 0)
    .sort((a, b) => b.n - a.n);
  document.getElementById('typeCnt').textContent = list.length + ' / ' + TYPES.length;
  document.getElementById('typeList').innerHTML = list.map(x =>
    '<div data-t="' + x.i + '"><span>' + esc(x.t.name) + '</span><span class="c">' + x.n + '</span></div>').join('') || '<div class="empty">\u65e0\u5339\u914d</div>';
  $$('#typeList div[data-t]').forEach(d => d.onclick = () => openType(Number(d.dataset.t)));
  const first = openTypeShown && TYPES[S.typeFocus] ? S.typeFocus : (list.length ? list[0].i : -1);
  if (first >= 0) openType(first);
}
let openTypeShown = false;
function openType(ti) {
  S.typeFocus = ti; openTypeShown = true;
  $$('#typeList div').forEach(d => d.classList.toggle('on', Number(d.dataset.t) === ti));
  const t = TYPES[ti], list = byType.get(ti) || [];
  document.getElementById('typeTitle').innerHTML = esc(t.name) + ' <span class="cnt">' + esc(t.id) + ' \u00b7 ' + list.length + ' \u6761</span>';
  const lim = 150;
  document.getElementById('typeBody').innerHTML = list.length
    ? list.slice(0, lim).map(ri => recipeCard(ri, -1)).join('') + (list.length > lim ? '<div class="hint">\u4ec5\u663e\u793a\u524d ' + lim + ' \u6761\uff0c\u5171 ' + list.length + ' \u6761</div>' : '')
    : '<div class="empty">\u8fd9\u4e2a\u7c7b\u578b\u6ca1\u6709\u914d\u65b9</div>';
}
document.getElementById('typeFilter').addEventListener('input', renderTypeList);

/* ---------- 常用目标 ---------- */
const COMMON = [
  ['item', 'gtceu:lv_circuit'],
  ['item', 'gtceu:lv_machine_hull'],
  ['item', 'minecraft:iron_ingot'],
  ['item', 'gtceu:steel_ingot'],
  ['item', 'gtceu:aluminium_ingot'],
  ['fluid', 'gtceu:polyethylene']
];
function chipList() {
  const out = [];
  COMMON.forEach(([kind, id]) => {
    const i = kind === 'item' ? E.itemById.get(id) : E.fluidById.get(id);
    if (i !== undefined) out.push({ k: kind === 'item' ? 0 : 1, i });
  });
  return out;
}
function renderChips() {
  const list = chipList();
  const html = list.map(x => '<button data-chip="' + x.k + ':' + x.i + '">' + esc(nameOf(x.k, x.i)) + '</button>').join('');
  ['chips', 'chips2', 'welcomeChips'].forEach(id => {
    const box = document.getElementById(id);
    if (box) box.innerHTML = html;
  });
}
document.addEventListener('click', e => {
  const c = e.target.closest('[data-chip]');
  if (!c) return;
  const p = c.dataset.chip.split(':');
  switchView('calc');
  setTarget(Number(p[0]), Number(p[1]), true);
});

/* ---------- 初始化 ---------- */
function setWhole(on, silent) {
  S.whole = !!on;
  const cb = document.getElementById('wholeMode');
  if (cb) cb.checked = S.whole;
  try { localStorage.setItem('gtcalc.whole', S.whole ? '1' : '0'); } catch (e) {}
  if (!silent && S.last) runCalc();
}
function init() {
  document.getElementById('stats').textContent =
    '\u7269\u54c1 ' + ITEMS.length.toLocaleString('en-US') + ' \u00b7 \u6d41\u4f53 ' + FLUIDS.length + ' \u00b7 \u914d\u65b9 ' + RECIPES.length.toLocaleString('en-US') + ' \u00b7 GregTech Leisure 1.4.5.4';

  const lvSel = document.getElementById('lvDefault');
  lvSel.innerHTML = '<option value="-1">\u6309\u914d\u65b9\u81ea\u52a8\uff08\u6700\u4f4e\u53ef\u7528\u7535\u538b\uff09</option>' +
    E.VOLT_NAMES.map((n, ix) => '<option value="' + ix + '">' + n + ' \u00b7 ' + fmt(E.VOLT_VALUES[ix]) + ' EU/t</option>').join('');
  lvSel.value = E.store.lvDefault === null ? '-1' : String(E.store.lvDefault);
  const updLvHint = () => {
    const el = document.getElementById('lvHint');
    if (E.store.lvDefault === null) el.textContent = '\u6309\u914d\u65b9\u81ea\u52a8\uff1a\u7528\u521a\u597d\u591f\u7528\u7684\u6700\u4f4e\u7535\u538b\u673a\u5668\u3002\u751f\u4ea7\u6811\u91cc\u70b9\u7535\u538b\u5fbd\u6807\u53ef\u5355\u72ec\u6539\u3002';
    else el.textContent = '\u6240\u6709\u4f4e\u4e8e ' + E.VOLT_NAMES[E.store.lvDefault] + ' \u7684\u914d\u65b9\u6309 ' + E.VOLT_NAMES[E.store.lvDefault] + ' \u7ea7\u673a\u5668\u8d85\u9891\uff08\u65f6\u95f4\u51cf\u534a\u3001EU/t \u00d74\uff09\u3002';
  };
  updLvHint();
  lvSel.onchange = () => {
    const v = Number(lvSel.value);
    E.store.lvDefault = v >= 0 ? v : null;
    E.store.save();
    updLvHint();
    if (S.last) runCalc();
  };

  const wmCb = document.getElementById('wholeMode');
  if (wmCb) {
    let wmOn = true;
    try { const v = localStorage.getItem('gtcalc.whole'); if (v !== null) wmOn = v === '1'; } catch (e) {}
    setWhole(wmOn, true);
    wmCb.onchange = () => setWhole(wmCb.checked);
  }

  let theme = 'light';
  try { theme = localStorage.getItem('gtcalc.theme') || 'light'; } catch (e) {}
  applyTheme(theme);
  document.getElementById('themeBtn').onclick = () => applyTheme(S.theme === 'light' ? 'dark' : 'light');

  $$('.mainnav button').forEach(b => b.onclick = () => {
    const v = b.dataset.view;
    if (v === 'item' && S.itemFocus) openItem(S.itemFocus.k, S.itemFocus.i);
    else switchView(v);
  });
  $$('#cmode button').forEach(b => b.onclick = () => {
    $$('#cmode button').forEach(x => x.classList.toggle('on', x === b));
    if (S.last) runCalc();
  });
  document.getElementById('calcGo').onclick = runCalc;
  document.getElementById('targetPick').onclick = openPalette;
  document.getElementById('openRoutes').onclick = () => {
    if (!S.target) { openPalette(); return; }
    showRecipeChooser(S.target.k, S.target.i, undefined);
  };
  const camt = document.getElementById('camt');
  camt.addEventListener('keydown', e => { if (e.key === 'Enter') runCalc(); });
  let timer = null;
  camt.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => { if (S.last) runCalc(); }, 260);
  });

  renderChips();
  const quick = document.getElementById('welcomeChips');
  if (quick) quick.insertAdjacentHTML('afterbegin', '<strong>\u8bd5\u8bd5\u8fd9\u4e9b</strong>');

  if (location.hash === '#poly') {
    const i = E.fluidById.get('gtceu:polyethylene');
    if (i !== undefined) setTarget(1, i, true);
  }
}
init();
window.GTUI = { setTarget, runCalc, openItem, switchView, state: S };
})();
