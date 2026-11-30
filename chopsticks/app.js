const form = document.getElementById("simForm");
const statusEl = document.getElementById("status");
const metricsEl = document.getElementById("metrics");
const runBtn = document.getElementById("runBtn");

let angleChart;
let detailChart;
let animator;

const chartDefaults = {
  responsive: true,
  maintainAspectRatio: false,
  interaction: { mode: "index", intersect: false },
  plugins: {
    legend: {
      labels: {
        boxWidth: 12,
        font: { family: "'IBM Plex Sans', sans-serif", size: 12 },
      },
    },
  },
  scales: {
    x: {
      title: { display: true, text: "Time [s]" },
      grid: { color: "rgba(26,31,28,0.06)" },
    },
    y: {
      title: { display: true, text: "Angle [deg]" },
      grid: { color: "rgba(26,31,28,0.06)" },
    },
  },
};

function makeCharts() {
  const angleCtx = document.getElementById("angleChart").getContext("2d");
  const detailCtx = document.getElementById("detailChart").getContext("2d");
  angleChart = new Chart(angleCtx, {
    type: "line",
    data: { labels: [], datasets: [] },
    options: {
      ...chartDefaults,
      elements: { point: { radius: 0 }, line: { borderWidth: 2 } },
      animation: { duration: 250 },
    },
  });
  detailChart = new Chart(detailCtx, {
    type: "line",
    data: { labels: [], datasets: [] },
    options: {
      ...chartDefaults,
      elements: { point: { radius: 0 }, line: { borderWidth: 1.7 } },
      plugins: {
        ...chartDefaults.plugins,
        title: { display: false },
      },
      animation: { duration: 250 },
    },
  });
}

function setStatus(text) {
  statusEl.textContent = text;
}

function fillForm(defaults) {
  for (const [key, value] of Object.entries(defaults)) {
    const input = form.elements.namedItem(key);
    if (input) input.value = value;
  }
}

function readForm() {
  const data = {};
  const fd = new FormData(form);
  for (const [k, v] of fd.entries()) {
    data[k] = k === "drive_mode" ? String(v) : Number(v);
  }
  return data;
}

function fmtHz(rad) {
  return `${(rad / (2 * Math.PI)).toFixed(3)} Hz`;
}

function updateMetrics(summary) {
  const soft = summary.multi_omega_rad?.[0] ?? 0;
  const mode = summary.drive_mode ? ` · ${summary.drive_mode}` : "";
  metricsEl.innerHTML = `
    <div><dt>Simple ω<sub>n</sub></dt><dd>${fmtHz(summary.simple_omega_rad)}</dd></div>
    <div><dt>Multi soft ω</dt><dd>${fmtHz(soft)}</dd></div>
    <div><dt>Clamp time</dt><dd>${summary.t_clamp.toFixed(2)} s</dd></div>
    <div><dt>θ<sub>r</sub> lock</dt><dd>${summary.theta_r_clamp_deg.toFixed(2)}°${mode}</dd></div>
  `;
}

function clampAnnotationPlugin(tClamp) {
  return {
    id: "clampLine",
    afterDraw(chart) {
      const { top, bottom } = chart.chartArea;
      const meta = chart.getDatasetMeta(0);
      if (!meta?.data?.length) return;
      const labels = chart.data.labels;
      let idx = 0;
      for (let i = 0; i < labels.length; i++) {
        if (labels[i] >= tClamp) {
          idx = i;
          break;
        }
        idx = i;
      }
      const x = meta.data[idx]?.x;
      if (x == null) return;
      const ctx = chart.ctx;
      ctx.save();
      ctx.strokeStyle = "rgba(107,114,128,0.85)";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, bottom);
      ctx.stroke();
      ctx.restore();
    },
  };
}

function updateCharts(payload) {
  const s = payload.simple;
  const m = payload.multi;
  const tClamp = m.t_clamp;

  angleChart.data.labels = s.t;
  angleChart.data.datasets = [
    {
      label: "Reference θ_ref",
      data: s.theta_ref_deg,
      borderColor: "#6b7280",
      borderDash: [6, 4],
      tension: 0.05,
    },
    {
      label: "Simple model",
      data: s.theta_deg,
      borderColor: "#1d4ed8",
      tension: 0.05,
    },
    {
      label: "Multi-DOF θ_arm",
      data: m.theta_arm_deg,
      borderColor: "#b91c1c",
      tension: 0.05,
    },
    {
      label: "Multi-DOF θ_r + δ",
      data: m.theta_root_deg,
      borderColor: "#d97706",
      borderWidth: 1.4,
      tension: 0.05,
    },
  ];
  angleChart.config.plugins = [clampAnnotationPlugin(tClamp)];
  angleChart.update();

  detailChart.data.labels = m.t;
  detailChart.data.datasets = [
    {
      label: "θ_r (rigid)",
      data: m.theta_r_deg,
      borderColor: "#0f766e",
      tension: 0.05,
    },
    {
      label: "δ joint play",
      data: m.delta_deg,
      borderColor: "#7c3aed",
      tension: 0.05,
    },
    {
      label: "η bending",
      data: m.eta_deg,
      borderColor: "#b45309",
      tension: 0.05,
    },
  ];
  detailChart.config.plugins = [clampAnnotationPlugin(tClamp)];
  detailChart.update();
}

function runSimulation(evt) {
  if (evt) evt.preventDefault();
  runBtn.disabled = true;
  setStatus("Integrating…");

  // Yield so the status text paints before the (sync) RK4 work.
  requestAnimationFrame(() => {
    try {
      const params = readForm();
      const payload = window.ChopsticksSim.simulate(params);
      updateCharts(payload);
      updateMetrics(payload.summary);
      if (animator && payload.anim) animator.setData(payload.anim);
      setStatus(`Done · ${params.drive_mode}`);
    } catch (err) {
      console.error(err);
      setStatus("Simulation failed");
    } finally {
      runBtn.disabled = false;
    }
  });
}

function boot() {
  makeCharts();
  animator = window.ChopsticksAnimation.createArmAnimator(
    document.getElementById("armCanvas")
  );
  fillForm(window.ChopsticksSim.FALLBACK_DEFAULTS);
  form.addEventListener("submit", runSimulation);
  runSimulation();
}

boot();
