import {
  CURRENCIES,
  FIG2_QUANTILES,
  QUANTILES,
  clampIncome,
  computeAssessment,
  estimatePercentileAtIncome,
  formatMoney,
  ordinal,
  quantileScoreAtIncome,
  scoreForPercentileAtIncome
} from './model.js';

const MIN_LN = Math.log(10000);
const MAX_LN = Math.log(625000);

const state = {
  step: 0,
  momentScore: 66,
  weekScore: 65,
  kdHappiness: true,
  kdEnjoyment: true,
  kdSmiling: true,
  kdWorry: false,
  kdSadness: false,
  currency: 'USD',
  localIncome: 85000,
  employment: 'employed',
  ageGroup: '30-44',
  isMarried: false,
  isWeekend: false,
  isCaregiver: false,
  hasHeadache: false,
  miseryHeartbreak: false,
  miseryBereavement: false,
  miseryDepression: false
};

let currentResult = null;
let simIncomeUsd = 150000;

/* ==========================================================================
   DOM References
   ========================================================================== */
const assessmentView = document.getElementById('assessment-view');
const resultsView = document.getElementById('results-view');
const form = document.getElementById('assessment-form');

const stepTabs = [...document.querySelectorAll('.step-tab')];
const stepPanels = [...document.querySelectorAll('.step-panel')];
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const btnSubmit = document.getElementById('btn-submit');

const momentSlider = document.getElementById('moment-slider');
const momentReadout = document.getElementById('moment-readout');
const momentDescriptor = document.getElementById('moment-descriptor');

const weekSlider = document.getElementById('week-slider');
const weekReadout = document.getElementById('week-readout');
const weekDescriptor = document.getElementById('week-descriptor');

const incomeInput = document.getElementById('income-input');
const incomeLogSlider = document.getElementById('income-log-slider');
const currencyPrefix = document.getElementById('currency-prefix');
const usdEquivBadge = document.getElementById('usd-equiv-badge');
const pppNote = document.getElementById('ppp-note');
const bracketChips = document.getElementById('bracket-chips');
const incomeAnchors = document.getElementById('income-range-anchors');

const headerSampleBtn = document.getElementById('header-sample-btn');
const headerRestartBtn = document.getElementById('header-restart-btn');
const inlineSampleBtn = document.getElementById('inline-sample-btn');
const brandHomeLink = document.getElementById('brand-home-link');

const simSlider = document.getElementById('sim-income-slider');
const toastEl = document.getElementById('toast');

/* ==========================================================================
   Helpers
   ========================================================================== */
function sliderPosToUsd(pos) {
  const frac = Math.max(0, Math.min(100, Number(pos))) / 100;
  return Math.round(Math.exp(MIN_LN + frac * (MAX_LN - MIN_LN)));
}

function usdToSliderPos(usd) {
  const c = clampIncome(usd);
  return ((Math.log(c) - MIN_LN) / (MAX_LN - MIN_LN)) * 100;
}

function describeScore(v) {
  const n = Number(v);
  if (n < 25) return 'Very low — struggling significantly';
  if (n < 45) return 'Low — noticeably below neutral';
  if (n < 55) return 'Near neutral midpoint';
  if (n < 70) return 'Moderately good';
  if (n < 84) return 'High — feeling very positive';
  return 'Exceptional — thriving';
}

let toastTimer;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
}

/* ==========================================================================
   Wizard Navigation & Inputs
   ========================================================================== */
function goToStep(idx) {
  state.step = Math.max(0, Math.min(3, idx));
  stepPanels.forEach((p, i) => p.classList.toggle('active', i === state.step));
  stepTabs.forEach((t, i) => {
    t.classList.toggle('active', i === state.step);
    t.classList.toggle('completed', i < state.step);
    t.setAttribute('aria-current', i === state.step ? 'step' : 'false');
  });
  btnPrev.disabled = state.step === 0;
  btnNext.hidden = state.step === 3;
  btnSubmit.hidden = state.step !== 3;
}

function syncStep1() {
  momentReadout.innerHTML = `${state.momentScore} <small>/100</small>`;
  momentDescriptor.textContent = describeScore(state.momentScore);
  weekReadout.innerHTML = `${state.weekScore} <small>/100</small>`;
  weekDescriptor.textContent = describeScore(state.weekScore);
}

