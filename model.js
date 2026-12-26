/**
 * Empirical Quantile & Well-Being Model
 * Calibrated directly to:
 * Killingsworth, M. A., Kahneman, D., & Mellers, B. (2023).
 * "Income and emotional well-being: A conflict resolved."
 * PNAS, 120(10), e2208661120. https://doi.org/10.1073/pnas.2208661120
 */

const THRESHOLD_INCOME = 100000;
const MIN_INCOME = 10000;
const MAX_INCOME = 625000; // MK pools >$500k to midpoint $625,000

/**
 * Piecewise natural-log quantile regression parameters from Fig. 2 & Table 1.
 * Anchored at $100,000/yr so every percentile reproduces the exact slopes
 * below and above $100,000 reported in Killingsworth et al. (2023).
 */
export const QUANTILES = [
  { p: 5,  yAt100k: 45.2, slopeLow: 2.34, slopeHigh: 0.25, sigHigh: false, tLow: 4.7, tHigh: 0.5 },
  { p: 10, yAt100k: 49.5, slopeLow: 1.75, slopeHigh: 0.52, sigHigh: false, tLow: 6.6, tHigh: 1.4 },
  { p: 15, yAt100k: 52.5, slopeLow: 1.90, slopeHigh: 0.34, sigHigh: false, tLow: 8.4, tHigh: 0.95, inFig2: true },
  { p: 20, yAt100k: 54.1, slopeLow: 1.84, slopeHigh: 0.62, sigHigh: false, tLow: 8.5, tHigh: 1.8 },
  { p: 25, yAt100k: 55.9, slopeLow: 1.52, slopeHigh: 1.12, sigHigh: true,  tLow: 6.8, tHigh: 3.3 },
  { p: 30, yAt100k: 57.5, slopeLow: 1.32, slopeHigh: 1.21, sigHigh: true,  tLow: 6.3, tHigh: 4.3, inFig2: true },
  { p: 35, yAt100k: 59.2, slopeLow: 1.26, slopeHigh: 1.21, sigHigh: true,  tLow: 6.8, tHigh: 4.1 },
  { p: 50, yAt100k: 63.6, slopeLow: 1.25, slopeHigh: 1.47, sigHigh: true,  tLow: 6.6, tHigh: 4.7, inFig2: true },
  { p: 70, yAt100k: 69.6, slopeLow: 1.18, slopeHigh: 1.92, sigHigh: true,  tLow: 5.3, tHigh: 5.5, inFig2: true },
  { p: 85, yAt100k: 76.1, slopeLow: 0.78, slopeHigh: 1.99, sigHigh: true,  tLow: 2.8, tHigh: 4.5, inFig2: true }
];

export const FIG2_QUANTILES = QUANTILES.filter(q => q.inFig2);

/**
 * Currency PPP mapping so global users can enter local household income
 * while comparing against the US adult sample (MK 2009-2015 / 2023 study).
 * Uses approximate World Bank PPP conversion factors for household purchasing power.
 */
export const CURRENCIES = {
  USD: {
    code: 'USD',
    symbol: '$',
    label: 'USD ($)',
    pppPerUsd: 1,
    note: 'Direct US household income (matches study currency)',
    presets: [20000, 45000, 85000, 125000, 250000, 500000]
  },
  INR: {
    code: 'INR',
    symbol: '₹',
    label: 'INR (₹ · PPP)',
    pppPerUsd: 23, // ~₹23 per $1 USD purchasing-power parity
    note: 'Converted to US purchasing-power parity (~₹23 ≈ $1 USD living-standard equiv.)',
    presets: [460000, 1000000, 2000000, 3000000, 5500000, 11500000]
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    label: 'EUR (€ · PPP)',
    pppPerUsd: 0.78,
    note: 'Converted to US purchasing-power parity (~€0.78 ≈ $1 USD)',
    presets: [16000, 35000, 66000, 98000, 195000, 390000]
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    label: 'GBP (£ · PPP)',
    pppPerUsd: 0.72,
    note: 'Converted to US purchasing-power parity (~£0.72 ≈ $1 USD)',
    presets: [15000, 32000, 61000, 90000, 180000, 360000]
  }
};

