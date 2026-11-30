const formulaEl = document.getElementById("signalFormula");
const signalSelect = document.getElementById("signalSelect");
const nSlider = document.getElementById("nSlider");
const nValue = document.getElementById("nValue");
const nmaxEl = document.getElementById("nmax");
const tmaxEl = document.getElementById("tmax");
const xlogEl = document.getElementById("xlog");
const ylogEl = document.getElementById("ylog");
const xlimEl = document.getElementById("xlim");
const goodPhaseEl = document.getElementById("goodPhase");
const continuousEl = document.getElementById("continuous");

let timeChart, ampChart, phaseChart;
let cache = null;

const fontFamily = "'IBM Plex Sans', sans-serif";
const titleFont = { family: "'Syne', sans-serif", size: 14, weight: "700" };

const commonOpts = {
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: 0 },
  interaction: { mode: "index", intersect: false },
  plugins: {
    legend: {
      labels: { boxWidth: 10, font: { family: fontFamily, size: 11 } },
    },
  },
};

function makeCharts() {
  timeChart = new Chart(document.getElementById("timeChart"), {
    type: "line",
    data: { labels: [], datasets: [] },
    options: {
      ...commonOpts,
      elements: {
        point: { radius: 0 },
        line: { borderWidth: 2, tension: 0 },
      },
      plugins: {
        ...commonOpts.plugins,
        title: {
          display: true,
          text: "Time Domain Signal",
          align: "start",
          font: titleFont,
        },
      },
      scales: {
        x: {
          type: "linear",
          title: { display: true, text: "t [s]" },
          grid: { color: "rgba(26,31,28,0.06)" },
        },
        y: {
          type: "linear",
          grid: { color: "rgba(26,31,28,0.06)" },
        },
      },
    },
  });

  ampChart = new Chart(document.getElementById("ampChart"), {
    type: "line",
    data: { datasets: [] },
    options: {
      ...commonOpts,
      elements: {
        point: { radius: 0 },
        line: { borderWidth: 1.6, tension: 0 },
      },
      plugins: {
        ...commonOpts.plugins,
        title: {
          display: true,
          text: "FFT Amplitude Spectrum",
          align: "start",
          font: titleFont,
        },
      },
      scales: {
        x: {
          type: "linear",
          title: { display: true, text: "Frequency [Hz]" },
          grid: { color: "rgba(26,31,28,0.06)" },
        },
        y: {
          type: "linear",
          grid: { color: "rgba(26,31,28,0.06)" },
        },
      },
    },
  });

  phaseChart = new Chart(document.getElementById("phaseChart"), {
    type: "line",
    data: { datasets: [] },
    options: {
      ...commonOpts,
      elements: {
        point: { radius: 0 },
        line: { borderWidth: 1.6, tension: 0 },
      },
      plugins: {
        ...commonOpts.plugins,
        title: {
          display: true,
          text: "FFT Phase Spectrum",
          align: "start",
          font: titleFont,
        },
      },
      scales: {
        x: {
          type: "linear",
          title: { display: true, text: "Frequency [Hz]" },
          grid: { color: "rgba(26,31,28,0.06)" },
        },
        y: {
          type: "linear",
          min: -180,
          max: 180,
          ticks: { stepSize: 90 },
          grid: { color: "rgba(26,31,28,0.06)" },
        },
      },
    },
  });
}

function applyAxisOptions() {
  const xlog = xlogEl.checked;
  const ylog = ylogEl.checked;
  const xlimRaw = xlimEl.value.trim();
  const xlim = xlimRaw === "" ? null : Number(xlimRaw);

  for (const chart of [ampChart, phaseChart]) {
    chart.options.scales.x.type = xlog ? "logarithmic" : "linear";
    if (xlim != null && Number.isFinite(xlim) && xlim > 0) {
      chart.options.scales.x.min = xlog ? 0.001 : 0;
      chart.options.scales.x.max = xlim;
    } else {
      delete chart.options.scales.x.min;
      delete chart.options.scales.x.max;
    }
  }
  ampChart.options.scales.y.type = ylog ? "logarithmic" : "linear";
  if (ylog) ampChart.options.scales.y.min = 1e-4;
  else delete ampChart.options.scales.y.min;
}

function xy(xs, ys) {
  const out = new Array(xs.length);
  for (let i = 0; i < xs.length; i++) out[i] = { x: xs[i], y: ys[i] };
  return out;
}

