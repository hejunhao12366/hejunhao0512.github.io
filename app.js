const storeKey = "mobile-ledger-state-v3";
const oldStoreKeys = ["mobile-ledger-state-v1"];
const createId = () => `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const clone = (value) => JSON.parse(JSON.stringify(value));

const DEBT_PALETTE = ["red", "blue", "mint", "purple", "yellow"];

const sampleState = {
  mode: "school",
  debtItems: [
    { id: "baitiao", name: "白条", color: "red", total: 2382.52, monthlyDue: 264.84, plan: [] },
    { id: "huabei", name: "花呗", color: "blue", total: 590.76, monthlyDue: 590.76, plan: [] },
  ],
  livingFee: 1500,
  installmentAmount: 590.76,
  installmentMonths: 3,
  installmentNote: "",
  customSplits: [],
  savingsGoal: null,
  savingsGoals: [],
  reservedAmount: 0,
  balances: {
    alipay: 321.86,
    wechat: 263.64,
    bank: 0,
    other: 0,
  },
  paydayDay: 12,
  holidayEndDate: "",
  holidayDays: 30,
  holidayStartDate: "",
  sync: {
    token: "",
    gistId: "",
    updatedAt: 0,
  },
  notes: [
    { id: createId(), date: "2026-04-24", text: "321.86 + 263.64 = 585.5，585/12 = 48.75" },
    { id: createId(), date: "2026-04-24", text: "省 300 -> 285/12 = 23.75" },
    { id: createId(), date: "2026-04-24", text: "944/30 = 31.46667" },
  ],
  dailyRecords: [],
};

let state = loadState();
let undoStack = [];
let redoStack = [];
let syncTimer;

let trendMonthOffset = 0; // 0 = current month, -1 = last month, etc.
let applyingCloudState = false;

const $ = (selector) => document.querySelector(selector);
const money = (value) => Number(value || 0).toFixed(2).replace(/\.?0+$/, "");

function loadState() {
  const saved = localStorage.getItem(storeKey);
  if (saved) {
    try {
      return normalizeState(JSON.parse(saved));
    } catch {
      return normalizeState(clone(sampleState));
    }
  }

  for (const key of oldStoreKeys) {
    const oldSaved = localStorage.getItem(key);
    if (!oldSaved) continue;
    try {
      return migrateOldState(JSON.parse(oldSaved));
    } catch {
      return normalizeState(clone(sampleState));
    }
  }

  return normalizeState(clone(sampleState));
}

function migrateOldState(oldState) {
  const baitiao = oldState.accounts?.find((account) => account.id === "baitiao") || oldState.accounts?.[0];
  const huabei = oldState.accounts?.find((account) => account.id === "huabei") || oldState.accounts?.[1];
  return normalizeState({
    ...clone(sampleState),
    debtItems: [
      { id: "baitiao", name: "白条", color: "red", total: Number(baitiao?.total || 2382.52), monthlyDue: Number(baitiao?.monthlyDue || oldState.currentBaitiaoDue || 264.84), plan: [] },
      { id: "huabei", name: "花呗", color: "blue", total: Number(huabei?.total || 590.76), monthlyDue: Number(huabei?.monthlyDue || huabei?.total || 590.76), plan: [] },
    ],
    livingFee: Number(oldState.budget || sampleState.livingFee),
    installmentAmount: Number(oldState.installmentTotal || sampleState.installmentAmount),
    installmentMonths: Number(oldState.periods || sampleState.installmentMonths),
  });
}

function normalizePlan(raw) {
  return Array.isArray(raw) ? raw.map(m => ({ month: String(m.month || ""), amount: Number(m.amount || 0), paid: Boolean(m.paid) })) : [];
}

function normalizeDebtItems(nextState) {
  // 新格式优先：debtItems 数组（可为空 = 用户删光了欠款）
  if (Array.isArray(nextState.debtItems)) {
    return nextState.debtItems.map((item, i) => ({
      id: String(item.id || createId()),
      name: String(item.name || `欠款${i + 1}`),
      // color 仅允许调色板白名单（会拼进 innerHTML）
      color: DEBT_PALETTE.includes(item.color) ? item.color : DEBT_PALETTE[i % DEBT_PALETTE.length],
      total: Number(item.total || 0),
      monthlyDue: Number(item.monthlyDue || 0),
      plan: normalizePlan(item.plan),
    }));
  }
  // 旧格式迁移：debts / monthlyRepay / repayPlan（固定白条+花呗）
  if (nextState.debts || nextState.monthlyRepay || nextState.repayPlan) {
    return [
      { id: "baitiao", name: "白条", color: "red" },
      { id: "huabei", name: "花呗", color: "blue" },
    ].map(({ id, name, color }) => ({
      id,
      name,
      color,
      total: Number(nextState.debts?.[id] || 0),
      monthlyDue: Number(nextState.monthlyRepay?.[id] || 0),
      plan: normalizePlan(nextState.repayPlan?.[id]),
    }));
  }
  // 全新安装 → 默认两项
  return clone(sampleState.debtItems);
}

// 旧字段镜像（debts/monthlyRepay/repayPlan）：新代码只读 debtItems；
// 镜像仅供尚未升级的旧设备拉取后不至清零白条/花呗
function legacyDebtMirrors(items) {
  const find = (id) => items.find((item) => item.id === id);
  const bt = find("baitiao");
  const hb = find("huabei");
  return {
    debts: { baitiao: bt ? bt.total : 0, huabei: hb ? hb.total : 0 },
    monthlyRepay: { baitiao: bt ? bt.monthlyDue : 0, huabei: hb ? hb.monthlyDue : 0 },
    repayPlan: { baitiao: bt ? clone(bt.plan) : [], huabei: hb ? clone(hb.plan) : [] },
  };
}

function normalizeSavingsGoal(raw) {
  // 对象才保留（null/缺失 = 没定目标）；金额归一化，不因 target=0 丢目标，避免误编辑丢数据
  if (!raw || typeof raw !== "object") return null;
  return {
    name: String(raw.name || "存钱目标"),
    target: Math.max(0, Number(raw.target || 0)),
    saved: Math.max(0, Number(raw.saved || 0)),
  };
}

function normalizeSavingsGoals(nextState) {
  if (Array.isArray(nextState.savingsGoals)) {
    return nextState.savingsGoals.map(normalizeSavingsGoal).filter(Boolean);
  }
  const single = normalizeSavingsGoal(nextState.savingsGoal);
  return single ? [single] : [];
}

function normalizeState(nextState) {
  const debtItems = normalizeDebtItems(nextState);
  const savingsGoals = normalizeSavingsGoals(nextState);
  return {
    mode: nextState.mode === "holiday" ? "holiday" : "school",
    debtItems,
    ...legacyDebtMirrors(debtItems),
    livingFee: Number(nextState.livingFee || 0),
    installmentAmount: Number(nextState.installmentAmount || 0),
    installmentMonths: Math.max(1, Number(nextState.installmentMonths || 1)),
    installmentNote: String(nextState.installmentNote || ""),
    customSplits: Array.isArray(nextState.customSplits) ? nextState.customSplits.map(s => ({
      id: String(s.id || createId()),
      label: String(s.label || ""),
      amount: Number(s.amount || 0),
      months: Math.max(1, Number(s.months || 1)),
    })) : [],
    savingsGoals,
    savingsGoal: savingsGoals[0] || null,
    reservedAmount: Math.max(0, Number(nextState.reservedAmount || 0)),
    balances: {
      alipay: Number(nextState.balances?.alipay || 0),
      wechat: Number(nextState.balances?.wechat || 0),
      bank: Number(nextState.balances?.bank || 0),
      other: Number(nextState.balances?.other || 0),
    },
    paydayDay: clampPayday(nextState.paydayDay || nextState.daysUntilLivingFee || 1),
    holidayEndDate: String(nextState.holidayEndDate || ""),
    holidayDays: Math.max(1, Math.round(Number(nextState.holidayDays) || 30)),
    holidayStartDate: String(nextState.holidayStartDate || ""),
    sync: {
      token: String(nextState.sync?.token || ""),
      gistId: String(nextState.sync?.gistId || ""),
      updatedAt: Number(nextState.sync?.updatedAt || 0),
    },
    notes: Array.isArray(nextState.notes) ? nextState.notes : [],
    dailyRecords: Array.isArray(nextState.dailyRecords) ? nextState.dailyRecords : [],
  };
}

function saveState({ upload = true, touch = true } = {}) {
  if (!applyingCloudState && touch) state.sync.updatedAt = Date.now();
  // 每次保存前刷新旧字段镜像，保证旧版本设备拉到的白条/花呗数据是最新的
  Object.assign(state, legacyDebtMirrors(state.debtItems));
  localStorage.setItem(storeKey, JSON.stringify(state));
  updateHistoryButtons();
  if (upload) queueCloudUpload();
}

function renderClock() {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  $("#nowText").textContent = formatter.format(now);
}

function renderAll() {
  renderClock();
  renderSyncSettings();
  renderMode();
  renderDashboard();
  renderForms();
  renderDailyRecords();
  renderHomeRecent();
  updateHistoryButtons();
}

function renderMode() {
  document.body.dataset.mode = state.mode;
  document.querySelectorAll(".mode-opt").forEach((opt) => {
    opt.classList.toggle("active", opt.dataset.mode === state.mode);
  });
}

function renderDashboard() {
  renderDebt();
  renderMonth();
  renderDaily();
  renderForecast();
  renderSavings();
}

function getRepayProgress(id) {
  // 已还进度 = 标记为 paid 的月份金额之和 ÷ 计划总额
  const item = state.debtItems.find((i) => i.id === id);
  const plan = item?.plan || [];
  if (plan.length === 0) return { percent: 0, paid: 0, total: 0 };
  const total = plan.reduce((s, m) => s + Number(m.amount || 0), 0);
  const paid = plan.filter(m => m.paid).reduce((s, m) => s + Number(m.amount || 0), 0);
  const percent = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0;
  return { percent, paid, total };
}

function renderDebt() {
  renderFormula("#debtFormula", "共", state.debtItems.map((item, i) => ({
    label: item.name,
    color: item.color,
    value: item.total,
    path: `debtItems.${i}.total`,
  })), { hideTotal: true });
  const debtTotalEl = $("#debtTotalValue");
  if (debtTotalEl) debtTotalEl.textContent = fmtMoney(state.debtItems.reduce((sum, item) => sum + Number(item.total || 0), 0));

  // 总进度 = 全部欠款还款计划的加权平均
  const totalPaid = state.debtItems.reduce((s, item) => s + getRepayProgress(item.id).paid, 0);
  const totalPlan = state.debtItems.reduce((s, item) => s + getRepayProgress(item.id).total, 0);
  const percent = totalPlan > 0 ? Math.min(100, Math.round((totalPaid / totalPlan) * 100)) : 0;

  const fill = $("#repayProgressFill");
  const pct = $("#repayProgressPercent");
  if (fill) fill.style.width = percent + "%";
  if (pct) pct.textContent = percent + "%";
  const amounts = $("#repayProgressAmounts");
  if (amounts) amounts.textContent = totalPlan > 0 ? `已还 ${fmtMoney(totalPaid)} · 共 ${fmtMoney(totalPlan)}` : "还没有还款计划，点下面按钮添加";

  renderDebtManage();
  renderRepayChart();
}

function renderMonth() {
  const normalRepay = state.debtItems.reduce((s, item) => s + Number(item.monthlyDue || 0), 0);

  renderFormula("#repayFormula", "", state.debtItems.map((item, i) => ({
    label: item.name,
    color: item.color,
    value: item.monthlyDue,
    path: `debtItems.${i}.monthlyDue`,
  })), { hideTotal: true });

  const dueEl = $("#debtMonthDueValue");
  if (dueEl) dueEl.textContent = fmtMoney(normalRepay);
  renderEditableText("#livingFeeText", state.livingFee, "livingFee");
  const leftEl = $("#normalLeftText");
  if (leftEl) leftEl.textContent = fmtMoney(state.livingFee - normalRepay);
}

function renderCustomSplits() {
  const container = $("#customSplitsContainer");
  if (!container) return;
  container.innerHTML = "";

  const splits = state.customSplits || [];
  splits.forEach((split) => {
    const perMonth = split.amount / split.months;
    const row = document.createElement("div");
    row.className = "balance-row custom-split-row";
    const labelText = split.label ? `- ${split.label}：` : "- 分期：";
    row.innerHTML = `
      <span class="split-label">${labelText}</span>
      <span>${money(state.livingFee)}</span>
      <span>-</span>
      <span class="tag purple">${money(perMonth)}</span>
      <span>=</span>
      <span class="tag mint">${money(state.livingFee - perMonth)}</span>
      <button class="split-delete" onclick="removeCustomSplit('${split.id}')" title="删除">✕</button>
    `;
    container.appendChild(row);
  });
}

function addCustomSplit() {
  const label = prompt("分期名称（可留空）：") || "";
  const amountStr = prompt("分期总金额：");
  if (!amountStr) return;
  const amount = Number(amountStr);
  if (isNaN(amount) || amount <= 0) { alert("金额无效"); return; }
  const monthsStr = prompt("分几期？", "1");
  const months = Math.max(1, Math.round(Number(monthsStr) || 1));

  state.customSplits = state.customSplits || [];
  state.customSplits.push({ id: createId(), label: label.trim(), amount, months });
  saveState();
  renderMonth();
}

function removeCustomSplit(id) {
  state.customSplits = (state.customSplits || []).filter(s => s.id !== id);
  saveState();
  renderMonth();
}

function addMonthToYM(ym, delta) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function getCurrentYM() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function formatYM(ym) {
  if (!ym) return "";
  const [y, m] = ym.split("-");
  return `${y}年${Number(m)}月`;
}

function ensurePlanMonth(id, month) {
  const item = state.debtItems.find((i) => i.id === id);
  if (!item) return null;
  item.plan = item.plan || [];
  let entry = item.plan.find(e => e.month === month);
  if (!entry) {
    entry = { month, amount: 0, paid: false };
    item.plan.push(entry);
    item.plan.sort((a, b) => a.month.localeCompare(b.month));
  }
  return entry;
}

// ── 自定义欠款：添加 / 改名 / 删除 ──
function addDebtItem() {
  const name = (prompt("欠款名称（如：美团、京东）：") || "").trim();
  if (!name) return;
  const amountStr = prompt("欠款总金额：", "0");
  if (amountStr === null) return;
  const total = Number(amountStr);
  if (isNaN(total) || total < 0) { alert("金额无效"); return; }
  rememberState();
  state.debtItems.push({
    id: createId(),
    name,
    color: DEBT_PALETTE[state.debtItems.length % DEBT_PALETTE.length],
    total,
    monthlyDue: 0,
    plan: [],
  });
  saveState();
  renderAll();
}

function renameDebtItem(id) {
  const item = state.debtItems.find((i) => i.id === id);
  if (!item) return;
  const name = (prompt("新的名称：", item.name) || "").trim();
  if (!name || name === item.name) return;
  rememberState();
  item.name = name;
  saveState();
  renderAll();
}

function removeDebtItem(id) {
  const item = state.debtItems.find((i) => i.id === id);
  if (!item) return;
  if (!confirm(`删除「${item.name}」？其还款计划也会一并删除。`)) return;
  rememberState();
  state.debtItems = state.debtItems.filter((i) => i.id !== id);
  saveState();
  renderAll();
}

function renderDebtManage() {
  const bar = $("#debtManageBar");
  if (!bar) return;
  bar.innerHTML = "";

  state.debtItems.forEach((item) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "debt-chip";
    chip.title = "点名字改名，点圆点换颜色";
    chip.innerHTML = `
      <span class="dot ${item.color}" title="换颜色"></span>
      <span class="debt-chip-name">${escapeHtml(item.name)}</span>
      <span class="debt-chip-x" role="button" title="删除">✕</span>
    `;
    chip.addEventListener("click", (e) => {
      if (e.target.classList.contains("debt-chip-x")) {
        e.stopPropagation();
        removeDebtItem(item.id);
      } else if (e.target.classList.contains("dot")) {
        toggleColorPicker(item.id);
      } else {
        renameDebtItem(item.id);
      }
    });
    bar.appendChild(chip);
  });

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "debt-chip debt-chip-add";
  addBtn.textContent = "＋ 添加欠款";
  addBtn.addEventListener("click", addDebtItem);
  bar.appendChild(addBtn);
  renderColorPicker();
}

let colorPickerItemId = null;

function toggleColorPicker(itemId) {
  colorPickerItemId = colorPickerItemId === itemId ? null : itemId;
  renderColorPicker();
}

function renderColorPicker() {
  const picker = $("#debtColorPicker");
  if (!picker) return;
  const item = state.debtItems.find(i => i.id === colorPickerItemId);
  if (!item) {
    picker.className = "debt-color-picker";
    picker.innerHTML = "";
    return;
  }
  picker.className = "debt-color-picker open";
  picker.innerHTML = `<span class="debt-color-picker-label">「${escapeHtml(item.name)}」的颜色</span>` +
    DEBT_PALETTE.map(c => `<button type="button" class="debt-swatch ${c}${c === item.color ? " selected" : ""}" data-color="${c}" aria-label="颜色 ${c}"></button>`).join("");
  picker.querySelectorAll(".debt-swatch").forEach(btn => {
    btn.addEventListener("click", () => {
      const target = state.debtItems.find(i => i.id === colorPickerItemId);
      if (target) target.color = btn.dataset.color;
      colorPickerItemId = null;
      saveState();
      renderAll();
    });
  });
}

function openRepayPlanModal() {
  const modal = $("#repayPlanModal");
  if (!modal) return;
  modal.classList.remove("hidden");
  document.body.style.overflow = "hidden";
  document.documentElement.style.overflow = "hidden";
  renderRepayPlanModal();
}

function closeRepayPlanModal() {
  const modal = $("#repayPlanModal");
  if (modal) modal.classList.add("hidden");
  document.body.style.overflow = "";
  document.documentElement.style.overflow = "";
}

function openAccountModal() {
  const modal = $("#accountModal");
  if (modal) modal.classList.remove("hidden");
  document.body.style.overflow = "hidden";
  document.documentElement.style.overflow = "hidden";
}

function closeAccountModal() {
  const modal = $("#accountModal");
  if (modal) modal.classList.add("hidden");
  document.body.style.overflow = "";
  document.documentElement.style.overflow = "";
}

// 点击遮罩关闭弹窗
document.addEventListener("click", (e) => {
  const overlay = $("#repayPlanModal");
  if (overlay && !overlay.classList.contains("hidden") && e.target === overlay) {
    closeRepayPlanModal();
  }
});

function renderRepayChart() {
  const wrap = $("#repayChart");
  if (!wrap) return;
  const currentYM = getCurrentYM();
  const months = [];
  for (let i = 0; i < 12; i++) months.push(addMonthToYM(currentYM, i));
  const perMonth = months.map(ym => {
    const segs = [];
    let total = 0;
    state.debtItems.forEach(item => {
      const entry = (item.plan || []).find(e => e.month === ym);
      const amount = entry ? Number(entry.amount || 0) : 0;
      if (amount > 0) {
        segs.push({ color: item.color, amount, paid: Boolean(entry.paid) });
        total += amount;
      }
    });
    return { ym, segs, total };
  });
  const maxTotal = Math.max(...perMonth.map(m => m.total), 0);
  if (maxTotal <= 0) {
    wrap.innerHTML = `<div class="plan-chart-empty">还没有还款计划，点上方「还款计划」填入每月金额后，这里会按月画出柱形图</div>`;
    return;
  }
  const fmtBar = (v) => v >= 100 ? String(Math.round(v)) : String(Math.round(v * 10) / 10);
  wrap.innerHTML = `
    <div class="plan-chart-bars">
      ${perMonth.map(({ ym, segs, total }) => `
      <div class="plan-bar-col${ym === currentYM ? " current" : ""}">
        <div class="plan-bar-value">${total > 0 ? (privacyMode ? "••••" : fmtBar(total)) : ""}</div>
        <div class="plan-bar-track">${segs.map(seg => `<div class="plan-bar-seg ${seg.color}${seg.paid ? " paid" : ""}" style="height:${Math.max(2, Math.round(seg.amount / maxTotal * 104))}px"></div>`).join("")}</div>
        <div class="plan-bar-label">${Number(ym.split("-")[1])}月</div>
      </div>`).join("")}
    </div>`;
}

const repayOpenSections = new Set();

function renderRepayPlanModal() {
  if (repayOpenSections.size === 0 && state.debtItems.length) repayOpenSections.add(state.debtItems[0].id);
  const currentYM = getCurrentYM();
  const sections = $("#repayPlanSections");
  if (!sections) return;
  sections.innerHTML = "";

  state.debtItems.forEach(({ id, name, color }) => {
    const section = document.createElement("div");
    section.className = "repay-plan-section" + (repayOpenSections.has(id) ? " open" : "");
    section.innerHTML = `
      <div class="repay-plan-title">
        <span class="dot ${color}"></span>${escapeHtml(name)}
        <span class="repay-plan-progress" id="planProgress_${id}"></span>
        <span class="repay-plan-chevron">›</span>
      </div>
      <div class="plan-rows" id="planRows_${id}"></div>
    `;
    sections.appendChild(section);
    section.querySelector(".repay-plan-title").addEventListener("click", () => {
      if (repayOpenSections.has(id)) repayOpenSections.delete(id);
      else repayOpenSections.add(id);
      section.classList.toggle("open", repayOpenSections.has(id));
    });

    const container = section.querySelector(".plan-rows");
    const plan = state.debtItems.find((i) => i.id === id).plan || [];
    // 展示：从当月起 12 个月
    const months = [];
    for (let i = 0; i < 12; i++) months.push(addMonthToYM(currentYM, i));

    const prog = getRepayProgress(id);
    const header = document.getElementById(`planProgress_${id}`);
    if (header) header.textContent = `${prog.paid.toFixed(2)} / ${prog.total.toFixed(2)}（${prog.percent}%）`;

    months.forEach(ym => {
      const entry = plan.find(e => e.month === ym) || { month: ym, amount: 0, paid: false };
      const isCurrent = ym === currentYM;
      const isPaid = Boolean(entry.paid);
      const row = document.createElement("div");
      row.className = "plan-row" + (isCurrent ? " current" : "") + (isPaid ? " paid" : "");
      row.innerHTML = `
        <span class="plan-month ${color}">${formatYM(ym)}${isCurrent ? " ·本月" : ""}</span>
        <input type="number" step="0.01" min="0" value="${entry.amount}" data-key="${id}" data-month="${ym}" class="plan-amount-input" placeholder="0" />
        <button type="button" class="plan-paid-toggle ${isPaid ? "done" : ""}" data-key="${id}" data-month="${ym}">${isPaid ? "✓已还" : "未还"}</button>
      `;
      container.appendChild(row);
    });
  });

  // 绑定金额输入
  document.querySelectorAll(".plan-amount-input").forEach(input => {
    input.addEventListener("change", (e) => {
      const k = e.target.dataset.key;
      const m = e.target.dataset.month;
      const val = Math.max(0, Number(e.target.value) || 0);
      const entry = ensurePlanMonth(k, m);
      if (!entry) return;
      entry.amount = val;
      saveState();
      renderDebt();
      // 更新进度显示但不全量重渲染（避免输入框失焦）
      const prog = getRepayProgress(k);
      const header = $(`#planProgress_${k}`);
      if (header) header.textContent = `${prog.paid.toFixed(2)} / ${prog.total.toFixed(2)}（${prog.percent}%）`;
    });
  });

  // 绑定"已还"切换
  document.querySelectorAll(".plan-paid-toggle").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const k = e.target.dataset.key;
      const m = e.target.dataset.month;
      const entry = ensurePlanMonth(k, m);
      if (!entry) return;
      entry.paid = !entry.paid;
      saveState();
      renderDebt();
      // 仅更新该行 + 进度，不全量重渲染
      e.target.textContent = entry.paid ? "✓已还" : "未还";
      e.target.classList.toggle("done", entry.paid);
      e.target.closest(".plan-row").classList.toggle("paid", entry.paid);
      const prog = getRepayProgress(k);
      const header = $(`#planProgress_${k}`);
      if (header) header.textContent = `${prog.paid.toFixed(2)} / ${prog.total.toFixed(2)}（${prog.percent}%）`;
    });
  });
}