function renderCurrencyUI() {
  const cur = CURRENCIES[state.currency];
  currencyPrefix.textContent = cur.symbol;
  pppNote.textContent = cur.note;
  incomeInput.value = Math.round(state.localIncome);

  const usdEq = clampIncome(state.localIncome / cur.pppPerUsd);
  incomeLogSlider.value = usdToSliderPos(usdEq).toFixed(1);

  if (state.currency === 'USD') {
    usdEquivBadge.textContent = `Study scale: ${formatMoney(usdEq, 'USD')} / yr`;
  } else {
    usdEquivBadge.textContent = `≈ ${formatMoney(usdEq, 'USD')} US PPP / yr`;
  }

  // Update log-slider anchor labels in selected currency
  const anchorUsds = [10000, 45000, 100000, 250000, 625000];
  incomeAnchors.innerHTML = anchorUsds
    .map((u, idx) => {
      const localVal = u * cur.pppPerUsd;
      const lbl = formatMoney(localVal, state.currency);
      return `<span>${lbl}${idx === 2 ? ' ($100k eq.)' : idx === 4 ? '+' : ''}</span>`;
    })
    .join('');

  // Render preset chips
  bracketChips.innerHTML = '';
  cur.presets.forEach(val => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'bracket-chip tabular';
    if (Math.abs(state.localIncome - val) / Math.max(val, 1) < 0.06) {
      chip.classList.add('active');
    }
    chip.textContent = formatMoney(val, state.currency);
    chip.addEventListener('click', () => {
      state.localIncome = val;
      renderCurrencyUI();
    });
    bracketChips.appendChild(chip);
  });

  document.querySelectorAll('.currency-tab').forEach(tab => {
    tab.classList.toggle('active', tab.dataset.currency === state.currency);
  });
}

function syncCheckboxes() {
  const pairs = [
    ['chk-married', 'isMarried'],
    ['chk-weekend', 'isWeekend'],
    ['chk-caregiver', 'isCaregiver'],
    ['chk-headache', 'hasHeadache'],
    ['chk-heartbreak', 'miseryHeartbreak'],
    ['chk-bereavement', 'miseryBereavement'],
    ['chk-depression', 'miseryDepression']
  ];
  pairs.forEach(([id, key]) => {
    const el = document.getElementById(id);
    el.checked = Boolean(state[key]);
    el.closest('label').classList.toggle('checked', el.checked);
  });
}

function syncKdButtons() {
  document.querySelectorAll('[data-kd]').forEach(btn => {
    const key = btn.dataset.kd;
    const val = btn.dataset.val === 'true';
    btn.setAttribute('aria-pressed', String(state[key] === val));
  });
}

/* ==========================================================================
   Results Rendering
   ========================================================================== */
