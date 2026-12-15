/* ==========================================================================
   Interactive Experimental Optical Configurations
   1) Experimental Test of the Principle of Tomographic Locality (Lismer et al.)
   2) Higher-Order Interference — 3-Path PBS Interferometer (790 / 633 nm)
   ========================================================================== */
(() => {
  // ── Tab switching between the two optical benches ─────────────────────────
  const tabBtns = document.querySelectorAll('[data-bench-tab]');
  const benchPanels = document.querySelectorAll('[data-bench-panel]');
  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-bench-tab');
      tabBtns.forEach((b) => {
        const active = b.getAttribute('data-bench-tab') === target;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      benchPanels.forEach((p) => {
        p.classList.toggle('active', p.getAttribute('data-bench-panel') === target);
      });
    });
  });

  // ==========================================================================
  // BENCH 1: EXPERIMENTAL TEST OF TOMOGRAPHIC LOCALITY (Fig. 3, 4, 5)
  // ==========================================================================
  const tlCanvas = document.getElementById('tl-canvas');
  if (tlCanvas) {
    const ctx = tlCanvas.getContext('2d');
    const W = tlCanvas.width;   // 920
    const H = tlCanvas.height;  // 420

    const btnWp1Prod = document.getElementById('tl-wp1-prod');
    const btnWp1Ent = document.getElementById('tl-wp1-ent');
    const btnWp12Prod = document.getElementById('tl-wp12-prod');
    const btnWp12Ent = document.getElementById('tl-wp12-ent');
    const btnSecComplex = document.getElementById('tl-sec-complex');
    const btnSecReal = document.getElementById('tl-sec-real');
    const delaySlider = document.getElementById('tl-delay');
    const delayVal = document.getElementById('tl-delay-val');

    const teleState = document.getElementById('tl-tele-state');
    const teleMeas = document.getElementById('tl-tele-meas');
    const teleHom = document.getElementById('tl-tele-hom');
    const teleRank = document.getElementById('tl-tele-rank');
    const inspector = document.getElementById('tl-inspector');

    const st = {
      wp1Entangled: true,   // false: 0 deg |HH>, true: 22.5 deg (|HH>+|VV>)/sqrt(2)
      wp12Entangled: true,  // false: 0 deg product basis, true: 22.5 deg Bell basis
      realSector: false,    // false: full 60x60 complex QM, true: 24x24 real-amplitude foil
      tauFs: 0,             // delay stage [-200, 200] fs
      hoverId: null,
      t: 0,
    };

    const OPTICS = [
      { id: 'laser', x: 74, y: 210, w: 92, h: 42, label: 'Ti:Sapphire',
        info: 'Ti:sapphire pulsed laser — 790 nm, 80 MHz repetition rate, 2.4 W average power.' },
      { id: 'bibo', x: 164, y: 210, w: 22, h: 44, label: 'BiBO',
        info: 'BiBO (Bismuth borate) crystal — second-harmonic generation (790 nm -> 395 nm, 0.7 W).' },
      { id: 'wp1', x: 210, y: 210, w: 14, h: 48, label: 'WP1',
        info: 'Pump HWP (WP1) — 0 deg prepares |H>|H> product state; 22.5 deg prepares (|H>|H>+|V>|V>)/sqrt(2).' },
      { id: 'bbo', x: 262, y: 210, w: 26, h: 52, label: 'β-BBO',
        info: 'Two orthogonally oriented β-BBO crystals — Type-I SPDC generating 790 nm polarization-entangled pairs.' },
      { id: 'delay', x: 382, y: 86, w: 54, h: 36, label: 'Delay τ',
        info: 'Motorized translation stage (τ) — matches arrival time at the central PBS for HOM-like interference (V = 0.94).' },
      { id: 'wp_a', x: 472, y: 152, w: 50, h: 36, label: 'WP2–3 / WP7–8',
        info: 'Mode A local waveplates — WP2–3 (preparation) and WP7–8 (measurement) implement strictly factorizing local channels T_A.' },
      { id: 'wp_b', x: 472, y: 268, w: 50, h: 36, label: 'WP4–6 / WP9–11',
        info: 'Mode B local waveplates — WP4–6 (preparation) and WP9–11 (measurement) implement strictly factorizing local channels T_B.' },
      { id: 'pbs', x: 580, y: 210, w: 40, h: 40, label: 'Central PBS',
        info: 'Central Polarizing Beam Splitter — recombines modes A & B for two-photon interference (non-separable Bell projections).' },
      { id: 'wp12', x: 648, y: 146, w: 18, h: 42, label: 'WP12',
        info: 'Analysis HWP (WP12) — 0 deg projects onto product basis; 22.5 deg projects onto maximally entangled Bell basis.' },
      { id: 'det', x: 750, y: 210, w: 56, h: 110, label: 'SPCM-AQ4C',
        info: 'Perkin-Elmer SPCM-AQ4C APDs + UQD Logic16 (3 ns window) — 3,600 stabilizer settings, up to 10,000 coincidences per 3 s.' },
    ];

    function homVisibility(tauFs) {
      // Gaussian wavepacket coherence time ~65 fs, peak visibility 0.94
      return 0.94 * Math.exp(-(tauFs * tauFs) / (2 * 65 * 65));
    }

    function updateTelemetry() {
      const v = homVisibility(st.tauFs);
      // Coincidence rate normalized to distinguishable baseline = 1.0
      // For |Phi+> input & |Phi-> projection (WP1=22.5, WP12=22.5), HOM dip drops to 1 - 0.94 = 0.06
      const dip = (st.wp1Entangled && st.wp12Entangled) ? (1 - v) : (0.5 + 0.5 * (1 - v));
      teleState.textContent = st.wp1Entangled ? '(|HH⟩+|VV⟩)/√2' : '|H⟩|H⟩';
      teleState.className = 'readout-val ' + (st.wp1Entangled ? 'ir' : '');
      teleMeas.textContent = st.wp12Entangled ? 'Bell basis' : 'Product basis';
      teleHom.textContent = `${(v * 100).toFixed(1)}%`;
      teleHom.className = 'readout-val ' + (v > 0.8 ? 'ok' : 'warn');
      if (st.realSector) {
        teleRank.textContent = '10 vs 9 (Mismatch)';
        teleRank.className = 'readout-val warn';
      } else {
        teleRank.textContent = '16 vs 16 (Match)';
        teleRank.className = 'readout-val ok';
      }
    }

    function syncButtons() {
      btnWp1Prod.classList.toggle('on', !st.wp1Entangled);
      btnWp1Ent.classList.toggle('on', st.wp1Entangled);
      btnWp12Prod.classList.toggle('on', !st.wp12Entangled);
      btnWp12Ent.classList.toggle('on', st.wp12Entangled);
      btnSecComplex.classList.toggle('locked', !st.realSector);
      btnSecReal.classList.toggle('unlocked', st.realSector);
      updateTelemetry();
    }

    btnWp1Prod.addEventListener('click', () => { st.wp1Entangled = false; syncButtons(); });
    btnWp1Ent.addEventListener('click', () => { st.wp1Entangled = true; syncButtons(); });
    btnWp12Prod.addEventListener('click', () => { st.wp12Entangled = false; syncButtons(); });
    btnWp12Ent.addEventListener('click', () => { st.wp12Entangled = true; syncButtons(); });
    btnSecComplex.addEventListener('click', () => { st.realSector = false; syncButtons(); });
    btnSecReal.addEventListener('click', () => { st.realSector = true; syncButtons(); });
    delaySlider.addEventListener('input', () => {
      st.tauFs = parseFloat(delaySlider.value);
      delayVal.textContent = `${st.tauFs >= 0 ? '+' : ''}${st.tauFs.toFixed(0)} fs`;
      updateTelemetry();
    });

    tlCanvas.addEventListener('mousemove', (ev) => {
      const rect = tlCanvas.getBoundingClientRect();
      const mx = (ev.clientX - rect.left) * (W / rect.width);
      const my = (ev.clientY - rect.top) * (H / rect.height);
      let found = null;
      for (const o of OPTICS) {
        if (Math.abs(mx - o.x) <= o.w * 0.65 && Math.abs(my - o.y) <= o.h * 0.65) {
          found = o;
          break;
        }
      }
      st.hoverId = found ? found.id : null;
      tlCanvas.style.cursor = found ? 'pointer' : 'default';
      if (inspector) {
        const hint = (found && (found.id === 'wp1' || found.id === 'wp12' || found.id === 'delay'))
          ? ' (click to toggle)'
          : '';
        inspector.textContent = found
          ? `${found.label}${hint}: ${found.info}`
          : 'Hover any component for specs — or click WP1, WP12, or Delay τ directly on the table.';
      }
    });

    tlCanvas.addEventListener('click', (ev) => {
      const rect = tlCanvas.getBoundingClientRect();
      const mx = (ev.clientX - rect.left) * (W / rect.width);
      const my = (ev.clientY - rect.top) * (H / rect.height);
      if (mx >= 785 && my >= 190) {
        st.realSector = !st.realSector;
        syncButtons();
        return;
      }
      if (st.hoverId === 'wp1') {
        st.wp1Entangled = !st.wp1Entangled;
        syncButtons();
      } else if (st.hoverId === 'wp12') {
        st.wp12Entangled = !st.wp12Entangled;
        syncButtons();
      } else if (st.hoverId === 'delay') {
        st.tauFs = Math.abs(st.tauFs) < 20 ? 150 : 0;
        delaySlider.value = String(st.tauFs);
        delayVal.textContent = `${st.tauFs >= 0 ? '+' : ''}${st.tauFs.toFixed(0)} fs`;
        updateTelemetry();
      }
    });

    function drawBeam(x1, y1, x2, y2, color, width, alpha = 0.9) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha * 0.25;
      ctx.lineWidth = width + 5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.globalAlpha = alpha;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.restore();
    }

    function drawPulse(x1, y1, x2, y2, phase, color) {
      const u = ((phase % 1) + 1) % 1;
      const px = x1 + (x2 - x1) * u;
      const py = y1 + (y2 - y1) * u;
      ctx.save();
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawMiniPlots() {
      // Right-hand telemetry panel (x: 790..908)
      const px = 788, pw = 122;
      // 1) HOM dip plot (top right)
      const hy = 22, hh = 152;
      ctx.fillStyle = '#07080a';
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.fillRect(px, hy, pw, hh);
      ctx.strokeRect(px, hy, pw, hh);

      ctx.fillStyle = '#a0a4ae';
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillText('HOM Dip (τ)', px + 8, hy + 15);

      const gx = px + 10, gy = hy + 28, gw = pw - 20, gh = 92;
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.moveTo(gx, gy + gh);
      ctx.lineTo(gx + gw, gy + gh);
      ctx.moveTo(gx + gw / 2, gy);
      ctx.lineTo(gx + gw / 2, gy + gh);
      ctx.stroke();

      // HOM curve
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const u = i / 60;
        const tau = (u * 2 - 1) * 200;
        const v = homVisibility(tau);
        const c = (st.wp1Entangled && st.wp12Entangled) ? (1 - v) : (0.55 + 0.45 * (1 - v));
        const cx = gx + u * gw;
        const cy = gy + gh - c * (gh - 8);
        if (i === 0) ctx.moveTo(cx, cy);
        else ctx.lineTo(cx, cy);
      }
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Current tau marker
      const curU = (st.tauFs + 200) / 400;
      const curV = homVisibility(st.tauFs);
      const curC = (st.wp1Entangled && st.wp12Entangled) ? (1 - curV) : (0.55 + 0.45 * (1 - curV));
      const mx = gx + curU * gw;
      const my = gy + gh - curC * (gh - 8);
      ctx.fillStyle = '#e83b56';
      ctx.beginPath();
      ctx.arc(mx, my, 3.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#696e7a';
      ctx.font = '8px "JetBrains Mono", monospace';
      ctx.fillText('-200', gx, gy + gh + 12);
      ctx.fillText('0', gx + gw / 2 - 2, gy + gh + 12);
      ctx.fillText('+200fs', gx + gw - 26, gy + gh + 12);

      // 2) SVD Effective Rank mini-plot (bottom right)
      const sy = 192, sh = 204;
      ctx.fillStyle = '#07080a';
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(px, sy, pw, sh);
      ctx.strokeRect(px, sy, pw, sh);

      ctx.fillStyle = '#a0a4ae';
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillText(st.realSector ? 'Real Subset SVD' : 'Full Dataset SVD', px + 8, sy + 15);

      const rankAll = st.realSector ? 10 : 16;
      const rankProd = st.realSector ? 9 : 16;

      // Draw 2 mini bar charts: All vs Product
      const drawRankStrip = (title, rank, y0, col) => {
        ctx.fillStyle = '#a0a4ae';
        ctx.font = '8px "JetBrains Mono", monospace';
        ctx.fillText(`${title}: r=${rank}`, px + 8, y0);
        const bx = px + 8, bw = pw - 16, bh = 52;
        const nBars = 16;
        const step = bw / nBars;
        // Cutoff line (10^-1)
        const cutY = y0 + 10 + bh * 0.72;
        ctx.strokeStyle = 'rgba(232,59,86,0.55)';
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(bx, cutY);
        ctx.lineTo(bx + bw, cutY);
        ctx.stroke();
        ctx.setLineDash([]);

        for (let k = 0; k < nBars; k++) {
          const active = k < rank;
          const h = active ? (bh * (0.85 - 0.025 * k)) : (bh * 0.14);
          ctx.fillStyle = active ? col : 'rgba(255,255,255,0.12)';
          ctx.fillRect(bx + k * step + 0.5, y0 + 10 + bh - h, Math.max(2, step - 1.5), h);
        }
      };

      drawRankStrip('All states', rankAll, sy + 34, '#38bdf8');
      drawRankStrip('Product', rankProd, sy + 118, st.realSector ? '#f5b942' : '#2dd4bf');
    }

    function renderTL() {
      st.t += 0.016;
      ctx.clearRect(0, 0, W, H);

      // Subtle optical breadboard grid
      ctx.fillStyle = '#08090c';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      for (let x = 16; x < 780; x += 24) {
        for (let y = 16; y < H; y += 24) {
          ctx.fillRect(x, y, 1.2, 1.2);
        }
      }

      // Section dividers: Preparation vs Measurement
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(474, 24);
      ctx.lineTo(474, H - 24);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(241,240,235,0.55)';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillText('PREPARATION', 20, 26);
      ctx.fillText('MEASUREMENT', 488, 26);

      // Delay stage offset visually reflects tauFs
      const dShift = (st.tauFs / 200) * 14;
      const mTopX = 334, mTopY = 86;
      const dX = 382 + dShift, dY = 86;
      const mBotX = 334, mBotY = 334;
      const pbsX = 580, pbsY = 210;

      // ── Beams ──
      // 790 nm Ti:sapph -> BiBO
      drawBeam(118, 210, 164, 210, '#e83b56', 2.6);
      // 395 nm SHG pump BiBO -> WP1 -> BBO
      drawBeam(164, 210, 262, 210, '#7d6bff', 2.8);
      drawPulse(164, 210, 262, 210, st.t * 1.1, '#a78bfa');

      // Downconverted 790 nm pairs from BBO
      // Upper arm A: BBO -> M_top -> Delay -> PBS
      drawBeam(274, 210, mTopX, mTopY, '#e83b56', 2.2);
      drawBeam(mTopX, mTopY, dX, dY, '#e83b56', 2.2);
      drawBeam(dX, dY, pbsX, pbsY, '#e83b56', 2.2);

      // Lower arm B: BBO -> M_bot -> PBS
      drawBeam(274, 210, mBotX, mBotY, '#e83b56', 2.2);
      drawBeam(mBotX, mBotY, pbsX, pbsY, '#e83b56', 2.2);

      // Animated single-photon pulses (arm A shifted by tau!)
      const pPhaseA = st.t * 0.55 - (st.tauFs / 600);
      const pPhaseB = st.t * 0.55;
      drawPulse(274, 210, mTopX, mTopY, pPhaseA, '#ff8095');
      drawPulse(dX, dY, pbsX, pbsY, pPhaseA, '#ff8095');
      drawPulse(274, 210, mBotX, mBotY, pPhaseB, '#ff8095');
      drawPulse(mBotX, mBotY, pbsX, pbsY, pPhaseB, '#ff8095');

      // Outputs from Central PBS -> WP12 -> Analyzer PBS -> Detectors
      const anaAX = 684, anaAY = 108;
      const anaBX = 684, anaBY = 312;
      drawBeam(pbsX, pbsY, anaAX, anaAY, '#e83b56', 2.2);
      drawBeam(pbsX, pbsY, anaBX, anaBY, '#e83b56', 2.2);
      drawBeam(anaAX, anaAY, 738, 152, '#f5b942', 1.8, 0.85);
      drawBeam(anaBX, anaBY, 738, 268, '#f5b942', 1.8, 0.85);
      drawPulse(pbsX, pbsY, anaAX, anaAY, pPhaseB + 0.3, '#ff8095');
      drawPulse(pbsX, pbsY, anaBX, anaBY, pPhaseB + 0.3, '#ff8095');

      // ── Optics ──
      const hl = (id) => st.hoverId === id;

      // Laser box
      ctx.fillStyle = '#181c24';
      ctx.strokeStyle = hl('laser') ? '#e83b56' : 'rgba(255,255,255,0.28)';
      ctx.lineWidth = hl('laser') ? 2 : 1.2;
      ctx.fillRect(26, 190, 92, 40);
      ctx.strokeRect(26, 190, 92, 40);
      ctx.fillStyle = '#f1f0eb';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillText('Ti:sapph', 44, 208);
      ctx.fillStyle = '#a0a4ae';
      ctx.font = '8.5px "JetBrains Mono", monospace';
      ctx.fillText('790nm · 80MHz', 36, 222);

      // BiBO crystal
      ctx.fillStyle = 'rgba(125, 107, 255, 0.28)';
      ctx.strokeStyle = hl('bibo') ? '#a78bfa' : '#7d6bff';
      ctx.lineWidth = 1.5;
      ctx.fillRect(156, 192, 16, 36);
      ctx.strokeRect(156, 192, 16, 36);
      ctx.fillStyle = '#c4b5fd';
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillText('BiBO', 152, 244);

      // WP1 (HWP)
      ctx.fillStyle = st.wp1Entangled ? 'rgba(45, 212, 191, 0.35)' : 'rgba(56, 189, 248, 0.35)';
      ctx.strokeStyle = hl('wp1') ? '#fff' : (st.wp1Entangled ? '#2dd4bf' : '#38bdf8');
      ctx.lineWidth = 1.6;
      ctx.fillRect(205, 186, 9, 48);
      ctx.strokeRect(205, 186, 9, 48);
      ctx.fillStyle = st.wp1Entangled ? '#2dd4bf' : '#38bdf8';
      ctx.font = '600 9px "JetBrains Mono", monospace';
      ctx.fillText('WP1', 199, 178);
      ctx.fillText(st.wp1Entangled ? '22.5°' : '0°', 197, 248);

      // BBO crystals (2x orthogonal)
      ctx.fillStyle = 'rgba(232, 59, 86, 0.22)';
      ctx.strokeStyle = hl('bbo') ? '#fff' : '#e83b56';
      ctx.fillRect(252, 188, 9, 44);
      ctx.strokeRect(252, 188, 9, 44);
      ctx.fillRect(263, 188, 9, 44);
      ctx.strokeRect(263, 188, 9, 44);
      ctx.fillStyle = '#fda4af';
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillText('β-BBO', 246, 248);

      // Mirrors
      const drawMirror = (cx, cy, ang) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        ctx.strokeStyle = '#d1d5db';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-16, 0);
        ctx.lineTo(16, 0);
        ctx.stroke();
        ctx.restore();
      };
      drawMirror(mTopX, mTopY, -0.55);
      drawMirror(mBotX, mBotY, 0.55);

      // Movable Delay Stage τ
      ctx.fillStyle = '#14171d';
      ctx.strokeStyle = hl('delay') ? '#2dd4bf' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = hl('delay') ? 2 : 1.2;
      ctx.fillRect(dX - 20, dY - 16, 40, 32);
      ctx.strokeRect(dX - 20, dY - 16, 40, 32);
      ctx.fillStyle = '#2dd4bf';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillText('τ', dX - 3, dY + 4);
      ctx.fillStyle = '#a0a4ae';
      ctx.font = '8.5px "JetBrains Mono", monospace';
      ctx.fillText(`${st.tauFs >= 0 ? '+' : ''}${st.tauFs} fs`, dX - 18, dY - 22);

      // Waveplate banks (local factorizing channels)
      const drawWPBank = (x, y, ang, count, label, id) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        for (let i = 0; i < count; i++) {
          const ox = (i - (count - 1) / 2) * 9;
          ctx.fillStyle = i % 2 === 0 ? 'rgba(56,189,248,0.35)' : 'rgba(245,185,66,0.35)';
          ctx.strokeStyle = hl(id) ? '#fff' : (i % 2 === 0 ? '#38bdf8' : '#f5b942');
          ctx.lineWidth = 1.2;
          ctx.fillRect(ox - 2.5, -16, 5, 32);
          ctx.strokeRect(ox - 2.5, -16, 5, 32);
        }
        ctx.restore();
        ctx.fillStyle = '#a0a4ae';
        ctx.font = '8.5px "JetBrains Mono", monospace';
        ctx.fillText(label, x - 24, y + (y < 210 ? -24 : 32));
      };
      drawWPBank(442, 128, 0.52, 2, 'WP2–3', 'wp_a');
      drawWPBank(514, 170, 0.52, 2, 'WP7–8', 'wp_a');
      drawWPBank(442, 292, -0.52, 3, 'WP4–6', 'wp_b');
      drawWPBank(514, 250, -0.52, 3, 'WP9–11', 'wp_b');

      // Central PBS cube
      const drawPBS = (cx, cy, size, label, id) => {
        ctx.fillStyle = 'rgba(233, 238, 245, 0.12)';
        ctx.strokeStyle = hl(id) ? '#2dd4bf' : 'rgba(255,255,255,0.45)';
        ctx.lineWidth = hl(id) ? 2 : 1.3;
        ctx.fillRect(cx - size / 2, cy - size / 2, size, size);
        ctx.strokeRect(cx - size / 2, cy - size / 2, size, size);
        ctx.beginPath();
        ctx.moveTo(cx - size / 2, cy + size / 2);
        ctx.lineTo(cx + size / 2, cy - size / 2);
        ctx.stroke();
        if (label) {
          ctx.fillStyle = '#f1f0eb';
          ctx.font = '600 9px "JetBrains Mono", monospace';
          ctx.fillText(label, cx - 12, cy + size / 2 + 13);
        }
      };
      drawPBS(pbsX, pbsY, 34, 'PBS', 'pbs');

      // WP12 (top & bottom analysis HWPs)
      const wp12Col = st.wp12Entangled ? '#2dd4bf' : '#38bdf8';
      drawWPBank(634, 158, -0.78, 1, `WP12 ${st.wp12Entangled ? '22.5°' : '0°'}`, 'wp12');
      ctx.save();
      ctx.translate(634, 262);
      ctx.rotate(0.78);
      ctx.fillStyle = st.wp12Entangled ? 'rgba(45,212,191,0.35)' : 'rgba(56,189,248,0.35)';
      ctx.strokeStyle = wp12Col;
      ctx.fillRect(-3, -15, 6, 30);
      ctx.strokeRect(-3, -15, 6, 30);
      ctx.restore();

      // Analyzer PBSs
      drawPBS(anaAX, anaAY, 24, '', 'det');
      drawPBS(anaBX, anaBY, 24, '', 'det');

      // Detectors (SPCM-AQ4C)
      const drawDet = (x, y, tag) => {
        ctx.fillStyle = '#181c24';
        ctx.strokeStyle = hl('det') ? '#f5b942' : 'rgba(245,185,66,0.55)';
        ctx.lineWidth = 1.4;
        ctx.fillRect(x, y - 14, 34, 28);
        ctx.strokeRect(x, y - 14, 34, 28);
        ctx.fillStyle = '#f5b942';
        ctx.font = '600 9px "JetBrains Mono", monospace';
        ctx.fillText(tag, x + 6, y + 3);
      };
      drawDet(734, 152, 'D_A');
      drawDet(734, 268, 'D_B');

      // Coincidence counter link
      ctx.strokeStyle = 'rgba(245,185,66,0.45)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(751, 166);
      ctx.lineTo(751, 254);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#f5b942';
      ctx.font = '8px "JetBrains Mono", monospace';
      ctx.fillText('UQD', 738, 214);

      drawMiniPlots();
      requestAnimationFrame(renderTL);
    }

    syncButtons();
    requestAnimationFrame(renderTL);
  }

  // ==========================================================================
  // BENCH 2: HIGHER-ORDER INTERFERENCE — 3-PATH PBS INTERFEROMETER (790/633nm)
  // ==========================================================================
  const hoiCanvas = document.getElementById('hoi-canvas');
  if (hoiCanvas) {
    const ctx = hoiCanvas.getContext('2d');
    const W = hoiCanvas.width;   // 920
    const H = hoiCanvas.height;  // 420

    const btnA = document.getElementById('hoi-shut-a');
    const btnB = document.getElementById('hoi-shut-b');
    const btnC = document.getElementById('hoi-shut-c');
    const btnFix = document.getElementById('hoi-fix-toggle');
    const slA = document.getElementById('hoi-slide-a');
    const slB = document.getElementById('hoi-slide-b');
    const slAVal = document.getElementById('hoi-slide-a-val');
    const slBVal = document.getElementById('hoi-slide-b-val');

    const teleCamVis = document.getElementById('hoi-tele-cam');
    const telePdVis = document.getElementById('hoi-tele-pd');
    const teleDiag = document.getElementById('hoi-tele-diag');
    const teleRank = document.getElementById('hoi-tele-rank');
    const inspector = document.getElementById('hoi-inspector');

    const st = {
      open: { A: true, B: true, C: true },
      fixOn: true,          // applies HWP_B (6.46°), PD pol (45°), Cam analyzer (0°)
      thetaA: 10.0,         // deg
      thetaB: 12.0,         // deg
      hoverId: null,
      t: 0,
    };

    const OPTICS = [
      { id: 'l790', x: 76, y: 274, w: 86, h: 42, label: '790 nm Signal',
        info: '790 nm signal laser / heralded SPDC beam entering PBS1 from the left (pol 35.3 deg splits 1/3 into arm A).' },
      { id: 'l633', x: 204, y: 368, w: 66, h: 38, label: '633 nm He-Ne',
        info: '633 nm co-propagating He-Ne reference laser entering PBS1 from below for active closed-loop phase stabilization.' },
      { id: 'pbs1', x: 204, y: 274, w: 36, h: 36, label: 'PBS1',
        info: 'PBS1 — splits 790 nm (V reflected -> arm A, H transmitted -> arms B/C) and combines 633 nm reference.' },
      { id: 'slideA', x: 204, y: 202, w: 42, h: 30, label: 'Slide A (XPS)',
        info: 'Tilted 1 mm N-BK7 glass slide in arm A on Newport XPS rotation stage (controls phi_A with sub-mrad resolution).' },
      { id: 'pbs2', x: 350, y: 274, w: 36, h: 36, label: 'PBS2',
        info: 'PBS2 — after HWP_BC (22.5 deg), splits remaining power equally into arm B (reflected) and arm C (transmitted).' },
      { id: 'slideB', x: 350, y: 202, w: 42, h: 30, label: 'Slide B (XPS)',
        info: 'Tilted 1 mm N-BK7 glass slide in arm B on Newport XPS stage (actuated by 633 nm lock to hold phi_A - phi_B).' },
      { id: 'pbs3', x: 350, y: 126, w: 36, h: 36, label: 'PBS3',
        info: 'PBS3 — recombines arms A and B; right port goes to PBS4/camera, top port feeds the 633 nm lock slit & photodiode.' },
      { id: 'pd', x: 350, y: 42, w: 72, h: 38, label: '50 µm Slit + PD',
        info: '50 um vertical slit + photodiode on translation stage — reads 633 nm A-B fringe slope to lock arm phases.' },
      { id: 'pbs4', x: 500, y: 126, w: 36, h: 36, label: 'PBS4',
        info: 'PBS4 — combines (A+B) with arm C (from M2) toward HWP_out, analyzer, LPF, and PI-MAX 4 camera.' },
      { id: 'cam', x: 668, y: 126, w: 66, h: 52, label: 'PI-MAX 4 emICCD',
        info: 'PI-MAX 4 1024x1024 emICCD camera behind OD5 633 nm long-pass filter — records 790 nm multi-path fringes.' },
      { id: 'hwpB', x: 350, y: 168, w: 40, h: 24, label: 'HWP_B (6.5°)',
        info: 'Half-wave plate in arm B sending 5% of arm B to the 633 nm lock photodiode so A and B can interfere.' },
      { id: 'armA', x: 196, y: 162, w: 42, h: 36, label: 'Arm A Shutter',
        info: 'Click to open or block arm A.' },
      { id: 'armB', x: 336, y: 238, w: 42, h: 34, label: 'Arm B Shutter',
        info: 'Click to open or block arm B.' },
      { id: 'armC', x: 512, y: 212, w: 46, h: 42, label: 'Arm C Shutter',
        info: 'Click to open or block arm C.' },
    ];

    function slidePhaseRad(thetaDeg, lamNm) {
      const th = (thetaDeg * Math.PI) / 180;
      const n = lamNm < 700 ? 1.5151 : 1.5110; // N-BK7 at 633 / 790 nm
      const s = Math.sin(th);
      return 2 * Math.PI * (1e6 / lamNm) * (Math.sqrt(n * n - s * s) - Math.cos(th));
    }

    function updateTelemetry() {
      const nOpen = (st.open.A ? 1 : 0) + (st.open.B ? 1 : 0) + (st.open.C ? 1 : 0);
      if (st.fixOn) {
        teleCamVis.textContent = nOpen >= 2 ? 'All pairs (V = 1.00)' : 'Single path';
        teleCamVis.className = 'readout-val ok';
        telePdVis.textContent = (st.open.A && st.open.B) ? 'Active (V = 1.00)' : 'Path blocked';
        telePdVis.className = 'readout-val ' + ((st.open.A && st.open.B) ? 'ok' : 'warn');
        teleDiag.textContent = 'Balanced';
        teleDiag.className = 'readout-val ok';
      } else {
        teleCamVis.textContent = 'AB only (AC, BC = 0)';
        teleCamVis.className = 'readout-val warn';
        telePdVis.textContent = 'No interference';
        telePdVis.className = 'readout-val warn';
        teleDiag.textContent = 'Orthogonal at cam/PD';
        teleDiag.className = 'readout-val warn';
      }
      teleRank.textContent = 'K = n² − 1';
    }

    function syncButtons() {
      btnA.classList.toggle('on', st.open.A);
      btnB.classList.toggle('on', st.open.B);
      btnC.classList.toggle('on', st.open.C);
      btnFix.classList.toggle('locked', st.fixOn);
      btnFix.classList.toggle('unlocked', !st.fixOn);
      btnFix.textContent = st.fixOn ? 'HWP_B & polarizers: in' : 'HWP_B & polarizers: out';
      updateTelemetry();
    }

    btnA.addEventListener('click', () => { st.open.A = !st.open.A; syncButtons(); });
    btnB.addEventListener('click', () => { st.open.B = !st.open.B; syncButtons(); });
    btnC.addEventListener('click', () => { st.open.C = !st.open.C; syncButtons(); });
    btnFix.addEventListener('click', () => { st.fixOn = !st.fixOn; syncButtons(); });
    slA.addEventListener('input', () => {
      st.thetaA = parseFloat(slA.value);
      slAVal.textContent = `${st.thetaA.toFixed(2)}°`;
    });
    slB.addEventListener('input', () => {
      st.thetaB = parseFloat(slB.value);
      slBVal.textContent = `${st.thetaB.toFixed(2)}°`;
    });

    hoiCanvas.addEventListener('mousemove', (ev) => {
      const rect = hoiCanvas.getBoundingClientRect();
      const mx = (ev.clientX - rect.left) * (W / rect.width);
      const my = (ev.clientY - rect.top) * (H / rect.height);
      let found = null;
      for (const o of OPTICS) {
        if (Math.abs(mx - o.x) <= o.w * 0.65 && Math.abs(my - o.y) <= o.h * 0.65) {
          found = o;
          break;
        }
      }
      st.hoverId = found ? found.id : null;
      hoiCanvas.style.cursor = found ? 'pointer' : 'default';
      if (inspector) {
        const clickable = found && ['armA', 'armB', 'armC', 'hwpB', 'slideA', 'slideB'].includes(found.id);
        inspector.textContent = found
          ? `${found.label}${clickable ? ' (click to adjust)' : ''}: ${found.info}`
          : 'Hover any optic for specs — or click arms A/B/C, slides, or HWP_B directly on the diagram.';
      }
    });

    hoiCanvas.addEventListener('click', () => {
      if (st.hoverId === 'armA') {
        st.open.A = !st.open.A;
        syncButtons();
      } else if (st.hoverId === 'armB') {
        st.open.B = !st.open.B;
        syncButtons();
      } else if (st.hoverId === 'armC') {
        st.open.C = !st.open.C;
        syncButtons();
      } else if (st.hoverId === 'hwpB') {
        st.fixOn = !st.fixOn;
        syncButtons();
      } else if (st.hoverId === 'slideA') {
        st.thetaA = st.thetaA > 11.5 ? 8.5 : +(st.thetaA + 0.35).toFixed(2);
        slA.value = String(st.thetaA);
        slAVal.textContent = `${st.thetaA.toFixed(2)}°`;
      } else if (st.hoverId === 'slideB') {
        st.thetaB = st.thetaB > 13.5 ? 10.5 : +(st.thetaB + 0.35).toFixed(2);
        slB.value = String(st.thetaB);
        slBVal.textContent = `${st.thetaB.toFixed(2)}°`;
      }
    });

    function drawDualBeam(x1, y1, x2, y2, on790, on633) {
      const vert = Math.abs(x1 - x2) < 1;
      const dx = vert ? 2.5 : 0;
      const dy = vert ? 0 : 2.5;
      if (on790 > 0.01) {
        ctx.strokeStyle = `rgba(232, 59, 86, ${0.25 + 0.75 * on790})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(x1 - dx, y1 - dy);
        ctx.lineTo(x2 - dx, y2 - dy);
        ctx.stroke();
      }
      if (on633 > 0.01) {
        ctx.strokeStyle = `rgba(255, 143, 0, ${0.25 + 0.75 * on633})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x1 + dx, y1 + dy);
        ctx.lineTo(x2 + dx, y2 + dy);
        ctx.stroke();
      }
    }

    function drawLiveCameraPanel() {
      const px = 724, py = 24, pw = 180, ph = 372;
      ctx.fillStyle = '#07080a';
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.fillRect(px, py, pw, ph);
      ctx.strokeRect(px, py, pw, ph);

      ctx.fillStyle = '#a0a4ae';
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillText('Camera (790 nm)', px + 10, py + 18);

      const phiA = slidePhaseRad(st.thetaA, 790);
      const phiB = slidePhaseRad(st.thetaB, 790);
      const fx = px + 10, fy = py + 28, fw = pw - 20, fh = 135;

      // Render 1D/2D fringe strip
      const prof = new Float32Array(fw);
      const aA = st.open.A ? 1 : 0;
      const aB = st.open.B ? 1 : 0;
      const aC = st.open.C ? 1 : 0;
      for (let i = 0; i < fw; i++) {
        const x = (i / (fw - 1)) * 2 - 1;
        const env = Math.exp(-1.5 * x * x);
        // Without analyzer, C is orthogonal to A+B (incoherent sum!)
        const reAB = aA * Math.cos(-15 * x + phiA) + aB * Math.cos(1.5 * x + phiB);
        const imAB = aA * Math.sin(-15 * x + phiA) + aB * Math.sin(1.5 * x + phiB);
        let I;
        if (st.fixOn) {
          const re = reAB + aC * Math.cos(22 * x);
          const im = imAB + aC * Math.sin(22 * x);
          I = ((re * re + im * im) / 9) * env;
        } else {
          I = (((reAB * reAB + imAB * imAB) + aC * aC) / 9) * env;
        }
        prof[i] = Math.min(1, I);
        const r = Math.min(255, Math.round(12 + 240 * Math.pow(prof[i], 0.78)));
        const g = Math.min(255, Math.round(10 + 180 * Math.pow(Math.max(0, prof[i] - 0.35) / 0.65, 1.5)));
        const b = Math.min(255, Math.round(16 + 150 * Math.pow(Math.max(0, prof[i] - 0.55) / 0.45, 1.7)));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(fx + i, fy, 1, fh);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.strokeRect(fx, fy, fw, fh);

      // 633 nm Photodiode Lock Signal (bottom half)
      ctx.fillStyle = '#a0a4ae';
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillText('Lock Photodiode (633 nm)', px + 10, py + 190);

      const ly = py + 202, lh = 110;
      ctx.fillStyle = '#0b0d11';
      ctx.fillRect(fx, ly, fw, lh);
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.strokeRect(fx, ly, fw, lh);

      const phiA633 = slidePhaseRad(st.thetaA, 633);
      const phiB633 = slidePhaseRad(st.thetaB, 633);
      ctx.beginPath();
      for (let i = 0; i < fw; i++) {
        const x = (i / (fw - 1)) * 2 - 1;
        const env = Math.exp(-1.5 * x * x);
        let Ipd;
        if (st.fixOn && st.open.A && st.open.B) {
          Ipd = 0.5 * (1 + Math.cos(18 * x + (phiA633 - phiB633))) * env;
        } else if (st.open.A) {
          Ipd = 0.45 * env; // flat Gaussian, no B interference!
        } else {
          Ipd = 0.02;
        }
        const cy = ly + lh - 8 - Ipd * (lh - 16);
        if (i === 0) ctx.moveTo(fx + i, cy);
        else ctx.lineTo(fx + i, cy);
      }
      ctx.strokeStyle = st.fixOn ? '#ff8f00' : '#696e7a';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Slit cursor
      ctx.strokeStyle = '#2dd4bf';
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.moveTo(fx + fw * 0.5, ly);
      ctx.lineTo(fx + fw * 0.5, ly + lh);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = st.fixOn ? '#2dd4bf' : '#e83b56';
      ctx.font = '600 8.5px "JetBrains Mono", monospace';
      ctx.fillText(st.fixOn ? 'A–B lock fringes clear' : 'No A–B fringes at PD', px + 10, py + 332);
    }

    function renderHOI() {
      st.t += 0.016;
      ctx.clearRect(0, 0, W, H);

      ctx.fillStyle = '#08090c';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      for (let x = 16; x < 712; x += 24) {
        for (let y = 16; y < H; y += 24) {
          ctx.fillRect(x, y, 1.2, 1.2);
        }
      }

      ctx.fillStyle = 'rgba(241,240,235,0.55)';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillText('THREE-PATH PBS INTERFEROMETER', 20, 26);

      const hl = (id) => st.hoverId === id;
      const p1x = 204, p1y = 274;
      const p2x = 350, p2y = 274;
      const p3x = 350, p3y = 126;
      const p4x = 500, p4y = 126;
      const m1x = 204, m1y = 126;
      const m2x = 500, m2y = 274;

      // ── Beams ──
      drawDualBeam(118, p1y, p1x, p1y, 1.0, 0.0);              // 790 in
      drawDualBeam(p1x, 348, p1x, p1y, 0.0, 1.0);              // 633 in
      drawDualBeam(p1x, p1y, m1x, m1y, st.open.A ? 0.7 : 0, st.open.A ? 0.8 : 0); // Arm A up
      drawDualBeam(m1x, m1y, p3x, p3y, st.open.A ? 0.7 : 0, st.open.A ? 0.8 : 0); // Arm A -> PBS3
      drawDualBeam(p1x, p1y, p2x, p2y, 0.85, 0.85);            // PBS1 -> PBS2
      drawDualBeam(p2x, p2y, p3x, p3y, st.open.B ? 0.7 : 0, st.open.B ? 0.7 : 0); // Arm B up
      drawDualBeam(p2x, p2y, m2x, m2y, st.open.C ? 0.7 : 0, st.open.C ? 0.5 : 0); // Arm C right
      drawDualBeam(m2x, m2y, p4x, p4y, st.open.C ? 0.7 : 0, st.open.C ? 0.5 : 0); // Arm C up -> PBS4
      // PBS3 -> PD (633 lock port)
      const pdSig = st.fixOn && st.open.B ? 0.25 : 0.0;
      const pdRef = (st.open.A ? 0.6 : 0) + (st.fixOn && st.open.B ? 0.4 : 0);
      drawDualBeam(p3x, p3y, p3x, 62, pdSig, pdRef);
      // PBS3 -> PBS4 -> Camera
      const abOn = st.open.A || st.open.B;
      drawDualBeam(p3x, p3y, p4x, p4y, abOn ? 0.75 : 0, abOn ? 0.65 : 0);
      drawDualBeam(p4x, p4y, 636, p4y, (abOn || st.open.C) ? 0.9 : 0, 0.0); // LPF blocks 633

      // Arm labels
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.font = '700 18px "Space Grotesk", sans-serif';
      ctx.fillText('A', 172, 162);
      ctx.fillText('B', 322, 240);
      ctx.fillText('C', 518, 224);

      // ── Optics ──
      // Lasers
      ctx.fillStyle = '#181c24';
      ctx.strokeStyle = hl('l790') ? '#e83b56' : 'rgba(232,59,86,0.55)';
      ctx.lineWidth = 1.4;
      ctx.fillRect(30, 254, 88, 40);
      ctx.strokeRect(30, 254, 88, 40);
      ctx.fillStyle = '#f1f0eb';
      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      ctx.fillText('790 nm', 54, 272);
      ctx.fillStyle = '#a0a4ae';
      ctx.font = '8px "JetBrains Mono", monospace';
      ctx.fillText('SPDC / Signal', 42, 286);

      ctx.fillStyle = '#181c24';
      ctx.strokeStyle = hl('l633') ? '#ff8f00' : 'rgba(255,143,0,0.55)';
      ctx.fillRect(170, 348, 68, 38);
      ctx.strokeRect(170, 348, 68, 38);
      ctx.fillStyle = '#ff8f00';
      ctx.font = '600 9px "JetBrains Mono", monospace';
      ctx.fillText('633 nm', 184, 365);
      ctx.fillStyle = '#a0a4ae';
      ctx.font = '8px "JetBrains Mono", monospace';
      ctx.fillText('He-Ne Ref', 180, 378);

      // PBS cubes
      const drawPBS = (cx, cy, lbl, id) => {
        ctx.fillStyle = 'rgba(233, 238, 245, 0.12)';
        ctx.strokeStyle = hl(id) ? '#2dd4bf' : 'rgba(255,255,255,0.42)';
        ctx.lineWidth = hl(id) ? 2 : 1.2;
        ctx.fillRect(cx - 16, cy - 16, 32, 32);
        ctx.strokeRect(cx - 16, cy - 16, 32, 32);
        ctx.beginPath();
        ctx.moveTo(cx - 16, cy + 16);
        ctx.lineTo(cx + 16, cy - 16);
        ctx.stroke();
        ctx.fillStyle = '#f1f0eb';
        ctx.font = '600 8.5px "JetBrains Mono", monospace';
        ctx.fillText(lbl, cx - 13, cy + 28);
      };
      drawPBS(p1x, p1y, 'PBS1', 'pbs1');
      drawPBS(p2x, p2y, 'PBS2', 'pbs2');
      drawPBS(p3x, p3y, 'PBS3', 'pbs3');
      drawPBS(p4x, p4y, 'PBS4', 'pbs4');

      // Mirrors M1, M2
      const drawMirror = (cx, cy, lbl) => {
        ctx.strokeStyle = '#d1d5db';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(cx - 16, cy + 16);
        ctx.lineTo(cx + 16, cy - 16);
        ctx.stroke();
        ctx.fillStyle = '#a0a4ae';
        ctx.font = '600 9px "JetBrains Mono", monospace';
        ctx.fillText(lbl, cx - 26, cy - 12);
      };
      drawMirror(m1x, m1y, 'M1');
      drawMirror(m2x, m2y, 'M2');

      // Tilted glass slides (angle responds live to sliders!)
      const drawSlide = (cx, cy, deg, lbl, id) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(((deg - 10) * 1.4 + 28) * Math.PI / 180);
        ctx.strokeStyle = hl(id) ? '#fff' : '#f5b942';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(-16, 0);
        ctx.lineTo(16, 0);
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#f5b942';
        ctx.font = '8.5px "JetBrains Mono", monospace';
        ctx.fillText(`${lbl} ${deg.toFixed(1)}°`, cx - 78, cy + 3);
      };
      drawSlide(p1x, 202, st.thetaA, 'Slide A', 'slideA');
      drawSlide(p2x, 202, st.thetaB, 'Slide B', 'slideB');

      // Standard HWPs
      const drawHWP = (cx, cy, vert, lbl, dashed = false) => {
        ctx.fillStyle = dashed ? 'rgba(45,212,191,0.3)' : 'rgba(56,189,248,0.35)';
        ctx.strokeStyle = dashed ? '#2dd4bf' : '#38bdf8';
        ctx.lineWidth = 1.3;
        if (dashed) ctx.setLineDash([2, 2]);
        if (vert) ctx.fillRect(cx - 14, cy - 3, 28, 6), ctx.strokeRect(cx - 14, cy - 3, 28, 6);
        else ctx.fillRect(cx - 3, cy - 15, 6, 30), ctx.strokeRect(cx - 3, cy - 15, 6, 30);
        ctx.setLineDash([]);
        ctx.fillStyle = dashed ? '#2dd4bf' : '#93c5fd';
        ctx.font = '7.5px "JetBrains Mono", monospace';
        ctx.fillText(lbl, vert ? cx + 18 : cx - 16, vert ? cy + 3 : cy - 19);
      };
      drawHWP(278, p3y, false, 'HWP_A');
      drawHWP(278, p1y, false, 'HWP_BC');
      drawHWP(426, p2y, false, 'HWP_C');
      drawHWP(426, p3y, false, 'HWP_AB');
      drawHWP(554, p4y, false, 'HWP_out');

      // Optional Fix Optics (dashed teal when enabled!)
      if (st.fixOn) {
        drawHWP(p2x, 168, true, 'HWP_B 6.5°', true);
        drawHWP(p3x, 90, true, 'Pol 45°', true);
        drawHWP(588, p4y, false, 'Ana 0°', true);
      }

      // LPF + PI-MAX 4 Camera
      ctx.fillStyle = 'rgba(45,212,191,0.35)';
      ctx.strokeStyle = '#2dd4bf';
      ctx.fillRect(614, p4y - 18, 5, 36);
      ctx.strokeRect(614, p4y - 18, 5, 36);
      ctx.fillStyle = '#2dd4bf';
      ctx.font = '7.5px "JetBrains Mono", monospace';
      ctx.fillText('LPF', 609, p4y + 28);

      ctx.fillStyle = '#181c24';
      ctx.strokeStyle = hl('cam') ? '#e83b56' : 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(636, p4y - 24, 64, 48);
      ctx.strokeRect(636, p4y - 24, 64, 48);
      ctx.fillStyle = '#f1f0eb';
      ctx.font = '600 9px "JetBrains Mono", monospace';
      ctx.fillText('PI-MAX 4', 643, p4y - 2);
      ctx.fillStyle = '#a0a4ae';
      ctx.font = '7.5px "JetBrains Mono", monospace';
      ctx.fillText('emICCD', 651, p4y + 12);

      // Slit + Photodiode
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p3x - 22, 68);
      ctx.lineTo(p3x - 4, 68);
      ctx.moveTo(p3x + 4, 68);
      ctx.lineTo(p3x + 22, 68);
      ctx.stroke();

      ctx.fillStyle = '#181c24';
      ctx.strokeStyle = hl('pd') ? '#ff8f00' : 'rgba(255,143,0,0.55)';
      ctx.lineWidth = 1.4;
      ctx.fillRect(p3x - 32, 32, 64, 28);
      ctx.strokeRect(p3x - 32, 32, 64, 28);
      ctx.fillStyle = '#ff8f00';
      ctx.font = '600 8.5px "JetBrains Mono", monospace';
      ctx.fillText('Slit + PD', p3x - 25, 49);

      // Physical shutters when arm is blocked
      const drawBlock = (x, y) => {
        ctx.fillStyle = '#e83b56';
        ctx.fillRect(x - 14, y - 4, 28, 8);
        ctx.fillStyle = '#fff';
        ctx.font = '700 7px "JetBrains Mono", monospace';
        ctx.fillText('BLK', x - 8, y + 2.5);
      };
      if (!st.open.A) drawBlock(p1x, 168);
      if (!st.open.B) drawBlock(p2x, 236);
      if (!st.open.C) drawBlock(m2x, 202);

      drawLiveCameraPanel();
      requestAnimationFrame(renderHOI);
    }

    syncButtons();
    requestAnimationFrame(renderHOI);
  }
})();
