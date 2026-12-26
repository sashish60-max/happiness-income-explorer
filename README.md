# Happiness & Income Explorer

An interactive web application that estimates your emotional well-being and compares your happiness percentile against peers across income brackets—grounded directly in the empirical findings of **Killingsworth, Kahneman, & Mellers (2023)** (*PNAS*).

**Live App (GitHub Pages):** https://sashish60-max.github.io/happiness-income-explorer/

---

## Research Basis

This tool translates the joint adversarial collaboration paper into an interactive self-assessment:

> Killingsworth, M. A., Kahneman, D., & Mellers, B. (2023). *Income and emotional well-being: A conflict resolved.* Proceedings of the National Academy of Sciences (PNAS), 120(10), e2208661120. https://doi.org/10.1073/pnas.2208661120

### Factors Captured from the Paper

1. **Killingsworth Continuous Experience-Sampling Scale (0–100):** Captures both immediate momentary happiness (*"How do you feel right now?"*) and typical recent baseline on a continuous *"Very bad"* to *"Very good"* scale.
2. **Kahneman & Deaton Dichotomous Affect Items (Yes/No):** Replicates the 3 positive-affect items (*happiness, enjoyment, frequent smiling*) and 2 *"blue"* negative-affect items (*worry, sadness*) to illustrate how binary surveys hit a **ceiling effect** (89% positive / 81% not-blue at high incomes).
3. **Piecewise Log-Income Quantile Regression (Fig. 2 & Table 1):** Uses the published natural-log slopes below and above the inflation-adjusted **$100,000/yr** threshold across the 5th through 85th percentiles:
   - **Least Happy 15–20% (Flattening Regime):** Steep gains up to $100k, flattening above $100k (`15th pct: 1.90 → 0.34, P = 0.0002`).
   - **Middle Majority (Steady Linear-Log Regime):** Consistent climb across all incomes (`50th pct: 1.25 → 1.47`).
   - **Happiest ~30% (Accelerating Regime):** Accelerated slope above $100k (`85th pct: 0.78 → 1.99, P = 0.023`).
4. **Life Circumstances & Effect-Size Benchmarks:** Contextualizes results against KD’s empirical benchmarks (~4× income difference ≈ equal to a weekend or being a caregiver, ~2× being married, and <⅓ the effect of a headache) and non-financial emotional burdens (*heartbreak, bereavement, persistent low mood*).
5. **Global Currency Support (PPP):** Supports direct **USD ($)** input as well as **INR (₹)**, **EUR (€)**, and **GBP (£)** mapped via approximate purchasing-power parity (PPP).

---

## Features

- **4-Step Guided Assessment** with mobile-first responsive layout
- **Interactive Quantile Landscape Chart** (modeled on Fig. 2) plotting your position against the 15th, 30th, 50th, 70th, and 85th percentile curves
- **What-If Income Bracket Simulator** to see how your happiness score ranks among earners from $10k to $625k+/yr
- **Cross-Income Comparison Matrix** across 7 benchmark salary bands
- **100% Client-Side & Private:** Zero backend or tracking; all calculations run locally in your browser
- **Shareable Links & Downloadable PNG Scorecard**

---

## Running Locally

Because the app uses standard ES modules with zero build step, serve the folder with any static HTTP server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

---

## Disclaimer

The quantile curves reflect **cross-sectional associations** among 33,391 employed US adults (ages 18–65), not causal guarantees. This tool is designed for educational exploration and is not a clinical or medical assessment.
