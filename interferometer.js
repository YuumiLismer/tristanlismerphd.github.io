/* ==========================================================================
   Live Three-Path 790 nm Quantum Interferometer + PI-MAX 4 + 633 nm Lock
   Real-time coherent interference & Sorkin kappa simulation
   ========================================================================== */
(() => {
  const canvas = document.getElementById('interferometer-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  // UI elements
  const btnA = document.getElementById('shutter-a');
  const btnB = document.getElementById('shutter-b');
  const btnC = document.getElementById('shutter-c');
  const btnLock = document.getElementById('lock-toggle');
  const btnKappa = document.getElementById('kappa-measure');
  const sliderA = document.getElementById('phase-a');
  const sliderB = document.getElementById('phase-b');
  const valAEl = document.getElementById('phase-a-val');
  const valBEl = document.getElementById('phase-b-val');

  const statusEl = document.getElementById('lock-status-text');
  const teleVis = document.getElementById('tele-vis');
  const teleErr = document.getElementById('tele-err');
  const teleKappa = document.getElementById('tele-kappa');
  const teleState = document.getElementById('tele-state');

  // Physical model parameters (matching 790 nm PI-MAX 4 3-path setup)
  const W = canvas.width;   // 640
  const H = canvas.height;  // 340
  const CAM_H = 224;        // Top 2D PI-MAX 4 sensor strip
  const PLOT_Y = 236;       // Bottom 1D cross-section scope
  const PLOT_H = H - PLOT_Y - 14;

  // Spatial wavevectors (rad / normalized sensor width) for A, B, C
  // Three distinct spatial beat frequencies: f_AB, f_BC, f_AC = f_AB + f_BC
  const kA = -20.5;
  const kB = 2.0;
  const kC = 28.5;

  // State
  const shutters = { A: true, B: true, C: true };
  let locked = true;
  let userPhiA = 0.0; // radians from glass slide A
  let userPhiB = 0.0; // radians from glass slide B

  // Thermal drift + Newport XPS PI feedback controller state
  let driftA = 0.0;
  let driftB = 0.0;
  let xpsA = 0.0;
  let xpsB = 0.0;
  let intErrA = 0.0;
  let intErrB = 0.0;
  let t = 0;

  // 8-shutter Sorkin kappa sweep state
  const SORKIN_SEQ = [
    { label: 'ABC', A: true,  B: true,  C: true,  sign: +1 },
    { label: 'AB',  A: true,  B: true,  C: false, sign: -1 },
    { label: 'AC',  A: true,  B: false, C: true,  sign: -1 },
    { label: 'BC',  A: false, B: true,  C: true,  sign: -1 },
    { label: 'A',   A: true,  B: false, C: false, sign: +1 },
    { label: 'B',   A: false, B: true,  C: false, sign: +1 },
    { label: 'C',   A: false, B: false, C: true,  sign: +1 },
    { label: '0',   A: false, B: false, C: false, sign: -1 },
  ];
  let kappaRunning = false;
  let kappaStep = 0;
  let kappaTimer = 0;
  let savedShutters = null;
  let kappaAccum = 0;
  let kappaMax = 1e-6;
  let lastKappaStr = '—';

  // Precompute x-grid [-1, 1] and Gaussian beam envelope
  const xGrid = new Float32Array(W);
  const envX = new Float32Array(W);
  const envY = new Float32Array(CAM_H);
  for (let i = 0; i < W; i++) {
    const x = (i / (W - 1)) * 2 - 1;
    xGrid[i] = x;
    envX[i] = Math.exp(-1.55 * x * x);
  }
  for (let j = 0; j < CAM_H; j++) {
    const y = (j / (CAM_H - 1)) * 2 - 1;
    envY[j] = Math.exp(-1.15 * y * y);
  }

  const profile1D = new Float32Array(W);
  const imgData = ctx.createImageData(W, CAM_H);

  // Authentic 790 nm NIR false-color LUT (obsidian -> deep crimson -> bright rose-amber -> white hot)
  const lutR = new Uint8ClampedArray(256);
  const lutG = new Uint8ClampedArray(256);
  const lutB = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) {
    const u = i / 255;
    // Slight gamma lift for low-count photon visibility
    const g = Math.pow(u, 0.85);
    lutR[i] = Math.min(255, Math.round(10 + 245 * Math.min(1, g * 1.45)));
    lutG[i] = Math.min(255, Math.round(10 + 235 * Math.pow(Math.max(0, g - 0.28) / 0.72, 1.55)));
    lutB[i] = Math.min(255, Math.round(16 + 210 * Math.pow(Math.max(0, g - 0.55) / 0.45, 1.7) + 38 * g * (1 - g)));
  }

  function activePathCode() {
    const s = (shutters.A ? 'A' : '') + (shutters.B ? 'B' : '') + (shutters.C ? 'C' : '');
    return s || 'DARK';
  }

  function syncShutterUI() {
    btnA.classList.toggle('on', shutters.A);
    btnB.classList.toggle('on', shutters.B);
    btnC.classList.toggle('on', shutters.C);
    teleState.textContent = activePathCode();
  }

  function syncLockUI() {
    btnLock.classList.toggle('locked', locked);
    btnLock.classList.toggle('unlocked', !locked);
    btnLock.textContent = locked ? 'Phase lock: on' : 'Phase lock: off';
    if (statusEl) statusEl.textContent = locked ? 'Phase lock: on' : 'Phase lock: off';
  }

  btnA.addEventListener('click', () => { if (kappaRunning) return; shutters.A = !shutters.A; syncShutterUI(); });
  btnB.addEventListener('click', () => { if (kappaRunning) return; shutters.B = !shutters.B; syncShutterUI(); });
  btnC.addEventListener('click', () => { if (kappaRunning) return; shutters.C = !shutters.C; syncShutterUI(); });

  btnLock.addEventListener('click', () => {
    locked = !locked;
    if (!locked) {
      intErrA = 0;
      intErrB = 0;
    }
    syncLockUI();
  });

  sliderA.addEventListener('input', () => {
    userPhiA = parseFloat(sliderA.value);
    valAEl.textContent = `${userPhiA >= 0 ? '+' : ''}${userPhiA.toFixed(2)} rad`;
  });

  sliderB.addEventListener('input', () => {
    userPhiB = parseFloat(sliderB.value);
    valBEl.textContent = `${userPhiB >= 0 ? '+' : ''}${userPhiB.toFixed(2)} rad`;
  });

  btnKappa.addEventListener('click', () => {
    if (kappaRunning) return;
    kappaRunning = true;
    kappaStep = 0;
    kappaTimer = 0;
    kappaAccum = 0;
    kappaMax = 1e-6;
    savedShutters = { ...shutters };
    btnKappa.classList.add('running');
    btnKappa.textContent = 'Measuring…';
  });

  function computeProfile(phiA, phiB, sA, sB, sC) {
    const aA = sA ? 1 : 0;
    const aB = sB ? 1 : 0;
    const aC = sC ? 1 : 0;
    let iMax = 0;
    let iMin = 1e9;
    const norm = 9.0; // Max 3-beam constructive intensity = (1+1+1)^2 = 9

    for (let i = 0; i < W; i++) {
      const x = xGrid[i];
      const e = envX[i];
      const re = aA * Math.cos(kA * x + phiA) + aB * Math.cos(kB * x + phiB) + aC * Math.cos(kC * x);
      const im = aA * Math.sin(kA * x + phiA) + aB * Math.sin(kB * x + phiB) + aC * Math.sin(kC * x);
      const val = ((re * re + im * im) / norm) * e;
      profile1D[i] = val;
      if (Math.abs(x) < 0.35) {
        if (val > iMax) iMax = val;
        if (val < iMin) iMin = val;
      }
    }
    return { iMax, iMin };
  }

  let frameCount = 0;

  function step() {
    if (panel && !panel.open) return;
    t += 0.016;
    frameCount++;

    // Realistic optical-table thermal drift + micro-vibration
    driftA = 1.45 * Math.sin(t * 0.55) + 0.52 * Math.sin(t * 1.43 + 0.8) + 0.08 * Math.sin(t * 5.7);
    driftB = 1.25 * Math.cos(t * 0.41 + 0.3) + 0.44 * Math.sin(t * 1.19 + 2.1) + 0.07 * Math.cos(t * 6.3);

    // Newport XPS PI control loop (when 633 nm phase lock is enabled)
    if (locked) {
      const errA = driftA - xpsA;
      const errB = driftB - xpsB;
      intErrA += errA * 0.14;
      intErrB += errB * 0.14;
      xpsA += errA * 0.28 + intErrA * 0.05;
      xpsB += errB * 0.28 + intErrB * 0.05;
    }

    const residualA = driftA - xpsA;
    const residualB = driftB - xpsB;
    const totalPhiA = userPhiA + residualA;
    const totalPhiB = userPhiB + residualB;

    // Handle active 8-shutter Sorkin sequence
    if (kappaRunning) {
      const cur = SORKIN_SEQ[kappaStep];
      shutters.A = cur.A;
      shutters.B = cur.B;
      shutters.C = cur.C;
      syncShutterUI();

      kappaTimer++;
      if (kappaTimer >= 10) {
        // Integrate central pixel intensity + realistic Poisson shot noise
        const { iMax } = computeProfile(totalPhiA, totalPhiB, cur.A, cur.B, cur.C);
        const centerVal = profile1D[Math.floor(W / 2)];
        const shotNoise = (Math.random() - 0.5) * 0.0014;
        kappaAccum += cur.sign * (centerVal + shotNoise);
        if (cur.label === 'ABC') kappaMax = Math.max(iMax, 0.2);

        kappaTimer = 0;
        kappaStep++;
        if (kappaStep >= SORKIN_SEQ.length) {
          const kappaVal = kappaAccum / kappaMax;
          const sigma = locked ? 0.0008 : 0.0012;
          lastKappaStr = `${kappaVal >= 0 ? '+' : ''}${kappaVal.toFixed(4)} ± ${sigma.toFixed(4)}`;
          teleKappa.textContent = lastKappaStr;
          teleKappa.className = 'readout-val ' + (Math.abs(kappaVal) < 0.005 ? 'ok' : 'warn');

          Object.assign(shutters, savedShutters);
          syncShutterUI();
          kappaRunning = false;
          btnKappa.classList.remove('running');
          btnKappa.textContent = 'Measure κ';
        }
      }
    }

    const { iMax, iMin } = computeProfile(totalPhiA, totalPhiB, shutters.A, shutters.B, shutters.C);

    // 1. Render 2D PI-MAX 4 camera frame
    const data = imgData.data;
    for (let y = 0; y < CAM_H; y++) {
      const ey = envY[y];
      const rowOff = y * W * 4;
      for (let x = 0; x < W; x++) {
        // Subtle read/shot noise grain
        const grain = ((x * 37 + y * 17 + frameCount * 13) & 15) * 0.0018;
        const v = Math.max(0, Math.min(1, profile1D[x] * ey + grain));
        const idx = (v * 255) | 0;
        const p = rowOff + x * 4;
        data[p]     = lutR[idx];
        data[p + 1] = lutG[idx];
        data[p + 2] = lutB[idx];
        data[p + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);

    // Subtle optical crosshair reticle on PI-MAX 4 sensor
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, CAM_H / 2 + 0.5);
    ctx.lineTo(W, CAM_H / 2 + 0.5);
    ctx.moveTo(W / 2 + 0.5, 0);
    ctx.lineTo(W / 2 + 0.5, CAM_H);
    ctx.stroke();

    // 2. Render 1D horizontal cross-section oscilloscope below camera
    ctx.fillStyle = '#07080a';
    ctx.fillRect(0, CAM_H, W, H - CAM_H);

    // Grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.beginPath();
    ctx.moveTo(0, CAM_H + 0.5);
    ctx.lineTo(W, CAM_H + 0.5);
    ctx.moveTo(0, PLOT_Y + PLOT_H * 0.5);
    ctx.lineTo(W, PLOT_Y + PLOT_H * 0.5);
    ctx.moveTo(0, PLOT_Y + PLOT_H);
    ctx.lineTo(W, PLOT_Y + PLOT_H);
    ctx.stroke();

    // Filled trace
    ctx.beginPath();
    for (let x = 0; x < W; x++) {
      const py = PLOT_Y + PLOT_H - profile1D[x] * (PLOT_H - 4);
      if (x === 0) ctx.moveTo(x, py);
      else ctx.lineTo(x, py);
    }
    ctx.strokeStyle = locked ? '#e83b56' : '#ff6b35';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.lineTo(W - 1, PLOT_Y + PLOT_H);
    ctx.lineTo(0, PLOT_Y + PLOT_H);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, PLOT_Y, 0, PLOT_Y + PLOT_H);
    grad.addColorStop(0, locked ? 'rgba(232, 59, 86, 0.28)' : 'rgba(255, 107, 53, 0.28)');
    grad.addColorStop(1, 'rgba(232, 59, 86, 0.0)');
    ctx.fillStyle = grad;
    ctx.fill();

    // Scope label
    ctx.fillStyle = 'rgba(160, 164, 174, 0.72)';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText('Intensity cross-section', 10, CAM_H + 14);

    // Update numeric telemetry every 6 frames for crisp readability
    if (frameCount % 6 === 0) {
      const nOpen = (shutters.A ? 1 : 0) + (shutters.B ? 1 : 0) + (shutters.C ? 1 : 0);
      const vis = nOpen >= 2 && iMax > 0.01 ? (iMax - iMin) / (iMax + iMin) : 0;
      teleVis.textContent = nOpen >= 2 ? `${(vis * 100).toFixed(1)}%` : '—';

      const rmsErr = Math.hypot(residualA, residualB) * 1000;
      teleErr.textContent = `${rmsErr.toFixed(1)} mrad`;
      teleErr.className = 'readout-val ' + (rmsErr < 25 ? 'ok' : 'warn');
    }

    requestAnimationFrame(step);
  }

  syncShutterUI();
  syncLockUI();
  teleKappa.textContent = lastKappaStr;
  const panel = canvas.closest("details");
  if (panel) {
    panel.addEventListener("toggle", () => { if (panel.open) requestAnimationFrame(step); });
  } else requestAnimationFrame(step);
})();
