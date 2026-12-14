'use strict';
/* GT 量化计算器 · 数据与计算引擎（不依赖 DOM）
   数据来源：GregTech Leisure 1.4.5.4 服务端 KubeJS 导出
   物品 [id, 中文名, 最大堆叠] / 流体 [id, 中文名] / 配方 [类型, 时长tick, EU/t, 输入, 输出, 标记] */
(function () {
const ITEMS = window.GT_ITEMS || [];
const FLUIDS = window.GT_FLUIDS || [];
const SETS = window.GT_SETS || [[], []];
const TYPES = (window.GT_TYPES || []).map(t => ({ id: t[0], name: t[1], n: t[2] }));
const itemSets = SETS[0], fluidSets = SETS[1];
const RECIPES = [];
for (let i = 0; i < 64; i++) { const g = window['GT_R' + i]; if (g) for (const r of g) RECIPES.push(r); }

const itemById = new Map();
ITEMS.forEach((it, i) => itemById.set(it[0], i));
const fluidById = new Map();
FLUIDS.forEach((f, i) => fluidById.set(f[0], i));

// 工具（锤/扳手/螺丝刀/剪线钳…）在 GT 配方里可重复使用，不计入原料，也不向下展开
const TOOL_RE = /_(hammer|wrench|screwdriver|wire_cutter|wirecutter|file|saw|knife|crowbar|mortar|pestle|pliers|scoop|soft_mallet|mallet|branch_cutter|drill|chainsaw|tongs|shears|spray_can)$/;
const TOOLS = new Set();
ITEMS.forEach((it, i) => { if (TOOL_RE.test(it[0])) TOOLS.add(i); });

// ---------- 产出 / 消耗索引 ----------
const outItem = new Map(), inItem = new Map(), outFluid = new Map(), inFluid = new Map();
function add(m, k, v) { let a = m.get(k); if (!a) { a = []; m.set(k, a); } a.push(v); }
RECIPES.forEach((r, ri) => {
  for (const e of r[4]) {
    if (e[0] === 0) { for (const id of itemSets[e[1]]) add(outItem, id, ri); }
    else if (e[0] === 1) { for (const id of fluidSets[e[1]]) add(outFluid, id, ri); }
  }
  for (const e of r[3]) {
    if (e[0] === 0) { for (const id of itemSets[e[1]]) add(inItem, id, ri); }
    else if (e[0] === 1) { for (const id of fluidSets[e[1]]) add(inFluid, id, ri); }
  }
});

// ---------- 过滤「非生产」配方 ----------
const BAN_TYPES = new Set(['gtceu:random_ore', 'gtceu:fragment_world_collection',
  'overworld_void_ore_kubejs:large_void_miner', 'nether_void_ore_kubejs:large_void_miner']);
const autoOKArr = new Uint8Array(RECIPES.length);
RECIPES.forEach((r, ri) => {
  if (BAN_TYPES.has(TYPES[r[0]].id)) return;
  let ok = 1;
  for (const e of r[3]) {
    if (e[0] === 0 && e[2] >= 256) { ok = 0; break; }
    if (e[0] === 1 && e[2] >= 1e6) { ok = 0; break; }
  }
  autoOKArr[ri] = ok;
});
function autoOK(ri) { return autoOKArr[ri] === 1; }

// ---------- 基础工具 ----------
const itemName = i => (ITEMS[i] ? ITEMS[i][1] : '?');
const itemId = i => (ITEMS[i] ? ITEMS[i][0] : '?');
const fluidName = i => (FLUIDS[i] ? FLUIDS[i][1] : '?');
const fluidId = i => (FLUIDS[i] ? FLUIDS[i][0] : '?');
function entryIds(e) { return e[0] === 0 ? itemSets[e[1]] : e[0] === 1 ? fluidSets[e[1]] : []; }
function typeName(ri) { return TYPES[RECIPES[ri][0]].name; }
function typeId(ri) { return TYPES[RECIPES[ri][0]].id; }

// ---------- 配方打分 ----------
// 回收类配方（拆解/提取…）不是「生产」路线，默认排序靠后，但仍可在换配方里选
const RECYCLE_TYPES = new Set(['gtceu:disassembly', 'gtceu:arc_furnace', 'gtceu:packer', 'gtceu:unpacker',
  'gtceu:extractor', 'gtceu:fluid_extractor', 'gtceu:extractor_fluid']);
const RECYCLE_NAME = /拆解|提取/;
function isRecycle(ri) {
  const tid = typeId(ri);
  if (RECYCLE_TYPES.has(tid)) return true;
  return RECYCLE_NAME.test(typeName(ri));
}
function scoreRecipe(ri, idx) {
  const r = RECIPES[ri];
  let s = 0;
  const first = r[4][0];
  const isPrimary = first && first[0] === 0 && itemSets[first[1]].indexOf(idx) >= 0;
  if (!isPrimary) s += 60;
  if (isRecycle(ri)) s += 250;
  let outN = 0;
  for (const e of r[4]) if (e[0] === 0 && itemSets[e[1]].indexOf(idx) >= 0) outN += e[2] * ((e[3] === undefined ? 100 : e[3]) / 100);
  s -= Math.min(outN, 16) * 2.5;
  s += r[3].length * 0.6;
  if (r[2] > 0) s += Math.log10(r[2] + 1) * 0.4;
  return s;
}
function candidates(idx) {
  const list = (outItem.get(idx) || []).slice();
  list.sort((a, b) => scoreRecipe(a, idx) - scoreRecipe(b, idx));
  return list;
}
function fluidOutAmount(r, idx) {
  let n = 0;
  for (const e of r[4]) if (e[0] === 1 && fluidSets[e[1]].indexOf(idx) >= 0) n += e[2];
  return n || 1;
}
function scoreFluid(ri, idx) {
  const r = RECIPES[ri];
  let s = 0;
  if (isRecycle(ri)) s += 250;
  s += Math.max(0, r[3].length - 2) * 12;
  s += Math.max(0, r[4].length - 2) * 2;
  s -= Math.min(Math.log10(fluidOutAmount(r, idx)), 3.2) * 4;
  if (r[2] > 0) s += Math.log10(r[2] + 1) * 0.5;
  return s;
}
function fluidCandidates(idx) {
  const list = (outFluid.get(idx) || []).slice();
  list.sort((a, b) => scoreFluid(a, idx) - scoreFluid(b, idx));
  return list;
}

// ---------- 用户选择（localStorage） ----------
const store = {
  excl: new Set(),
  choice: new Map(),
  lv: new Map(),          // 配方 -> 指定电压等级（超频用）
  lvDefault: null,        // 全局默认电压等级；null = 按配方
  load() {
    try {
      const e = JSON.parse(localStorage.getItem('gtcalc.excl') || '[]');
      e.forEach(v => this.excl.add(v));
      const c = JSON.parse(localStorage.getItem('gtcalc.choice') || '{}');
      Object.keys(c).forEach(k => this.choice.set(/^[fi]/.test(k) ? k : Number(k), c[k]));
      const l = JSON.parse(localStorage.getItem('gtcalc.lv') || '{}');
      Object.keys(l).forEach(k => this.lv.set(Number(k), l[k]));
      const d = localStorage.getItem('gtcalc.lvDefault');
      this.lvDefault = d === null || d === '' ? null : Number(d);
    } catch (err) {}
  },
  save() {
    try {
      localStorage.setItem('gtcalc.excl', JSON.stringify([...this.excl]));
      const o = {}; this.choice.forEach((v, k) => o[k] = v);
      localStorage.setItem('gtcalc.choice', JSON.stringify(o));
      const l = {}; this.lv.forEach((v, k) => l[k] = v);
      localStorage.setItem('gtcalc.lv', JSON.stringify(l));
      localStorage.setItem('gtcalc.lvDefault', this.lvDefault === null ? '' : String(this.lvDefault));
    } catch (err) {}
  }
};
store.load();

// ---------- 电压等级 / 超频 ----------
// GTCEu 电压：每升一级，配方耗时减半、EU/t 乘 4（总 EU 乘 2）。
const VOLT_NAMES = ['ULV','LV','MV','HV','EV','IV','LuV','ZPM','UV','UHV','UEV','UIV','UXV','OpV'];
const VOLT_VALUES = [8,32,128,512,2048,8192,32768,131072,524288,2097152,8388608,33554432,134217728,536870912];
function vtierOfEut(eut) {
  if (!(eut > 0)) return -1;
  for (let i = 0; i < VOLT_VALUES.length; i++) if (eut <= VOLT_VALUES[i] + 1e-9) return i;
  return VOLT_VALUES.length - 1;
}
function baseLevelOf(ri) { return vtierOfEut(RECIPES[ri][2]); }
function levelOf(ri) {
  const b = baseLevelOf(ri);
  if (b < 0) return -1;
  const o = store.lv.get(ri);
  if (o !== undefined) return Math.max(b, o);
  const d = store.lvDefault;
  return (d !== null && d !== undefined && d >= 0) ? Math.max(b, d) : b;
}
function effDur(ri, lv) {
  const d = lv - baseLevelOf(ri);
  return d > 0 ? RECIPES[ri][1] / Math.pow(2, d) : RECIPES[ri][1];
}
function effEut(ri, lv) {
  const d = lv - baseLevelOf(ri);
  return d > 0 ? RECIPES[ri][2] * Math.pow(4, d) : RECIPES[ri][2];
}

// ---------- 加工层级 ----------
const TIER_CAP = 14;
const tierI = new Float64Array(ITEMS.length).fill(Infinity);
const tierF = new Float64Array(FLUIDS.length).fill(Infinity);
function tierOf(idx, isFluid) { return isFluid ? tierF[idx] : tierI[idx]; }
function computeTiers() {
  for (let i = 0; i < ITEMS.length; i++) if (!outItem.has(i)) tierI[i] = 0;
  for (let i = 0; i < FLUIDS.length; i++) if (!outFluid.has(i)) tierF[i] = 0;
  for (let pass = 0; pass < 16; pass++) {
    let changed = false;
    for (let ri = 0; ri < RECIPES.length; ri++) {
      if (!autoOK(ri)) continue;
      const r = RECIPES[ri];
      let mx = 0, ok = true;
      for (const e of r[3]) {
        if (e[0] === 2) continue;
        const ids = entryIds(e);
        if (!ids.length) continue;
        const arr = e[0] === 1 ? tierF : tierI;
        let m = Infinity;
        for (const id of ids) { const t = arr[id]; if (t < m) { m = t; if (m === 0) break; } }
        if (!isFinite(m)) { ok = false; break; }
        if (m > mx) mx = m;
      }
      if (!ok) continue;
      const t = mx + 1;
      if (t > TIER_CAP) continue;
      for (const e of r[4]) {
        if (e[0] === 2) continue;
        const arr = e[0] === 1 ? tierF : tierI;
        const set = e[0] === 1 ? fluidSets[e[1]] : itemSets[e[1]];
        for (const id of set) if (t < arr[id]) { arr[id] = t; changed = true; }
      }
    }
    if (!changed) break;
  }
}
// 只接受「输入层级严格低于目标」的配方，天然排除 块↔锭、回收拆解 等环路
function tierOK(ri, idx, isFluid) {
  if (!autoOK(ri)) return false;
  const T = tierOf(idx, isFluid);
  if (!isFinite(T) || T === 0) return false;
  const r = RECIPES[ri];
  for (const e of r[3]) {
    if (e[0] === 2) continue;
    const ids = entryIds(e);
    if (!ids.length) continue;
    const arr = e[0] === 1 ? tierF : tierI;
    let m = Infinity;
    for (const id of ids) { const t = arr[id]; if (t < m) m = t; }
    if (!(m < T)) return false;
  }
  return true;
}
computeTiers();

// ---------- 成本模型 ----------
function outCountFor(r, idx) {
  let n = 0;
  for (const e of r[4]) if (e[0] === 0 && itemSets[e[1]].indexOf(idx) >= 0) n += e[2];
  return n || 1;
}
function outCountOf(r, idx, isFluid) {
  return isFluid ? fluidOutAmount(r, idx) : outCountFor(r, idx);
}
const costMemo = new Map();
const costBusy = new Set();
const costCtl = { n: 0, cap: 60000 };
function costReset() { costMemo.clear(); costBusy.clear(); costCtl.n = 0; }
function recipeCost(ri, idx, isFluid, depth) {
  const r = RECIPES[ri], outN = outCountOf(r, idx, isFluid);
  let c = 0;
  for (const e of r[3]) {
    if (e[0] === 2) continue;
    const ids = entryIds(e);
    if (!ids.length) continue;
    let cheapest = Infinity;
    for (const id of ids) {
      const v = costOf(id, e[0] === 1, depth + 1);
      if (v < cheapest) cheapest = v;
    }
    if (!isFinite(cheapest)) return Infinity;
    c += cheapest * (e[2] || 0) / outN;
  }
  return c;
}
function costOf(idx, isFluid, depth) {
  const key = (isFluid ? 'f' : 'i') + idx;
  if (costMemo.has(key)) return costMemo.get(key);
  if (costBusy.has(key)) return Infinity;
  const T = tierOf(idx, isFluid);
  if (!isFinite(T) || T === 0) { costMemo.set(key, 1); return 1; }
  if (depth > 10 || costCtl.n > costCtl.cap) return 8;
  costBusy.add(key);
  costCtl.n += 1;
  const all = isFluid ? fluidCandidates(idx) : candidates(idx);
  const cands = [];
  for (const ri of all) if (tierOK(ri, idx, isFluid)) cands.push(ri);
  let best = Infinity;
  const lim = Math.min(cands.length, 40);
  for (let k = 0; k < lim; k++) {
    const c = recipeCost(cands[k], idx, isFluid, depth);
    if (c < best) best = c;
    if (best <= 0) break;
  }
  costBusy.delete(key);
  if (!isFinite(best)) best = 1;
  costMemo.set(key, best);
  return best;
}

// ---------- 选配方 ----------
function choiceKey(idx, isFluid) { return (isFluid ? 'f' : 'i') + idx; }
function pickRecipe(idx, path, isFluid) {
  const manual = store.choice.get(choiceKey(idx, isFluid));
  if (manual !== undefined && RECIPES[manual]) return manual;
  const all = isFluid ? fluidCandidates(idx) : candidates(idx);
  const cands = [];
  for (const ri of all) if (tierOK(ri, idx, isFluid)) cands.push(ri);
  if (!cands.length) return null;
  let best = null, bestC = Infinity, bestDur = Infinity, bestMax = Infinity;
  const lim = Math.min(cands.length, 60);
  for (let k = 0; k < lim; k++) {
    const ri = cands[k], r = RECIPES[ri];
    let mxIn = 0;
    for (const e of r[3]) {
      if (e[0] === 2) continue;
      const arr = e[0] === 1 ? tierF : tierI;
      for (const id of entryIds(e)) { const t = arr[id]; if (isFinite(t) && t > mxIn) mxIn = t; }
    }
    let bad = false;
    for (const e of r[3]) {
      if (e[0] === 2) continue;
      const pre = e[0] === 1 ? 'f' : 'i';
      for (const id of entryIds(e)) if (path.indexOf(pre + id) >= 0) { bad = true; break; }
      if (bad) break;
    }
    if (bad) continue;
    const c = recipeCost(ri, idx, isFluid, 0);
    if (!isFinite(c)) continue;
    // 优先「输入层级最低」的简单路线，再比成本与耗时
    if (mxIn < bestMax - 1e-9 ||
        (mxIn === bestMax && (c < bestC - 1e-9 ||
          (Math.abs(c - bestC) <= 1e-9 && r[1] < bestDur)))) {
      best = ri; bestC = c; bestDur = r[1]; bestMax = mxIn;
    }
  }
  return best;
}

// ---------- 展开生产树 ----------
function expand(idx, need, ctx) {
  const isFluid = ctx.isFluid;
  const node = { idx, need, isFluid, children: [] };
  ctx.budget.n += 1;
  if (ctx.budget.n > 3000) { node.leaf = 'limit'; return node; }
  if (ctx.depth > 30) { node.leaf = 'deep'; return node; }
  if (store.excl.has(isFluid ? 'f' + idx : idx)) { node.leaf = 'marked'; return node; }
  if (!isFluid && TOOLS.has(idx)) { node.leaf = 'tool'; return node; }
  const cands = isFluid ? fluidCandidates(idx) : candidates(idx);
  if (!cands.length) { node.leaf = isFluid ? 'rawFluid' : 'raw'; return node; }
  const ri = pickRecipe(idx, ctx.path, isFluid);
  if (ri === null) { node.leaf = 'raw'; return node; }
  const r = RECIPES[ri];
  const outN = outCountOf(r, idx, isFluid);
  const craft = need / outN;
  node.recipe = ri; node.craft = craft; node.outN = outN;
  node.lv = levelOf(ri);
  if (ctx.depth >= 16) { node.leaf = 'deep'; return node; }
  const path2 = ctx.path.concat([(isFluid ? 'f' : 'i') + idx]);
  for (const e of r[3]) {
    if (e[0] === 2) continue;
    const ids = entryIds(e);
    if (!ids.length) continue;
    let pick = ids[0];
    if (e[0] === 0) {
      let found = false;
      for (const id of ids) if (outItem.has(id)) { pick = id; found = true; break; }
      // 标签输入：挑 id 最短的代表，避免默认落在冷门矿上
      if (!found || ids.length > 4) {
        let best = ids[0];
        for (const id of ids) if ((ITEMS[id] ? ITEMS[id][0] : '').length < (ITEMS[best] ? ITEMS[best][0] : '').length) best = id;
        pick = best;
      }
    }
    if (ids.length > 4) node.anyN = Math.max(node.anyN || 0, ids.length);
    const ch = (e[3] === undefined ? 100 : e[3]) / 100;
    const per = e[2] * ch;
    const child = expand(pick, craft * per, {
      path: path2, depth: ctx.depth + 1, frac: ctx.frac, isFluid: e[0] === 1, budget: ctx.budget
    });
    child.altCount = ids.length;
    child.perCraft = per;
    child.chance = e[3];
    node.children.push(child);
  }
  return node;
}

// ---------- 整批折算 ----------
function wholePass(node, rate) {
  const scale = rate ? 60 : 1;
  for (const c of node.children) wholePass(c, rate);
  if (node.recipe === undefined) { node.avail = node.need; return; }
  let cap = Infinity;
  for (const c of node.children) {
    if (c.recipe === undefined) continue;
    const per = c.perCraft || 0;
    if (per > 0) {
      const n = Math.floor((c.avail * scale) / per + 1e-9);
      if (n < cap) cap = n;
    }
  }
  const want = Math.ceil(node.craft * scale - 1e-9);
  const whole = Math.max(0, Math.min(want, isFinite(cap) ? cap : want));
  node.whole = whole;
  node.wholeOut = whole / scale * node.outN;
  node.short = Math.max(0, node.need - node.wholeOut);
  node.over = Math.max(0, node.wholeOut - node.need);
  node.leftovers = [];
  for (const c of node.children) {
    const used = whole / scale * (c.perCraft || 0);
    c.usedIn = (c.usedIn || 0) + used;
    if (c.recipe === undefined) continue;
    const left = c.avail - used;
    if (left > 1e-7) node.leftovers.push({ node: c, amount: left });
  }
  node.avail = node.wholeOut;
}

// ---------- 汇总 ----------
function collect(node, acc, opt) {
  opt = opt || {};
  const whole = !!opt.whole && node.whole !== undefined;
  const scale = opt.rate ? 60 : 1;
  const key = (node.isFluid ? 'f' : 'i') + node.idx;
  if (node.recipe === undefined) {
    if (whole) return; // 整批模式下原料由父节点按实际消耗计入
    if (!(node.need > 0)) return;
    if (node.leaf === 'tool') return;
    acc.produced.set(key, (acc.produced.get(key) || 0) + node.need);
    if (node.isFluid) acc.fluid.set(node.idx, (acc.fluid.get(node.idx) || 0) + node.need);
    else acc.item.set(node.idx, (acc.item.get(node.idx) || 0) + node.need);
    return;
  }
  const craft = whole ? node.whole / scale : node.craft;
  if (!(node.need > 0) && !(craft > 0)) return;
  const made = whole ? node.wholeOut : node.need;
  if (made > 0) acc.produced.set(key, (acc.produced.get(key) || 0) + made);
  if (!acc.src.has(key)) acc.src.set(key, node.recipe);
  const r = RECIPES[node.recipe];
  const lv = node.lv !== undefined ? node.lv : levelOf(node.recipe);
  const dur = lv >= 0 ? effDur(node.recipe, lv) : r[1];
  const eut = lv >= 0 ? effEut(node.recipe, lv) : r[2];
  if (craft > 0) {
    acc.time += craft * dur / 20;
    acc.eu += craft * dur * eut;
    acc.crafts += craft;
    if (eut > 0) acc.power += craft * eut;
    const mk = node.recipe + '@' + (lv >= 0 ? lv : '');
    const m = acc.mach.get(mk) || { craft: 0, lv, ri: node.recipe, dur, eut };
    m.craft += craft;
    acc.mach.set(mk, m);
  }
  for (const c of node.children) {
    if (!whole) { collect(c, acc, opt); continue; }
    const consumed = craft * (c.perCraft || 0);
    if (c.recipe === undefined) {
      if (c.leaf === 'tool' || !(consumed > 0)) continue;
      const ck = (c.isFluid ? 'f' : 'i') + c.idx;
      acc.produced.set(ck, (acc.produced.get(ck) || 0) + consumed);
      if (c.isFluid) acc.fluid.set(c.idx, (acc.fluid.get(c.idx) || 0) + consumed);
      else acc.item.set(c.idx, (acc.item.get(c.idx) || 0) + consumed);
      continue;
    }
    const left = (c.wholeOut || 0) - consumed;
    if (left > 1e-7) {
      const ck = (c.isFluid ? 'f' : 'i') + c.idx;
      acc.leftover.set(ck, (acc.leftover.get(ck) || 0) + left);
    }
    collect(c, acc, opt);
  }
}
function newAcc() {
  return { item: new Map(), fluid: new Map(), produced: new Map(), src: new Map(), leftover: new Map(), time: 0, eu: 0, power: 0, crafts: 0, mach: new Map() };
}
let searchIndex = null;
function ensureIndex() {
  if (searchIndex) return searchIndex;
  searchIndex = [];
  const norm = s => String(s || '').replace(/^(\u6db2\u6001|\u6c14\u6001|\u56fa\u6001|\u7b49\u79bb\u5b50\u6001)/, '').toLowerCase();
  ITEMS.forEach((it, i) => searchIndex.push({ k: 0, i, name: it[1] || it[0], id: it[0], s: ((it[1] || '') + ' ' + it[0]).toLowerCase(), n: norm(it[1]) }));
  FLUIDS.forEach((f, i) => searchIndex.push({ k: 1, i, name: f[1] || f[0], id: f[0], s: ((f[1] || '') + ' ' + f[0]).toLowerCase(), n: norm(f[1]) }));
  return searchIndex;
}
function search(q, limit) {
  const idx = ensureIndex();
  q = String(q || '').toLowerCase().trim();
  if (!q) return [];
  const exact = [], prefix = [], part = [];
  const lim = limit || 60;
  for (let n = 0; n < idx.length; n++) {
    const e = idx[n];
    const p = e.s.indexOf(q);
    if (p < 0) continue;
    const nm = e.name.toLowerCase(), id = e.id.toLowerCase();
    if (nm === q || id === q || e.n === q) exact.push(e);
    else if (p === 0 || nm.indexOf(q) === 0 || e.n.indexOf(q) === 0 || id.indexOf(q) === 0) prefix.push(e);
    else part.push(e);
    if (exact.length >= lim) break;
  }
  return exact.concat(prefix, part).slice(0, lim);
}

window.GTEngine = {
  ITEMS, FLUIDS, SETS, TYPES, RECIPES, itemSets, fluidSets,
  itemById, fluidById, TOOLS, itemName, itemId, fluidName, fluidId,
  outItem, inItem, outFluid, inFluid, entryIds, typeName, typeId,
  candidates, fluidCandidates, pickRecipe, expand, wholePass, collect, newAcc,
  costOf, recipeCost, costReset, tierOf, tierOK, autoOK, isRecycle,
  outCountOf, fluidOutAmount, choiceKey, store, search,
  VOLT_NAMES, VOLT_VALUES, vtierOfEut, baseLevelOf, levelOf, effDur, effEut
};
})();
