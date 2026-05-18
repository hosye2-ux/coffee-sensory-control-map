const controls = [
  {
    key: "dose",
    label: "원두량",
    unit: "g",
    min: 10,
    max: 28,
    step: 0.5,
    hint: "EY 계산의 분모. 같은 TDS/수율에서 dose가 커지면 추출수율은 낮아집니다.",
  },
  {
    key: "water",
    label: "투입 물량",
    unit: "g",
    min: 160,
    max: 520,
    step: 5,
    hint: "브루비율을 결정합니다. SCA/UC Davis 차트에서는 ratio가 strength와 함께 해석됩니다.",
  },
  {
    key: "beverage",
    label: "최종 추출량",
    unit: "g",
    min: 120,
    max: 460,
    step: 5,
    hint: "TDS와 함께 dissolved solids, extraction yield를 계산합니다.",
  },
  {
    key: "grind",
    label: "분쇄도",
    unit: "",
    min: 1,
    max: 10,
    step: 0.1,
    hint: "1은 굵게, 10은 곱게. 접촉면적 변화로 체감 추출, 산미, 단맛, 쓴맛, 바디, 향, 클린컵에 함께 작동합니다.",
  },
  {
    key: "temp",
    label: "물 온도",
    unit: "°C",
    min: 82,
    max: 98,
    step: 1,
    hint: "고정 EY/TDS 조건에서는 영향이 작을 수 있으나 추출 동역학에는 관여합니다.",
  },
  {
    key: "time",
    label: "추출시간",
    unit: "s",
    min: 90,
    max: 360,
    step: 5,
    hint: "시간이 늘면 일반적으로 추출이 증가하지만, 브루 방식과 분쇄도에 따라 달라집니다.",
  },
  {
    key: "agitation",
    label: "교반 / 푸어 강도",
    unit: "",
    min: 0,
    max: 10,
    step: 1,
    hint: "접촉과 균일도를 바꾸는 조작 변수. 클린컵과 향 표현에도 영향을 주도록 모델링했습니다.",
  },
  {
    key: "roast",
    label: "로스팅도",
    unit: "",
    min: 1,
    max: 10,
    step: 1,
    hint: "1은 라이트, 10은 다크. 산미/쓴맛/바디 가중치에 반영됩니다.",
  },
];

const state = {
  dose: 18,
  water: 300,
  beverage: 270,
  grind: 5,
  temp: 92,
  time: 210,
  agitation: 5,
  roast: 4,
};

const sensoryLabels = [
  { key: "acidity", label: "산미" },
  { key: "sweetness", label: "단맛" },
  { key: "bitterness", label: "쓴맛" },
  { key: "body", label: "바디" },
  { key: "aroma", label: "향 강도" },
  { key: "clarity", label: "클린컵" },
];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const lerp = (a, b, t) => a + (b - a) * t;
const round = (value, places = 1) => Number(value.toFixed(places));
const norm = (value, min, max) => clamp((value - min) / (max - min), 0, 1);

const formatValue = (control, value) => {
  const decimals = control.step < 0.1 ? 2 : control.step < 1 ? 1 : 0;
  const suffix = control.unit ? ` ${control.unit}` : "";
  return `${Number(value).toFixed(decimals)}${suffix}`;
};

function retentionFactor() {
  const fine = norm(state.grind, 1, 10);
  return clamp(1.7 + fine * 0.45 + norm(state.roast, 1, 10) * 0.15, 1.5, 2.5);
}

function beverageFromWater() {
  return clamp(state.water - state.dose * retentionFactor(), 90, state.water - 10);
}