function getReservedAmount() {
  return Math.max(0, Number(state.reservedAmount || 0));
}

function renderDaily() {
  const balanceItems = getBalanceItems();
  const totalBalance = getTotalBalance();
  const reserved = getReservedAmount();
  const usableBalance = Math.max(0, totalBalance - reserved);
  const days = getDivisorDays();
  const divisor = Math.max(1, days);
  const dailyAmount = usableBalance / divisor;

  renderBalanceCards(balanceItems);
  animateMoney($("#totalBalanceText"), totalBalance);
  animateInt($("#daysText"), days);
  $("#dailyFormulaText").textContent = reserved > 0
    ? `(${fmtMoney(totalBalance)} − ${fmtMoney(reserved)}) / ${divisor}`
    : `${fmtMoney(totalBalance)} / ${divisor}`;
  animateMoney($("#dailyCanUseText"), dailyAmount);
  const reservedEl = $("#reservedAmountText");
  if (reservedEl) {
    const editing = reservedEl.querySelector("input");
    // 编辑中（输入框有焦点）不打扰；提交后输入框已失焦，必须清掉换回金额文本，
    // 否则残留的旧输入框会挡住下一次编辑（填了不生效的真凶）
    if (!editing || document.activeElement !== editing) reservedEl.textContent = fmtMoney(reserved);
  }

  const highlight = document.querySelector(".daily-highlight");
  const isHoliday = state.mode === "holiday";
  // 假期模式：红色警示；在校模式：<30 时红色
  const shouldWarn = isHoliday || (dailyAmount > 0 && dailyAmount < 30);
  if (highlight) highlight.classList.toggle("warning", shouldWarn);

  if (isHoliday) {
    $("#dailyKicker").textContent = "假期";
    $("#dailyTitle").textContent = "我的生活费";
    $("#daysLabel").textContent = "假期剩余";
  } else {
    $("#dailyKicker").textContent = "今天";
    $("#dailyTitle").textContent = "我的生活费";
    $("#daysLabel").textContent = "距发生活费";
  }

  // 倒计时卡片：假期模式默认琥珀色（不依赖 urgent）
  const countdownCard = document.getElementById("countdownCard");
  if (countdownCard) {
    countdownCard.classList.toggle("holiday", isHoliday);
    countdownCard.classList.toggle("urgent", days <= 3);
  }
}

// ── 花完预警：用每日记录快照估算日均花销（只统计余额下降的区间，发钱/收入日不算花销）──
function getSpendForecast() {
  const records = (state.dailyRecords || [])
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));
  if (records.length < 3) return { ok: false, count: records.length };

  // 只看完整落在最近 8 天内的区间：跨界区间（起点在窗口外）整段剔除，
  // 否则一段十几天的余额落差会被算进近期日均，预测失真
  const cutoff = new Date();
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - 8);
  const cutoffStr = getLocalDateStr(cutoff);

  let spend = 0;
  let spendDays = 0;
  for (let i = 1; i < records.length; i++) {
    const prev = records[i - 1];
    const curr = records[i];
    if (prev.date <= cutoffStr) continue;
    const days = Math.round(
      (new Date(curr.date + "T00:00:00") - new Date(prev.date + "T00:00:00")) / 86400000
    );
    if (days <= 0) continue;
    const drop = Number(prev.totalBalance || 0) - Number(curr.totalBalance || 0);
    if (drop > 0) {
      spend += drop;
      spendDays += days;
    }
  }
  if (spendDays < 2 || spend <= 0) return { ok: false, count: records.length };

  const rate = spend / spendDays;
  const total = getTotalBalance();
  const runway = total > 0 ? total / rate : 0;
  return { ok: true, rate, runway };
}

function formatMonthDay(date) {
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

function renderForecast() {
  const body = $("#forecastBody");
  if (!body) return;
  const forecast = getSpendForecast();
  if (!forecast.ok) {
    body.innerHTML = `<p class="forecast-text">记录还不够预测：已有 ${forecast.count || 0} 天记录。每天晚上填完余额点「保存今日记录」，攒够 3 天以上、并且余额有下降，就能算出照现在的花法钱能撑到哪天。</p>`;
    const chartEl = $("#forecastChart");
    if (chartEl) chartEl.innerHTML = "";
    return;
  }

  const daysLeft = getDivisorDays();
  const total = getTotalBalance();
  const dailyBudget = daysLeft > 0 ? total / daysLeft : total;
  const targetDate = new Date();
  targetDate.setHours(0, 0, 0, 0);
  targetDate.setDate(targetDate.getDate() + daysLeft);
  const runoutDate = new Date();
  runoutDate.setHours(0, 0, 0, 0);
  runoutDate.setDate(runoutDate.getDate() + Math.floor(forecast.runway));
  const targetLabel = state.mode === "holiday" ? "假期结束" : "发生活费";
  const runwayText = forecast.runway >= 99 ? "99+" : Math.floor(forecast.runway);

  let badgeClass = "forecast-safe";
  let badgeText = "✓ 能撑到";
  let detail = `近几天日均花 ${fmtMoney(forecast.rate)}，照这个速度还能花 ${runwayText} 天（到 ${formatMonthDay(runoutDate)}），${targetLabel}是 ${formatMonthDay(targetDate)}，有富余，放心花。`;
  if (forecast.runway < daysLeft) {
    badgeClass = "forecast-danger";
    badgeText = "⚠ 会提前花完";
    detail = `近几天日均花 ${fmtMoney(forecast.rate)}，照这个速度只能撑 ${runwayText} 天，预计 ${formatMonthDay(runoutDate)} 就花完了，比${targetLabel}（${formatMonthDay(targetDate)}）早 ${Math.ceil(daysLeft - forecast.runway)} 天。从今天起每天最多花 ${fmtMoney(dailyBudget)}，日均要降 ${fmtMoney(forecast.rate - dailyBudget)} 才能撑到。`;
  } else if (forecast.runway < daysLeft + 2) {
    badgeClass = "forecast-warn";
    badgeText = "⚠ 刚好够";
    detail = `近几天日均花 ${fmtMoney(forecast.rate)}，照这个速度能撑 ${runwayText} 天（到 ${formatMonthDay(runoutDate)}），和${targetLabel}（${formatMonthDay(targetDate)}）几乎贴着，别再加额外开销就没事。`;
  }

  body.innerHTML = `
    <span class="badge forecast-badge ${badgeClass}">${badgeText}</span>
    <p class="forecast-text">${detail}</p>
  `;
  renderForecastChart(forecast, daysLeft, badgeClass);
}

// ── 花完预警图（v100 美化）：平滑实际曲线 + 切线式推算虚线 + 整数刻度 + 斜率标注 ──
// 数学感来源：实际余额画成平滑曲线，推算线像切线一样以日均斜率 k 从今天延出去直达 0
function renderForecastChart(forecast, daysLeft, badgeClass) {
  const container = $("#forecastChart");
  if (!container) return;
  const gridC = chartGridColors();

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayStr = getLocalDateStr(today);
  const dayMs = 86400000;
  const dateOf = (str) => new Date(str + "T00:00:00");
  const addDays = (base, n) => {
    const d = new Date(base);
    d.setDate(d.getDate() + n);
    return d;
  };
  const mdLabel = (d) => `${d.getMonth() + 1}/${d.getDate()}`;

  // 实际段：最近 8 天窗口内的记录（与 getSpendForecast 同一窗口口径）
  const cutoffStr = getLocalDateStr(addDays(today, -8));
  const actual = (state.dailyRecords || [])
    .filter((r) => r.date > cutoffStr && r.date <= todayStr)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));
  if (actual.length < 2) {
    container.innerHTML = "";
    return;
  }

  // 时间轴：从第一条实际记录到 max(发钱日, 预计花完日)，推算跨度封顶 45 天防图拉爆
  const startDate = dateOf(actual[0].date);
  const runwayDays = Math.min(45, Math.ceil(forecast.runway));
  const horizonDays = Math.max(daysLeft, runwayDays, 1);
  const endDate = addDays(today, horizonDays);
  const totalDays = Math.max(1, Math.round((endDate - startDate) / dayMs));

  const total = getTotalBalance();

  // Y 轴整数刻度：从步长表里选能把最大值盖住、且刻度数 ≤5 的最细步长
  const rawMax = Math.max(...actual.map((r) => Number(r.totalBalance || 0)), total);
  const steps = [10, 20, 25, 50, 100, 150, 200, 250, 500, 1000];
  const step = steps.find((st) => Math.ceil(rawMax / st) <= 5) || 1000;
  const maxV = Math.ceil(rawMax / step) * step || step;
  const ticks = [];
  for (let v = maxV; v >= 0; v -= step) ticks.push(v);

  const W = 320;
  const H = 176;
  const PAD_L = 40;
  const PAD_R = 14;
  const PAD_T = 18;
  const PAD_B = 26;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;
  const xFor = (date) => PAD_L + (Math.round((date - startDate) / dayMs) / totalDays) * plotW;
  const yFor = (v) => PAD_T + plotH - (v / maxV) * plotH;
  const zeroY = yFor(0);

  const projColor = badgeClass === "forecast-danger" ? "#E35D5B" : badgeClass === "forecast-warn" ? "#F09A26" : "#36B98A";
  const targetLabel = state.mode === "holiday" ? "假期结束" : "发钱日";

  let svg = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">`;
  svg += `<defs>
    <linearGradient id="fcArea" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${projColor}" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="${projColor}" stop-opacity="0"/>
    </linearGradient>
  </defs>`;

  // 网格 + 整数刻度（0 线加重）
  ticks.forEach((v) => {
    const y = yFor(v);
    const isZero = v === 0;
    svg += `<line x1="${PAD_L}" y1="${y.toFixed(1)}" x2="${W - PAD_R}" y2="${y.toFixed(1)}" stroke="${isZero ? gridC.gridStrong : gridC.grid}" stroke-width="1" ${isZero ? "" : 'stroke-dasharray="2 3"'}/>`;
    svg += `<text class="trend-axis-label" x="${PAD_L - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end">${v}</text>`;
  });

  // 发钱日竖线（紫）
  const paydayDate = addDays(today, daysLeft);
  const paydayX = xFor(paydayDate);
  svg += `<line x1="${paydayX.toFixed(1)}" y1="${PAD_T}" x2="${paydayX.toFixed(1)}" y2="${zeroY.toFixed(1)}" stroke="#1F8A70" stroke-width="1.2" stroke-dasharray="4 3" opacity="0.7"/>`;
  svg += `<text x="${Math.min(Math.max(paydayX, PAD_L + 24), W - PAD_R - 24).toFixed(1)}" y="${PAD_T - 6}" text-anchor="middle" fill="#1F8A70" font-size="9.5" font-weight="600">${targetLabel} ${mdLabel(paydayDate)}</text>`;

  // 预计花完竖线 + 标签（靠右缘时标签改放线内侧上方，避免与轴尾日期相撞）
  const showRunout = forecast.runway <= horizonDays;
  const runoutDate = addDays(today, Math.floor(forecast.runway));
  let runoutX = null;
  if (showRunout) {
    runoutX = xFor(runoutDate);
    svg += `<line x1="${runoutX.toFixed(1)}" y1="${PAD_T}" x2="${runoutX.toFixed(1)}" y2="${zeroY.toFixed(1)}" stroke="${projColor}" stroke-width="1.2" stroke-dasharray="2 3" opacity="0.65"/>`;
    const nearRight = runoutX > W - PAD_R - 44;
    const lx = nearRight ? runoutX - 4 : runoutX;
    const anchor = nearRight ? "end" : "middle";
    const ly = nearRight ? zeroY - 8 : zeroY + 22;
    svg += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${anchor}" fill="${projColor}" font-size="9.5" font-weight="600">预计花完 ${mdLabel(runoutDate)}</text>`;
  }

  // 坐标点
  const pts = actual.map((r) => ({ x: xFor(dateOf(r.date)), y: yFor(Number(r.totalBalance || 0)), value: Number(r.totalBalance || 0) }));
  const pNow = { x: xFor(today), y: yFor(total) };
  const projEndDays = Math.min(forecast.runway, horizonDays);
  const pEnd = { x: xFor(addDays(today, projEndDays)), y: yFor(Math.max(0, total - forecast.rate * projEndDays)) };

  // 平滑曲线（Catmull-Rom → 三次贝塞尔，与走势图同算法）
  function smoothPath(p) {
    if (p.length < 2) return "";
    let d = `M ${p[0].x.toFixed(1)} ${p[0].y.toFixed(1)}`;
    for (let i = 0; i < p.length - 1; i++) {
      const p0 = p[i - 1] || p[i];
      const p1 = p[i];
      const p2 = p[i + 1];
      const p3 = p[i + 2] || p2;
      const t = 0.18;
      const c1x = p1.x + (p2.x - p0.x) * t;
      const c1y = p1.y + (p2.y - p0.y) * t;
      const c2x = p2.x - (p3.x - p1.x) * t;
      const c2y = p2.y - (p3.y - p1.y) * t;
      d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
  }
  const linePath = smoothPath(pts);

  // 面积：实际曲线 + 推算线 一路压到 0 线，淡色填充收尾
  const areaPath = linePath +
    ` L ${pEnd.x.toFixed(1)} ${pEnd.y.toFixed(1)}` +
    ` L ${pEnd.x.toFixed(1)} ${zeroY.toFixed(1)}` +
    ` L ${pts[0].x.toFixed(1)} ${zeroY.toFixed(1)} Z`;
  svg += `<path d="${areaPath}" fill="url(#fcArea)"/>`;

  // 推算虚线（切线）
  svg += `<line x1="${pNow.x.toFixed(1)}" y1="${pNow.y.toFixed(1)}" x2="${pEnd.x.toFixed(1)}" y2="${pEnd.y.toFixed(1)}" stroke="${projColor}" stroke-width="2.2" stroke-dasharray="6 4" stroke-linecap="round"/>`;
  if (showRunout) {
    svg += `<circle cx="${pEnd.x.toFixed(1)}" cy="${pEnd.y.toFixed(1)}" r="3.5" fill="${projColor}"/>`;
  }

  // 斜率标注：沿推算线中点、顺线角度旋转，像函数图像上的 k 值
  const midX = (pNow.x + pEnd.x) / 2;
  const midY = (pNow.y + pEnd.y) / 2;
  const angle = Math.atan2(pEnd.y - pNow.y, pEnd.x - pNow.x) * 180 / Math.PI;
  if (pEnd.x - pNow.x > 90) {
    svg += `<text x="${midX.toFixed(1)}" y="${(midY - 9).toFixed(1)}" text-anchor="middle" fill="${projColor}" font-size="9.5" font-weight="600" opacity="0.9" transform="rotate(${angle.toFixed(1)} ${midX.toFixed(1)} ${(midY - 9).toFixed(1)})">k = −${money(forecast.rate)} 元/天</text>`;
  }

  // 实际平滑曲线 + 数据点
  svg += `<path d="${linePath}" fill="none" stroke="#36B98A" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
  pts.forEach((p, i) => {
    const isLast = i === pts.length - 1;
    if (isLast) {
      svg += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="7" fill="#36B98A" opacity="0.2"/>`;
      svg += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" fill="#36B98A"/>`;
      svg += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2" fill="#ffffff"/>`;
    } else {
      svg += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3" fill="${gridC.dotFill}" stroke="#36B98A" stroke-width="2"/>`;
    }
  });

  // X 轴标签：起始日 / 今天 / 结束日（花完标签在右缘内侧时省略结束日防撞）
  const xLabels = [
    { x: xFor(startDate), text: mdLabel(startDate) },
    { x: xFor(today), text: "今天" },
  ];
  if (!(showRunout && runoutX > W - PAD_R - 44)) {
    xLabels.push({ x: xFor(endDate), text: mdLabel(endDate) });
  }
  xLabels.forEach((l) => {
    svg += `<text class="trend-axis-label" x="${Math.min(Math.max(l.x, PAD_L), W - PAD_R).toFixed(1)}" y="${H - 12}" text-anchor="middle">${l.text}</text>`;
  });

  svg += `</svg>`;
  svg += `<div class="forecast-legend"><span class="fl-actual">━ 实际余额</span><span class="fl-proj">┄ 按日均 ${fmtMoney(forecast.rate)} 推算</span></div>`;
  container.innerHTML = svg;
}