export const COMPARISON_BRACKETS = [
  { income: 20000,  label: '$20,000 / yr',  tag: 'Low income' },
  { income: 45000,  label: '$45,000 / yr',  tag: 'Study 25th pct' },
  { income: 85000,  label: '$85,000 / yr',  tag: 'Study median' },
  { income: 100000, label: '$100,000 / yr', tag: 'Flattening threshold' },
  { income: 137500, label: '$137,500 / yr', tag: 'Study 75th pct' },
  { income: 250000, label: '$250,000 / yr', tag: 'High income' },
  { income: 550000, label: '$500k+ / yr',   tag: 'Top 1.2% of sample' }
];

export function clampIncome(incomeUsd) {
  return Math.max(MIN_INCOME, Math.min(MAX_INCOME, Number(incomeUsd) || 85000));
}

/**
 * Evaluate a specific quantile curve (e.g., 15th, 50th, 85th) at any USD income.
 */
export function quantileScoreAtIncome(quantileObj, incomeUsd) {
  const inc = clampIncome(incomeUsd);
  const deltaLn = Math.log(inc / THRESHOLD_INCOME);
  const slope = inc <= THRESHOLD_INCOME ? quantileObj.slopeLow : quantileObj.slopeHigh;
  return quantileObj.yAt100k + slope * deltaLn;
}

/**
 * Standard normal CDF approximation (Abramowitz & Stegun 7.1.26)
 * Used only for smooth tail extrapolation below 5th or above 85th percentile.
 */
function normalCdf(z) {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}

/**
 * Estimate a person's happiness percentile (1–99) within a given USD income group.
 */
export function estimatePercentileAtIncome(happinessScore, incomeUsd) {
  const pts = QUANTILES.map(q => ({
    p: q.p,
    y: quantileScoreAtIncome(q, incomeUsd)
  }));

  // Tail below 5th percentile
  if (happinessScore <= pts[0].y) {
    const median = pts.find(d => d.p === 50).y;
    const sdLow = (median - pts[0].y) / 1.6449;
    const z = (happinessScore - median) / Math.max(sdLow, 6);
    return Math.max(1, Math.min(5, Math.round(normalCdf(z) * 100)));
  }

  // Tail above 85th percentile
  const last = pts[pts.length - 1];
  if (happinessScore >= last.y) {
    const median = pts.find(d => d.p === 50).y;
    const sdHigh = (last.y - median) / 1.0364;
    const z = (happinessScore - median) / Math.max(sdHigh, 6);
    return Math.max(85, Math.min(99, Math.round(normalCdf(z) * 100)));
  }

  // Piecewise linear interpolation across empirical quantiles
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (happinessScore >= a.y && happinessScore <= b.y) {
      const frac = b.y === a.y ? 0 : (happinessScore - a.y) / (b.y - a.y);
      return Math.round(a.p + frac * (b.p - a.p));
    }
  }

  return 50;
}

/**
 * Given a target percentile (1–99) and income, interpolate expected happiness score.
 */
export function scoreForPercentileAtIncome(percentile, incomeUsd) {
  const p = Math.max(1, Math.min(99, percentile));
  const pts = QUANTILES.map(q => ({
    p: q.p,
    y: quantileScoreAtIncome(q, incomeUsd)
  }));

  const median = pts.find(d => d.p === 50).y;

  if (p <= pts[0].p) {
    const sdLow = (median - pts[0].y) / 1.6449;
    // Approximate inverse normal for p in [1..5]
    const zMap = { 1: -2.326, 2: -2.054, 3: -1.881, 4: -1.751, 5: -1.645 };
    return median + (zMap[Math.round(p)] ?? -1.645) * sdLow;
  }

  const last = pts[pts.length - 1];
  if (p >= last.p) {
    const sdHigh = (last.y - median) / 1.0364;
    // Smooth rational approx for upper tail z
    const qNorm = (p - 85) / 14; // 0..1
    const z = 1.0364 + qNorm * (2.326 - 1.0364);
    return Math.min(98, median + z * sdHigh);
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (p >= a.p && p <= b.p) {
      const frac = (p - a.p) / (b.p - a.p);
      return a.y + frac * (b.y - a.y);
    }
  }
  return median;
}

/**
 * Compute composite person-level happiness score (0–100) from the user's responses.
 *
 * Weights align with Killingsworth's continuous experience-sampling measure
 * (primary signal: moment + typical week) gently stabilized by KD's 5 yesterday
 * affect items so a single fleeting moment doesn't wildly distort person-level standing.
 */
