/**
 * Top-down chopsticks animation: two mirrored arms about the tower centerline.
 * Arms are drawn as flexible polylines: root angle (θ_r+δ) plus bending η
 * that accumulates along the span (cantilever-like curvature).
 */
(function (global) {
  "use strict";

  const N_SEG = 28;
  // Mild visual gain so bending reads clearly in plan view without lying about sign
  const FLEX_GAIN = 1.35;

  function createArmAnimator(canvas) {
    const ctx = canvas.getContext("2d");
    let anim = null;
    let modelKey = "theta_arm"; // theta_ref | theta_simple | theta_arm
    let playing = true;
    let tPlay = 0;
    let lastTs = 0;
    let speed = 1.0;
    let raf = 0;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function interp(series, t) {
      if (!anim || !series || !series.length) return 0;
      const tt = anim.t;
      if (t <= tt[0]) return series[0];
      if (t >= tt[tt.length - 1]) return series[series.length - 1];
      let lo = 0;
      let hi = tt.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (tt[mid] <= t) lo = mid;
        else hi = mid;
      }
      const u = (t - tt[lo]) / (tt[hi] - tt[lo] || 1);
      return series[lo] * (1 - u) + series[hi] * u;
    }

    /**
     * Pose for the selected model:
     *  - multi-DOF: root = θ_r+δ, bend = η  (true structural split)
     *  - simple:    root = θ_ref, bend = θ_simple−θ_ref  (lag shown as flex)
     *  - reference: root = θ_ref, bend = 0
     */
    function currentPose() {
      if (!anim) return { root: 0, bend: 0, tip: 0, label: "—" };
      if (modelKey === "theta_ref") {
        const root = interp(anim.theta_ref, tPlay);
        return { root, bend: 0, tip: root, label: "ref (rigid)" };
      }
      if (modelKey === "theta_simple") {
        const root = interp(anim.theta_ref, tPlay);
        const tip = interp(anim.theta_simple, tPlay);
        return {
          root,
          bend: tip - root,
          tip,
          label: "simple (flex ← lag)",
        };
      }
      // multi-DOF θ_arm
      const thr = interp(anim.theta_r, tPlay);
      const del = interp(anim.delta, tPlay);
      const eta = interp(anim.eta, tPlay);
      const root = thr + del;
      return {
        root,
        bend: eta,
        tip: root + eta,
        thr,
        del,
        eta,
        label: "multi (δ + η)",
      };
    }

    /** Cantilever-like slope build-up: ψ(0)=0, ψ(1)=1, ψ'(0)=0. */
    function slopeShape(xi) {
      return xi * xi * (3 - xi) / 2;
    }

    function buildFlexiblePath(hx, hy, thetaRoot, etaBend, lengthPx, mirrorSign) {
      // mirrorSign: +1 right arm, -1 left arm (reflect bending about centerline)
      const pts = [{ x: hx, y: hy }];
      let x = hx;
      let y = hy;
      const ds = lengthPx / N_SEG;
      const bend = FLEX_GAIN * etaBend * mirrorSign;
      for (let i = 1; i <= N_SEG; i++) {
        const xi = i / N_SEG;
        const ang = thetaRoot + bend * slopeShape(xi);
        x += Math.cos(ang) * ds;
        y -= Math.sin(ang) * ds; // canvas Y down
        pts.push({ x, y });
      }
      return pts;
    }

    function draw() {
      const w = canvas.getBoundingClientRect().width;
      const h = canvas.getBoundingClientRect().height;
      ctx.clearRect(0, 0, w, h);

      const g = ctx.createRadialGradient(
        w * 0.5,
        h * 0.55,
        10,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.7
      );
      g.addColorStop(0, "rgba(255,252,245,0.95)");
      g.addColorStop(1, "rgba(220,228,230,0.55)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      const cx = w * 0.5;
      const cy = h * 0.58;
      const L = anim ? anim.L : 25;
      const scale = (Math.min(w, h) * 0.38) / L;
      const lengthPx = L * scale;
      const towerW = Math.max(18, L * 0.12 * scale);
      const towerD = Math.max(28, L * 0.22 * scale);

      ctx.save();
      ctx.strokeStyle = "rgba(26,31,28,0.07)";
      ctx.lineWidth = 1;
      const grid = 20;
      for (let x = cx % grid; x < w; x += grid) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = cy % grid; y < h; y += grid) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = "rgba(31,111,106,0.35)";
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(
        cx - towerW * 0.55,
        cy - towerD * 1.8,
        towerW * 1.1,
        towerD * 2.6
      );
      ctx.restore();

      ctx.save();
      ctx.fillStyle = "#2a332f";
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.lineWidth = 1.5;
      roundRect(ctx, cx - towerW / 2, cy - towerD / 2, towerW, towerD, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#c45c26";
      roundRect(
        ctx,
        cx - towerW * 0.22,
        cy - towerD * 0.22,
        towerW * 0.44,
        towerD * 0.44,
        3
      );
      ctx.fill();
      ctx.restore();

      const pose = currentPose();
      // θ = 0 → open along ±X; θ > 0 → rotate toward +Y catch corridor
      const hingeOff = towerW * 0.55;
      const rightRoot = pose.root;
      const leftRoot = Math.PI - pose.root;

      drawArm(
        ctx,
        cx + hingeOff,
        cy,
        rightRoot,
        pose.bend,
        lengthPx,
        "#b91c1c",
        +1
      );
      drawArm(
        ctx,
        cx - hingeOff,
        cy,
        leftRoot,
        pose.bend,
        lengthPx,
        "#1d4ed8",
        -1
      );

      ctx.fillStyle = "rgba(26,31,28,0.72)";
      ctx.font = "600 12px 'IBM Plex Sans', sans-serif";
      ctx.fillText(`t = ${tPlay.toFixed(2)} s`, 14, 22);
      ctx.fillText(
        `tip θ = ${((pose.tip * 180) / Math.PI).toFixed(1)}° · bend η = ${((pose.bend * 180) / Math.PI).toFixed(1)}°`,
        14,
        40
      );
      ctx.fillText(`top view · flexible beams · ${pose.label}`, 14, h - 14);
    }

    function roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function strokePath(ctx, pts) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }

    function drawArm(ctx, hx, hy, thetaRoot, etaBend, lengthPx, color, mirrorSign) {
      const flex = buildFlexiblePath(
        hx,
        hy,
        thetaRoot,
        etaBend,
        lengthPx,
        mirrorSign
      );
      const tip = flex[flex.length - 1];

      // Ghost rigid stick at root angle only (no bending) — shows flex deviation
      const rigidTipX = hx + Math.cos(thetaRoot) * lengthPx;
      const rigidTipY = hy - Math.sin(thetaRoot) * lengthPx;
      ctx.save();
      ctx.strokeStyle = "rgba(26,31,28,0.22)";
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(rigidTipX, rigidTipY);
      ctx.stroke();
      ctx.restore();

      // Soft shadow along flexible centerline
      ctx.save();
      ctx.strokeStyle = "rgba(0,0,0,0.12)";
      ctx.lineWidth = 10;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const shadow = flex.map((p) => ({ x: p.x + 2, y: p.y + 3 }));
      strokePath(ctx, shadow);
      ctx.restore();

      // Flexible beam
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      strokePath(ctx, flex);

      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.lineWidth = 2;
      strokePath(ctx, flex);

      // Hinge (root after joint play)
      ctx.fillStyle = "#1a1f1c";
      ctx.beginPath();
      ctx.arc(hx, hy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(hx, hy, 2.8, 0, Math.PI * 2);
      ctx.fill();

      // Tip pad
      ctx.fillStyle = "#111827";
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function tick(ts) {
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      if (playing && anim) {
        tPlay += dt * speed;
        const tMax = anim.t[anim.t.length - 1];
        if (tPlay > tMax) tPlay = 0;
        const slider = document.getElementById("animTime");
        if (slider && document.activeElement !== slider) {
          slider.value = String(tPlay);
        }
      }
      draw();
      raf = requestAnimationFrame(tick);
    }

    function setData(payloadAnim) {
      anim = payloadAnim;
      tPlay = 0;
      const slider = document.getElementById("animTime");
      if (slider && anim) {
        slider.min = "0";
        slider.max = String(anim.t[anim.t.length - 1]);
        slider.step = "0.01";
        slider.value = "0";
      }
    }

    function setModel(key) {
      modelKey = key;
    }

    function bindControls() {
      const playBtn = document.getElementById("animPlay");
      const modelSel = document.getElementById("animModel");
      const slider = document.getElementById("animTime");
      const speedSel = document.getElementById("animSpeed");
      if (playBtn) {
        playBtn.addEventListener("click", () => {
          playing = !playing;
          playBtn.textContent = playing ? "Pause" : "Play";
          lastTs = 0;
        });
      }
      if (modelSel) {
        modelSel.addEventListener("change", () => setModel(modelSel.value));
      }
      if (slider) {
        slider.addEventListener("input", () => {
          tPlay = Number(slider.value);
          draw();
        });
      }
      if (speedSel) {
        speedSel.addEventListener("change", () => {
          speed = Number(speedSel.value);
        });
      }
      window.addEventListener("resize", () => {
        resize();
        draw();
      });
    }

    resize();
    bindControls();
    raf = requestAnimationFrame(tick);

    return { setData, setModel, resize };
  }

  global.ChopsticksAnimation = { createArmAnimator };
})(typeof window !== "undefined" ? window : globalThis);