// ── 存钱目标卡：多个目标竖排（方案 A），金额点选行内编辑，名称走 prompt ──
function renderSavings() {
  const body = $("#savingsBody");
  if (!body) return;
  const goals = Array.isArray(state.savingsGoals) ? state.savingsGoals : [];
  if (!goals.length) {
    body.innerHTML = `
      <p class="forecast-text">还没定目标。比如想攒钱买个平板，定个目标，每天晚上填余额时顺手把攒下的数更新一下就行。</p>
      <button class="repay-plan-btn" type="button" onclick="createSavingsGoal()">＋ 定个存钱目标</button>
    `;
    return;
  }

  const summary = goals.length > 1
    ? `<div class="savings-summary">共 ${goals.length} 个目标 · 已攒 ${fmtMoney(goals.reduce((sum, g) => sum + Number(g.saved || 0), 0))} · 总目标 ${fmtMoney(goals.reduce((sum, g) => sum + Number(g.target || 0), 0))}</div>`
    : "";
  body.innerHTML = summary + goals.map((goal, i) => {
    const target = Number(goal.target || 0);
    const saved = Number(goal.saved || 0);
    const percent = target > 0 ? Math.min(100, Math.round((saved / target) * 100)) : 0;
    const left = Math.max(0, target - saved);
    return `
    <div class="savings-goal">
      <div class="savings-head">
        <button class="savings-name" type="button" onclick="renameSavingsGoal(${i})" title="点击改名">${escapeHtml(goal.name)}</button>
        <button class="savings-del" type="button" onclick="removeSavingsGoal(${i})" title="删除目标">✕</button>
      </div>
      <div class="repay-progress-bar savings-bar">
        <div class="repay-progress-fill" style="width: ${percent}%"></div>
      </div>
      <div class="savings-figures">
        <span class="savings-saved editable-value" data-path="savingsGoals.${i}.saved">${fmtMoney(saved)}</span>
        <span class="savings-target">目标 <span class="editable-value" data-path="savingsGoals.${i}.target">${fmtMoney(target)}</span></span>
      </div>
      <div class="savings-left">${left > 0 ? `还差 <b>${fmtMoney(left)}</b> · 已完成 ${percent}%` : `已完成 ${percent}%`}</div>
      ${left > 0 ? `<div class="savings-quick">
        <button class="savings-quick-btn" type="button" onclick="quickSaveSavings(${i}, 10)">+10</button>
        <button class="savings-quick-btn" type="button" onclick="quickSaveSavings(${i}, 100)">+100</button>
        <button class="savings-quick-btn" type="button" onclick="quickSaveSavings(${i}, 200)">+200</button>
      </div>` : `<div class="note-pill">🎉 目标达成，钱攒够了！</div>`}
    </div>`;
  }).join("") + `
    <button class="repay-plan-btn savings-add-btn" type="button" onclick="createSavingsGoal()">＋ 定个存钱目标</button>
  `;
}

function createSavingsGoal() {
  const name = (prompt("存钱目标名称（如：买平板）：") || "").trim();
  if (!name) return;
  const targetStr = prompt("目标金额：", "0");
  if (targetStr === null) return;
  const target = Number(targetStr);
  if (isNaN(target) || target <= 0) { alert("金额无效"); return; }
  rememberState();
  if (!Array.isArray(state.savingsGoals)) state.savingsGoals = [];
  state.savingsGoals.push({ name, target, saved: 0 });
  state.savingsGoal = state.savingsGoals[0] || null;
  saveState();
  renderAll();
}

function renameSavingsGoal(index) {
  const goal = (state.savingsGoals || [])[index];
  if (!goal) return;
  const name = (prompt("新的名称：", goal.name) || "").trim();
  if (!name || name === goal.name) return;
  rememberState();
  goal.name = name;
  saveState();
  renderAll();
}

function removeSavingsGoal(index) {
  const goal = (state.savingsGoals || [])[index];
  if (!goal) return;
  if (!confirm(`删除存钱目标「${goal.name}」？`)) return;
  rememberState();
  state.savingsGoals.splice(index, 1);
  state.savingsGoal = state.savingsGoals[0] || null;
  saveState();
  renderAll();
}

function quickSaveSavings(index, amount) {
  const goal = (state.savingsGoals || [])[index];
  if (!goal) return;
  rememberState();
  goal.saved = Math.round((Number(goal.saved || 0) + amount) * 100) / 100;
  state.savingsGoal = state.savingsGoals[0] || null;
  saveState();
  renderAll();
}

function getDivisorDays() {
  if (state.mode === "holiday") {
    // 优先用结束日期计算剩余天数（日历选日期）；旧数据无结束日期时退回天数倒推
    if (state.holidayEndDate) {
      const end = new Date(state.holidayEndDate + "T00:00:00");
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const remaining = Math.round((end - today) / 86400000);
      return Math.max(0, remaining);
    }
    if (!state.holidayStartDate) return state.holidayDays;
    const start = new Date(state.holidayStartDate + "T00:00:00");
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const elapsed = Math.floor((today - start) / 86400000);
    return Math.max(0, state.holidayDays - elapsed);
  }
  return getDaysUntilLivingFee();
}

function getDaysUntilLivingFee() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const payday = getPaydayDate(now.getFullYear(), now.getMonth(), state.paydayDay);
  const target = payday >= today ? payday : getPaydayDate(now.getFullYear(), now.getMonth() + 1, state.paydayDay);
  return Math.max(0, Math.round((target - today) / 86_400_000));
}

function getPaydayDate(year, month, day) {
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(clampPayday(day), lastDay));
}

function clampPayday(value) {
  return Math.min(31, Math.max(1, Math.round(Number(value || 1))));
}

function renderBalanceCards(items) {
  const container = $("#balanceCards");
  container.innerHTML = "";

  items.forEach((item) => {
    const card = document.createElement("div");
    card.className = "balance-card";
    card.innerHTML = `
      <span class="balance-card-label">${item.label}</span>
      <span class="tag ${item.color} editable-value" data-path="${item.path}">${fmtMoney(item.value)}</span>
    `;
    container.append(card);
  });
}

function getBalanceItems() {
  return [
    { label: "支付宝", color: "blue", value: state.balances.alipay, path: "balances.alipay" },
    { label: "微信", color: "mint", value: state.balances.wechat, path: "balances.wechat" },
    { label: "银行卡", color: "purple", value: state.balances.bank, path: "balances.bank" },
    { label: "其他", color: "red", value: state.balances.other, path: "balances.other" },
  ];
}

function getTotalBalance() {
  return Object.values(state.balances).reduce((sum, value) => sum + Number(value || 0), 0);
}

function renderFormula(selector, label, items, options = {}) {
  const formula = $(selector);
  formula.innerHTML = "";

  const labelElement = document.createElement("span");
  labelElement.className = "formula-label";
  labelElement.textContent = label;
  formula.append(labelElement);

  const expression = document.createElement("div");
  expression.className = "formula-main";

  items.forEach((item, index) => {
    if (index > 0) expression.append(textSpan("+"));
    const value = document.createElement("span");
    value.className = `tag ${item.color}${item.path ? " editable-value" : ""}`;
    value.textContent = fmtMoney(item.value);
    if (item.path) value.dataset.path = item.path;
    if (item.label) {
      // 名称+金额成组（.formula-group），公式换行时不会被拆散
      const group = document.createElement("span");
      group.className = "formula-group";
      const itemLabel = document.createElement("span");
      itemLabel.className = "formula-item-label";
      itemLabel.textContent = item.label;
      group.append(itemLabel, value);
      expression.append(group);
    } else {
      expression.append(value);
    }
  });

  if (!options.hideTotal) {
    expression.append(textSpan("="));
    const total = document.createElement("span");
    total.className = "tag purple";
    total.textContent = fmtMoney(items.reduce((sum, item) => sum + Number(item.value || 0), 0));
    expression.append(total);
  }
  formula.append(expression);
}

function renderEditableText(selector, value, path, integer = false) {
  const element = $(selector);
  element.textContent = integer ? Math.round(Number(value || 0)) : fmtMoney(value);
  element.classList.add("editable-value");
  element.dataset.path = path;
  element.dataset.integer = integer ? "true" : "false";
}

function textSpan(value) {
  const span = document.createElement("span");
  span.textContent = value;
  return span;
}

function renderForms() {
  const set = (sel, val) => { const el = $(sel); if (el) el.value = val; };
  // 每月发生活费日：直接填数字（几号）
  set("#paydayDayInput", state.paydayDay);
  set("#holidayEndDateInput", state.holidayEndDate);
}

function syncDebtForm({ remember = true } = {}) {
  if (remember) rememberState();
  // 每月发生活费日：直接读数字（几号）
  const pdValue = Number($("#paydayDayInput")?.value);
  if (!Number.isNaN(pdValue) && pdValue > 0) state.paydayDay = clampPayday(pdValue);
  // 假期结束日期（日历选择）
  const endValue = ($("#holidayEndDateInput")?.value || "").trim();
  if (endValue) {
    state.holidayEndDate = endValue;
  }
}

function autoSaveFromForm(formSelector, sync) {
  let timer;
  $(formSelector).addEventListener("input", (event) => {
    if (!event.target.matches("input, textarea")) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      sync({ remember: true });
      saveState();
      renderDashboard();
    }, 350);
  });
}

function renderHomeRecent() {
  const wrap = $("#homeRecentList");
  if (!wrap) return;
  const records = state.dailyRecords.slice().sort((a, b) => b.date.localeCompare(a.date));
  if (!records.length) {
    wrap.innerHTML = `<div class="empty-state">还没有记录。今晚填完余额点「保存今日记录」，最近几天的余额变化会显示在这里。</div>`;
    return;
  }
  wrap.innerHTML = records.slice(0, 4).map((r, i) => {
    const prev = records[i + 1];
    let delta = "";
    if (prev) {
      const d = Math.round((Number(r.totalBalance || 0) - Number(prev.totalBalance || 0)) * 100) / 100;
      if (d > 0) delta = `<div class="recent-delta up">+${fmtMoney(d)}</div>`;
      else if (d < 0) delta = `<div class="recent-delta down">-${fmtMoney(-d)}</div>`;
      else delta = `<div class="recent-delta flat">与昨日持平</div>`;
    }
    return `<div class="recent-row">
      <div>
        <div class="recent-date">${formatRecordDate(r.date)}</div>
        <div class="recent-sub">每天可用 ${fmtMoney(r.dailyCanUse)} · ${r.mode === "holiday" ? "假期" : "在校"}</div>
      </div>
      <div class="recent-side">
        <div class="recent-total">${fmtMoney(r.totalBalance)}</div>
        ${delta}
      </div>
    </div>`;
  }).join("");
}

function renderMonthStats(records) {
  const wrap = $("#monthStats");
  if (!wrap) return;
  const ym = getLocalDateStr(new Date()).slice(0, 7);
  const monthRecords = records.filter((r) => r.date.startsWith(ym));
  if (!monthRecords.length) {
    wrap.innerHTML = `<div class="empty-state">本月还没有记录。今晚保存一条，这里会汇总本月的变化。</div>`;
    return;
  }
  const latest = monthRecords[0];
  const earliest = monthRecords[monthRecords.length - 1];
  const change = Math.round((Number(latest.totalBalance || 0) - Number(earliest.totalBalance || 0)) * 100) / 100;
  const avgDaily = monthRecords.reduce((sum, r) => sum + Number(r.dailyCanUse || 0), 0) / monthRecords.length;
  const changeHtml = monthRecords.length < 2
    ? `<div class="stat-value">—</div>`
    : change > 0
      ? `<div class="stat-value up">+${fmtMoney(change)}</div>`
      : change < 0
        ? `<div class="stat-value down">-${fmtMoney(-change)}</div>`
        : `<div class="stat-value">持平</div>`;
  wrap.innerHTML = `
    <div class="stat-cell"><div class="stat-value">${monthRecords.length}</div><div class="stat-label">记录天数</div></div>
    <div class="stat-cell">${changeHtml}<div class="stat-label">本月余额变化</div></div>
    <div class="stat-cell"><div class="stat-value">${fmtMoney(avgDaily)}</div><div class="stat-label">平均每日可用</div></div>`;
}

function renderDailyRecords() {
  const recordsList = $("#dailyRecordsList");
  if (!recordsList) return;

  const records = state.dailyRecords.slice().sort((a, b) => b.date.localeCompare(a.date));
  renderMonthStats(records);
  $("#recordSummary").innerHTML = records.length
    ? `<span class="tag mint">${records.length}</span><span>条记录</span><span class="tag purple">最新 ${money(records[0].totalBalance)}</span>`
    : `<span>还没有保存记录</span>`;

  recordsList.innerHTML = "";
  if (!records.length) {
    recordsList.innerHTML = `<div class="empty-state">在计算界面点"保存今日记录"，这里会保留每天的总可用余额。</div>`;
    renderTrendChartForMonth();
    renderMonthlyReport([]);
    return;
  }

  // Group by month (YYYY-MM)
  const groups = {};
  records.forEach((r) => {
    const ym = r.date.slice(0, 7);
    if (!groups[ym]) groups[ym] = [];
    groups[ym].push(r);
  });

  // Render each month group as a collapsible section
  const sortedMonths = Object.keys(groups).sort((a, b) => b.localeCompare(a));
  sortedMonths.forEach((ym) => {
    const monthRecords = groups[ym];
    const [, m] = ym.split("-");
    const monthLabel = `${Number(m)}月`;

    const group = document.createElement("div");
    group.className = "record-month-group";
    group.innerHTML = `
      <button class="record-month-header" type="button" data-month="${ym}">
        <span class="record-month-title">${ym.slice(0,4)}年${monthLabel}</span>
        <span class="record-month-count">${monthRecords.length} 条</span>
        <span class="record-month-arrow">▾</span>
      </button>
      <div class="record-month-body"></div>
    `;

    const body = group.querySelector(".record-month-body");
    monthRecords.forEach((record) => {
      const card = document.createElement("article");
      card.className = "record-card";
      const modeTag = record.mode === "holiday"
        ? '<span class="tag yellow">假期</span>'
        : '<span class="tag blue">在校</span>';
      const subText = record.mode === "holiday" ? "假期剩余" : "距发生活费";
      card.innerHTML = `
        <div class="record-head">
          <div>
            <div class="record-date">${formatRecordDate(record.date)}${record.time ? ` <span class="record-time">${record.time}</span>` : ""} ${modeTag}</div>
            <div class="record-sub">${subText} ${record.daysUntilLivingFee} 天，每天可用</div>
          </div>
          <button class="delete-record" type="button" aria-label="删除记录" data-id="${record.id}">×</button>
        </div>
        <div class="record-main">
          <span class="tag mint">${money(record.dailyCanUse)}</span>
          <span class="record-formula">${money(record.totalBalance)} / ${record.daysUntilLivingFee}</span>
        </div>
        <div class="record-grid">
          <span>支付宝 ${money(record.balances.alipay)}</span>
          <span>微信 ${money(record.balances.wechat)}</span>
          <span>银行卡 ${money(record.balances.bank)}</span>
          <span>其他 ${money(record.balances.other)}</span>
        </div>
      `;
      body.append(card);
    });

    // Collapse by default (except current month)
    const nowYM = getCurrentYM();
    if (ym !== nowYM) {
      group.querySelector(".record-month-body").style.display = "none";
      group.querySelector(".record-month-arrow").textContent = "▸";
    }

    recordsList.append(group);
  });

  renderTrendChartForMonth();
  renderMonthlyReport(records);
}