export function computeAssessment(inputs) {
  const moment = Number(inputs.momentScore); // 0..100
  const week = Number(inputs.weekScore);     // 0..100

  // KD Dichotomous scores (exact Kahneman & Deaton 2010 scoring)
  const positiveItems = [inputs.kdHappiness, inputs.kdEnjoyment, inputs.kdSmiling];
  const blueItems = [inputs.kdWorry, inputs.kdSadness];

  const positiveAvg = positiveItems.filter(Boolean).length / 3; // 0..1
  const notBlueAvg = (2 - blueItems.filter(Boolean).length) / 2; // 0..1
  const kdCombinedPct = ((positiveAvg + notBlueAvg) / 2) * 100;

  // Experience-sampling continuous estimate (person-level)
  // 55% typical past-week baseline + 35% right-now sample + 10% yesterday KD calibration
  const rawComposite = (week * 0.55) + (moment * 0.35) + (kdCombinedPct * 0.10);
  const happinessScore = Math.max(5, Math.min(98, Math.round(rawComposite * 10) / 10));

  const currency = CURRENCIES[inputs.currency] || CURRENCIES.USD;
  const localIncome = Math.max(0, Number(inputs.localIncome) || 0);
  const incomeUsdRaw = localIncome / currency.pppPerUsd;
  const incomeUsdClamped = clampIncome(incomeUsdRaw);

  const userPercentile = estimatePercentileAtIncome(happinessScore, incomeUsdClamped);
  const overallMedianScore = quantileScoreAtIncome(QUANTILES.find(q => q.p === 50), 85000);
  const overallPercentile = estimatePercentileAtIncome(happinessScore, 85000);

  // Determine which of the paper's 3 regimes applies to this user
  let regime;
  if (userPercentile <= 20) {
    regime = {
      id: 'flattening',
      name: 'Flattening Regime (Bottom 20%)',
      shortName: 'Flattening Regime',
      color: '#C84B31',
      explanation:
        'In Killingsworth & Kahneman’s reanalysis, people in the least happy 15–20% see rapid emotional gains as income rises toward $100k, after which the slope flattens dramatically (P = 0.0002 at the 15th percentile). Beyond that threshold, non-financial miseries tend to matter far more than extra income.'
    };
  } else if (userPercentile >= 70) {
    regime = {
      id: 'accelerating',
      name: 'Accelerating Regime (Happiest 30%)',
      shortName: 'Accelerating Regime',
      color: '#0F766E',
      explanation:
        'An unexpected finding of the 2023 paper: for the happiest 30% of people (70th–85th percentiles), happiness does not plateau at $100k—it actually climbs faster with log(income) above $100,000 (P = 0.023 at the 85th percentile).'
    };
  } else {
    regime = {
      id: 'linear',
      name: 'Steady Linear-Log Regime (Middle Majority)',
      shortName: 'Steady Climb Regime',
      color: '#1B365D',
      explanation:
        'You sit in the middle majority (25th–69th percentiles), where emotional well-being rises steadily and roughly linearly with log(income) both below and above $100,000, matching Killingsworth’s overall average trend.'
    };
  }

  // Compare user against every standard income bracket
  const bracketComparisons = COMPARISON_BRACKETS.map(b => {
    const pct = estimatePercentileAtIncome(happinessScore, b.income);
    const medianAtBracket = quantileScoreAtIncome(QUANTILES.find(q => q.p === 50), b.income);
    const diffFromMedian = Math.round((happinessScore - medianAtBracket) * 10) / 10;
    return {
      ...b,
      localEquivalent: Math.round(b.income * currency.pppPerUsd),
      percentile: pct,
      medianScore: Math.round(medianAtBracket * 10) / 10,
      diffFromMedian
    };
  });

  // Identify closest comparison bracket to user's own income
  let closestBracketIdx = 0;
  let minLogDist = Infinity;
  bracketComparisons.forEach((b, idx) => {
    const d = Math.abs(Math.log(b.income) - Math.log(incomeUsdClamped));
    if (d < minLogDist) {
      minLogDist = d;
      closestBracketIdx = idx;
    }
  });

  // KD Ceiling effect diagnosis
  const hitPositiveCeiling = positiveAvg === 1;
  const hitNotBlueCeiling = notBlueAvg === 1;
  let kdInsight;
  if (hitPositiveCeiling && hitNotBlueCeiling) {
    kdInsight = `You scored 100% on both Kahneman & Deaton dichotomous scales—just like the majority of high-income respondents (89% positive affect, 81% not-blue). Notice the paper’s core lesson: KD’s Yes/No scale hits a ceiling here and can’t distinguish whether you are at the 55th or 95th percentile, whereas MK’s continuous scale places you at the ${ordinal(userPercentile)} percentile.`;
  } else if (positiveAvg <= 0.34 || notBlueAvg === 0) {
    kdInsight = `Your yesterday affect scores (${Math.round(positiveAvg * 100)}% positive, ${Math.round(notBlueAvg * 100)}% not-blue) fall in the region where Kahneman & Deaton’s dichotomous scale is most sensitive—capturing unhappiness rather than fine degrees of happiness.`;
  } else {
    kdInsight = `You scored ${Math.round(positiveAvg * 100)}% positive affect (KD high-income average: 89%) and ${Math.round(notBlueAvg * 100)}% not-blue (KD high-income average: 81%). Combining this with continuous sampling reveals nuance that binary Yes/No surveys miss.`;
  }

  // Personalized circumstance commentary based directly on KD/MK benchmarks
  const circumstanceNotes = [];
  if (inputs.hasHeadache) {
    circumstanceNotes.push(
      'You noted a headache or physical discomfort today. Kahneman & Deaton found a headache has more than 3× the emotional impact of a four-fold difference in income—so today’s snapshot may underestimate your usual baseline.'
    );
  }
  if (inputs.isWeekend) {
    circumstanceNotes.push(
      'You’re checking in on a weekend or day off, which KD found lifts daily emotional well-being roughly as much as a ~4× higher income.'
    );
  }
  if (inputs.isCaregiver) {
    circumstanceNotes.push(
      'You reported caregiving responsibilities. In KD’s benchmarks, the daily emotional weight of being a caregiver is roughly equal in magnitude to a ~4× income gap.'
    );
  }
  if (inputs.isMarried) {
    circumstanceNotes.push(
      'Being married was associated with about half the emotional effect of a ~4× income difference in KD’s analysis (37% of Killingsworth’s sample was married).'
    );
  }
  const activeMiseries = [];
  if (inputs.miseryHeartbreak) activeMiseries.push('heartbreak');
  if (inputs.miseryBereavement) activeMiseries.push('bereavement');
  if (inputs.miseryDepression) activeMiseries.push('persistent low mood');
  if (activeMiseries.length > 0) {
    circumstanceNotes.push(
      `You indicated navigating ${activeMiseries.join(', ')}. Killingsworth et al. explicitly highlight these as examples of deep miseries that higher income above $100,000 generally cannot alleviate—which helps explain why the bottom 15–20% curve flattens.`
    );
  }
  if (circumstanceNotes.length === 0) {
    circumstanceNotes.push(
      'Remember the paper’s key effect-size perspective: across the entire sample, the correlation between average happiness and log(income) is modest (r = 0.09), with medians shifting by only ~5 points between $15k and $250k. Everyday circumstances—like health, rest, and relationships—carry comparable or larger weight.'
    );
  }

  return {
    happinessScore,
    momentScore: moment,
    weekScore: week,
    incomeUsdRaw,
    incomeUsd: incomeUsdClamped,
    localIncome,
    currency,
    userPercentile,
    overallPercentile,
    overallMedianScore: Math.round(overallMedianScore * 10) / 10,
    regime,
    kd: {
      positivePct: Math.round(positiveAvg * 100),
      notBluePct: Math.round(notBlueAvg * 100),
      positiveCount: positiveItems.filter(Boolean).length,
      blueCount: blueItems.filter(Boolean).length,
      insight: kdInsight
    },
    bracketComparisons,
    closestBracketIdx,
    circumstanceNotes,
    activeMiseries
  };
}

export function ordinal(n) {
  const num = Math.round(n);
  const s = ['th', 'st', 'nd', 'rd'];
  const v = num % 100;
  return num + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function formatMoney(amount, currencyCode = 'USD') {
  const cur = CURRENCIES[currencyCode] || CURRENCIES.USD;
  const val = Math.round(amount);
  if (currencyCode === 'INR') {
    if (val >= 10000000) return `₹${(val / 10000000).toFixed(2).replace(/\.00$/, '')} Cr`;
    if (val >= 100000) return `₹${(val / 100000).toFixed(1).replace(/\.0$/, '')} L`;
    return `₹${val.toLocaleString('en-IN')}`;
  }
  if (val >= 1000000) return `${cur.symbol}${(val / 1000000).toFixed(2).replace(/\.00$/, '')}M`;
  return `${cur.symbol}${val.toLocaleString('en-US')}`;
}
