/**
 * In-browser chopsticks dynamics (mirrors the Python / MATLAB standalone).
 * Used by the static published app so "Run comparison" recomputes locally.
 *
 * driveMode:
 *   'prescribed' — operating forcing: θ_r(t)=θ_ref(t), then clamp
 *   'tau_ff'     — apply τ_ff=J_tot·θ̈_ref to free θ_r, then clamp
 */

(function (global) {
  "use strict";

  const BETA_L = 1.87510407;

  function linspace(a, b, n) {
    const out = new Array(n);
    if (n === 1) {
      out[0] = a;
      return out;
    }
    const h = (b - a) / (n - 1);
    for (let i = 0; i < n; i++) out[i] = a + i * h;
    return out;
  }

  function downsample(arr, maxPoints) {
    if (arr.length <= maxPoints) return arr.slice();
    const out = new Array(maxPoints);
    for (let i = 0; i < maxPoints; i++) {
      const idx = Math.round((i * (arr.length - 1)) / (maxPoints - 1));
      out[i] = arr[idx];
    }
    return out;
  }

  function choFactor(A) {
    // Simple Cholesky (lower) for small SPD matrices
    const n = A.length;
    const L = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j <= i; j++) {
        let sum = A[i][j];
        for (let k = 0; k < j; k++) sum -= L[i][k] * L[j][k];
        if (i === j) {
          if (sum <= 0) throw new Error("Matrix not SPD");
          L[i][j] = Math.sqrt(sum);
        } else {
          L[i][j] = sum / L[j][j];
        }
      }
    }
    return L;
  }

  function choSolve(L, b) {
    const n = L.length;
    const y = new Array(n);
    for (let i = 0; i < n; i++) {
      let sum = b[i];
      for (let k = 0; k < i; k++) sum -= L[i][k] * y[k];
      y[i] = sum / L[i][i];
    }
    const x = new Array(n);
    for (let i = n - 1; i >= 0; i--) {
      let sum = y[i];
      for (let k = i + 1; k < n; k++) sum -= L[k][i] * x[k];
      x[i] = sum / L[i][i];
    }
    return x;
  }

  function matVec(A, x) {
    return A.map((row) => row.reduce((s, aij, j) => s + aij * x[j], 0));
  }

  function buildPlant(p) {
    const L = p.L;
    const beta = BETA_L / L;
    const sigma =
      (Math.sinh(BETA_L) - Math.sin(BETA_L)) /
      (Math.cosh(BETA_L) + Math.cos(BETA_L));
    const phi_L =
      Math.cosh(BETA_L) -
      Math.cos(BETA_L) -
      sigma * (Math.sinh(BETA_L) - Math.sin(BETA_L));

    const J_beam = (1 / 3) * p.m_L * L ** 3;
    const J_tot = p.Jh + J_beam;
    const J_mid = 0.02 * J_beam;

    const K_q = p.EI * beta ** 4 * L;
    const K_eq = 1 / (1 / K_q + (phi_L * phi_L) / p.kj);
    const M_eq = J_tot;
    const C_eq = 2 * p.zeta * Math.sqrt(K_eq * M_eq);

    const k_delta = p.kj / (phi_L * phi_L);
    const k_eta = K_q;

    // z = [θ_r, δ, η]
    const M = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    M[0][0] += p.Jh;
    const aMid = [1, 1, 0];
    const aArm = [1, 1, 1];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        M[i][j] += J_mid * aMid[i] * aMid[j] + J_beam * aArm[i] * aArm[j];
      }
    }
    const K = [
      [0, 0, 0],
      [0, k_delta, 0],
      [0, 0, k_eta],
    ];
    const C = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    const cSoft = 2 * p.zeta * Math.sqrt(K_eq * J_beam);
    C[1][1] = cSoft * (K_eq / k_delta);
    C[2][2] = cSoft * (K_eq / k_eta);

    const Mr = [
      [M[1][1], M[1][2]],
      [M[2][1], M[2][2]],
    ];
    const Cr = [
      [C[1][1], C[1][2]],
      [C[2][1], C[2][2]],
    ];
    const Kr = [
      [K[1][1], K[1][2]],
      [K[2][1], K[2][2]],
    ];
    const M_r0 = [M[1][0], M[2][0]];
    const C_r0 = [C[1][0], C[2][0]];

    // Soft locked-base frequency ≈ sqrt(K_eq / J_beam)
    const omegaSoft = Math.sqrt(K_eq / J_beam);

    return {
      J_tot,
      J_beam,
      K_eq,
      M_eq,
      C_eq,
      k_delta,
      k_eta,
      M,
      C,
      K,
      Mr,
      Cr,
      Kr,
      M_r0,
      C_r0,
      MrChol: choFactor(Mr),
      MChol: choFactor(M),
      omega_n: Math.sqrt(K_eq / M_eq),
      omegaSoft,
    };
  }

  function makeRef(p) {
    const t_end = p.t_start + p.t_dur;
    const thStar = (p.theta_target_deg * Math.PI) / 180;

    function theta(t) {
      if (t < p.t_start) return 0;
      if (t > t_end) return thStar;
      const tau = (t - p.t_start) / p.t_dur;
      return thStar * (10 * tau ** 3 - 15 * tau ** 4 + 6 * tau ** 5);
    }
    function thetadot(t) {
      if (t < p.t_start || t > t_end) return 0;
      const tau = (t - p.t_start) / p.t_dur;
      return (
        (thStar * (30 * tau ** 2 - 60 * tau ** 3 + 30 * tau ** 4)) / p.t_dur
      );
    }
    function thetaddot(t) {
      if (t < p.t_start || t > t_end) return 0;
      const tau = (t - p.t_start) / p.t_dur;
      return (
        (thStar * (60 * tau - 180 * tau ** 2 + 120 * tau ** 3)) /
        p.t_dur ** 2
      );
    }
    return { t_end, thStar, theta, thetadot, thetaddot };
  }

  function rk4Step(f, t, y, dt) {
    const n = y.length;
    const k1 = f(t, y);
    const y2 = new Array(n);
    const y3 = new Array(n);
    const y4 = new Array(n);
    for (let i = 0; i < n; i++) y2[i] = y[i] + 0.5 * dt * k1[i];
    const k2 = f(t + 0.5 * dt, y2);
    for (let i = 0; i < n; i++) y3[i] = y[i] + 0.5 * dt * k2[i];
    const k3 = f(t + 0.5 * dt, y3);
    for (let i = 0; i < n; i++) y4[i] = y[i] + dt * k3[i];
    const k4 = f(t + dt, y4);
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      out[i] = y[i] + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
    }
    return out;
  }

  function integrate(f, y0, tGrid) {
    const Y = [y0.slice()];
    for (let i = 0; i < tGrid.length - 1; i++) {
      const dt = tGrid[i + 1] - tGrid[i];
      Y.push(rk4Step(f, tGrid[i], Y[i], dt));
    }
    return Y;
  }

  function simulate(params) {
    const p = { ...params };
    p.drive_mode = (p.drive_mode || "prescribed").toLowerCase();
    const plant = buildPlant(p);
    const ref = makeRef(p);
    const n = Math.max(800, Math.min(4000, Math.round(p.t_final * 80)));
    const t = linspace(0, p.t_final, n);
    const dtNom = t[1] - t[0];

    // --- Simple model ---
    const fSimple = (tt, y) => {
      const th = y[0];
      const thd = y[1];
      const thdd =
        (-plant.C_eq * thd - plant.K_eq * (th - ref.theta(tt))) / plant.M_eq;
      return [thd, thdd];
    };
    const Ys = integrate(fSimple, [0, 0], t);
    const theta_s = Ys.map((y) => y[0]);
    const theta_ref_s = t.map(ref.theta);

    // --- Multi-DOF ---
    let theta_r = new Array(n);
    let delta = new Array(n);
    let eta = new Array(n);
    let theta_r_clamp = ref.thStar;

    const fElastic = (tt, y, clamped, thrLocked) => {
      const u = [y[0], y[1]];
      const ud = [y[2], y[3]];
      let thr_d = 0;
      let thr_dd = 0;
      if (!clamped) {
        thr_d = ref.thetadot(tt);
        thr_dd = ref.thetaddot(tt);
      }
      // rhs = -Cr ud - Kr u - M_r0 thr_dd - C_r0 thr_d
      const Crud = matVec(plant.Cr, ud);
      const Kru = matVec(plant.Kr, u);
      const rhs = [
        -Crud[0] - Kru[0] - plant.M_r0[0] * thr_dd - plant.C_r0[0] * thr_d,
        -Crud[1] - Kru[1] - plant.M_r0[1] * thr_dd - plant.C_r0[1] * thr_d,
      ];
      const udd = choSolve(plant.MrChol, rhs);
      return [ud[0], ud[1], udd[0], udd[1]];
    };

    if (p.drive_mode === "tau_ff") {
      const fFull = (tt, y) => {
        const z = [y[0], y[1], y[2]];
        const zd = [y[3], y[4], y[5]];
        const Q = [plant.J_tot * ref.thetaddot(tt), 0, 0];
        const Czd = matVec(plant.C, zd);
        const Kz = matVec(plant.K, z);
        const rhs = [Q[0] - Czd[0] - Kz[0], -Czd[1] - Kz[1], -Czd[2] - Kz[2]];
        const zdd = choSolve(plant.MChol, rhs);
        return [zd[0], zd[1], zd[2], zdd[0], zdd[1], zdd[2]];
      };

      // Phase 1 until t_end
      const iClamp = t.findIndex((tt) => tt >= ref.t_end);
      const iEnd = iClamp < 0 ? n - 1 : iClamp;
      const t1 = t.slice(0, iEnd + 1);
      if (t1[t1.length - 1] < ref.t_end) {
        // ensure clamp sample
      }
      const Y1 = integrate(fFull, [0, 0, 0, 0, 0, 0], t1);
      const yC = Y1[Y1.length - 1].slice();
      theta_r_clamp = yC[0];
      yC[0] = theta_r_clamp;
      yC[3] = 0; // θ̇_r = 0

      const t2 = t.slice(iEnd);
      if (t2[0] !== ref.t_end && t2.length > 0) {
        // keep as-is; first sample is >= t_end
      }
      const u0 = [yC[1], yC[2], yC[4], yC[5]];
      const Y2 = integrate((tt, y) => fElastic(tt, y, true), u0, t2);

      for (let i = 0; i <= iEnd; i++) {
        theta_r[i] = Y1[i][0];
        delta[i] = Y1[i][1];
        eta[i] = Y1[i][2];
      }
      for (let j = 0; j < Y2.length; j++) {
        const i = iEnd + j;
        if (i >= n) break;
        theta_r[i] = theta_r_clamp;
        delta[i] = Y2[j][0];
        eta[i] = Y2[j][1];
      }
    } else {
      // prescribed / operating forcing
      const iClamp = Math.max(
        0,
        t.findIndex((tt) => tt >= ref.t_end)
      );
      const t1 = t.slice(0, iClamp + 1);
      const Y1 = integrate((tt, y) => fElastic(tt, y, false), [0, 0, 0, 0], t1);
      const t2 = t.slice(iClamp);
      const Y2 = integrate(
        (tt, y) => fElastic(tt, y, true),
        Y1[Y1.length - 1].slice(),
        t2
      );

      for (let i = 0; i <= iClamp; i++) {
        theta_r[i] = ref.theta(t[i]);
        delta[i] = Y1[i][0];
        eta[i] = Y1[i][1];
      }
      for (let j = 0; j < Y2.length; j++) {
        const i = iClamp + j;
        if (i >= n) break;
        theta_r[i] = ref.thStar;
        delta[i] = Y2[j][0];
        eta[i] = Y2[j][1];
      }
      theta_r_clamp = ref.thStar;
    }

    const theta_arm = theta_r.map((tr, i) => tr + delta[i] + eta[i]);
    const theta_root = theta_r.map((tr, i) => tr + delta[i]);
    const theta_ref_m = t.map(ref.theta);
    const tau = t.map((tt) => plant.J_tot * ref.thetaddot(tt));

    const maxPts = 1200;
    const td = downsample(t, maxPts);
    const pick = (arr) => downsample(arr, maxPts);
    const deg = (arr) => arr.map((v) => (v * 180) / Math.PI);

    return {
      summary: {
        simple_omega_hz: plant.omega_n / (2 * Math.PI),
        simple_omega_rad: plant.omega_n,
        simple_zeta: p.zeta,
        simple_K_eq: plant.K_eq,
        simple_M_eq: plant.M_eq,
        multi_omega_hz: [plant.omegaSoft / (2 * Math.PI)],
        multi_omega_rad: [plant.omegaSoft],
        multi_zeta: p.zeta,
        t_clamp: ref.t_end,
        theta_r_clamp_deg: (theta_r_clamp * 180) / Math.PI,
        theta_target_deg: p.theta_target_deg,
        drive_mode: p.drive_mode,
        J_tot: plant.J_tot,
        J_beam: plant.J_beam,
      },
      simple: {
        t: td,
        theta_deg: deg(pick(theta_s)),
        theta_ref_deg: deg(pick(theta_ref_s)),
      },
      multi: {
        t: td,
        theta_arm_deg: deg(pick(theta_arm)),
        theta_root_deg: deg(pick(theta_root)),
        theta_r_deg: deg(pick(theta_r)),
        delta_deg: deg(pick(delta)),
        eta_deg: deg(pick(eta)),
        theta_ref_deg: deg(pick(theta_ref_m)),
        tau_ff: pick(tau),
        t_clamp: ref.t_end,
      },
      // full-resolution series for animation (radians)
      // theta_r / delta / eta let the top-view draw beam curvature (not a rigid stick)
      anim: {
        t,
        theta_ref: theta_ref_s,
        theta_simple: theta_s,
        theta_arm,
        theta_r,
        delta,
        eta,
        L: p.L,
      },
    };
  }

  global.ChopsticksSim = { simulate, FALLBACK_DEFAULTS: {
    L: 25,
    m_L: 1200,
    EI: 8.5e9,
    Jh: 5.0e4,
    kj: 4.5e8,
    zeta: 0.04,
    theta_target_deg: 45,
    t_start: 2,
    t_dur: 4,
    t_final: 40,
    n_modes: 1,
    drive_mode: "prescribed",
  } };
})(typeof window !== "undefined" ? window : globalThis);