// ── Trend chart month filtering ──
function getTrendMonth() {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() + trendMonthOffset, 1);
  return { year: d.getFullYear(), month: d.getMonth(), ym: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` };
}

function renderTrendChartForMonth() {
  const tm = getTrendMonth();
  const allRecords = state.dailyRecords.slice();
  const monthRecords = allRecords
    .filter((r) => r.date.startsWith(tm.ym))
    .sort((a, b) => a.date.localeCompare(b.date));

  // Update label
  const label = $("#trendMonthLabel");
  if (label) label.textContent = `${tm.year}年${tm.month + 1}月`;

  // Disable nav at boundaries
  const oldestYM = allRecords.length ? allRecords.reduce((min, r) => r.date.slice(0, 7) < min ? r.date.slice(0, 7) : min, "9999-99") : tm.ym;
  const nowYM = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;
  const prevBtn = $("#trendMonthPrev");
  const nextBtn = $("#trendMonthNext");
  if (prevBtn) prevBtn.disabled = tm.ym <= oldestYM;
  if (nextBtn) nextBtn.disabled = tm.ym >= nowYM;

  if (monthRecords.length < 2) {
    // Not enough data for this month — show fallback
    const container = $("#trendChart");
    if (container) {
      container.innerHTML = `<div class="trend-empty">${monthRecords.length === 0 ? "本月无记录" : "本月仅 1 条记录，需 2 条以上"}</div>`;
    }
    return;
  }

  renderTrendChart(monthRecords);
}

function renderSyncSettings() {
  const status = $("#syncStatus");
  const loggedOut = $("#authLoggedOut");
  const loggedIn = $("#authLoggedIn");
  const headName = $("#accountHeadName");
  const headSub = $("#accountHeadSub");
  if (sbUser) {
    if (loggedOut) loggedOut.style.display = "none";
    if (loggedIn) loggedIn.style.display = "";
    const emailEl = $("#accountEmailText");
    if (emailEl) emailEl.textContent = sbUser.email || "";
    if (headName) headName.textContent = sbUser.email || "已登录";
    if (headSub) headSub.textContent = "账号同步 · 已登录";
    if (status) {
      status.textContent = `本机 ${formatSyncTime(state.sync.updatedAt)}`;
      status.classList.add("connected");
    }
  } else {
    if (loggedOut) loggedOut.style.display = "";
    if (loggedIn) loggedIn.style.display = "none";
    if (headName) headName.textContent = "未登录";
    if (headSub) headSub.textContent = "登录后，数据自动同步到云端";
    if (status) {
      status.textContent = "未登录";
      status.classList.remove("connected");
    }
  }
}

function formatSyncTime(timestamp) {
  if (!timestamp) return "未保存";
  const date = new Date(timestamp);
  return `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function formatRecordDate(date) {
  const [, month, day] = date.split("-");
  return `${Number(month)}月${Number(day)}日`;
}

// 本地日期 YYYY-MM-DD（toISOString 是 UTC，凌晨保存会差一天）
function getLocalDateStr(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// 本地时间 HH:MM:SS（记录保存时刻）
function getLocalTimeStr(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  })[char]);
}

// ── P2: Trend chart (pure SVG, zero dependencies) ──
function renderTrendChart(records) {
  const container = $("#trendChart");
  if (!container) return;
  const gridC = chartGridColors();

  // records are sorted desc; we need asc for the chart
  const sorted = records.slice().sort((a, b) => a.date.localeCompare(b.date));

  if (sorted.length < 2) {
    container.innerHTML = `<div class="trend-empty">保存 2 条以上记录即可显示余额走势</div>`;
    return;
  }

  const W = 320;
  const H = 150;
  const PAD_L = 46;
  const PAD_R = 14;
  const PAD_T = 14;
  const PAD_B = 26;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const values = sorted.map((r) => r.totalBalance);
  const dataMin = Math.min(...values);
  const dataMax = Math.max(...values);
  // Add 8% padding so line doesn't touch edges
  const minV = Math.min(dataMin - (dataMax - dataMin) * 0.08, 0);
  const maxV = dataMax + (dataMax - dataMin) * 0.08 || dataMax + 1;
  const range = maxV - minV || 1;

  const n = sorted.length;
  const xStep = n > 1 ? plotW / (n - 1) : 0;
  const points = sorted.map((r, i) => {
    const x = PAD_L + i * xStep;
    const y = PAD_T + plotH - ((r.totalBalance - minV) / range) * plotH;
    return { x, y, date: r.date, value: r.totalBalance };
  });

  // Smooth curve using Catmull-Rom → cubic bezier
  function smoothPath(pts) {
    if (pts.length < 2) return "";
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] || p2;
      const t = 0.18; // tension: lower = smoother
      const c1x = p1.x + (p2.x - p0.x) * t;
      const c1y = p1.y + (p2.y - p0.y) * t;
      const c2x = p2.x - (p3.x - p1.x) * t;
      const c2y = p2.y - (p3.y - p1.y) * t;
      d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
  }

  const linePath = smoothPath(points);
  const areaPath = linePath +
    ` L ${points[n - 1].x.toFixed(1)} ${(PAD_T + plotH).toFixed(1)}` +
    ` L ${points[0].x.toFixed(1)} ${(PAD_T + plotH).toFixed(1)} Z`;

  // Grid lines (4 horizontal)
  const gridLines = [];
  for (let g = 0; g <= 3; g++) {
    const y = PAD_T + (plotH / 3) * g;
    const val = maxV - (range / 3) * g;
    gridLines.push({ y, label: money(val), val });
  }

  // X-axis labels (first, middle, last)
  const xLabels = [];
  if (n <= 4) {
    points.forEach((p) => {
      const [, , d] = p.date.split("-");
      xLabels.push({ x: p.x, text: String(Number(d)) });
    });
  } else {
    [points[0], points[Math.floor((n - 1) / 2)], points[n - 1]].forEach((p) => {
      const [, , d] = p.date.split("-");
      xLabels.push({ x: p.x, text: String(Number(d)) });
    });
  }

  // Determine color based on trend (up=mint, down=red, flat=mint)
  const trend = points[n - 1].value - points[0].value;
  const lineColor = trend < -0.01 ? "#E35D5B" : "#36B98A";
  const glowColor = trend < -0.01 ? "rgba(255,59,48,0.30)" : "rgba(52,199,89,0.30)";

  let svg = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">`;
  svg += `<defs>
    <linearGradient id="trendArea" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${lineColor}" stop-opacity="0.28"/>
      <stop offset="60%" stop-color="${lineColor}" stop-opacity="0.08"/>
      <stop offset="100%" stop-color="${lineColor}" stop-opacity="0"/>
    </linearGradient>
    <filter id="trendGlow" x="-20%" y="-50%" width="140%" height="200%">
      <feGaussianBlur stdDeviation="2.5" result="blur"/>
      <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>`;

  // Grid
  gridLines.forEach((g) => {
    svg += `<line x1="${PAD_L}" y1="${g.y.toFixed(1)}" x2="${W - PAD_R}" y2="${g.y.toFixed(1)}" stroke="${gridC.grid}" stroke-width="1" stroke-dasharray="2 3"/>`;
    svg += `<text class="trend-axis-label" x="${PAD_L - 6}" y="${(g.y + 3).toFixed(1)}" text-anchor="end">${g.label}</text>`;
  });

  // Area fill
  svg += `<path d="${areaPath}" fill="url(#trendArea)"/>`;

  // Glow line (behind main line)
  svg += `<path d="${linePath}" fill="none" stroke="${glowColor}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round" filter="url(#trendGlow)"/>`;

  // Main line with draw-in animation
  svg += `<path d="${linePath}" fill="none" stroke="${lineColor}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;

  // Dots with pulse on last point
  points.forEach((p, i) => {
    const isLast = i === n - 1;
    if (isLast) {
      svg += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="7" fill="${lineColor}" opacity="0.2"/>`;
      svg += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" fill="${lineColor}"/>`;
      svg += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2" fill="#ffffff"/>`;
    } else {
      svg += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.5" fill="${gridC.dotFill}" stroke="${lineColor}" stroke-width="2"/>`;
    }
  });

  // Last value label badge
  const lastP = points[n - 1];
  const badgeY = lastP.y < 30 ? lastP.y + 20 : lastP.y - 12;
  svg += `<text x="${lastP.x.toFixed(1)}" y="${badgeY.toFixed(1)}" text-anchor="middle" fill="${lineColor}" font-size="11" font-weight="700">${money(lastP.value)}</text>`;

  // X-axis labels
  xLabels.forEach((l) => {
    svg += `<text class="trend-axis-label" x="${l.x.toFixed(1)}" y="${H - 6}" text-anchor="middle">${l.text}</text>`;
  });

  svg += `</svg>`;
  container.innerHTML = svg;
}

// ── P2: Monthly report ──
function renderMonthlyReport(records) {
  const container = $("#monthlyReport");
  const label = $("#reportMonthLabel");
  if (!container) return;

  const now = new Date();
  const yearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const monthRecords = records.filter((r) => r.date.startsWith(yearMonth));

  if (label) {
    const [, m] = yearMonth.split("-");
    label.textContent = `${Number(m)}月`;
  }

  if (!monthRecords.length) {
    container.innerHTML = `<div class="trend-empty">本月还没有记录</div>`;
    return;
  }

  const dailyAmounts = monthRecords.map((r) => r.dailyCanUse);
  const totalBalances = monthRecords.map((r) => r.totalBalance);
  const avgDaily = dailyAmounts.reduce((s, v) => s + v, 0) / dailyAmounts.length;
  const maxBalance = Math.max(...totalBalances);
  const minBalance = Math.min(...totalBalances);
  const firstBalance = monthRecords.slice().sort((a, b) => a.date.localeCompare(b.date))[0].totalBalance;
  const lastBalance = monthRecords.slice().sort((a, b) => b.date.localeCompare(a.date))[0].totalBalance;
  const change = lastBalance - firstBalance;

  container.innerHTML = `
    <div class="report-grid">
      <div class="report-item">
        <div class="report-item-label">本月记录</div>
        <div class="report-item-value mint">${monthRecords.length}<span style="font-size:14px;color:var(--muted)"> 条</span></div>
      </div>
      <div class="report-item">
        <div class="report-item-label">平均每天可用</div>
        <div class="report-item-value blue">${money(avgDaily)}</div>
      </div>
      <div class="report-item">
        <div class="report-item-label">余额变化</div>
        <div class="report-item-value ${change >= 0 ? "mint" : "red"}">${change >= 0 ? "+" : ""}${money(change)}</div>
        <div class="report-item-sub">${money(firstBalance)} → ${money(lastBalance)}</div>
      </div>
      <div class="report-item">
        <div class="report-item-label">最高 / 最低</div>
        <div class="report-item-value yellow">${money(maxBalance)}<span style="font-size:14px;color:var(--muted)"> / ${money(minBalance)}</span></div>
      </div>
    </div>
  `;
}

$("#debtForm").addEventListener("submit", (event) => {
  event.preventDefault();
  syncDebtForm();
  saveState();
  renderAll();
});

$("#reservedRow")?.addEventListener("click", (event) => {
  if (event.target.classList.contains("inline-number-input")) return;
  const amountEl = $("#reservedAmountText");
  if (!amountEl) return;
  const existing = amountEl.querySelector("input");
  if (existing && document.activeElement === existing) return;
  // 阻止冒泡到 document 的「点外面提交」逻辑，否则刚打开的输入框会被立刻提交关掉
  event.stopPropagation();
  startInlineEdit(amountEl);
});

$("#saveDailyRecordButton").addEventListener("click", () => {
  rememberState();
  const now = new Date();
  const today = getLocalDateStr(now);
  const totalBalance = getTotalBalance();
  const days = getDivisorDays();
  const divisor = Math.max(1, days);
  const record = {
    id: createId(),
    date: today,
    time: getLocalTimeStr(now),
    mode: state.mode,
    totalBalance,
    daysUntilLivingFee: days,
    dailyCanUse: Math.max(0, totalBalance - getReservedAmount()) / divisor,
    reservedAmount: getReservedAmount(),
    balances: clone(state.balances),
  };

  const existingIndex = state.dailyRecords.findIndex((item) => item.date === today);
  if (existingIndex >= 0) {
    record.id = state.dailyRecords[existingIndex].id;
    state.dailyRecords[existingIndex] = record;
  } else {
    state.dailyRecords.push(record);
  }

  saveState();
  renderDailyRecords();
  switchView("recordsView");
});

$("#dailyRecordsList").addEventListener("click", (event) => {
  // Toggle month group
  const header = event.target.closest(".record-month-header");
  if (header) {
    const body = header.nextElementSibling;
    const arrow = header.querySelector(".record-month-arrow");
    const isHidden = body.style.display === "none";
    body.style.display = isHidden ? "" : "none";
    arrow.textContent = isHidden ? "▾" : "▸";
    return;
  }

  // Delete record
  const button = event.target.closest(".delete-record");
  if (!button) return;

  rememberState();
  state.dailyRecords = state.dailyRecords.filter((record) => record.id !== button.dataset.id);
  saveState();
  renderDailyRecords();
});

$("#clearRecordsButton").addEventListener("click", () => {
  if (!window.confirm("确定清空所有记录？")) return;
  rememberState();
  state.dailyRecords = [];
  saveState();
  renderDailyRecords();
});

document.querySelectorAll(".nav-item").forEach((button) => {
  button.addEventListener("click", () => {
    switchView(button.dataset.view);
  });
});

document.querySelectorAll("[data-goto]").forEach((button) => {
  button.addEventListener("click", () => {
    switchView(button.dataset.goto);
  });
});

const shortcutSaveBtn = $("#shortcutSaveBtn");
if (shortcutSaveBtn) {
  shortcutSaveBtn.addEventListener("click", () => {
    const saveBtn = $("#saveDailyRecordButton");
    if (saveBtn) saveBtn.click();
  });
}

// ── Trend month navigation ──
$("#trendMonthPrev")?.addEventListener("click", () => {
  trendMonthOffset--;
  renderTrendChartForMonth();
});
$("#trendMonthNext")?.addEventListener("click", () => {
  trendMonthOffset++;
  renderTrendChartForMonth();
});

document.querySelectorAll(".theme-opt").forEach((button) => {
  button.addEventListener("click", () => {
    if (themeMode === button.dataset.themeOpt) return;
    applyTheme(button.dataset.themeOpt);
  });
});

document.querySelectorAll(".mode-opt").forEach((button) => {
  button.addEventListener("click", () => {
    if (state.mode === button.dataset.mode) return;
    rememberState();
    state.mode = button.dataset.mode;
    if (state.mode === "holiday" && !state.holidayStartDate) {
      state.holidayStartDate = getLocalDateStr();
    }
    if (state.mode === "holiday" && !state.holidayEndDate) {
      // 默认假期结束日期 = 今天 + holidayDays 天（旧数据兼容）
      const d = new Date();
      d.setDate(d.getDate() + state.holidayDays);
      state.holidayEndDate = getLocalDateStr(d);
    }
    saveState();
    renderAll();
  });
});

function switchView(viewId) {
  if (organizingView && viewId !== organizingView.id) exitOrganize(true);
  const current = document.querySelector(".app-view.active");
  const next = document.getElementById(viewId);
  if (next === current || !next) return;
  document.body.dataset.view = viewId; // 控制 topbar 模式切换只在计算页显示

  next.classList.add("active");
  current?.classList.remove("active");
  staggerCards(next);

  // nav 高亮：全部清除后重新标记（防御性遍历，确保目标 tab 一定带上 active）
  const navBtns = document.querySelectorAll(".nav-item");
  navBtns.forEach((item) => { item.classList.remove("active"); });
  const target = Array.from(navBtns).find((b) => b.dataset.view === viewId);
  if (target) target.classList.add("active");
}

autoSaveFromForm("#debtForm", syncDebtForm);

document.addEventListener("DOMContentLoaded", () => {
  $("#loginButton")?.addEventListener("click", async () => {
    await sbSignIn();
  });

  $("#signupButton")?.addEventListener("click", async () => {
    await sbSignUp();
  });

  $("#forgotPasswordButton")?.addEventListener("click", async () => {
    await sbResetPassword();
  });

  $("#logoutButton")?.addEventListener("click", async () => {
    await sbSignOut();
  });

  $("#setNewPasswordButton")?.addEventListener("click", async () => {
    await sbSetNewPassword();
  });

  $("#resetCancelButton")?.addEventListener("click", () => {
    hideResetBlock();
    setSyncStatus("已取消", false);
  });

  $("#pullCloudButton")?.addEventListener("click", async () => {
    saveState({ upload: false, touch: false });
    await pullCloudState({ force: true });
  });

  $("#pushCloudButton")?.addEventListener("click", async () => {
    if (!confirm("会用本机当前的数据覆盖云端，云端原来的数据将被替换。确定要上传吗？")) return;
    saveState({ upload: false, touch: false });
    await pushCloudState({ immediate: true });
  });
});