function showResults(result) {
  currentResult = result;
  assessmentView.hidden = true;
  resultsView.classList.add('active');
  headerSampleBtn.hidden = true;
  headerRestartBtn.hidden = false;

  // Choose default simulator income distinct from user's income so comparison is immediately illuminating
  simIncomeUsd = result.incomeUsd < 150000 ? 250000 : 45000;
  simSlider.value = usdToSliderPos(simIncomeUsd).toFixed(1);

  // Verdict card
  const peerLabel =
    result.currency.code === 'USD'
      ? `${formatMoney(result.incomeUsd, 'USD')}/yr`
      : `${formatMoney(result.localIncome, result.currency.code)}/yr (≈ ${formatMoney(result.incomeUsd, 'USD')} US PPP)`;

  document.getElementById('verdict-headline').textContent =
    `Happier than ${result.userPercentile}% of peers earning ~${formatMoney(result.incomeUsd, 'USD')}/yr`;

  document.getElementById('verdict-summary').textContent =
    `Your estimated emotional well-being score is ${result.happinessScore.toFixed(1)}/100 at ${peerLabel}. ${result.regime.explanation}`;

  const regimeTag = document.getElementById('verdict-regime-tag');
  regimeTag.textContent = result.regime.name;

  document.getElementById('stat-score').textContent = result.happinessScore.toFixed(1);
  document.getElementById('stat-peer-pct').textContent = ordinal(result.userPercentile);
  document.getElementById('stat-peer-label').textContent = `Percentile at ${formatMoney(result.incomeUsd, 'USD')}/yr`;
  document.getElementById('stat-overall-pct').textContent = ordinal(result.overallPercentile);
  document.getElementById('stat-kd-affect').textContent = `${result.kd.positivePct}%`;

  // KD Ceiling panel
  document.getElementById('kd-pos-label').textContent = `${result.kd.positivePct}% (${result.kd.positiveCount}/3)`;
  document.getElementById('kd-pos-fill').style.width = `${result.kd.positivePct}%`;
  document.getElementById('kd-notblue-label').textContent = `${result.kd.notBluePct}% (${2 - result.kd.blueCount}/2)`;
  document.getElementById('kd-notblue-fill').style.width = `${result.kd.notBluePct}%`;
  document.getElementById('kd-ceiling-insight').textContent = result.kd.insight;

  // Circumstance benchmarks highlighting
  const activeMap = {
    headache: state.hasHeadache,
    caregiver: state.isCaregiver,
    weekend: state.isWeekend,
    married: state.isMarried
  };
  document.querySelectorAll('#benchmark-bars .bench-row[data-factor]').forEach(row => {
    row.classList.toggle('active-factor', Boolean(activeMap[row.dataset.factor]));
  });

  document.getElementById('circumstance-notes').innerHTML = result.circumstanceNotes
    .map(n => `<p style="margin: 0 0 8px;">${n}</p>`)
    .join('');

  // Cross-income comparison matrix
  renderBracketMatrix(result);

  // Interactive Fig. 2 SVG Chart & Simulator readout
  renderQuantileChart(result, simIncomeUsd);
  updateSimulatorReadout(result, simIncomeUsd);

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderBracketMatrix(result) {
  const container = document.getElementById('bracket-comparison-rows');
  container.innerHTML = '';

  result.bracketComparisons.forEach((b, idx) => {
    const isUser = idx === result.closestBracketIdx;
    const row = document.createElement('div');
    row.className = `bracket-row${isUser ? ' is-user-bracket' : ''}`;

    const sign = b.diffFromMedian >= 0 ? '+' : '';
    const subLabel =
      result.currency.code === 'USD'
        ? `${b.tag}${isUser ? ' · Closest to you' : ''}`
        : `≈ ${formatMoney(b.localEquivalent, result.currency.code)} · ${isUser ? 'Closest to you' : b.tag}`;

    row.innerHTML = `
      <div class="bracket-income tabular">
        ${b.label}
        <small>${subLabel}</small>
      </div>
      <div class="pct-track" title="Your score ranks at the ${ordinal(b.percentile)} percentile in this bracket">
        <div class="pct-fill" style="width: ${b.percentile}%"></div>
        <div class="pct-median-tick" title="50th percentile median: ${b.medianScore}"></div>
      </div>
      <div class="bracket-rank tabular">
        <span>${ordinal(b.percentile)} pct</span>
        <small>${sign}${b.diffFromMedian.toFixed(1)} vs. ${b.medianScore} med.</small>
      </div>
    `;
    container.appendChild(row);
  });
}

function updateSimulatorReadout(result, targetUsd) {
  const cur = result.currency;
  const localTarget = targetUsd * cur.pppPerUsd;
  const formattedTarget =
    cur.code === 'USD'
      ? `${formatMoney(targetUsd, 'USD')} / yr`
      : `${formatMoney(localTarget, cur.code)} / yr (≈ ${formatMoney(targetUsd, 'USD')})`;

  document.getElementById('sim-income-readout').textContent = formattedTarget;

  const pctAtTarget = estimatePercentileAtIncome(result.happinessScore, targetUsd);
  const medianAtTarget = quantileScoreAtIncome(QUANTILES.find(q => q.p === 50), targetUsd);
  const gap = result.happinessScore - medianAtTarget;

  const projectedScore = scoreForPercentileAtIncome(result.userPercentile, targetUsd);
  const deltaProj = projectedScore - result.happinessScore;

  document.getElementById('sim-rank-val').textContent = `${ordinal(pctAtTarget)} percentile`;
  document.getElementById('sim-rank-income').textContent = formatMoney(targetUsd, 'USD');

  document.getElementById('sim-median-gap').textContent =
    `${gap >= 0 ? '+' : ''}${gap.toFixed(1)} pts vs. median`;
  document.getElementById('sim-median-income').textContent = formatMoney(targetUsd, 'USD');
  document.getElementById('sim-median-score').textContent = medianAtTarget.toFixed(1);

  document.getElementById('sim-projected-val').textContent =
    `${projectedScore.toFixed(1)} / 100 (${deltaProj >= 0 ? '+' : ''}${deltaProj.toFixed(1)})`;
}

/**
 * Render interactive SVG faithfully modeling Killingsworth et al. (2023) Fig. 2
 */
function renderQuantileChart(result, targetUsd) {
  const container = document.getElementById('quantile-chart-container');
  const W = 820;
  const H = 390;
  const pad = { top: 34, right: 112, bottom: 52, left: 62 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  // Dynamic y-bounds so extreme user scores (e.g., 25 or 95) always fit cleanly
  const yMin = Math.min(44, Math.floor((result.happinessScore - 6) / 5) * 5);
  const yMax = Math.max(83, Math.ceil((result.happinessScore + 6) / 5) * 5);

  const xScale = inc => {
    const ln = Math.log(clampIncome(inc));
    return pad.left + ((ln - MIN_LN) / (MAX_LN - MIN_LN)) * plotW;
  };

  const yScale = score => {
    const clamped = Math.max(yMin, Math.min(yMax, score));
    return pad.top + ((yMax - clamped) / (yMax - yMin)) * plotH;
  };

  const x100k = xScale(100000);
  const xTicks = [15000, 30000, 60000, 120000, 240000, 480000];
  const yTicks = [];
  for (let y = Math.ceil(yMin / 10) * 10; y <= yMax; y += 10) {
    yTicks.push(y);
  }

  const curveColors = {
    85: '#0F766E',
    70: '#1D8A81',
    50: '#1B365D',
    30: '#5A6B7C',
    15: '#C84B31'
  };

  let curvesSvg = '';
  FIG2_QUANTILES.forEach(q => {
    const yStart = quantileScoreAtIncome(q, 12000);
    const yMid = quantileScoreAtIncome(q, 100000);
    const yEnd = quantileScoreAtIncome(q, 625000);

    const x0 = xScale(12000);
    const xM = x100k;
    const x1 = xScale(625000);

    const col = curveColors[q.p];
    const isFlatHigh = q.p === 15;
    const strokeW = q.p === 50 || q.p === 15 || q.p === 85 ? 2.6 : 1.9;

    curvesSvg += `
      <line x1="${x0.toFixed(1)}" y1="${yScale(yStart).toFixed(1)}" x2="${xM.toFixed(1)}" y2="${yScale(yMid).toFixed(1)}"
            stroke="${col}" stroke-width="${strokeW}" stroke-linecap="round" opacity="0.88" />
      <line x1="${xM.toFixed(1)}" y1="${yScale(yMid).toFixed(1)}" x2="${x1.toFixed(1)}" y2="${yScale(yEnd).toFixed(1)}"
            stroke="${col}" stroke-width="${strokeW}" stroke-linecap="round"
            ${isFlatHigh ? 'stroke-dasharray="6,4"' : ''} opacity="0.95" />
      <text x="${(x1 + 8).toFixed(1)}" y="${(yScale(yEnd) + 4).toFixed(1)}"
            fill="${col}" font-size="11.5" font-weight="700">${q.p}th pct</text>
    `;
  });

  // User position marker
  const ux = xScale(result.incomeUsd);
  const uy = yScale(result.happinessScore);

  // Simulator target marker (at same happiness score, comparing across income)
  const sx = xScale(targetUsd);
  const sy = uy;
  const simPct = estimatePercentileAtIncome(result.happinessScore, targetUsd);

  // Determine clean label anchor to avoid right-edge clipping
  const userAnchor = ux > W - 210 ? 'end' : 'start';
  const userDx = userAnchor === 'end' ? -14 : 14;
  const simAnchor = sx > W - 210 ? 'end' : 'start';
  const simDx = simAnchor === 'end' ? -12 : 12;

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img"
         aria-label="Quantile plot showing your happiness score of ${result.happinessScore} at ${formatMoney(result.incomeUsd, 'USD')}">
      <!-- Subtle regime background shading -->
      <rect x="${pad.left}" y="${pad.top}" width="${(x100k - pad.left).toFixed(1)}" height="${plotH}" fill="#F6F2EB" opacity="0.7"/>
      <rect x="${x100k.toFixed(1)}" y="${pad.top}" width="${(pad.left + plotW - x100k).toFixed(1)}" height="${plotH}" fill="#EDF8F6" opacity="0.45"/>

      <!-- Horizontal grid -->
      ${yTicks.map(y => `
        <line x1="${pad.left}" y1="${yScale(y).toFixed(1)}" x2="${pad.left + plotW}" y2="${yScale(y).toFixed(1)}"
              stroke="#E2DACD" stroke-width="1"/>
        <text x="${pad.left - 10}" y="${(yScale(y) + 4).toFixed(1)}" text-anchor="end"
              fill="#687684" font-size="11" font-weight="600">${y}</text>
      `).join('')}

      <!-- Vertical $100k threshold -->
      <line x1="${x100k.toFixed(1)}" y1="${pad.top - 4}" x2="${x100k.toFixed(1)}" y2="${pad.top + plotH}"
            stroke="#687684" stroke-width="1.4" stroke-dasharray="5,4"/>
      <rect x="${(x100k - 50).toFixed(1)}" y="7" width="100" height="20" rx="10" fill="#1B365D"/>
      <text x="${x100k.toFixed(1)}" y="20.5" text-anchor="middle" fill="#FFFFFF" font-size="10.5" font-weight="700">$100k Threshold</text>

      <!-- Axes -->
      <line x1="${pad.left}" y1="${pad.top + plotH}" x2="${pad.left + plotW}" y2="${pad.top + plotH}" stroke="#94A3B8" stroke-width="1.2"/>
      <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${pad.top + plotH}" stroke="#94A3B8" stroke-width="1.2"/>

      <!-- X-axis ticks -->
      ${xTicks.map(inc => `
        <line x1="${xScale(inc).toFixed(1)}" y1="${pad.top + plotH}" x2="${xScale(inc).toFixed(1)}" y2="${pad.top + plotH + 5}" stroke="#94A3B8"/>
        <text x="${xScale(inc).toFixed(1)}" y="${pad.top + plotH + 20}" text-anchor="middle"
              fill="#687684" font-size="11" font-weight="600">$${inc / 1000}k</text>
      `).join('')}

      <!-- Axis Titles -->
      <text x="${pad.left + plotW / 2}" y="${H - 10}" text-anchor="middle" fill="#435260" font-size="12" font-weight="700">
        Annual Household Income (USD, logarithmic scale)
      </text>
      <text x="18" y="${pad.top + plotH / 2}" transform="rotate(-90 18 ${pad.top + plotH / 2})"
            text-anchor="middle" fill="#435260" font-size="12" font-weight="700">
        Happiness Score (0–100)
      </text>

      <!-- Quantile Curves -->
      ${curvesSvg}

      <!-- Horizontal comparison connector between user and simulator income -->
      <line x1="${ux.toFixed(1)}" y1="${uy.toFixed(1)}" x2="${sx.toFixed(1)}" y2="${sy.toFixed(1)}"
            stroke="#1B365D" stroke-width="1.6" stroke-dasharray="3,3" opacity="0.65"/>

      <!-- Simulator comparison point -->
      <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="6" fill="#FFFFFF" stroke="#0F766E" stroke-width="2.5"/>
      <text x="${(sx + simDx).toFixed(1)}" y="${(sy + 20).toFixed(1)}" text-anchor="${simAnchor}"
            fill="#0F766E" font-size="11.5" font-weight="700"
            style="paint-order: stroke; stroke: #FFFFFF; stroke-width: 4.5px; stroke-linejoin: round;">
        At ${formatMoney(targetUsd, 'USD')}: ${ordinal(simPct)} pct
      </text>

      <!-- User primary marker -->
      <circle cx="${ux.toFixed(1)}" cy="${uy.toFixed(1)}" r="13" fill="#1B365D" opacity="0.16"/>
      <circle cx="${ux.toFixed(1)}" cy="${uy.toFixed(1)}" r="7.5" fill="#1B365D" stroke="#FFFFFF" stroke-width="2.5"/>
      <text x="${(ux + userDx).toFixed(1)}" y="${(uy - 12).toFixed(1)}" text-anchor="${userAnchor}"
            fill="#17212B" font-size="12" font-weight="800"
            style="paint-order: stroke; stroke: #FFFFFF; stroke-width: 5px; stroke-linejoin: round;">
        YOU (${result.happinessScore.toFixed(1)} · ${ordinal(result.userPercentile)} pct)
      </text>
    </svg>
  `;
}

/* ==========================================================================
   Share, Copy & Download Scorecard (PNG)
   ========================================================================== */
function buildShareUrl() {
  const payload = {
    m: state.momentScore,
    w: state.weekScore,
    kp: [state.kdHappiness ? 1 : 0, state.kdEnjoyment ? 1 : 0, state.kdSmiling ? 1 : 0].join(''),
    kb: [state.kdWorry ? 1 : 0, state.kdSadness ? 1 : 0].join(''),
    c: state.currency,
    i: Math.round(state.localIncome),
    f: [
      state.isMarried,
      state.isWeekend,
      state.isCaregiver,
      state.hasHeadache,
      state.miseryHeartbreak,
      state.miseryBereavement,
      state.miseryDepression
    ]
      .map(v => (v ? '1' : '0'))
      .join('')
  };
  const encoded = btoa(JSON.stringify(payload));
  const url = new URL(window.location.href);
  url.hash = `r=${encoded}`;
  return url.toString();
}

function tryLoadFromHash() {
  const hash = window.location.hash || '';
  if (!hash.startsWith('#r=')) return false;
  try {
    const raw = JSON.parse(atob(hash.slice(3)));
    state.momentScore = Math.max(0, Math.min(100, Number(raw.m) || 65));
    state.weekScore = Math.max(0, Math.min(100, Number(raw.w) || 65));
    if (typeof raw.kp === 'string' && raw.kp.length === 3) {
      state.kdHappiness = raw.kp[0] === '1';
      state.kdEnjoyment = raw.kp[1] === '1';
      state.kdSmiling = raw.kp[2] === '1';
    }
    if (typeof raw.kb === 'string' && raw.kb.length === 2) {
      state.kdWorry = raw.kb[0] === '1';
      state.kdSadness = raw.kb[1] === '1';
    }
    if (CURRENCIES[raw.c]) state.currency = raw.c;
    if (Number.isFinite(Number(raw.i))) state.localIncome = Math.max(0, Number(raw.i));
    if (typeof raw.f === 'string' && raw.f.length === 7) {
      state.isMarried = raw.f[0] === '1';
      state.isWeekend = raw.f[1] === '1';
      state.isCaregiver = raw.f[2] === '1';
      state.hasHeadache = raw.f[3] === '1';
      state.miseryHeartbreak = raw.f[4] === '1';
      state.miseryBereavement = raw.f[5] === '1';
      state.miseryDepression = raw.f[6] === '1';
    }
    syncAllInputs();
    showResults(computeAssessment(state));
    return true;
  } catch {
    return false;
  }
}

function downloadScorecardPng() {
  if (!currentResult) return;
  const r = currentResult;
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 675;
  const ctx = canvas.getContext('2d');

  // Background
  ctx.fillStyle = '#F9F6F0';
  ctx.fillRect(0, 0, 1200, 675);

  // Header gradient banner
  const grad = ctx.createLinearGradient(0, 0, 1200, 260);
  grad.addColorStop(0, '#162B49');
  grad.addColorStop(0.65, '#1B365D');
  grad.addColorStop(1, '#154D4A');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(40, 36, 1120, 240, 20);
  ctx.fill();

  ctx.fillStyle = '#FCD34D';
  ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('HAPPINESS & INCOME EXPLORER  ·  KILLINGSWORTH, KAHNEMAN & MELLERS (PNAS, 2023)', 76, 84);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 40px Georgia, serif';
  ctx.fillText(`Happier than ${r.userPercentile}% of peers at ${formatMoney(r.incomeUsd, 'USD')}/yr`, 76, 146);

  ctx.fillStyle = '#DCE6F2';
  ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `Estimated MK Score: ${r.happinessScore.toFixed(1)}/100   ·   Regime: ${r.regime.shortName}   ·   KD Positive Affect: ${r.kd.positivePct}%`,
    76,
    194
  );

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `Overall rank vs. $85k study median: ${ordinal(r.overallPercentile)} percentile  (Not-Blue: ${r.kd.notBluePct}%)`,
    76,
    236
  );

  // Cross-income comparison bars
  ctx.fillStyle = '#17212B';
  ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('How This Happiness Score Ranks Across Income Brackets', 56, 326);

  r.bracketComparisons.forEach((b, i) => {
    const y = 356 + i * 38;
    const isUser = i === r.closestBracketIdx;

    ctx.fillStyle = isUser ? '#1B365D' : '#435260';
    ctx.font = `${isUser ? '700' : '600'} 16px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(b.label, 56, y + 14);

    // Track
    ctx.fillStyle = '#E6DFD3';
    ctx.beginPath();
    ctx.roundRect(220, y, 760, 18, 9);
    ctx.fill();

    // Fill
    ctx.fillStyle = isUser ? '#1B365D' : '#0F766E';
    ctx.beginPath();
    ctx.roundRect(220, y, Math.max(12, (760 * b.percentile) / 100), 18, 9);
    ctx.fill();

    // 50% line
    ctx.fillStyle = '#687684';
    ctx.fillRect(220 + 380, y - 3, 2, 24);

    ctx.fillStyle = '#17212B';
    ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`${ordinal(b.percentile)} pct`, 1000, y + 14);
  });

  ctx.fillStyle = '#687684';
  ctx.font = '500 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    'Source: Killingsworth, M. A., Kahneman, D., & Mellers, B. (2023), PNAS 120(10), e2208661120. Cross-sectional associations, not causal proof.',
    56,
    644
  );

  const link = document.createElement('a');
  link.download = `happiness-scorecard-${Math.round(r.happinessScore)}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  showToast('Scorecard PNG downloaded');
}

/* ==========================================================================
   Event Wiring
   ========================================================================== */
function syncAllInputs() {
  momentSlider.value = state.momentScore;
  weekSlider.value = state.weekScore;
  syncStep1();
  syncKdButtons();
  renderCurrencyUI();
  syncCheckboxes();
  document.getElementById('employment-select').value = state.employment;
  document.getElementById('age-select').value = state.ageGroup;
}

momentSlider.addEventListener('input', e => {
  state.momentScore = Number(e.target.value);
  syncStep1();
});

weekSlider.addEventListener('input', e => {
  state.weekScore = Number(e.target.value);
  syncStep1();
});

document.querySelectorAll('[data-kd]').forEach(btn => {
  btn.addEventListener('click', () => {
    state[btn.dataset.kd] = btn.dataset.val === 'true';
    syncKdButtons();
  });
});

document.querySelectorAll('.currency-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    const oldCur = CURRENCIES[state.currency];
    const newCur = CURRENCIES[tab.dataset.currency];
    const currentUsd = state.localIncome / oldCur.pppPerUsd;
    state.currency = tab.dataset.currency;
    state.localIncome = Math.round((currentUsd * newCur.pppPerUsd) / 1000) * 1000;
    renderCurrencyUI();
  });
});

incomeInput.addEventListener('input', e => {
  const val = Math.max(0, Number(e.target.value) || 0);
  state.localIncome = val;
  const cur = CURRENCIES[state.currency];
  const usdEq = clampIncome(val / cur.pppPerUsd);
  incomeLogSlider.value = usdToSliderPos(usdEq).toFixed(1);
  usdEquivBadge.textContent =
    state.currency === 'USD'
      ? `Study scale: ${formatMoney(usdEq, 'USD')} / yr`
      : `≈ ${formatMoney(usdEq, 'USD')} US PPP / yr`;
});

incomeLogSlider.addEventListener('input', e => {
  const usd = sliderPosToUsd(e.target.value);
  const cur = CURRENCIES[state.currency];
  const rawLocal = usd * cur.pppPerUsd;
  const step = state.currency === 'INR' ? 50000 : 1000;
  state.localIncome = Math.round(rawLocal / step) * step;
  renderCurrencyUI();
});

document.getElementById('employment-select').addEventListener('change', e => {
  state.employment = e.target.value;
});

document.getElementById('age-select').addEventListener('change', e => {
  state.ageGroup = e.target.value;
});

[
  ['chk-married', 'isMarried'],
  ['chk-weekend', 'isWeekend'],
  ['chk-caregiver', 'isCaregiver'],
  ['chk-headache', 'hasHeadache'],
  ['chk-heartbreak', 'miseryHeartbreak'],
  ['chk-bereavement', 'miseryBereavement'],
  ['chk-depression', 'miseryDepression']
].forEach(([id, key]) => {
  const el = document.getElementById(id);
  el.addEventListener('change', () => {
    state[key] = el.checked;
    el.closest('label').classList.toggle('checked', el.checked);
  });
});

stepTabs.forEach(tab => {
  tab.addEventListener('click', () => goToStep(Number(tab.dataset.step)));
});

btnPrev.addEventListener('click', () => goToStep(state.step - 1));
btnNext.addEventListener('click', () => goToStep(state.step + 1));

form.addEventListener('submit', e => {
  e.preventDefault();
  showResults(computeAssessment(state));
});

function returnToAssessment() {
  resultsView.classList.remove('active');
  assessmentView.hidden = false;
  headerSampleBtn.hidden = false;
  headerRestartBtn.hidden = true;
  if (window.location.hash.startsWith('#r=')) {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.getElementById('btn-edit-answers').addEventListener('click', returnToAssessment);
headerRestartBtn.addEventListener('click', returnToAssessment);
brandHomeLink.addEventListener('click', e => {
  e.preventDefault();
  returnToAssessment();
});

function loadSampleProfile() {
  Object.assign(state, {
    momentScore: 68,
    weekScore: 66,
    kdHappiness: true,
    kdEnjoyment: true,
    kdSmiling: true,
    kdWorry: false,
    kdSadness: false,
    currency: 'USD',
    localIncome: 85000,
    employment: 'employed',
    ageGroup: '30-44',
    isMarried: true,
    isWeekend: false,
    isCaregiver: false,
    hasHeadache: false,
    miseryHeartbreak: false,
    miseryBereavement: false,
    miseryDepression: false
  });
  syncAllInputs();
  showResults(computeAssessment(state));
}

headerSampleBtn.addEventListener('click', loadSampleProfile);
inlineSampleBtn.addEventListener('click', loadSampleProfile);

simSlider.addEventListener('input', e => {
  if (!currentResult) return;
  simIncomeUsd = sliderPosToUsd(e.target.value);
  updateSimulatorReadout(currentResult, simIncomeUsd);
  renderQuantileChart(currentResult, simIncomeUsd);
});

document.getElementById('btn-copy-summary').addEventListener('click', async () => {
  if (!currentResult) return;
  const r = currentResult;
  const text =
    `My Happiness & Income Benchmark (Killingsworth, Kahneman & Mellers, PNAS 2023)\n` +
    `• Happiness Score: ${r.happinessScore.toFixed(1)} / 100\n` +
    `• Peer Rank (${formatMoney(r.incomeUsd, 'USD')}/yr): ${ordinal(r.userPercentile)} percentile\n` +
    `• Overall Rank (vs. $85k median): ${ordinal(r.overallPercentile)} percentile\n` +
    `• Regime: ${r.regime.name}\n` +
    `• KD Dichotomous Affect: ${r.kd.positivePct}% Positive, ${r.kd.notBluePct}% Not-Blue`;
  try {
    await navigator.clipboard.writeText(text);
    showToast('Summary copied to clipboard');
  } catch {
    showToast('Could not copy automatically — select text to copy');
  }
});

document.getElementById('btn-copy-link').addEventListener('click', async () => {
  const url = buildShareUrl();
  try {
    await navigator.clipboard.writeText(url);
    showToast('Shareable result link copied');
  } catch {
    window.location.hash = new URL(url).hash;
    showToast('Updated URL bar with shareable link');
  }
});

document.getElementById('btn-download-card').addEventListener('click', downloadScorecardPng);

// Initialize
syncAllInputs();
goToStep(0);
tryLoadFromHash();