function modeledExtractionYield() {
  const ratio = state.water / state.dose;
  const roast = norm(state.roast, 1, 10);
  const fine = norm(state.grind, 1, 10);
  const heat = norm(state.temp, 82, 98);
  const time = norm(state.time, 90, 360);
  const agitation = norm(state.agitation, 0, 10);

  // Prototype kinetic model anchored to Brewing Control Chart practice:
  // strength is calculated from extracted solids and beverage mass, while
  // extraction yield is pushed by contact time, grind, temperature, agitation,
  // roast solubility, and brew ratio.
  const ratioEffect = (norm(ratio, 12, 20) - 0.5) * 1.15;
  const grindEffect = (fine - 0.5) * 4.8;
  const timeEffect = (time - 0.5) * 3.1;
  const heatEffect = (heat - 0.5) * 1.75;
  const agitationEffect = (agitation - 0.5) * 1.65;
  const roastEffect = (roast - 0.5) * 1.1;
  const finePenalty = Math.pow(clamp((fine - 0.82) / 0.18, 0, 1), 1.5) * 1.8;
  return clamp(19.6 + ratioEffect + grindEffect + timeEffect + heatEffect + agitationEffect + roastEffect - finePenalty, 12, 28);
}

function metrics() {
  const ey = modeledExtractionYield();
  const dissolvedSolids = (ey / 100) * state.dose;
  const tds = (dissolvedSolids / state.beverage) * 100;
  const ratio = state.water / state.dose;
  const absorption = clamp(((state.water - state.beverage) / state.dose), 0, 4);
  return { dissolvedSolids, ey, tds, ratio, absorption };
}

function sensoryModel() {
  const { ey, tds, ratio } = metrics();
  const strength = norm(tds, 0.8, 1.9);
  const roast = norm(state.roast, 1, 10);
  const fine = norm(state.grind, 1, 10);
  const heat = norm(state.temp, 82, 98);
  const agitation = norm(state.agitation, 0, 10);
  const ratioLean = norm(ratio, 12, 20);
  const extraction = norm(ey, 14, 26);
  const idealExtraction = 1 - Math.abs(ey - 20) / 7;
  const idealStrength = 1 - Math.abs(tds - 1.35) / 0.75;
  const overExtraction = norm(ey, 21, 27);
  const underExtraction = 1 - extraction;
  const grindSweetSpot = 1 - Math.abs(fine - 0.52) / 0.38;
  const finesHarshness = Math.pow(clamp((fine - 0.68) / 0.32, 0, 1), 1.35);
  const coarseThinness = Math.pow(clamp((0.36 - fine) / 0.36, 0, 1), 1.15);
  const flowStress = clamp(finesHarshness * 0.7 + agitation * 0.2 + strength * 0.1, 0, 1);

  return {
    acidity: clamp(42 + underExtraction * 32 + (1 - roast) * 18 - overExtraction * 19 + ratioLean * 6 - finesHarshness * 8, 5, 95),
    sweetness: clamp(34 + clamp(idealExtraction, 0, 1) * 31 + clamp(idealStrength, 0, 1) * 15 + clamp(grindSweetSpot, 0, 1) * 12 - overExtraction * 11 - coarseThinness * 10 - roast * 6, 5, 95),
    bitterness: clamp(15 + overExtraction * 34 + roast * 30 + heat * 8 + strength * 10 + finesHarshness * 18, 5, 95),
    body: clamp(22 + strength * 37 + roast * 16 + (1 - ratioLean) * 15 + fine * 12 - coarseThinness * 10, 5, 95),
    aroma: clamp(32 + clamp(idealExtraction, 0, 1) * 17 + heat * 11 + agitation * 9 + (1 - roast) * 10 + clamp(grindSweetSpot, 0, 1) * 8 - overExtraction * 8 - flowStress * 9, 5, 95),
    clarity: clamp(74 - Math.abs(ey - 20) * 3.5 - strength * 10 - agitation * 7 - finesHarshness * 24 - coarseThinness * 6 - roast * 5, 5, 95),
  };
}