// ── 账号同步（V1.14）：Supabase 邮箱登录 + PostgreSQL 整包同步 ──
// V1.12 起改邮箱登录：先用腾讯云 CloudBase，因免费版无法添加安全域名、浏览器
// 请求被网关 403，V1.14 换 Supabase 免费版。整包打包/应用（exportCloudState/
// applyCloudState）与时间戳仲裁（新者胜）全部沿用，只换搬运层：每个登录用户在
// ledger_data 表里有且只有一行，bundle 存整包 JSON，表开了 RLS（只能读写自己
// 那行）。SDK 经 index.html 的 module 脚本从 CDN 异步加载。
const SB_URL = "https://nkzutzmwmshtfxmhdqxc.supabase.co"; // 项目地址（Settings → API 的 Project URL）
const SB_ANON_KEY = "sb_publishable_f0KFW7aOOM9WWaa8Ulu7zw_U0KsBwoa"; // anon public key（公开钥匙，可嵌前端）
const SB_TABLE = "ledger_data";
let sbClient = null;
let sbUser = null;
let sbReadyPromise = null;
// 只读分享（V1.63）：ledger_share 表一行存令牌哈希 + 最小账目快照；
// shareEnabled=null 表示还没查过，true/false 为已知状态。
let shareEnabled = null;
let sharePlainToken = "";

