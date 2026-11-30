const formulaEl = document.getElementById("signalFormula");
const signalSelect = document.getElementById("signalSelect");
const nSlider = document.getElementById("nSlider");
const nValue = document.getElementById("nValue");
const xlogEl = document.getElementById("xlog");
const ylogEl = document.getElementById("ylog");
const xlimEl = document.getElementById("xlim");
const goodPhaseEl = document.getElementById("goodPhase");
const continuousEl = document.getElementById("continuous");

let timeChart, ampChart, phaseChart;
let cache = null;

const commonOpts = {
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: 0 },
  elements: { point: { radius: 0 }, line: { borderWidth: 1.6 } },
  plugins: {
    legend: {
      labels: { boxWidth: 10, font: { family: "'IBM Plex Sans', sans-serif", size: 11 } },
    },
  },
};

function makeCharts() {
  timeChart = new Chart(document.getElementById("timeChart"), {
    type: "line",
    data: { datasets: [] },
    options: {
      ...commonOpts,
      plugins: {
        ...commonOpts.plugins,
        title: {
          display: true,
          text: "Time Domain Signal",
          align: "start",
          font: { family: "'Syne', sans-serif", size: 14, weight: "700" },
        },
      },
      scales: {
        x: { title: { display: true, text: "t" }, grid: { color: "rgba(26,31,28,0.06)" } },
        y: { grid: { color: "rgba(26,31,28,0.06)" } },
      },
    },
  });

  ampChart = new Chart(document.getElementById("ampChart"), {
    type: "line",
    data: { datasets: [] },
    options: {
      ...commonOpts,
      plugins: {
        ...commonOpts.plugins,
        title: {
          display: true,
          text: "FFT Amplitude Spectrum",
          align: "start",
          font: { family: "'Syne', sans-serif", size: 14, weight: "700" },
        },
      },
      scales: {
        x: { title: { display: true, text: "Frequency [Hz]" }, grid: { color: "rgba(26,31,28,0.06)" } },
        y: { grid: { color: "rgba(26,31,28,0.06)" } },
      },
    },
  });

  phaseChart = new Chart(document.getElementById("phaseChart"), {
    type: "line",
    data: { datasets: [] },
    options: {
      ...commonOpts,
      plugins: {
        ...commonOpts.plugins,
        title: {
          display: true,
          text: "FFT Phase Spectrum",
          align: "start",
          font: { family: "'Syne', sans-serif", size: 14, weight: "700" },
        },
      },
      scales: {
        x: { title: { display: true, text: "Frequency [Hz]" }, grid: { color: "rgba(26,31,28,0.06)" } },
        y: {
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
  if (ylog) {
    ampChart.options.scales.y.min = 1e-4;
  } else {
    delete ampChart.options.scales.y.min;
  }
}

function rebuildSpectrum() {
  const sig = cache.signal;
  const goodPhase = goodPhaseEl.checked;
  const continuous = continuousEl.checked;
  const fft = window.FFTDemo.fftComponents(sig.t, sig.y, null, goodPhase);
  const I = window.FFTDemo.dominantOrder(fft.amplitudes, continuous);

  // Zero tiny phases for display (notebook behavior)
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

  // Full spectra (light)
  const tPts = Array.from(sig.t, (x, i) => ({ x, y: sig.y[i] }));
  const ampPts = Array.from(fft.freqs, (x, i) => ({ x: Math.max(x, 1e-9), y: Math.max(fft.amplitudes[i], 1e-12) }));
  const phPts = Array.from(fft.freqs, (x, i) => ({ x: Math.max(x, 1e-9), y: phasesDeg[i] }));

  timeChart.data.datasets = [
    {
      label: "Original Signal",
      data: tPts,
      borderColor: "rgba(147, 197, 253, 0.95)",
      backgroundColor: "transparent",
      order: 2,
    },
    {
      label: "Reconstruction",
      data: tPts.map((p) => ({ x: p.x, y: 0 })),
      borderColor: "#111827",
      order: 1,
    },
  ];

  ampChart.data.datasets = [
    {
      label: "Amplitude Spectrum",
      data: ampPts,
      borderColor: "rgba(147, 197, 253, 0.95)",
      order: 2,
    },
    {
      label: "Selected",
      data: [],
      showLine: false,
      pointRadius: 3.5,
      borderColor: "#111827",
      backgroundColor: "#111827",
      order: 1,
    },
  ];

  phaseChart.data.datasets = [
    {
      label: "Phase Spectrum",
      data: phPts,
      borderColor: "rgba(147, 197, 253, 0.95)",
      order: 2,
    },
    {
      label: "Selected",
      data: [],
      showLine: false,
      pointRadius: 3.5,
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

  timeChart.data.datasets[1].data = Array.from(signal.t, (x, i) => ({ x, y: recon[i] }));
  ampChart.data.datasets[1].data = Isel.map((i) => ({
    x: Math.max(fft.freqs[i], 1e-9),
    y: Math.max(fft.amplitudes[i], 1e-12),
  }));
  phaseChart.data.datasets[1].data = Isel.map((i) => ({
    x: Math.max(fft.freqs[i], 1e-9),
    y: phasesSel[i],
  }));

  timeChart.update();
  ampChart.update();
  phaseChart.update();
}

function loadSignal() {
  const i = Number(signalSelect.value);
  const sig = window.FFTDemo.getSignal(i);
  cache = { signal: sig };
  formulaEl.textContent = `Signal: x(t) = ${sig.s}`;
  rebuildSpectrum();
}

function boot() {
  makeCharts();
  signalSelect.addEventListener("change", loadSignal);
  nSlider.addEventListener("input", updateN);
  for (const el of [xlogEl, ylogEl, goodPhaseEl, continuousEl]) {
    el.addEventListener("change", () => {
      if (el === goodPhaseEl || el === continuousEl) rebuildSpectrum();
      else {
        applyAxisOptions();
        ampChart.update();
        phaseChart.update();
      }
    });
  }
  xlimEl.addEventListener("change", () => {
    applyAxisOptions();
    ampChart.update();
    phaseChart.update();
  });
  loadSignal();
}

boot();
