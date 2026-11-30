/**
 * FFT utilities + demo signals (browser port of FFTDecomposition.ipynb).
 * Signal 0 approximates a wind-like series (no welib dependency).
 */
(function (global) {
  "use strict";

  // Deterministic PRNG (mulberry32) so noise signals are stable across reloads
  function mulberry32(a) {
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function linspace(a, b, n, endpoint) {
    const out = new Float64Array(n);
    if (n === 1) {
      out[0] = a;
      return out;
    }
    const last = endpoint === false ? n : n - 1;
    const h = (b - a) / last;
    for (let i = 0; i < n; i++) out[i] = a + i * h;
    return out;
  }

  /** Minimal radix-2-ish real FFT via DFT for N<=1024 (class demos). */
  function rfft(y) {
    const N = y.length;
    const nFreq = Math.floor(N / 2) + 1;
    const re = new Float64Array(nFreq);
    const im = new Float64Array(nFreq);
    for (let k = 0; k < nFreq; k++) {
      let sr = 0;
      let si = 0;
      const w = (-2 * Math.PI * k) / N;
      for (let n = 0; n < N; n++) {
        const ang = w * n;
        sr += y[n] * Math.cos(ang);
        si += y[n] * Math.sin(ang);
      }
      re[k] = sr;
      im[k] = si;
    }
    return { re, im, N };
  }

  function fftComponents(t, y, n, goodPhase) {
    const dt = t[1] - t[0];
    const { re, im, N } = rfft(y);
    const nFreq = re.length;
    const amplitudes = new Float64Array(nFreq);
    const phases = new Float64Array(nFreq);
    const freqs = new Float64Array(nFreq);
    for (let k = 0; k < nFreq; k++) {
      freqs[k] = k / (N * dt);
      amplitudes[k] = Math.hypot(re[k], im[k]) / N;
      phases[k] = Math.atan2(im[k], re[k]);
    }
    // Double positive (non-DC, non-Nyquist) amplitudes for real signals
    for (let k = 1; k < nFreq - 1; k++) amplitudes[k] *= 2;
    if (nFreq > 1 && N % 2 === 0) {
      // Nyquist already correct (not doubled) — matches numpy rfft convention used in notebook
    }

    const nUse = n == null ? nFreq : Math.min(n, nFreq);
    const components = [];
    for (let i = 0; i < nUse; i++) {
      const c = new Float64Array(t.length);
      const A = amplitudes[i];
      const f = freqs[i];
      const ph = goodPhase ? phases[i] : 0;
      for (let j = 0; j < t.length; j++) {
        c[j] = A * Math.cos(2 * Math.PI * f * t[j] + ph);
      }
      components.push(c);
    }
    return { freqs, amplitudes, phases, components, nFreq };
  }

  function clampSamples(n) {
    return Math.max(64, Math.min(2048, Math.round(n)));
  }

  /** Rough Kaimal-like wind surrogate: low-frequency colored noise. */
  function windLikeSignal(tmax, nmax) {
    const T = tmax == null || !(tmax > 0) ? 10 : tmax;
    const nPts = clampSamples(T * 100); // ~100 Hz, matches original 1000@10s
    const t = linspace(0, T, nPts, true);
    const rand = mulberry32(0);
    const N = t.length;
    const y = new Float64Array(N);
    // Sum of many random-phase tones with ~1/f PSD envelope
    for (let k = 1; k <= 120; k++) {
      const f = k * 0.1; // Hz
      const S = 1 / (1 + Math.pow(f / 0.4, 5 / 3)); // mild Kolmogorov-ish roll-off
      const A = Math.sqrt(S) * (0.4 + 0.6 * rand());
      const ph = 2 * Math.PI * rand();
      for (let i = 0; i < N; i++) {
        y[i] += A * Math.cos(2 * Math.PI * f * t[i] + ph);
      }
    }
    // Shift/scale to look like a wind fluctuation about a mean
    let mean = 0;
    for (let i = 0; i < N; i++) mean += y[i];
    mean /= N;
    for (let i = 0; i < N; i++) y[i] = 10 + 0.35 * (y[i] - mean);
    return {
      t,
      y,
      s: "wind-like (Kaimal-ish surrogate)",
      nmax: nmax == null || !(nmax >= 0) ? 100 : Math.floor(nmax),
      tmax: T,
    };
  }

  function defaultTmax(i) {
    return i === 0 ? 10 : 1;
  }

  function defaultNmax(i) {
    return i === 0 ? 100 : 5;
  }

  function getSignal(i, opts) {
    opts = opts || {};
    const rand = mulberry32(0);
    const T =
      opts.tmax != null && opts.tmax > 0 ? Number(opts.tmax) : defaultTmax(i);
    const nmaxRaw =
      opts.nmax != null && opts.nmax >= 0
        ? Math.floor(Number(opts.nmax))
        : defaultNmax(i);

    if (i === 0) return windLikeSignal(T, nmaxRaw);

    const nPts = clampSamples(T * 500); // ~500 Hz, matches original 500@1s
    const t = linspace(0, T, nPts, false);
    let y = new Float64Array(t.length);
    let s = "";

    if (i === 1) {
      for (let j = 0; j < t.length; j++) {
        y[j] = Math.cos(2 * Math.PI * 5 * t[j] + Math.PI / 4);
      }
      s = "cos(2π·5·t + π/4)";
    } else if (i === 2) {
      for (let j = 0; j < t.length; j++) {
        y[j] =
          Math.cos(2 * Math.PI * 5 * t[j]) + Math.cos(2 * Math.PI * 10 * t[j]);
      }
      s = "cos(2π·5·t) + cos(2π·10·t)";
    } else if (i === 3) {
      for (let j = 0; j < t.length; j++) {
        y[j] =
          0.6 * Math.sin(2 * Math.PI * 3 * t[j] + Math.PI / 6) +
          0.3 * Math.sin(2 * Math.PI * 8 * t[j]) +
          0.5 * Math.sin(2 * Math.PI * 12 * t[j] - Math.PI / 3);
      }
      s =
        "0.6·sin(2·π·3·t + π/6) + 0.3·sin(2·π·8·t) + 0.5·sin(2·π·12·t − π/3)";
    } else if (i === 4 || i === 5) {
      // Same tones for both; only option 4 adds noise
      for (let j = 0; j < t.length; j++) {
        y[j] =
          Math.sin(2 * Math.PI * 7 * t[j]) +
          0.7 * Math.sin(2 * Math.PI * 15 * t[j] + Math.PI / 5);
      }
      if (i === 4) {
        for (let j = 0; j < t.length; j++) {
          y[j] += 0.3 * (rand() * 2 - 1);
        }
        s = "sin(2·π·7·t) + 0.7·sin(2·π·15·t + π/5) + noise";
      } else {
        s = "sin(2·π·7·t) + 0.7·sin(2·π·15·t + π/5)";
      }
    }
    return { t, y, s, nmax: nmaxRaw, tmax: T };
  }

  function dominantOrder(amplitudes, continuous) {
    const I = Array.from({ length: amplitudes.length }, (_, i) => i);
    if (continuous) return I;
    return I.sort((a, b) => amplitudes[b] - amplitudes[a]);
  }

  global.FFTDemo = {
    getSignal,
    defaultTmax,
    defaultNmax,
    fftComponents,
    dominantOrder,
  };
})(typeof window !== "undefined" ? window : globalThis);