function sbInit() {
  if (sbReadyPromise) return sbReadyPromise;
  sbReadyPromise = (async () => {
    // 等 SDK 就位（最多约 6 秒）；没网/被拦截时同步静默不可用，App 本体不受影响
    for (let i = 0; i < 60 && !window.__sbCreateClient; i++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (!window.__sbCreateClient) return false;
    try {
      sbClient = window.__sbCreateClient(SB_URL, SB_ANON_KEY);
      const { data } = await sbClient.auth.getSession();
      sbUser = data?.session?.user || null;
      sbClient.auth.onAuthStateChange((event, session) => {
        sbUser = session?.user || null;
        // 从重置密码邮件链接回来：会话已建立，弹出设新密码区
        if (event === "PASSWORD_RECOVERY") showResetBlock();
        renderSyncSettings();
      });
      return true;
    } catch (e) {
      return false;
    }
  })();
  return sbReadyPromise;
}

async function sbEnsure() {
  const ok = await sbInit();
  if (!ok) return false;
  if (!sbUser) {
    try {
      const { data } = await sbClient.auth.getSession();
      sbUser = data?.session?.user || null;
    } catch (e) {}
  }
  return Boolean(sbUser);
}

function sbErrorText(error) {
  const msg = String(error?.message || error || "");
  if (/already registered/i.test(msg)) return "该邮箱已注册，请直接登录";
  if (/invalid login credentials/i.test(msg)) return "邮箱或密码不正确";
  if (/email not confirmed/i.test(msg)) return "邮箱还没确认，请先去邮箱点确认链接";
  if (/password should be at least/i.test(msg)) return "密码至少 6 位";
  if (/unable to validate email|invalid email/i.test(msg)) return "邮箱格式不对";
  if (/rate limit|too many requests/i.test(msg)) return "操作太频繁，稍后再试";
  if (/network|fetch|timeout|load failed/i.test(msg)) return "网络异常，稍后再试";
  return msg || "同步失败";
}

function showResetBlock() {
  const block = $("#authResetBlock");
  if (block) block.style.display = "";
  const input = $("#authNewPasswordInput");
  if (input) input.value = "";
}

function hideResetBlock() {
  const block = $("#authResetBlock");
  if (block) block.style.display = "none";
}

async function sbFetchRow() {
  const { data, error } = await sbClient.from(SB_TABLE).select("bundle").eq("user_id", sbUser.id).maybeSingle();
  if (error) throw new Error(sbErrorText(error));
  return data || null; // { bundle: "<整包JSON>" }；null = 云端还没有这一行
}

async function sbAfterAuth() {
  renderSyncSettings();
  refreshShareStatus();
  // 先拉后推：两边谁新谁说了算（pull 的 force 模式保护本机新数据；push 内部也会先比新旧）
  await pullCloudState({ force: true });
  await pushCloudState();
}

function sbReadAuthForm() {
  return {
    email: ($("#authEmailInput")?.value || "").trim(),
    password: $("#authPasswordInput")?.value || "",
  };
}

async function sbSignUp() {
  const { email, password } = sbReadAuthForm();
  if (!email || !password) { setSyncStatus("先填邮箱和密码", false); return; }
  if (password.length < 8) { setSyncStatus("密码至少 8 位，且含字母和数字", false); return; }
  if (!(await sbInit())) { setSyncStatus("云服务加载失败，检查网络", false); return; }
  setSyncStatus("注册中...");
  // 控制台已关邮箱确认：signUp 直接返回 session，注册完即登录
  const { data, error } = await sbClient.auth.signUp({ email, password });
  if (error) { setSyncStatus(sbErrorText(error), false); return; }
  if (data?.session?.user) {
    sbUser = data.session.user;
    setSyncStatus("注册成功，已登录");
    await sbAfterAuth();
    return;
  }
  // 没拿到 session = 控制台的邮箱确认还开着，点完邮件里的确认链接才能登录
  setSyncStatus("注册已提交，请去邮箱点确认链接后再登录", false);
}

async function sbSignIn() {
  const { email, password } = sbReadAuthForm();
  if (!email || !password) { setSyncStatus("先填邮箱和密码", false); return; }
  if (!(await sbInit())) { setSyncStatus("云服务加载失败，检查网络", false); return; }
  setSyncStatus("登录中...");
  const { data, error } = await sbClient.auth.signInWithPassword({ email, password });
  if (error) { setSyncStatus(sbErrorText(error), false); return; }
  sbUser = data?.session?.user || null;
  setSyncStatus("登录成功");
  await sbAfterAuth();
}

async function sbSignOut() {
  if (sbClient) { try { await sbClient.auth.signOut(); } catch (e) {} }
  sbUser = null;
  renderSyncSettings();
  setSyncStatus("已退出登录", false);
}

async function sbResetPassword() {
  const email = ($("#authEmailInput")?.value || "").trim();
  if (!email) { setSyncStatus("先填邮箱，再点忘记密码", false); return; }
  if (!(await sbInit())) { setSyncStatus("云服务加载失败，检查网络", false); return; }
  setSyncStatus("正在发送重置邮件...");
  // 发重置链接到邮箱；点开链接回到本页后会话进入恢复模式（PASSWORD_RECOVERY），再设新密码
  const { error } = await sbClient.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  if (error) { setSyncStatus(sbErrorText(error), false); return; }
  setSyncStatus("重置链接已发到邮箱，点开后回来设新密码");
}

async function sbSetNewPassword() {
  const newPassword = $("#authNewPasswordInput")?.value || "";
  if (newPassword.length < 8) { setSyncStatus("新密码至少 8 位，且含字母和数字", false); return; }
  if (!(await sbInit())) { setSyncStatus("云服务加载失败，检查网络", false); return; }
  setSyncStatus("正在设置新密码...");
  const { error } = await sbClient.auth.updateUser({ password: newPassword });
  if (error) { setSyncStatus(sbErrorText(error), false); return; }
  hideResetBlock();
  setSyncStatus("密码已更新");
  await sbAfterAuth();
}

function canUseCloud() {
  return Boolean(sbUser);
}

function setSyncStatus(message, connected = Boolean(sbUser)) {
  const status = $("#syncStatus");
  if (!status) return;
  status.textContent = message;
  status.classList.toggle("connected", connected);
}

// ── 附加数据云同步（v104）──
// 网址导航与任务工作台原本只存本机 localStorage、不进 Gist 同步：iOS 删除主屏
// 快捷方式再重加 = 新存储容器，本机数据清零、只剩云端 state 回来，两块就被打回
// 默认值（2026-11-26 用户实测中招）。现把两块数据随 state 一起打包进 Gist。
const EXTRAS_META_KEY = "mobile-ledger-extras-meta-v1";
let extrasUpdatedAt = 0;
try { extrasUpdatedAt = Number(JSON.parse(localStorage.getItem(EXTRAS_META_KEY) || "{}").updatedAt || 0); } catch (e) {}
// 本机附加数据是否已与云端对过账：未对账前上传不带附加数据，防止新装/重装后的
// 默认值抢先覆盖云端真数据；拉取成功（applyCloudState）或本机真的编辑过才置真。
let extrasHydrated = false;

function bundleUpdatedAt() {
  // state 与附加数据共用一个「整包时间戳」做新旧比较，任一侧编辑都算整包更新
  return Math.max(Number(state.sync?.updatedAt || 0), extrasUpdatedAt);
}

function touchExtras() {
  if (applyingCloudState) return;
  extrasUpdatedAt = Date.now();
  try { localStorage.setItem(EXTRAS_META_KEY, JSON.stringify({ updatedAt: extrasUpdatedAt })); } catch (e) {}
  queueCloudUpload();
}

function applyCloudExtras(raw) {
  if (!raw) return;
  let changed = false;
  try {
    if (Array.isArray(raw.linksData)) {
      navLinks = raw.linksData.map((l) => ({ ...l }));
      saveNavLinks({ sync: false });
      changed = true;
    }
    if (raw.tasksData && Array.isArray(raw.tasksData.plans)) {
      taskBoard = JSON.parse(JSON.stringify(raw.tasksData));
      saveTaskBoard({ sync: false });
      changed = true;
    }
  } catch (e) {}
  if (changed) {
    try { renderLinksGrid(); } catch (e) {}
    try { renderTasksView(); } catch (e) {}
  }
  if ((raw.layoutVer || 1) >= LAYOUT_VER && raw.layoutData && typeof raw.layoutData === "object" && !Array.isArray(raw.layoutData)) {
    const clean = {};
    Object.keys(raw.layoutData).forEach((k) => {
      if (Array.isArray(raw.layoutData[k])) clean[k] = raw.layoutData[k].filter((x) => typeof x === "string");
    });
    cardOrder = clean;
    persistCardOrder();
    applyAllCardOrders();
  }
}

function exportCloudState() {
  const nextState = clone(state);
  nextState.savingsGoal = (nextState.savingsGoals && nextState.savingsGoals[0]) ? clone(nextState.savingsGoals[0]) : null;
  nextState.sync.token = "";
  try {
    if (extrasHydrated || extrasUpdatedAt > 0) {
      nextState.linksData = clone(navLinks);
      nextState.tasksData = clone(taskBoard);
      nextState.layoutData = clone(cardOrder);
      nextState.layoutVer = LAYOUT_VER;
      if (extrasUpdatedAt > (nextState.sync.updatedAt || 0)) nextState.sync.updatedAt = extrasUpdatedAt;
    }
  } catch (e) {}
  return nextState;
}

function applyCloudState(cloudState, rawCloud) {
  const localSync = clone(state.sync);
  const nextState = normalizeState(cloudState);
  nextState.sync.token = localSync.token;
  nextState.sync.gistId = localSync.gistId || nextState.sync.gistId;
  nextState.sync.updatedAt = Math.max(nextState.sync.updatedAt, Number(cloudState.sync?.updatedAt || 0));
  applyingCloudState = true;
  state = nextState;
  localStorage.setItem(storeKey, JSON.stringify(state));
  try { applyCloudExtras(rawCloud); } catch (e) {}
  if (rawCloud && (Array.isArray(rawCloud.linksData) || rawCloud.tasksData)) {
    extrasUpdatedAt = Math.max(extrasUpdatedAt, Number(rawCloud.sync?.updatedAt || 0));
    try { localStorage.setItem(EXTRAS_META_KEY, JSON.stringify({ updatedAt: extrasUpdatedAt })); } catch (e) {}
  }
  extrasHydrated = true;
  applyingCloudState = false;
  renderAll();
}

function exportBackup() {
  const payload = {
    app: "mobile-ledger",
    kind: "backup",
    version: 1,
    exportedAt: new Date().toISOString(),
    bundle: exportCloudState(),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `licai-backup-${getLocalDateStr(new Date())}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function importBackupFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    let bundle = null;
    try {
      const parsed = JSON.parse(String(reader.result || ""));
      if (parsed && parsed.app === "mobile-ledger" && parsed.bundle && typeof parsed.bundle === "object") bundle = parsed.bundle;
      else if (parsed && typeof parsed === "object" && (parsed.balances || parsed.dailyRecords)) bundle = parsed;
    } catch (e) {}
    if (!bundle) { alert("这个文件不是有效的备份文件。"); return; }
    if (!window.confirm("导入会覆盖当前全部数据（余额、记录、欠款、任务、网址），确定恢复这份备份吗？")) return;
    applyCloudState(bundle, bundle);
    state.sync.updatedAt = Date.now();
    try { localStorage.setItem(storeKey, JSON.stringify(state)); } catch (e) {}
    queueCloudUpload();
    alert("备份已恢复。");
  };
  reader.readAsText(file);
}

$("#exportBackupBtn")?.addEventListener("click", exportBackup);
$("#accountCard")?.addEventListener("click", () => openAccountModal());
document.addEventListener("click", (e) => {
  const overlay = $("#accountModal");
  if (overlay && !overlay.classList.contains("hidden") && e.target === overlay) {
    closeAccountModal();
  }
});
$("#importBackupBtn")?.addEventListener("click", () => $("#importBackupInput")?.click());
$("#importBackupInput")?.addEventListener("change", (e) => {
  const f = e.target.files?.[0];
  e.target.value = "";
  if (f) importBackupFile(f);
});

function queueCloudUpload() {
  if (applyingCloudState || !canUseCloud()) return;
  window.clearTimeout(syncTimer);
  syncTimer = window.setTimeout(() => pushCloudState(), 300);
}

async function pushCloudState() {
  if (!(await sbEnsure())) return;

  try {
    // 先读云端最新状态，避免覆盖新数据
    const row = await sbFetchRow();
    if (row?.bundle) {
      const rawCloud = JSON.parse(row.bundle);
      const cloudState = normalizeState(rawCloud);
      const cloudUpdatedAt = Number(cloudState.sync?.updatedAt || 0);
      // 云端数据比本地新 → 拒绝推送，改为拉取
      if (cloudUpdatedAt > bundleUpdatedAt()) {
        setSyncStatus("云端有更新，正在拉取...");
        applyCloudState(cloudState, rawCloud);
        setSyncStatus(`已拉取云端 ${formatSyncTime(cloudUpdatedAt)}`);
        updateShareSnapshot();
        return;
      }
    }

    setSyncStatus("上传中...");
    const { error } = await sbClient.from(SB_TABLE).upsert({
      user_id: sbUser.id,
      bundle: JSON.stringify(exportCloudState()),
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(sbErrorText(error));
    setSyncStatus(`已覆盖 ${formatSyncTime(state.sync.updatedAt)}`);
    updateShareSnapshot();
  } catch (error) {
    setSyncStatus(error.message, false);
  }
}

async function pullCloudState({ force = false } = {}) {
  if (!(await sbEnsure())) return;

  try {
    setSyncStatus("同步中...");
    const row = await sbFetchRow();
    if (!row?.bundle) {
      setSyncStatus(force ? "云端无数据" : `已是最新 ${formatSyncTime(bundleUpdatedAt())}`);
      return;
    }
    const rawCloud = JSON.parse(row.bundle);
    const cloudState = normalizeState(rawCloud);
    const cloudUpdatedAt = Number(cloudState.sync?.updatedAt || 0);

    if (force) {
      // 手动拉取：仍然保护——如果云端比本地旧，提示但不覆盖
      if (cloudUpdatedAt < bundleUpdatedAt()) {
        setSyncStatus(`云端较旧，未覆盖（本地 ${formatSyncTime(bundleUpdatedAt())}）`);
        return;
      }
    } else {
      // 自动同步：云端必须严格更新才拉取
      if (cloudUpdatedAt <= bundleUpdatedAt()) {
        setSyncStatus(`已是最新 ${formatSyncTime(bundleUpdatedAt())}`);
        return;
      }
    }
    rememberState();
    applyCloudState(cloudState, rawCloud);
    setSyncStatus(`已同步 ${formatSyncTime(state.sync.updatedAt)}`);
    updateShareSnapshot();
  } catch (error) {
    setSyncStatus(error.message, false);
  }
}

// ── 只读分享（V1.63）──
// 给 Muse 只读看账：ledger_share 表每用户一行，只存令牌的 SHA-256 哈希和
// 最小账目快照（余额/欠款/每日记录等，不含任务、网址、笔记）。anon 读不到
// 这张表，只能调 get_shared_ledger() 函数并在请求头带上令牌原文，哈希对上
// 才返回快照；令牌原文只在生成时显示一次，不存本机、不进云同步。
// 开启后快照跟随每次云同步自动刷新（push/pull 成功后 updateShareSnapshot），
// 用户零额外操作。关闭=删行，重置=换哈希，旧令牌立即失效。
const SB_SHARE_TABLE = "ledger_share";

function shareSnapshot() {
  return {
    kind: "ledger-share",
    version: 1,
    mode: state.mode,
    balances: clone(state.balances),
    debtItems: (state.debtItems || []).map((d) => ({
      name: d.name, total: d.total, monthlyDue: d.monthlyDue, plan: clone(d.plan || []),
    })),
    livingFee: state.livingFee,
    paydayDay: state.paydayDay,
    holidayEndDate: state.holidayEndDate || "",
    savingsGoals: clone(state.savingsGoals || []),
    reservedAmount: getReservedAmount(),
    savingsGoal: (state.savingsGoals && state.savingsGoals[0]) ? clone(state.savingsGoals[0]) : null,
    dailyRecords: clone((state.dailyRecords || []).slice(-90)),
    updatedAt: bundleUpdatedAt(),
  };
}

function shareTableMissing(error) {
  const msg = String(error?.message || error || "");
  return /ledger_share|schema cache|does not exist|42P01|PGRST205/i.test(msg);
}

function setShareStatus(message) {
  const el = $("#shareStatus");
  if (el) el.textContent = message;
}

function renderShareRow() {
  const enable = $("#shareEnableBtn");
  const copy = $("#shareCopyBtn");
  const reset = $("#shareResetBtn");
  const disable = $("#shareDisableBtn");
  const box = $("#shareTokenBox");
  if (!enable) return;
  const on = shareEnabled === true;
  enable.style.display = on ? "none" : "";
  reset.style.display = on ? "" : "none";
  disable.style.display = on ? "" : "none";
  copy.style.display = on && sharePlainToken ? "" : "none";
  if (box) box.style.display = on && sharePlainToken ? "" : "none";
  if (!sbUser) setShareStatus("未登录：先点上方账号卡登录，再开启。");
  else if (shareEnabled === null) setShareStatus("状态检查中…");
  else if (on) setShareStatus("已开启：快照随云同步自动更新。");
  else setShareStatus("未开启。");
}

async function refreshShareStatus() {
  renderShareRow();
  if (!(await sbEnsure())) { renderShareRow(); return; }
  try {
    const { data, error } = await sbClient.from(SB_SHARE_TABLE)
      .select("user_id").eq("user_id", sbUser.id).maybeSingle();
    if (error) throw error;
    shareEnabled = Boolean(data);
  } catch (e) {
    shareEnabled = false;
    if (shareTableMissing(e)) setShareStatus("还没建表：先按指引在 Supabase 后台跑一次 SQL。");
  }
  renderShareRow();
  if (shareEnabled) updateShareSnapshot();
}

async function updateShareSnapshot() {
  if (shareEnabled !== true || !sbUser || !sbClient) return;
  try {
    await sbClient.from(SB_SHARE_TABLE)
      .update({ snapshot: shareSnapshot(), updated_at: new Date().toISOString() })
      .eq("user_id", sbUser.id);
  } catch (e) { /* 快照刷新失败不打扰记账，下次同步再补 */ }
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function newShareToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let bin = "";
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function shareEnableOrReset(isReset) {
  if (!(await sbEnsure())) { setShareStatus("先登录账号同步，再开启。"); return; }
  if (isReset && !confirm("重置后旧令牌立即失效，拿到旧令牌的人就看不了了。确定重置吗？")) return;
  setShareStatus(isReset ? "重置中…" : "开启中…");
  try {
    const token = newShareToken();
    const tokenHash = await sha256Hex(token);
    const { error } = await sbClient.from(SB_SHARE_TABLE).upsert({
      user_id: sbUser.id,
      token_hash: tokenHash,
      snapshot: shareSnapshot(),
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    shareEnabled = true;
    sharePlainToken = token;
    const input = $("#shareTokenInput");
    if (input) input.value = token;
    renderShareRow();
    setShareStatus("已开启：把下面这串令牌复制保存好，只显示这一次。");
  } catch (e) {
    if (shareTableMissing(e)) setShareStatus("还没建表：先按指引在 Supabase 后台跑一次 SQL，再回来开启。");
    else setShareStatus("开启失败：" + sbErrorText(e));
  }
}

async function shareDisable() {
  if (!(await sbEnsure())) return;
  if (!confirm("关闭后令牌立即失效，对方就看不了你的账了。确定关闭吗？")) return;
  try {
    const { error } = await sbClient.from(SB_SHARE_TABLE).delete().eq("user_id", sbUser.id);
    if (error) throw error;
    shareEnabled = false;
    sharePlainToken = "";
    renderShareRow();
  } catch (e) {
    setShareStatus("关闭失败：" + sbErrorText(e));
  }
}

$("#shareEnableBtn")?.addEventListener("click", () => shareEnableOrReset(false));
$("#shareResetBtn")?.addEventListener("click", () => shareEnableOrReset(true));
$("#shareDisableBtn")?.addEventListener("click", () => shareDisable());
$("#shareCopyBtn")?.addEventListener("click", async () => {
  const input = $("#shareTokenInput");
  try {
    await navigator.clipboard.writeText(sharePlainToken);
    setShareStatus("令牌已复制。");
  } catch (e) {
    if (input) { input.focus(); input.select(); }
    setShareStatus("自动复制失败：已选中令牌，长按复制。");
  }
});
renderShareRow();
sbInit().then(() => refreshShareStatus());

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) pullCloudState();
});

window.addEventListener("focus", () => pullCloudState());
// 温和轮询：60 秒一次（替代原来激进的 5 秒）
setInterval(() => pullCloudState(), 60_000);

document.addEventListener("click", (event) => {
  if (event.target.classList.contains("inline-number-input")) return;
  // 点到输入框外面就先提交正在编辑的金额（安卓 WebView 点空白不一定触发 blur，
  // 键盘的「完成」也可能只收键盘不失焦，不补这一下填了等于没填）
  const openInput = document.querySelector(".inline-number-input");
  if (openInput) openInput.blur();
  const target = event.target.closest(".editable-value");
  if (!target) return;
  const existing = target.querySelector("input");
  if (existing && document.activeElement === existing) return;
  startInlineEdit(target);
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "hidden") return;
  const openInput = document.querySelector(".inline-number-input");
  if (openInput) openInput.blur();
});

// 金额表达式求值：余额/欠款框里可直接输「51.49+30」这类算式，失焦时算出结果。
// 支持 + − × ÷（含全角符号与全角数字）、先乘除后加减、开头负号、末尾多打的运算符忽略；
// 语法不对返回 null（调用方按「没改」处理，绝不把余额清零）。不用 eval，逐词解析。
function evalMoneyExpr(raw) {
  if (typeof raw !== "string") return null;
  let s = raw.replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/＋/g, "+").replace(/－/g, "-").replace(/[×✕]/g, "*").replace(/÷/g, "/")
    .replace(/[,，\s]/g, "");
  s = s.replace(/[+\-*\/]+$/, "");
  if (!s || !/^[0-9.+*\-\/]+$/.test(s)) return null;
  const tokens = s.match(/\d+(?:\.\d+)?|[+*\-\/]/g);
  if (!tokens || tokens.join("") !== s) return null;
  let pos = 0;
  let sign = 1;
  if (tokens[0] === "-") { sign = -1; pos = 1; } else if (tokens[0] === "+") { pos = 1; }
  const first = Number(tokens[pos]);
  if (!isFinite(first)) return null;
  const terms = [sign * first];
  const addOps = [];
  pos += 1;
  while (pos < tokens.length) {
    const op = tokens[pos];
    const numTok = tokens[pos + 1];
    if (numTok === undefined || !/^[+*\-\/]$/.test(op)) return null;
    const num = Number(numTok);
    if (!isFinite(num)) return null;
    if (op === "*") terms[terms.length - 1] *= num;
    else if (op === "/") { if (num === 0) return null; terms[terms.length - 1] /= num; }
    else { addOps.push(op); terms.push(num); }
    pos += 2;
  }
  let result = terms[0];
  addOps.forEach((op, i) => { result = op === "+" ? result + terms[i + 1] : result - terms[i + 1]; });
  if (!isFinite(result)) return null;
  return Math.round(result * 100) / 100;
}

function startInlineEdit(target) {
  const path = target.dataset.path;
  const integer = target.dataset.integer === "true";
  const oldValue = getByPath(path);
  const input = document.createElement("input");
  input.className = "inline-number-input";
  input.type = "text";
  // 金额框不设 inputmode：设 decimal 会被 iOS 强制成只有数字和点的系统小键盘，
  // 连 + 号都没有（V1.08 教训，用户报障）。不设时用用户自己的输入法键盘，
  // 其符号列里有 + − × ÷，配合 type=text 才能真正输入算式。整数框保留 numeric。
  if (integer) input.inputMode = "numeric";
  input.value = oldValue;

  target.textContent = "";
  target.append(input);
  input.focus();
  input.select();

  const commit = () => {
    const text = input.value.trim();
    let nextValue;
    if (text === "") {
      nextValue = integer ? 1 : 0;
    } else {
      const evaluated = evalMoneyExpr(text);
      const parsed = evaluated !== null ? evaluated : Number(text);
      if (!isFinite(parsed)) { renderAll(); return; } // 看不懂的输入当没改，保住旧值
      nextValue = integer ? Math.max(1, Math.round(parsed)) : Math.round(parsed * 100) / 100;
    }
    if (Number(oldValue) === Number(nextValue)) {
      renderAll();
      return;
    }
    rememberState();
    setByPath(path, nextValue);
    saveState();
    renderAll();
  };

  input.addEventListener("blur", commit);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") input.blur();
    if (event.key === "Escape") renderAll();
  });
}

function getByPath(path) {
  return path.split(".").reduce((value, key) => value[key], state);
}

function setByPath(path, nextValue) {
  const parts = path.split(".");
  const last = parts.pop();
  const target = parts.reduce((value, key) => value[key], state);
  target[last] = nextValue;
}

function rememberState() {
  undoStack.push(clone(state));
  if (undoStack.length > 30) undoStack.shift();
  redoStack = [];
  updateHistoryButtons();
}

function restoreState(nextState) {
  state = normalizeState(nextState);
  saveState();
  renderAll();
}

function updateHistoryButtons() {
  const undoButton = $("#undoButton");
  const redoButton = $("#redoButton");
  if (!undoButton || !redoButton) return;
  undoButton.disabled = undoStack.length === 0;
  redoButton.disabled = redoStack.length === 0;
}

$("#undoButton").addEventListener("click", () => {
  if (!undoStack.length) return;
  redoStack.push(clone(state));
  restoreState(undoStack.pop());
});

$("#redoButton").addEventListener("click", () => {
  if (!redoStack.length) return;
  undoStack.push(clone(state));
  restoreState(redoStack.pop());
});

// 隐私模式全局标志（var 提升，避免 fmtMoney 在 let 声明前被调用触发 TDZ）
// 隐私模式全局标志：必须在 renderAll 前初始化（否则首次渲染金额先闪现）
// 默认隐藏（隐私优先）；用户明确选过显示(存"0")才显示
var privacyMode = true;
try { privacyMode = localStorage.getItem("mobile-ledger-privacy-v1") !== "0"; } catch (e) {}

// 外观主题（浅色/深色）：只存本机 localStorage，不随云同步；index.html 头部脚本已先行套用防闪白
var themeMode = "light";
try { themeMode = localStorage.getItem("mobile-ledger-theme-v1") === "dark" ? "dark" : "light"; } catch (e) {}

function applyTheme(mode, rerender = true) {
  themeMode = mode === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = themeMode;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", themeMode === "dark" ? "#101211" : "#F7FAF8");
  try { localStorage.setItem("mobile-ledger-theme-v1", themeMode); } catch (e) {}
  document.querySelectorAll(".theme-opt").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.themeOpt === themeMode);
  });
  if (rerender) renderAll();
}

// 图表配色随主题（网格线/数据点底色在深色下反转）
function chartGridColors() {
  const dark = document.documentElement.dataset.theme === "dark";
  return {
    grid: dark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.06)",
    gridStrong: dark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.12)",
    dotFill: dark ? "#1c1c1e" : "#ffffff",
  };
}

document.body.dataset.view = document.querySelector('.app-view.active')?.id || 'calculatorView';
applyTheme(themeMode, false);
renderAll();
setInterval(renderClock, 30_000);


// ── 隐私模式：隐藏总余额/总欠等金额（初始值已在 renderAll 前读取，此处不再重复）──

function fmtMoney(v) {
  return privacyMode ? "••••" : money(v);
}

function updatePrivacyEyes() {
  const balIcon = document.getElementById("eyeBalanceIcon");
  const debtIcon = document.getElementById("eyeDebtIcon");
  const icon = privacyMode
    ? '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>'
    : '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>';
  [balIcon, debtIcon].forEach((el) => {
    if (el) el.innerHTML = icon;
  });
}

function togglePrivacy() {
  privacyMode = !privacyMode;
  try { localStorage.setItem("mobile-ledger-privacy-v1", privacyMode ? "1" : "0"); } catch (e) {}
  updatePrivacyEyes();
  renderAll();
}

(function bindPrivacyEyes() {
  const balBtn = document.getElementById("eyeBalanceBtn");
  const debtBtn = document.getElementById("eyeDebtBtn");
  balBtn?.addEventListener("click", togglePrivacy);
  debtBtn?.addEventListener("click", togglePrivacy);
  updatePrivacyEyes();
})();

// 版本号显示（设置页）：读 HTML 引用的 asset 版本，帮助排查旧缓存
(function showVersion() {
  const tag = document.getElementById("appVersionTag");
  if (!tag) return;
  // HTML 引用的 script 带 ?v=N —— 缓存的 HTML 会带缓存时代的版本号，诊断最可靠
  let v = "未知";
  const scripts = Array.from(document.querySelectorAll("script[src*='?v=']"));
  if (scripts.length) {
    const m = scripts[0].src.match(/[?&]v=(\d+)/);
    if (m) {
      const n = Number(m[1]);
      v = "V" + Math.floor(n / 100) + "." + String(n % 100).padStart(2, "0");
    }
  }
  const host = location.hostname;
  const isLocal = host === "localhost" || host === "127.0.0.1" || /^192\.168\./.test(host);
  if (isLocal) v += " (本地)";
  tag.textContent = "当前版本：" + v + " · 若与最新不符，请清除浏览器网站数据后重开";
})();

// ── 网址导航（iTab 风格，替换原绘图 tab）──
const LINKS_STORAGE_KEY = "mobile-ledger-links-v1";

// 默认网址（首次使用）：绘图(Excalidraw) + 常用网站
const DEFAULT_LINKS = [
  { name: "校园卡充值", url: "https://hub.17wanxiao.com/bsacs/light.action?flag=weixingroup_zjkkjxycz&paytype=weixin&ecardFunc=index", emoji: "💳", color: 11 },
  { name: "智能水电", url: "https://xqh5.17wanxiao.com/", emoji: "⚡", color: 6 },
  { name: "绘图", url: "https://excalidraw.com/", emoji: "🎨", color: 0 },
  { name: "哔哩哔哩", url: "https://www.bilibili.com/", emoji: "📺", color: 1 },
  { name: "抖音", url: "https://www.douyin.com/", emoji: "📱", color: 2 },
  { name: "淘宝", url: "https://www.taobao.com/", emoji: "🛒", color: 3 },
  { name: "知乎", url: "https://www.zhihu.com/", emoji: "💬", color: 4 },
  { name: "GitHub", url: "https://github.com/", emoji: "🐙", color: 5 },
  { name: "DeepSeek", url: "https://chat.deepseek.com/", emoji: "🤖", color: 6 },
  { name: "微信读书", url: "https://weread.qq.com/", emoji: "📚", color: 7 },
  { name: "百度", url: "https://www.baidu.com/", emoji: "🔍", color: 8 },
  { name: "微博", url: "https://weibo.com/", emoji: "📰", color: 9 },
  { name: "iTab", url: "https://itab.link/", emoji: "🌐", color: 10 },
];

const LINK_COLORS = [
  "#36B98A", "#5ac8fa", "#ff6482", "#F09A26", "#36B98A",
  "#36B98A", "#F09A26", "#1F8A70", "#E35D5B", "#5ac8fa",
  "#1F8A70", "#36B98A",
];

let navLinks = [];
let editingLinkIndex = null;

function loadNavLinks() {
  try {
    const raw = localStorage.getItem(LINKS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    navLinks = Array.isArray(parsed) ? parsed : DEFAULT_LINKS.map((l) => ({ ...l }));
  } catch (e) {
    navLinks = DEFAULT_LINKS.map((l) => ({ ...l }));
  }
  // v86 一次性清理：移除 v85 误加的「支付宝充值」入口
  try {
    if (localStorage.getItem("mobile-ledger-links-migrate-v86") !== "1") {
      const before = navLinks.length;
      navLinks = navLinks.filter((l) => !l.alipay);
      if (navLinks.length !== before) saveNavLinks({ sync: false });
      localStorage.setItem("mobile-ledger-links-migrate-v86", "1");
    }
  } catch (e) {}
}

function saveNavLinks({ sync = true } = {}) {
  try { localStorage.setItem(LINKS_STORAGE_KEY, JSON.stringify(navLinks)); } catch (e) {}
  if (sync) touchExtras();
}

function renderLinksGrid() {
  const grid = document.getElementById("linksGrid");
  if (!grid) return;

  grid.innerHTML = "";
  navLinks.forEach((link, i) => {
    const item = document.createElement("div");
    item.className = "link-item";

    const icon = document.createElement("div");
    icon.className = "link-icon";
    icon.style.background = LINK_COLORS[link.color % LINK_COLORS.length] || "#36B98A";
    const glyph = (link.emoji && link.emoji.trim()) || (link.name || "?").slice(0, 1);
    if (link.icon) {
      const img = document.createElement("img");
      img.className = "link-icon-img";
      img.src = link.icon;
      img.alt = "";
      img.addEventListener("error", () => { img.remove(); icon.textContent = glyph; });
      icon.appendChild(img);
    } else {
      icon.textContent = glyph;
    }


    const label = document.createElement("span");
    label.className = "link-label";
    label.textContent = link.name || "未命名";

    item.appendChild(icon);
    item.appendChild(label);

    item._linkRef = link; // 拖动排序提交时按 DOM 顺序回收链接对象

    // 触摸（iOS）：touchstart preventDefault 会吞掉原生 click，跳转由 touchend 派发
    // 桌面：鼠标 click 直接跳转
    // 长按 500ms 后拖动：排序；长按后不移动直接松手：编辑弹窗（不跳转）
    // 桌面鼠标按住拖动：同样排序
    let pressTimer = null;
    let pressStartX = 0;
    let pressStartY = 0;
    let longFired = false;
    let openedAt = 0;
    let dragArmed = false; // 长按已触发，进入可拖动状态
    let dragMoved = false; // 本次拖动是否真的换了位置
    const cancelPress = () => { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } };
    const openLink = () => {
      if (!link.url) return;
      openedAt = Date.now();
      window.open(link.url, "_blank", "noopener");
    };
    const beginDrag = () => {
      dragArmed = true;
      dragMoved = false;
      item.classList.add("dragging");
    };
    // 把被拖项移动到手指/鼠标当前悬停的格子位置（实时重排 DOM，仅视觉）
    const dragOver = (clientX, clientY) => {
      const el = document.elementFromPoint(clientX, clientY);
      const target = el && el.closest ? el.closest(".link-item") : null;
      if (!target || target === item || target.parentNode !== grid) return;
      if (!target._linkRef) {
        // 悬停在「+」添加按钮上 → 移到末尾（添加按钮之前）
        if (item.nextSibling !== target) { grid.insertBefore(item, target); dragMoved = true; }
        return;
      }
      const children = Array.from(grid.children);
      const from = children.indexOf(item);
      const to = children.indexOf(target);
      if (from === -1 || to === -1 || from === to) return;
      if (to < from) grid.insertBefore(item, target);
      else grid.insertBefore(item, target.nextSibling);
      dragMoved = true;
    };
    const endDrag = (commit) => {
      item.classList.remove("dragging");
      dragArmed = false;
      if (commit && dragMoved) {
        const ordered = [];
        grid.querySelectorAll(".link-item").forEach((el) => { if (el._linkRef) ordered.push(el._linkRef); });
        if (ordered.length === navLinks.length) { navLinks = ordered; saveNavLinks(); }
        openedAt = Date.now(); // 吞掉拖动后紧随的 click
        renderLinksGrid(); // 重渲染以重绑正确的下标
      }
      dragMoved = false;
    };
    item.addEventListener("touchstart", (e) => {
      cancelPress();
      longFired = false;
      dragArmed = false;
      dragMoved = false;
      if (e.touches[0]) { pressStartX = e.touches[0].clientX; pressStartY = e.touches[0].clientY; }
      if (e.touches.length === 1) e.preventDefault(); // 阻止 iOS 长按选中文本 + 阻止合成 click
      pressTimer = setTimeout(() => {
        longFired = true;
        beginDrag();
      }, 500);
    }, { passive: false });
    item.addEventListener("touchmove", (e) => {
      if (dragArmed) {
        e.preventDefault();
        const t = e.touches[0];
        if (t) dragOver(t.clientX, t.clientY);
      } else if (pressTimer) {
        // 长按触发前容忍 10px 内小抖动（安卓 WebView 的 touchmove 报得勤，无容忍会把长按误杀）
        const t = e.touches[0];
        if (t && Math.hypot(t.clientX - pressStartX, t.clientY - pressStartY) > 10) cancelPress();
      }
    }, { passive: false });
    item.addEventListener("touchend", (e) => {
      cancelPress();
      if (dragArmed) {
        if (dragMoved) { endDrag(true); return; }
        // 长按未移动 → 编辑弹窗（原长按行为，改到松手时触发）
        item.classList.remove("dragging");
        dragArmed = false;
        openLinkModal(i);
        return;
      }
      // 短按松手 → 跳转（原生 click 已被吞，这里手动派发）
      if (!longFired && Date.now() - openedAt > 600) openLink();
    });
    item.addEventListener("touchcancel", () => {
      cancelPress();
      if (dragArmed) {
        item.classList.remove("dragging");
        dragArmed = false;
        dragMoved = false;
        renderLinksGrid(); // 取消拖动，恢复原顺序
      }
    });
    // 桌面鼠标拖动排序：移动超过 6px 进入拖动，松手提交；未拖动则走 click 跳转
    item.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      longFired = false;
      const startX = e.clientX;
      const startY = e.clientY;
      let mouseDrag = false;
      const onMove = (ev) => {
        if (!mouseDrag) {
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 6) return;
          mouseDrag = true;
          longFired = true; // 阻止本次 click 跳转
          beginDrag();
        }
        dragOver(ev.clientX, ev.clientY);
      };
      const onUp = () => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
        if (mouseDrag) { endDrag(true); mouseDrag = false; }
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    });
    item.addEventListener("click", (e) => {
      // 桌面鼠标；或 iOS 上 preventDefault 未生效时。刚跳转过（600ms 内）不重复
      if (longFired || Date.now() - openedAt < 600) return;
      openLink();
    });
    item.addEventListener("contextmenu", (e) => { e.preventDefault(); openLinkModal(i); });

    grid.appendChild(item);
  });

  // 末尾「+」添加按钮
  const addItem = document.createElement("div");
  addItem.className = "link-item";
  const addIcon = document.createElement("div");
  addIcon.className = "link-icon link-icon-add";
  addIcon.textContent = "+";
  const addLabel = document.createElement("span");
  addLabel.className = "link-label";
  addLabel.textContent = "添加";
  addItem.appendChild(addIcon);
  addItem.appendChild(addLabel);
  addItem.addEventListener("click", () => openLinkModal(-1));
  grid.appendChild(addItem);
}


// ── 网站图标获取：按候选顺序用 <img> 探测，第一个能加载且尺寸达标的即采用 ──
// 准确性优先，候选顺序 = 可信度顺序：站点自己的 apple-touch-icon → 站点自己的
// favicon.ico → Google s2。两个教训（2026-11-26 用户报障小草AI抓到灰色假图）：
// ① DDG ip3 对无图标站点返回 404 + 一张 48×48 灰色占位图，<img> 照样 onload，
//    且它不带 CORS 头、读不到状态码，占位图与真图无法区分 → 已移除 DDG 源；
// ② Google s2 对无图标站点返回 16px 通用地球图，故要求 >16px 才算抓到。
// 站点根目录的 HTML 兜底页（SPA 假 200）解码不成图片会自然 error，不会误收。
function siteIconCandidates(pageUrl) {
  let host = "";
  try { host = new URL(pageUrl).hostname; } catch (e) { return []; }
  if (!host) return [];
  return [
    { url: `https://${host}/apple-touch-icon.png`, min: 16 },
    { url: `https://${host}/apple-touch-icon-precomposed.png`, min: 16 },
    { url: `https://${host}/favicon.png`, min: 16 },
    { url: `https://${host}/favicon.svg`, min: 0 },
    { url: `https://${host}/favicon.ico`, min: 1 },
    { url: `https://www.google.com/s2/favicons?domain=${host}&sz=128`, min: 17 },
  ];
}

function probeIcon(candidate) {
  return new Promise((resolve) => {
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    const timer = setTimeout(() => { img.src = ""; resolve(false); }, 6000);
    img.onload = () => { clearTimeout(timer); resolve(Math.max(img.naturalWidth || 0, img.naturalHeight || 0) >= candidate.min); };
    img.onerror = () => { clearTimeout(timer); resolve(false); };
    img.src = candidate.url;
  });
}

async function fetchSiteIcon(pageUrl) {
  const candidates = siteIconCandidates(pageUrl);
  for (const c of candidates) {
    if (await probeIcon(c)) return c.url;
  }
  return null;
}

// 编辑弹窗里待保存的网站图标（"" = 用表情/首字）
let linkModalIconUrl = "";

function updateLinkIconPreview() {
  const preview = document.getElementById("linkIconPreview");
  const clearBtn = document.getElementById("linkClearIconBtn");
  if (!preview) return;
  const emoji = (document.getElementById("linkEmojiInput")?.value || "").trim();
  const name = (document.getElementById("linkNameInput")?.value || "").trim();
  preview.innerHTML = "";
  if (linkModalIconUrl) {
    const img = document.createElement("img");
    img.src = linkModalIconUrl;
    img.alt = "";
    img.addEventListener("error", () => { preview.textContent = emoji || (name || "?").slice(0, 1); });
    preview.appendChild(img);
  } else {
    preview.textContent = emoji || (name || "?").slice(0, 1);
  }
  clearBtn?.classList.toggle("hidden", !linkModalIconUrl);
}

async function onFetchLinkIcon() {
  const urlInput = document.getElementById("linkUrlInput");
  const hint = document.getElementById("linkIconHint");
  const btn = document.getElementById("linkFetchIconBtn");
  let url = (urlInput?.value || "").trim();
  if (!url) { if (hint) hint.textContent = "先填网址，再点获取。"; return; }
  if (!/^https?:\/\//i.test(url)) url = "https://" + url;
  if (btn) btn.disabled = true;
  if (hint) hint.textContent = "正在获取网站图标…";
  const found = await fetchSiteIcon(url);
  if (btn) btn.disabled = false;
  if (found) {
    linkModalIconUrl = found;
    updateLinkIconPreview();
    if (hint) hint.textContent = "✓ 已获取网站图标，保存后生效。";
  } else if (hint) {
    hint.textContent = "获取失败：这个网站没有可用的图标，已保留原来的表情/首字。";
  }
}

function openLinkModal(index) {
  editingLinkIndex = index;
  const overlay = document.getElementById("linkModalOverlay");
  const title = document.getElementById("linkModalTitle");
  const delBtn = document.getElementById("linkDeleteBtn");
  const nameInput = document.getElementById("linkNameInput");
  const urlInput = document.getElementById("linkUrlInput");
  const emojiInput = document.getElementById("linkEmojiInput");
  if (!overlay) return;

  const hint = document.getElementById("linkIconHint");
  if (hint) hint.textContent = "填好网址后点「获取网站图标」，自动抓取该网站的真实图标；抓不到会提示失败，继续用表情/首字。";
  if (index >= 0 && navLinks[index]) {
    title.textContent = "编辑网址";
    nameInput.value = navLinks[index].name || "";
    urlInput.value = navLinks[index].url || "";
    emojiInput.value = navLinks[index].emoji || "";
    linkModalIconUrl = navLinks[index].icon || "";
    delBtn.classList.remove("hidden");
  } else {
    title.textContent = "添加网址";
    nameInput.value = "";
    urlInput.value = "";
    emojiInput.value = "";
    linkModalIconUrl = "";
    delBtn.classList.add("hidden");
  }
  updateLinkIconPreview();
  renderLinkColorRow(index >= 0 ? navLinks[index].color : 0);
  overlay.classList.remove("hidden");
}

function closeLinkModal() {
  const overlay = document.getElementById("linkModalOverlay");
  if (overlay) overlay.classList.add("hidden");
}

function renderLinkColorRow(selected) {
  const row = document.getElementById("linkColorRow");
  if (!row) return;
  row.innerHTML = "";
  LINK_COLORS.forEach((c, i) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "link-color-dot" + (i === selected ? " selected" : "");
    dot.style.background = c;
    dot.addEventListener("click", () => {
      row.querySelectorAll(".link-color-dot").forEach((d) => d.classList.remove("selected"));
      dot.classList.add("selected");
      row.dataset.selected = String(i);
    });
    row.appendChild(dot);
  });
  row.dataset.selected = String(selected);
}

function saveLinkModal() {
  const nameInput = document.getElementById("linkNameInput");
  const urlInput = document.getElementById("linkUrlInput");
  const emojiInput = document.getElementById("linkEmojiInput");
  const colorRow = document.getElementById("linkColorRow");
  if (!nameInput || !urlInput) return;

  let url = (urlInput.value || "").trim();
  const name = (nameInput.value || "").trim();
  if (!url) return;
  if (!/^https?:\/\//i.test(url)) url = "https://" + url;

  const color = parseInt(colorRow?.dataset?.selected || "0", 10) || 0;
  const emoji = (emojiInput.value || "").trim();
  const link = { name: name || url, url, emoji, color };
  if (linkModalIconUrl) link.icon = linkModalIconUrl;

  if (editingLinkIndex >= 0 && navLinks[editingLinkIndex]) {
    navLinks[editingLinkIndex] = link;
  } else {
    navLinks.push(link);
  }
  saveNavLinks();
  renderLinksGrid();
  closeLinkModal();
}

function deleteLinkModal() {
  if (editingLinkIndex >= 0 && navLinks[editingLinkIndex]) {
    navLinks.splice(editingLinkIndex, 1);
    saveNavLinks();
    renderLinksGrid();
  }
  closeLinkModal();
}

// 绑定导航页事件
(function initLinksView() {
  const saveBtn = document.getElementById("linkSaveBtn");
  const delBtn = document.getElementById("linkDeleteBtn");
  const overlay = document.getElementById("linkModalOverlay");
  saveBtn?.addEventListener("click", saveLinkModal);
  delBtn?.addEventListener("click", deleteLinkModal);
  document.getElementById("linkFetchIconBtn")?.addEventListener("click", onFetchLinkIcon);
  document.getElementById("linkClearIconBtn")?.addEventListener("click", () => {
    linkModalIconUrl = "";
    updateLinkIconPreview();
    const hint = document.getElementById("linkIconHint");
    if (hint) hint.textContent = "已清除网站图标，保存后恢复用表情/首字。";
  });
  document.getElementById("linkEmojiInput")?.addEventListener("input", updateLinkIconPreview);
  document.getElementById("linkNameInput")?.addEventListener("input", updateLinkIconPreview);
  overlay?.addEventListener("click", (e) => {
    if (e.target === overlay) closeLinkModal();
  });
  loadNavLinks();
  renderLinksGrid();
})();

// ── 任务工作台（阶段 + 任务清单，中间凸出圆钮入口）──
const TASKS_STORAGE_KEY = "mobile-ledger-tasks-v2";

// 默认数据：1 个计划，含 3 个阶段（旧版单计划数据自动迁移）
const DEFAULT_TASKS = {
  currentPlan: 0,
  plans: [
    {
      name: "计划 1",
      currentStage: 0,
      stages: [
        {
          title: "前期准备",
          desc: "确定目标与范围，做好基础准备，避免盲目开工。",
          time: "1-2 周",
          cost: "低",
          items: [
            { text: "明确目标与范围", tip: "写下来，越具体越好", done: false },
            { text: "制定初步计划", tip: "拆解成可执行的小任务", done: false },
            { text: "预算估算", tip: "留 20% 余量应对突发", done: false },
            { text: "收集参考资料", tip: "截图/收藏有用的案例", done: false },
          ],
        },
        {
          title: "执行推进",
          desc: "按计划推进，每天完成一点点。",
          time: "2-4 周",
          cost: "中",
          items: [
            { text: "完成任务 1", tip: "", done: false },
            { text: "完成任务 2", tip: "", done: false },
            { text: "阶段性检查", tip: "对照计划核对进度", done: false },
          ],
        },
        {
          title: "收尾验收",
          desc: "检查结果，总结经验。",
          time: "1 周",
          cost: "低",
          items: [
            { text: "全面检查", tip: "", done: false },
            { text: "总结复盘", tip: "记下做得好/待改进", done: false },
          ],
        },
      ],
    },
  ],
};

let taskBoard = null;

function loadTaskBoard() {
  try {
    const raw = localStorage.getItem(TASKS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && Array.isArray(parsed.plans)) {
      taskBoard = parsed;
    } else if (parsed && Array.isArray(parsed.stages)) {
      // 旧版 v1 数据迁移：包一层计划
      taskBoard = {
        currentPlan: 0,
        plans: [{
          name: "计划 1",
          currentStage: parsed.currentStage || 0,
          stages: parsed.stages,
        }],
      };
    } else {
      taskBoard = JSON.parse(JSON.stringify(DEFAULT_TASKS));
    }
  } catch (e) {
    taskBoard = JSON.parse(JSON.stringify(DEFAULT_TASKS));
  }
}

function saveTaskBoard({ sync = true } = {}) {
  try { localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(taskBoard)); } catch (e) {}
  if (sync) touchExtras();
}

function getPlan() {
  if (!taskBoard.plans || !taskBoard.plans.length) {
    taskBoard.plans = [JSON.parse(JSON.stringify(DEFAULT_TASKS.plans[0]))];
    taskBoard.currentPlan = 0;
  }
  return taskBoard.plans[taskBoard.currentPlan] || taskBoard.plans[0];
}

// ── 计划列表渲染 ──
function renderPlanList() {
  const list = document.getElementById("tasksPlanList");
  if (!list || !taskBoard) return;
  list.innerHTML = "";
  taskBoard.plans.forEach((plan, i) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "tasks-plan-chip" + (i === taskBoard.currentPlan ? " current" : "");
    chip.textContent = plan.name || ("计划 " + (i + 1));
    chip.addEventListener("click", () => {
      taskBoard.currentPlan = i;
      saveTaskBoard();
      renderTasksView();
    });
    list.appendChild(chip);
  });
  // ＋ 新计划
  const addChip = document.createElement("button");
  addChip.type = "button";
  addChip.className = "tasks-plan-chip add";
  addChip.textContent = "＋ 新计划";
  addChip.addEventListener("click", () => {
    const name = window.prompt("新计划名称：");
    if (!name || !name.trim()) return;
    taskBoard.plans.push({
      name: name.trim(),
      currentStage: 0,
      stages: [{
        title: "阶段 1",
        desc: "",
        time: "—",
        cost: "—",
        items: [],
      }],
    });
    taskBoard.currentPlan = taskBoard.plans.length - 1;
    saveTaskBoard();
    renderTasksView();
  });
  list.appendChild(addChip);
}