function diagnosis() {
  const { ey, tds, ratio } = metrics();
  const messages = [];

  if (ey < 18) messages.push("EY가 낮아 산미와 얇은 인상이 강해질 수 있습니다.");
  if (ey > 22) messages.push("EY가 높아 쓴맛과 건조감이 커질 가능성이 있습니다.");
  if (tds < 1.15) messages.push("TDS가 낮아 컵이 묽게 느껴질 수 있습니다.");
  if (tds > 1.55) messages.push("TDS가 높아 바디와 강도는 커지지만 클린컵은 낮아질 수 있습니다.");
  if (ratio < 14) messages.push("짧은 브루비율은 농도와 바디를 밀어 올리는 쪽으로 작동합니다.");
  if (ratio > 18) messages.push("긴 브루비율은 농도를 낮추고 산미/클린한 인상을 키울 수 있습니다.");
  if (!messages.length) messages.push("SCA Golden Cup 권장 범위와 UC Davis 감각 차트의 균형 영역에 가깝습니다.");

  return messages.join(" ");
}

function zoneLabel() {
  const { ey, tds } = metrics();
  const inGolden = ey >= 18 && ey <= 22 && tds >= 1.15 && tds <= 1.35;
  if (inGolden) return "Golden Cup 근접";
  if (ey < 18) return "Under-extracted 방향";
  if (ey > 22) return "Over-extracted 방향";
  if (tds > 1.35) return "Strong cup 방향";
  return "Weak cup 방향";
}

function renderControls() {
  const root = document.querySelector("#controls");
  root.innerHTML = controls
    .map(
      (control) => `
        <div class="control">
          <div class="control-top">
            <label for="${control.key}">${control.label}</label>
            <output id="${control.key}-out">${formatValue(control, state[control.key])}</output>
          </div>
          <input
            id="${control.key}"
            data-key="${control.key}"
            type="range"
            min="${control.min}"
            max="${control.max}"
            step="${control.step}"
            value="${state[control.key]}"
            aria-label="${control.label}"
          />
          <div class="control-hint">${control.hint}</div>
        </div>
      `
    )
    .join("");

  root.querySelectorAll("input[type='range']").forEach((input) => {
    input.addEventListener("input", (event) => {
      const key = event.target.dataset.key;
      state[key] = Number(event.target.value);
      if (key === "water" || key === "dose" || key === "grind" || key === "roast") {
        state.beverage = beverageFromWater();
      }
      sync();
    });
  });
}

function setInputValue(id, value, places) {
  const input = document.querySelector(id);
  if (document.activeElement !== input) input.value = round(value, places);
}

function bindMetricInputs() {
  document.querySelector("#metric-tds").addEventListener("input", (event) => {
    const targetTds = clamp(Number(event.target.value) || metrics().tds, 0.6, 2.4);
    solveTdsTarget(targetTds);
    sync();
  });

  document.querySelector("#metric-ey").addEventListener("input", (event) => {
    const targetEy = clamp(Number(event.target.value) || 20, 8, 32);
    solveExtractionTarget(targetEy);
    sync();
  });

  document.querySelector("#metric-ratio").addEventListener("input", (event) => {
    const targetRatio = clamp(Number(event.target.value) || 16, 8, 24);
    state.water = clamp(targetRatio * state.dose, 120, 560);
    state.beverage = beverageFromWater();
    sync();
  });

  document.querySelector("#metric-solids").addEventListener("input", (event) => {
    const solids = clamp(Number(event.target.value) || 3.5, 0.5, 8);
    const targetDose = (solids / metrics().ey) * 100;
    state.dose = clamp(targetDose, 10, 28);
    state.beverage = beverageFromWater();
    sync();
  });
}

function solveExtractionTarget(targetEy) {
  for (let index = 0; index < 5; index += 1) {
    const diff = targetEy - metrics().ey;
    state.grind = clamp(state.grind + diff * 0.38, 1, 10);
    state.time = clamp(state.time + diff * 5.6, 90, 360);
    state.temp = clamp(state.temp + diff * 0.28, 82, 98);
    state.agitation = clamp(state.agitation + diff * 0.18, 0, 10);
  }
  state.beverage = beverageFromWater();
}

function solveTdsTarget(targetTds) {
  for (let index = 0; index < 6; index += 1) {
    const solids = metrics().dissolvedSolids;
    const targetBeverage = (solids / targetTds) * 100;
    if (targetBeverage > state.water - 5) {
      state.water = clamp(targetBeverage + state.dose * retentionFactor(), 160, 560);
    }
    state.beverage = clamp(targetBeverage, 90, state.water - 5);
  }
}