function rebuildSpectrum() {
  const sig = cache.signal;
  const goodPhase = goodPhaseEl.checked;
  const continuous = continuousEl.checked;
  const fft = window.FFTDemo.fftComponents(sig.t, sig.y, null, goodPhase);
  const I = window.FFTDemo.dominantOrder(fft.amplitudes, continuous);

  const phasesDeg = Array.from(fft.phases, (p, i) =>
    fft.amplitudes[i] < 1e-3 ? 0 : (p * 180) / Math.PI
  );
  const phasesSel = phasesDeg.slice();
  if (!goodPhase) phasesSel.fill(0);

  cache.fft = fft;
  cache.I = I;
  cache.phasesDeg = phasesDeg;
  cache.phasesSel = phasesSel;

  nSlider.max = String(sig.nmax);
  if (Number(nSlider.value) > sig.nmax) nSlider.value = String(sig.nmax);
  nValue.textContent = nSlider.value;

  const tArr = Array.from(sig.t);
  const yArr = Array.from(sig.y);
  const fArr = Array.from(fft.freqs, (f) => Math.max(f, 1e-12));
  const aArr = Array.from(fft.amplitudes, (a) => Math.max(a, 1e-12));

  timeChart.data.datasets = [
    {
      label: "Original Signal",
      data: xy(tArr, yArr),
      borderColor: "#3b82f6",
      backgroundColor: "transparent",
      order: 2,
    },
    {
      label: "Reconstruction",
      data: xy(tArr, new Array(tArr.length).fill(0)),
      borderColor: "#000000",
      backgroundColor: "transparent",
      borderDash: [6, 4],
      borderWidth: 2.25,
      order: 1,
    },
  ];

  ampChart.data.datasets = [
    {
      label: "Amplitude Spectrum",
      data: xy(fArr, aArr),
      borderColor: "#93c5fd",
      order: 2,
    },
    {
      label: "Selected",
      data: [],
      showLine: false,
      pointRadius: 4,
      pointHoverRadius: 5,
      borderColor: "#111827",
      backgroundColor: "#111827",
      order: 1,
    },
  ];

  phaseChart.data.datasets = [
    {
      label: "Phase Spectrum",
      data: xy(fArr, phasesDeg),
      borderColor: "#93c5fd",
      order: 2,
    },
    {
      label: "Selected",
      data: [],
      showLine: false,
      pointRadius: 4,
      pointHoverRadius: 5,
      borderColor: "#111827",
      backgroundColor: "#111827",
      order: 1,
    },
  ];

  applyAxisOptions();
  updateN();
}

function updateN() {
  const nPlot = Number(nSlider.value);
  nValue.textContent = String(nPlot);
  const { fft, I, phasesSel, signal } = cache;
  const Isel = I.slice(0, nPlot);

  const recon = new Float64Array(signal.t.length);
  for (const idx of Isel) {
    const c = fft.components[idx];
    if (!c) continue;
    for (let j = 0; j < recon.length; j++) recon[j] += c[j];
  }

  timeChart.data.datasets[1].data = xy(Array.from(signal.t), Array.from(recon));
  ampChart.data.datasets[1].data = Isel.map((i) => ({
    x: Math.max(fft.freqs[i], 1e-12),
    y: Math.max(fft.amplitudes[i], 1e-12),
  }));
  phaseChart.data.datasets[1].data = Isel.map((i) => ({
    x: Math.max(fft.freqs[i], 1e-12),
    y: phasesSel[i],
  }));

  timeChart.update("none");
  ampChart.update("none");
  phaseChart.update("none");
}

function readOpts() {
  const nmax = Number(nmaxEl.value);
  const tmax = Number(tmaxEl.value);
  return {
    nmax: Number.isFinite(nmax) && nmax >= 0 ? nmax : undefined,
    tmax: Number.isFinite(tmax) && tmax > 0 ? tmax : undefined,
  };
}

function syncDefaultsForSignal(i, force) {
  if (force || !nmaxEl.value) nmaxEl.value = String(window.FFTDemo.defaultNmax(i));
  if (force || !tmaxEl.value) tmaxEl.value = String(window.FFTDemo.defaultTmax(i));
}

function loadSignal(resetDefaults) {
  const i = Number(signalSelect.value);
  if (resetDefaults) syncDefaultsForSignal(i, true);
  const sig = window.FFTDemo.getSignal(i, readOpts());
  // Cap nmax at available FFT bins once signal length is known
  const nFreq = Math.floor(sig.t.length / 2) + 1;
  if (sig.nmax > nFreq - 1) {
    sig.nmax = Math.max(0, nFreq - 1);
    nmaxEl.value = String(sig.nmax);
  }
  cache = { signal: sig };
  formulaEl.textContent = `Signal: x(t) = ${sig.s}`;
  rebuildSpectrum();
}

function boot() {
  makeCharts();
  signalSelect.addEventListener("change", () => loadSignal(true));
  nSlider.addEventListener("input", updateN);
  for (const el of [nmaxEl, tmaxEl]) {
    el.addEventListener("change", () => loadSignal(false));
  }
  for (const el of [xlogEl, ylogEl, goodPhaseEl, continuousEl]) {
    el.addEventListener("change", () => {
      if (el === goodPhaseEl || el === continuousEl) rebuildSpectrum();
      else {
        applyAxisOptions();
        ampChart.update("none");
        phaseChart.update("none");
      }
    });
  }
  xlimEl.addEventListener("change", () => {
    applyAxisOptions();
    ampChart.update("none");
    phaseChart.update("none");
  });
  loadSignal(true);
}

boot();
