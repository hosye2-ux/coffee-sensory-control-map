const BASE_COUNT = 8;

const ingredients = [
  { id: "flour", section: "타르트 쉘", name: "박력분", base: 150, unit: "g" },
  { id: "butter", section: "타르트 쉘", name: "버터", memo: "이즈니 고메버터", base: 120, unit: "g" },
  { id: "water", section: "타르트 쉘", name: "물", base: 60, unit: "g" },
  { id: "shell-sugar", section: "타르트 쉘", name: "백설탕", memo: "쉘용", base: 7.5, unit: "g" },
  { id: "salt", section: "타르트 쉘", name: "소금", memo: "게랑드", base: 2.5, unit: "g" },
  { id: "yolk", section: "필링", name: "계란 노른자", memo: "알끈과 흰자 제거", base: 51, unit: "g" },
  { id: "filling-sugar", section: "필링", name: "백설탕", memo: "필링용", base: 51, unit: "g" },
  { id: "cream", section: "필링", name: "생크림", memo: "동물성 생크림", base: 256.5, unit: "g" }
];

const defaultCosts = ingredients.reduce((map, item) => {
  map[item.id] = { purchaseQty: "", purchasePrice: "" };
  return map;
}, {});

const saved = loadState();
const state = {
  scale: saved.scale || 1,
  costs: { ...defaultCosts, ...saved.costs }
};

const measureRows = document.querySelector("#measureRows");
const costRows = document.querySelector("#costRows");
const batchCount = document.querySelector("#batchCount");
const totalCostEl = document.querySelector("#totalCost");
const unitCostEl = document.querySelector("#unitCost");

initTabs();
buildMeasureRows();
buildCostRows();
syncAll();

batchCount.addEventListener("input", () => {
  const nextCount = parseNumber(batchCount.value);
  if (nextCount === null) return;

  state.scale = nextCount / BASE_COUNT;
  syncMeasureInputs();
  syncCosts();
  saveState();
});

document.querySelector("#resetMeasure").addEventListener("click", () => {
  state.scale = 1;
  syncAll();
  saveState();
});

function initTabs() {
  document.querySelectorAll(".tab").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((tab) => tab.classList.remove("active"));
      document.querySelectorAll(".panel").forEach((panel) => panel.classList.remove("active"));
      button.classList.add("active");
      document.querySelector(`#${button.dataset.tab}`).classList.add("active");
      syncCosts();
    });
  });
}

function buildMeasureRows() {
  const fragment = document.createDocumentFragment();
  let currentSection = "";

  ingredients.forEach((item) => {
    if (item.section !== currentSection) {
      currentSection = item.section;
      const sectionRow = document.createElement("div");
      sectionRow.className = "measure-section";
      sectionRow.setAttribute("role", "rowgroup");
      sectionRow.textContent = currentSection;
      fragment.appendChild(sectionRow);
    }

    const row = document.createElement("div");
    row.className = "measure-row";
    row.setAttribute("role", "row");
    row.dataset.id = item.id;
    row.innerHTML = `
      <div class="ingredient" role="cell">
        <strong>${item.name}</strong>
        ${item.memo ? `<span>${item.memo}</span>` : ""}
      </div>
      <div class="amount" role="cell">${formatAmount(item.base)}${item.unit}</div>
      <label class="input-wrap" role="cell">
        <input
          inputmode="decimal"
          type="number"
          min="0"
          step="0.1"
          data-measure-id="${item.id}"
          aria-label="${item.name} 사용량"
        >
        <span>${item.unit}</span>
      </label>
    `;
    fragment.appendChild(row);
  });

  measureRows.appendChild(fragment);

  measureRows.addEventListener("input", (event) => {
    const input = event.target.closest("[data-measure-id]");
    if (!input) return;

    const item = ingredients.find((ingredient) => ingredient.id === input.dataset.measureId);
    const nextValue = parseNumber(input.value);
    if (!item || nextValue === null) return;

    state.scale = item.base === 0 ? 1 : nextValue / item.base;
    syncMeasureInputs(input);
    syncCosts();
    saveState();
  });
}