function radarPoints(scores, radius, center) {
  return sensoryLabels.map((axis, index) => {
    const angle = -Math.PI / 2 + index * (Math.PI * 2 / sensoryLabels.length);
    const valueRadius = radius * (scores[axis.key] / 100);
    return {
      x: center + Math.cos(angle) * valueRadius,
      y: center + Math.sin(angle) * valueRadius,
      angle,
      score: scores[axis.key],
      label: axis.label,
    };
  });
}

function polygon(points) {
  return points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
}

function renderRadar() {
  const svg = document.querySelector("#radar");
  const center = 230;
  const radius = 150;
  const scores = sensoryModel();
  const grid = [0.25, 0.5, 0.75, 1]
    .map((scale) => {
      const points = sensoryLabels.map((_, index) => {
        const angle = -Math.PI / 2 + index * (Math.PI * 2 / sensoryLabels.length);
        return {
          x: center + Math.cos(angle) * radius * scale,
          y: center + Math.sin(angle) * radius * scale,
        };
      });
      return `<polygon class="radar-grid" points="${polygon(points)}"></polygon>`;
    })
    .join("");

  const axes = sensoryLabels
    .map((axis, index) => {
      const angle = -Math.PI / 2 + index * (Math.PI * 2 / sensoryLabels.length);
      const x = center + Math.cos(angle) * radius;
      const y = center + Math.sin(angle) * radius;
      const labelX = center + Math.cos(angle) * (radius + 55);
      const labelY = center + Math.sin(angle) * (radius + 55);
      const anchor = Math.abs(labelX - center) < 10 ? "middle" : labelX > center ? "start" : "end";
      return `
        <line class="radar-axis" x1="${center}" y1="${center}" x2="${x}" y2="${y}"></line>
        <text class="radar-label" x="${labelX}" y="${labelY}" text-anchor="${anchor}">${axis.label}</text>
        <text class="radar-score" x="${labelX}" y="${labelY + 18}" text-anchor="${anchor}">${Math.round(scores[axis.key])}</text>
      `;
    })
    .join("");

  const points = radarPoints(scores, radius, center);
  const shape = `<polygon class="radar-shape" points="${polygon(points)}"></polygon>`;
  const dots = points
    .map((point) => `<circle class="radar-point" cx="${point.x}" cy="${point.y}" r="5"></circle>`)
    .join("");

  svg.innerHTML = `${grid}${axes}${shape}${dots}`;
}

function sync() {
  const m = metrics();

  controls.forEach((control) => {
    const input = document.querySelector(`#${control.key}`);
    const output = document.querySelector(`#${control.key}-out`);
    if (input && document.activeElement !== input) input.value = state[control.key];
    if (output) output.value = formatValue(control, state[control.key]);
  });

  setInputValue("#metric-ey", m.ey, 1);
  setInputValue("#metric-tds", m.tds, 2);
  setInputValue("#metric-ratio", m.ratio, 1);
  setInputValue("#metric-solids", m.dissolvedSolids, 2);

  const label = zoneLabel();
  document.querySelector("#cupStatus").textContent = label;
  document.querySelector("#zoneLabel").textContent = label;
  document.querySelector("#coordinateLabel").textContent = `EY ${round(m.ey, 1)}% / TDS ${round(m.tds, 2)}%`;
  document.querySelector("#diagnosisText").textContent = diagnosis();

  renderRadar();
}

function bindMobileTabs() {
  document.body.dataset.mobileView = "controls";
  document.querySelectorAll(".mobile-tab").forEach((button) => {
    button.addEventListener("click", () => {
      const target = button.dataset.mobileTarget;
      document.body.dataset.mobileView = target === "results-panel" ? "results" : target === "model-note" ? "basis" : "controls";
      document.querySelectorAll(".mobile-tab").forEach((tab) => tab.classList.toggle("is-active", tab === button));
    });
  });
}

renderControls();
bindMetricInputs();
bindMobileTabs();
sync();