// ── 阶段列表渲染 ──
function renderStageList() {
  const stageList = document.getElementById("tasksStageList");
  const plan = getPlan();
  if (!stageList || !plan) return;
  stageList.innerHTML = "";
  plan.stages.forEach((stage, i) => {
    const total = stage.items.length;
    const done = stage.items.filter((t) => t.done).length;
    const pct = total ? Math.round((done / total) * 100) : 0;

    const row = document.createElement("button");
    row.type = "button";
    row.className = "tasks-stage-item" + (i === plan.currentStage ? " current" : "") + (pct === 100 ? " complete" : "");
    row.innerHTML = `
      <span class="tasks-stage-num">${i + 1}</span>
      <span class="tasks-stage-name">${escapeHtml(stage.title)}</span>
      <span class="tasks-stage-pct">${pct}%</span>
    `;
    row.addEventListener("click", () => {
      plan.currentStage = i;
      saveTaskBoard();
      renderTasksView();
    });
    stageList.appendChild(row);
  });
}

// 阶段状态：已完成只看勾选；「未开始/进行中」不能只看勾选数——当前阶段只要
// 日期已到（或没设日期）就算已开始，哪怕一个任务都没勾（2026-11-26 用户报障：
// 阶段已过 12 天仍显示未开始）。非当前阶段且没勾过任务的，才是未开始。
function getStageStatus(stage, isCurrent) {
  const total = stage.items.length;
  const done = stage.items.filter((t) => t.done).length;
  if (total > 0 && done === total) return { text: "✓ 已完成", cls: " done" };
  let started = done > 0;
  if (!started && isCurrent) {
    if (!stage.targetDate) {
      started = true;
    } else {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      started = new Date(stage.targetDate + "T00:00:00") <= today;
    }
  }
  return started ? { text: "进行中", cls: " ongoing" } : { text: "未开始", cls: "" };
}