function buildCostRows() {
  const fragment = document.createDocumentFragment();

  ingredients.forEach((item) => {
    const card = document.createElement("article");
    card.className = "cost-card";
    card.dataset.id = item.id;
    card.innerHTML = `
      <div class="cost-card-head">
        <div>
          <h3>${item.name}</h3>
          <p class="ingredient-sub">${item.memo || item.section}</p>
        </div>
        <span class="usage-badge" data-usage-id="${item.id}">0${item.unit}</span>
      </div>
      <div class="cost-grid">
        <div class="cost-field">
          <label for="${item.id}-qty">구입량(${item.unit})</label>
          <input id="${item.id}-qty" inputmode="decimal" type="number" min="0" step="0.1" data-cost-id="${item.id}" data-cost-field="purchaseQty">
        </div>
        <div class="cost-field">
          <label for="${item.id}-price">구입단가(원)</label>
          <input id="${item.id}-price" inputmode="numeric" type="number" min="0" step="1" data-cost-id="${item.id}" data-cost-field="purchasePrice">
        </div>
        <div class="line-cost">
          <span>사용 원가</span>
          <strong data-line-cost-id="${item.id}">0원</strong>
        </div>
      </div>
    `;
    fragment.appendChild(card);
  });

  costRows.appendChild(fragment);

  costRows.addEventListener("input", (event) => {
    const input = event.target.closest("[data-cost-id]");
    if (!input) return;

    const id = input.dataset.costId;
    const field = input.dataset.costField;
    state.costs[id][field] = input.value;
    syncCosts();
    saveState();
  });
}

function syncAll() {
  syncMeasureInputs();
  syncCostInputs();
  syncCosts();
}

function syncMeasureInputs(activeInput) {
  if (document.activeElement !== batchCount) {
    batchCount.value = formatInput(BASE_COUNT * state.scale);
  }

  ingredients.forEach((item) => {
    const input = document.querySelector(`[data-measure-id="${item.id}"]`);
    if (!input || input === activeInput) return;
    input.value = formatInput(item.base * state.scale);
  });
}

function syncCostInputs() {
  ingredients.forEach((item) => {
    const cost = state.costs[item.id];
    const qty = document.querySelector(`[data-cost-id="${item.id}"][data-cost-field="purchaseQty"]`);
    const price = document.querySelector(`[data-cost-id="${item.id}"][data-cost-field="purchasePrice"]`);
    if (qty && document.activeElement !== qty) qty.value = cost.purchaseQty;
    if (price && document.activeElement !== price) price.value = cost.purchasePrice;
  });
}

function syncCosts() {
  let total = 0;

  ingredients.forEach((item) => {
    const usage = item.base * state.scale;
    const cost = state.costs[item.id];
    const purchaseQty = parseNumber(cost.purchaseQty);
    const purchasePrice = parseNumber(cost.purchasePrice);
    const lineCost = purchaseQty && purchasePrice ? (usage / purchaseQty) * purchasePrice : 0;

    total += lineCost;

    const usageEl = document.querySelector(`[data-usage-id="${item.id}"]`);
    const lineCostEl = document.querySelector(`[data-line-cost-id="${item.id}"]`);
    if (usageEl) usageEl.textContent = `${formatAmount(usage)}${item.unit}`;
    if (lineCostEl) lineCostEl.textContent = formatWon(lineCost);
  });

  const count = BASE_COUNT * state.scale;
  totalCostEl.textContent = formatWon(total);
  unitCostEl.textContent = count > 0 ? formatWon(total / count) : "0원";
}

function parseNumber(value) {
  if (value === "" || value === null || value === undefined) return null;
  const parsed = Number(String(value).replaceAll(",", ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function formatInput(value) {
  if (!Number.isFinite(value)) return "";
  return String(Number(value.toFixed(2)));
}

function formatAmount(value) {
  if (!Number.isFinite(value)) return "0";
  return Number(value.toFixed(2)).toLocaleString("ko-KR");
}

function formatWon(value) {
  if (!Number.isFinite(value)) return "0원";
  return `${Math.round(value).toLocaleString("ko-KR")}원`;
}

function saveState() {
  localStorage.setItem("eggTartCalculator", JSON.stringify(state));
}

function loadState() {
  try {
    return JSON.parse(localStorage.getItem("eggTartCalculator")) || {};
  } catch {
    return {};
  }
}