// ── 主渲染 ──
function renderTasksView() {
  renderPlanList();
  renderStageList();

  const plan = getPlan();
  const stage = plan.stages[plan.currentStage];
  if (!stage) return;
  const total = stage.items.length;
  const done = stage.items.filter((t) => t.done).length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  document.getElementById("tasksStageKicker").textContent = `阶段 ${plan.currentStage + 1}`;
  document.getElementById("tasksStageTitle").textContent = stage.title;
  document.getElementById("tasksStageDesc").textContent = stage.desc || "";
  // 目标日期（自定义）：点击可修改；显示剩余天数
  const stageDateEl = document.getElementById("tasksStageDate");
  const stageDateTip = document.getElementById("tasksStageDateTip");
  if (stage.targetDate) {
    const end = new Date(stage.targetDate + "T00:00:00");
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const days = Math.round((end - today) / 86400000);
    stageDateEl.textContent = stage.targetDate;
    stageDateTip.textContent = days > 0 ? `剩 ${days} 天` : days === 0 ? "就是今天" : `已过 ${-days} 天`;
  } else {
    stageDateEl.textContent = "设目标日期";
    stageDateTip.textContent = "";
  }
  const statusEl = document.getElementById("tasksStageStatus");
  const stageStatus = getStageStatus(stage, true);
  statusEl.textContent = stageStatus.text;
  statusEl.className = "tasks-status" + stageStatus.cls;

  const checklist = document.getElementById("tasksChecklist");
  checklist.innerHTML = "";
  stage.items.forEach((item, idx) => {
    // 用 div 而非 label：label 会把行内任意点击都转发给 checkbox（点文字编辑时误触"完成"）
    const row = document.createElement("div");
    row.className = "tasks-check-item" + (item.done ? " done" : "");
    row.innerHTML = `
      <input type="checkbox" ${item.done ? "checked" : ""} />
      <div class="tasks-check-body">
        <span class="tasks-check-text">${escapeHtml(item.text)}</span>
        ${item.tip ? `<span class="tasks-check-tip">${escapeHtml(item.tip)}</span>` : ""}
      </div>
      <button class="tasks-item-move" type="button" data-dir="-1" aria-label="上移" ${idx === 0 ? "disabled" : ""}>↑</button>
      <button class="tasks-item-move" type="button" data-dir="1" aria-label="下移" ${idx === stage.items.length - 1 ? "disabled" : ""}>↓</button>
      <button class="tasks-item-del" type="button" aria-label="删除任务">×</button>
    `;
    row.querySelector("input").addEventListener("change", (e) => {
      item.done = e.target.checked;
      saveTaskBoard();
      renderTasksView();
    });
    // 点击任务文字 → 编辑（名称+提示）
    row.querySelector(".tasks-check-body").addEventListener("click", () => {
      const newText = window.prompt("修改任务名称：", item.text);
      if (newText === null) return;
      if (newText.trim()) item.text = newText.trim();
      const newTip = window.prompt("修改提示（可留空）：", item.tip || "");
      if (newTip !== null) item.tip = newTip.trim();
      saveTaskBoard();
      renderTasksView();
    });
    // ↑↓ 移动排序
    row.querySelectorAll(".tasks-item-move").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const dir = Number(btn.dataset.dir);
        const to = idx + dir;
        if (to < 0 || to >= stage.items.length) return;
        const moved = stage.items.splice(idx, 1)[0];
        stage.items.splice(to, 0, moved);
        saveTaskBoard();
        renderTasksView();
      });
    });
    row.querySelector(".tasks-item-del").addEventListener("click", () => {
      stage.items.splice(idx, 1);
      saveTaskBoard();
      renderTasksView();
    });
    checklist.appendChild(row);
  });

  // 总进度（当前计划所有阶段）
  const allTotal = plan.stages.reduce((s, st) => s + st.items.length, 0);
  const allDone = plan.stages.reduce((s, st) => s + st.items.filter((t) => t.done).length, 0);
  const allPct = allTotal ? Math.round((allDone / allTotal) * 100) : 0;
  document.getElementById("tasksStageLabel").textContent = `阶段 ${plan.currentStage + 1} / ${plan.stages.length}`;
  document.getElementById("tasksPercentText").textContent = allPct + "%";
  document.getElementById("tasksProgressFill").style.width = allPct + "%";
}

function bindTaskManageButtons() {
  const addBtn = document.getElementById("tasksAddBtn");
  addBtn?.addEventListener("click", () => {
    const t = window.prompt("任务名称：");
    if (!t || !t.trim()) return;
    const tip = window.prompt("提示（可留空）：") || "";
    const stage = getPlan().stages[getPlan().currentStage];
    if (!stage) return;
    stage.items.push({ text: t.trim(), tip: tip.trim(), done: false });
    saveTaskBoard();
    renderTasksView();
  });

  document.getElementById("tasksAddStageBtn")?.addEventListener("click", () => {
    const name = window.prompt("新阶段名称：");
    if (!name || !name.trim()) return;
    getPlan().stages.push({ title: name.trim(), desc: "", time: "—", cost: "—", items: [] });
    getPlan().currentStage = getPlan().stages.length - 1;
    saveTaskBoard();
    renderTasksView();
  });

  document.getElementById("tasksRenameStageBtn")?.addEventListener("click", () => {
    const plan = getPlan();
    const stage = plan.stages[plan.currentStage];
    if (!stage) return;
    const name = window.prompt("修改阶段名称：", stage.title);
    if (!name || !name.trim()) return;
    stage.title = name.trim();
    saveTaskBoard();
    renderTasksView();
  });

  document.getElementById("tasksDeleteStageBtn")?.addEventListener("click", () => {
    const plan = getPlan();
    if (plan.stages.length <= 1) {
      window.alert("至少保留一个阶段");
      return;
    }
    if (!window.confirm(`删除阶段「${plan.stages[plan.currentStage].title}」及其所有任务？`)) return;
    plan.stages.splice(plan.currentStage, 1);
    plan.currentStage = Math.min(plan.currentStage, plan.stages.length - 1);
    saveTaskBoard();
    renderTasksView();
  });

  // 目标日期：点击修改。用可见的行内 date input + showPicker（iOS Safari 支持），
  // 不用隐藏 input——blur 会在日历展开瞬间移除元素导致选择器立即关闭（v88 bug）
  document.getElementById("tasksStageDate")?.addEventListener("click", () => {
    const plan = getPlan();
    const stage = plan.stages[plan.currentStage];
    if (!stage) return;

    // 防重复打开
    if (document.getElementById("stageDatePicker")) return;

    const wrap = document.createElement("div");
    wrap.id = "stageDatePicker";
    wrap.className = "stage-date-picker";
    wrap.innerHTML = `
      <input type="date" value="${stage.targetDate || ""}" />
      <button type="button" class="primary" data-act="ok">确定</button>
      <button type="button" class="ghost-button" data-act="clear">清除</button>
    `;
    const input = wrap.querySelector("input");

    const close = () => { wrap.remove(); };
    wrap.querySelector('[data-act="ok"]').addEventListener("click", () => {
      stage.targetDate = input.value || "";
      close();
      saveTaskBoard();
      renderTasksView();
    });
    wrap.querySelector('[data-act="clear"]').addEventListener("click", () => {
      stage.targetDate = "";
      close();
      saveTaskBoard();
      renderTasksView();
    });

    const meta = document.querySelector("#tasksView .tasks-meta");
    meta.appendChild(wrap);
    // iOS Safari：必须同步用户手势内调用 showPicker
    if (input.showPicker) { try { input.showPicker(); } catch (e) {} }
    input.focus();
  });

  document.getElementById("tasksRenamePlanBtn")?.addEventListener("click", () => {
    const plan = getPlan();
    if (!plan) return;
    const name = window.prompt("修改计划名称：", plan.name);
    if (!name || !name.trim()) return;
    plan.name = name.trim();
    saveTaskBoard();
    renderTasksView();
  });

  document.getElementById("tasksDeletePlanBtn")?.addEventListener("click", () => {
    if (taskBoard.plans.length <= 1) {
      window.alert("至少保留一个计划");
      return;
    }
    const plan = getPlan();
    if (!window.confirm(`删除计划「${plan.name}」及其全部阶段？`)) return;
    taskBoard.plans.splice(taskBoard.currentPlan, 1);
    taskBoard.currentPlan = Math.min(taskBoard.currentPlan, taskBoard.plans.length - 1);
    saveTaskBoard();
    renderTasksView();
  });
}

(function initTasksView() {
  loadTaskBoard();
  renderTasksView();
  bindTaskManageButtons();
})();


// ── 动效系统（V1.11 全套精致包）：数字滚动 / 卡片入场 / 启动屏淡出 ──
// 全部为函数声明（提升）+ 元素自身状态（dataset/_animRaf），不新增顶层 let，无 TDZ 风险。
function reducedMotion() {
  try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; }
}

function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

function animateValue(el, to, format) {
  if (!el) return;
  const from = parseFloat(el.dataset.animVal);
  const startVal = isFinite(from) ? from : to; // 无历史值（首屏）直接定格，不从 0 乱滚
  el.dataset.animVal = to;
  if (el._animRaf) cancelAnimationFrame(el._animRaf);
  if (startVal === to || reducedMotion()) { el.textContent = format(to); return; }
  const t0 = performance.now();
  const dur = 550;
  const step = (now) => {
    const p = Math.min(1, (now - t0) / dur);
    el.textContent = format(startVal + (to - startVal) * easeOutCubic(p));
    if (p < 1) el._animRaf = requestAnimationFrame(step);
  };
  el._animRaf = requestAnimationFrame(step);
}

function animateMoney(el, to) {
  if (!el) return;
  if (privacyMode) { // 隐私模式：直接显示圆点，不滚动、不更新基准值（关隐私后从旧值滚到新值）
    if (el._animRaf) cancelAnimationFrame(el._animRaf);
    el.textContent = fmtMoney(to);
    return;
  }
  animateValue(el, to, (v) => money(v));
}

function animateInt(el, to) {
  animateValue(el, to, (v) => String(Math.round(v)));
}

function staggerCards(view) {
  if (!view || reducedMotion()) return;
  const cards = view.querySelectorAll(".app-card");
  cards.forEach((card, i) => {
    card.classList.remove("card-enter");
    void card.offsetWidth; // 重启动画
    card.style.animationDelay = Math.min(i * 45, 270) + "ms";
    card.classList.add("card-enter");
  });
}

// ── 卡片布局与整理模式（V1.15）──
// 每页卡片顺序存本机 localStorage，并随 extras 进云同步（layoutData），手机/平板一致。
// 长按任意卡片 600ms 进入整理模式：卡片右上角出现手柄，拖手柄上下换位，点「完成」保存。
// （V1.11 的网页启动屏已删除：与安卓壳原生启动屏叠加会连弹两次图标+名称，只留壳的那层。）
const LAYOUT_KEY = "mobile-ledger-layout-v3";
const LAYOUT_VER = 3;
let cardOrder = {};
try { cardOrder = JSON.parse(localStorage.getItem(LAYOUT_KEY) || "{}") || {}; } catch (e) { cardOrder = {}; }
if (typeof cardOrder !== "object" || Array.isArray(cardOrder)) cardOrder = {};

function viewCards(view) {
  return Array.from(view.querySelectorAll(":scope > .app-card[data-card-key]"));
}

// 纯函数：保存顺序与当前卡片合并（保存的优先，失效的丢弃，新卡片按默认顺序补到末尾）
function mergeCardOrder(savedKeys, domKeys) {
  const dom = new Set(domKeys);
  const merged = [];
  (Array.isArray(savedKeys) ? savedKeys : []).forEach((k) => { if (dom.has(k) && !merged.includes(k)) merged.push(k); });
  domKeys.forEach((k) => { if (!merged.includes(k)) merged.push(k); });
  return merged;
}

function applyCardOrder(view) {
  if (!view) return;
  const cards = viewCards(view);
  if (cards.length < 2) return;
  const byKey = {};
  cards.forEach((c) => { byKey[c.dataset.cardKey] = c; });
  const desired = mergeCardOrder(cardOrder[view.id], cards.map((c) => c.dataset.cardKey));
  if (desired.join("|") === cards.map((c) => c.dataset.cardKey).join("|")) return;
  // 先在原第一张卡处钉一个锚点再搬卡片：卡片全脱离后锚点仍留在父节点里，插回位置不丢
  const marker = document.createComment("card-order");
  view.insertBefore(marker, cards[0]);
  const frag = document.createDocumentFragment();
  desired.forEach((k) => frag.appendChild(byKey[k]));
  view.insertBefore(frag, marker);
  marker.remove();
}

function applyAllCardOrders() {
  document.querySelectorAll(".app-view").forEach((v) => applyCardOrder(v));
}

function persistCardOrder() {
  try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(cardOrder)); } catch (e) {}
}

function saveCardOrderFromDOM() {
  document.querySelectorAll(".app-view").forEach((v) => {
    const keys = viewCards(v).map((c) => c.dataset.cardKey);
    if (keys.length) cardOrder[v.id] = keys;
  });
  persistCardOrder();
  touchExtras(); // 随 extras 一起上传；云端应用期间 touchExtras 自动跳过，不会回声
}

let organizingView = null;

function ensureCardHandles() {
  document.querySelectorAll(".app-card[data-card-key]").forEach((card) => {
    if (card.querySelector(":scope > .card-drag-handle")) return;
    const h = document.createElement("div");
    h.className = "card-drag-handle";
    h.setAttribute("aria-hidden", "true");
    h.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.8"/><circle cx="15" cy="6" r="1.8"/><circle cx="9" cy="12" r="1.8"/><circle cx="15" cy="12" r="1.8"/><circle cx="9" cy="18" r="1.8"/><circle cx="15" cy="18" r="1.8"/></svg>';
    card.appendChild(h);
  });
}

function enterOrganize(view) {
  if (!view || organizingView === view) return;
  if (organizingView) exitOrganize(true);
  organizingView = view;
  ensureCardHandles();
  document.body.classList.add("organizing");
  view.classList.add("organizing");
  const bar = $("#organizeBar");
  if (bar) bar.style.display = "";
}

function exitOrganize(save) {
  if (!organizingView) return;
  organizingView.classList.remove("organizing");
  organizingView = null;
  document.body.classList.remove("organizing");
  const bar = $("#organizeBar");
  if (bar) bar.style.display = "none";
  if (save) saveCardOrderFromDOM();
}

$("#organizeDoneButton").addEventListener("click", () => exitOrganize(true));

// 长按卡片进入整理模式（导航图标有自己的长按，弹窗打开时不触发）
let cardPressTimer = null;
let cardPressStart = null;
let suppressClickUntil = 0;
document.addEventListener("pointerdown", (e) => {
  if (organizingView) return;
  if (!e.target.closest) return;
  const card = e.target.closest(".app-card[data-card-key]");
  if (!card) return;
  if (e.target.closest(".link-item")) return;
  if (document.querySelector(".repay-plan-overlay:not(.hidden)")) return;
  const view = card.closest(".app-view");
  if (!view || view.classList.contains("drawing-view")) return;
  cardPressStart = { x: e.clientX, y: e.clientY };
  if (cardPressTimer) clearTimeout(cardPressTimer);
  cardPressTimer = setTimeout(() => {
    cardPressTimer = null;
    suppressClickUntil = Date.now() + 400;
    enterOrganize(view);
    if (navigator.vibrate) { try { navigator.vibrate(10); } catch (err) {} }
  }, 600);
});
document.addEventListener("pointermove", (e) => {
  if (cardPressTimer && cardPressStart && Math.hypot(e.clientX - cardPressStart.x, e.clientY - cardPressStart.y) > 10) {
    clearTimeout(cardPressTimer);
    cardPressTimer = null;
  }
});
["pointerup", "pointercancel"].forEach((t) => document.addEventListener(t, () => {
  if (cardPressTimer) { clearTimeout(cardPressTimer); cardPressTimer = null; }
}));
document.addEventListener("click", (e) => {
  if (Date.now() < suppressClickUntil) { e.stopPropagation(); e.preventDefault(); }
}, true);

// 整理模式内拖手柄：卡片变 fixed 跟手，占位符实时指示落点，松手归位
document.addEventListener("pointerdown", (e) => {
  if (!organizingView || !e.target.closest) return;
  const handle = e.target.closest(".card-drag-handle");
  if (!handle) return;
  const card = handle.closest(".app-card");
  const view = organizingView;
  if (!card || card.parentElement !== view) return;
  e.preventDefault();
  const rect = card.getBoundingClientRect();
  const startY = e.clientY;
  const placeholder = document.createElement("div");
  placeholder.className = "card-placeholder";
  placeholder.style.height = rect.height + "px";
  view.insertBefore(placeholder, card);
  card.classList.add("card-dragging");
  card.style.width = rect.width + "px";
  card.style.left = rect.left + "px";
  card.style.top = rect.top + "px";
  const onMove = (ev) => {
    card.style.top = (rect.top + ev.clientY - startY) + "px";
    const siblings = viewCards(view).filter((c) => c !== card);
    let placed = false;
    for (const sib of siblings) {
      const r = sib.getBoundingClientRect();
      if (ev.clientY < r.top + r.height / 2) { view.insertBefore(placeholder, sib); placed = true; break; }
    }
    if (!placed) {
      const last = siblings[siblings.length - 1];
      if (last) view.insertBefore(placeholder, last.nextSibling);
      else view.appendChild(placeholder);
    }
  };
  const onUp = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    view.insertBefore(card, placeholder);
    placeholder.remove();
    card.classList.remove("card-dragging");
    card.style.width = "";
    card.style.left = "";
    card.style.top = "";
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
});

// 首屏卡片入场（本块在文件末尾执行，此时上方 init 与 renderAll 已跑完）
(function bootMotion() {
  if (reducedMotion()) document.documentElement.classList.add("reduced-motion");
  applyAllCardOrders();
  staggerCards(document.querySelector(".app-view.active"));
  // 账号同步：SDK 就位后恢复登录态，刷新同步卡；已登录则先拉一次云端
  sbInit().then((ok) => {
    if (!ok) return;
    renderSyncSettings();
    if (sbUser) pullCloudState();
  });
})();
