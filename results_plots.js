/* ==========================================================================
   Interactive Paper Results Plots (research.html)
   1) Tomographic Locality: Model Selection (Fig. 4) & SVD Effective Rank (Fig. 5)
   2) Higher-Order Interference: Joint GPT Rank Sweep (chi^2/pt vs K)
   ========================================================================== */
(() => {
  // ==========================================================================
  // PLOT 1: TOMOGRAPHIC LOCALITY RESULTS (Lismer, Felefele, Spekkens, Resch)
  // ==========================================================================
  const tlResCanvas = document.getElementById('tl-results-canvas');
  if (tlResCanvas) {
    const ctx = tlResCanvas.getContext('2d');
    const W = tlResCanvas.width;   // 920
    const H = tlResCanvas.height;  // 340

    const btnModeSvd = document.getElementById('tl-res-svd');
    const btnModeCv = document.getElementById('tl-res-cv');
    const btnScaleLog = document.getElementById('tl-res-log');
    const hoverLbl = document.getElementById('tl-res-hover');

    // Representative values directly matching Figs. 4 & 5 of Lismer et al.
    // Fig. 5: singular values (indices 1..16)
    const SVD = {
      fullAll:  [15.0, 3.1, 3.0, 3.0, 3.0, 2.9, 2.9, 2.8, 2.8, 2.8, 2.7, 2.7, 2.6, 2.6, 2.5, 2.4],
      fullProd: [9.0,  3.2, 3.1, 3.0, 2.9, 2.8, 2.7, 1.3, 1.3, 1.2, 1.2, 1.2, 1.1, 1.1, 1.1, 1.0],
      realAll:  [5.8,  2.4, 2.3, 2.2, 2.1, 2.0, 1.9, 1.8, 1.8, 1.7, 0.025, 0.015, 0.008, 0.004, 0.001, 0.0002],
      realProd: [3.9,  2.1, 2.0, 1.9, 1.8, 1.1, 1.0, 1.0, 0.9, 0.0008, 0.0006, 0.0004, 0.0002, 0.0001, 0.00005, 0.00001],
    };

    // Fig. 4: 10-fold CV chi^2/pt vs embedding dimension d^2 in {1, 4, 9, 16, 25}
    const CV = {
      dims: [1, 4, 9, 16, 25],
      fullTrain: [4250, 2120, 1080, 26.2, 20.1],
      fullTest:  [5120, 2860, 1490, 28.8, 54.4],
      realTrain: [7650, 2340, 1120, 18.4, 12.6],
      realTest:  [12900, 2980, 1470, 25.9, 129.0],
    };

    const st = {
      mode: 'svd',      // 'svd' (Fig. 5) or 'cv' (Fig. 4)
      logScale: true,   // log10 makes the 10^-1 cutoff crystal clear
      hoverBar: null,
    };

    function syncUI() {
      btnModeSvd.classList.toggle('on', st.mode === 'svd');
      btnModeCv.classList.toggle('on', st.mode === 'cv');
      btnScaleLog.classList.toggle('locked', st.logScale);
      btnScaleLog.textContent = st.logScale ? 'Scale: log10' : 'Scale: linear';
      btnScaleLog.style.display = st.mode === 'svd' ? '' : 'none';
      draw();
    }

    btnModeSvd.addEventListener('click', () => { st.mode = 'svd'; syncUI(); });
    btnModeCv.addEventListener('click', () => { st.mode = 'cv'; syncUI(); });
    btnScaleLog.addEventListener('click', () => { st.logScale = !st.logScale; syncUI(); });

    function drawSvdPanel(x0, y0, pw, ph, title, subtitle, valsAll, valsProd, rankAll, rankProd, verdict, verdictCol) {
      // Panel frame
      ctx.fillStyle = '#0c0e12';
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.fillRect(x0, y0, pw, ph);
      ctx.strokeRect(x0, y0, pw, ph);

      ctx.fillStyle = '#ecebe6';
      ctx.font = '600 12px "Space Grotesk", sans-serif';
      ctx.fillText(title, x0 + 14, y0 + 22);
      ctx.fillStyle = verdictCol;
      ctx.font = '500 10.5px "JetBrains Mono", monospace';
      ctx.fillText(verdict, x0 + pw - ctx.measureText(verdict).width - 14, y0 + 22);

      ctx.fillStyle = '#767c89';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.fillText(subtitle, x0 + 14, y0 + 38);

      const gx = x0 + 44, gy = y0 + 54, gw = pw - 58, gh = ph - 88;
      const minLog = -4.5, maxLog = 1.4;
      const maxLin = Math.max(...valsAll) * 1.1;

      const yOf = (v) => {
        if (st.logScale) {
          const lv = Math.max(minLog, Math.min(maxLog, Math.log10(Math.max(v, 1e-6))));
          return gy + gh - ((lv - minLog) / (maxLog - minLog)) * gh;
        }
        return gy + gh - (Math.min(v, maxLin) / maxLin) * gh;
      };

      // Y gridlines
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.fillStyle = 'rgba(150,156,168,0.75)';
      ctx.font = '9.5px "JetBrains Mono", monospace';
      const ticks = st.logScale ? [1, 0, -1, -2, -3, -4] : [0, Math.round(maxLin / 3), Math.round(2 * maxLin / 3), Math.round(maxLin)];
      ticks.forEach((tk) => {
        const y = st.logScale ? yOf(Math.pow(10, tk)) : yOf(tk);
        ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx + gw, y); ctx.stroke();
        const lbl = st.logScale ? `10^${tk}` : String(tk);
        ctx.fillText(lbl, x0 + 8, y + 3.5);
      });

      // Shaded noise floor below 10^-1
      const cutY = yOf(0.1);
      ctx.fillStyle = 'rgba(224, 82, 99, 0.08)';
      ctx.fillRect(gx, cutY, gw, gy + gh - cutY);
      ctx.strokeStyle = 'rgba(224, 82, 99, 0.75)';
      ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(gx, cutY); ctx.lineTo(gx + gw, cutY); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#e05263';
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillText('noise cutoff (10^-1)', gx + gw - 108, cutY - 4);

      // Paired bars for each singular value index 1..16
      const n = 16;
      const slot = gw / n;
      const bw = Math.max(4, slot * 0.36);

      for (let i = 0; i < n; i++) {
        const cx = gx + (i + 0.5) * slot;
        const yA = yOf(valsAll[i]);
        const yP = yOf(valsProd[i]);
        const base = gy + gh;

        // Highlight the holistic gap at index 10 (i === 9) in the Real panel!
        const isGap = (rankAll !== rankProd && i === rankProd);
        if (isGap) {
          ctx.fillStyle = 'rgba(224, 166, 75, 0.16)';
          ctx.fillRect(cx - slot * 0.48, gy, slot * 0.96, gh);
          ctx.fillStyle = '#e0a64b';
          ctx.font = '600 9px "JetBrains Mono", monospace';
          ctx.fillText('Y⊗Y gap', cx - 18, gy + 12);
        }

        // All-states bar
        ctx.fillStyle = valsAll[i] >= 0.1 ? '#38b2a6' : 'rgba(56, 178, 166, 0.25)';
        ctx.fillRect(cx - bw - 0.8, yA, bw, Math.max(1, base - yA));

        // Product-states bar
        ctx.fillStyle = valsProd[i] >= 0.1 ? '#e0a64b' : 'rgba(224, 166, 75, 0.25)';
        ctx.fillRect(cx + 0.8, yP, bw, Math.max(1, base - yP));

        // X-axis index
        if ((i + 1) % 2 === 1 || i === 9 || i === 15) {
          ctx.fillStyle = isGap ? '#e0a64b' : 'rgba(150,156,168,0.75)';
          ctx.font = '9px "JetBrains Mono", monospace';
          ctx.fillText(String(i + 1), cx - (i >= 9 ? 5 : 2.5), gy + gh + 14);
        }
      }

      // Legend inside bottom of panel
      ctx.fillStyle = '#38b2a6';
      ctx.fillRect(gx, y0 + ph - 14, 9, 7);
      ctx.fillStyle = '#b8bcc6';
      ctx.font = '9.5px "JetBrains Mono", monospace';
      ctx.fillText(`All states (rank ${rankAll})`, gx + 14, y0 + ph - 7);

      ctx.fillStyle = '#e0a64b';
      ctx.fillRect(gx + 150, y0 + ph - 14, 9, 7);
      ctx.fillStyle = '#b8bcc6';
      ctx.fillText(`Product states (rank ${rankProd})`, gx + 164, y0 + ph - 7);
    }

    function drawCvPanel(x0, y0, pw, ph, title, trainArr, testArr) {
      ctx.fillStyle = '#0c0e12';
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x0, y0, pw, ph);
      ctx.strokeRect(x0, y0, pw, ph);

      ctx.fillStyle = '#ecebe6';
      ctx.font = '600 12px "Space Grotesk", sans-serif';
      ctx.fillText(title, x0 + 14, y0 + 22);
      ctx.fillStyle = '#38b2a6';
      ctx.font = '500 10.5px "JetBrains Mono", monospace';
      const tag = 'Best test fit: d² = 16';
      ctx.fillText(tag, x0 + pw - ctx.measureText(tag).width - 14, y0 + 22);

      const gx = x0 + 48, gy = y0 + 46, gw = pw - 62, gh = ph - 82;
      const minLog = 0.8, maxLog = 4.3;
      const yOf = (v) => {
        const lv = Math.max(minLog, Math.min(maxLog, Math.log10(Math.max(v, 1))));
        return gy + gh - ((lv - minLog) / (maxLog - minLog)) * gh;
      };

      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.fillStyle = 'rgba(150,156,168,0.75)';
      ctx.font = '9.5px "JetBrains Mono", monospace';
      [1, 2, 3, 4].forEach((p) => {
        const y = yOf(Math.pow(10, p));
        ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx + gw, y); ctx.stroke();
        ctx.fillText(`10^${p}`, x0 + 10, y + 3.5);
      });

      const slot = gw / CV.dims.length;
      const bw = 20;
      CV.dims.forEach((d2, i) => {
        const cx = gx + (i + 0.5) * slot;
        const base = gy + gh;
        if (d2 === 16) {
          ctx.fillStyle = 'rgba(56, 178, 166, 0.12)';
          ctx.fillRect(cx - slot * 0.4, gy, slot * 0.8, gh);
        }
        const yTr = yOf(trainArr[i]);
        const yTe = yOf(testArr[i]);
        ctx.fillStyle = '#4e89ae';
        ctx.fillRect(cx - bw - 2, yTr, bw, base - yTr);
        ctx.fillStyle = d2 === 16 ? '#38b2a6' : '#e05263';
        ctx.fillRect(cx + 2, yTe, bw, base - yTe);

        ctx.fillStyle = d2 === 16 ? '#38b2a6' : '#b8bcc6';
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.fillText(`d²=${d2}`, cx - 16, gy + gh + 15);
      });

      // Legend
      ctx.fillStyle = '#4e89ae';
      ctx.fillRect(gx, y0 + ph - 14, 9, 7);
      ctx.fillStyle = '#b8bcc6';
      ctx.font = '9.5px "JetBrains Mono", monospace';
      ctx.fillText('Train χ²/pt', gx + 14, y0 + ph - 7);

      ctx.fillStyle = '#e05263';
      ctx.fillRect(gx + 102, y0 + ph - 14, 9, 7);
      ctx.fillStyle = '#b8bcc6';
      ctx.fillText('Test χ²/pt (min at d²=16; d²=25 overfits)', gx + 116, y0 + ph - 7);
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#08090c';
      ctx.fillRect(0, 0, W, H);
      const pw = (W - 36) / 2;
      const ph = H - 24;

      if (st.mode === 'svd') {
        drawSvdPanel(
          12, 12, pw, ph,
          'Full Quantum Dataset (60 × 60)',
          'Singular values of D(S, E) vs D(S_prod, E_prod)',
          SVD.fullAll, SVD.fullProd, 16, 16,
          'Rank 16 = 16 · Local', '#38b2a6'
        );
        drawSvdPanel(
          24 + pw, 12, pw, ph,
          'Real-Amplitude Foil Benchmark (24 × 24)',
          'Restricting to real states exposes missing Y⊗Y mode',
          SVD.realAll, SVD.realProd, 10, 9,
          'Rank 10 ≠ 9 · Nonlocal gap', '#e0a64b'
        );
      } else {
        drawCvPanel(
          12, 12, pw, ph,
          'Full Dataset D — 10-Fold CV Model Selection',
          CV.fullTrain, CV.fullTest
        );
        drawCvPanel(
          24 + pw, 12, pw, ph,
          'Real-Amplitude D_real — 10-Fold CV Model Selection',
          CV.realTrain, CV.realTest
        );
      }
    }

    tlResCanvas.addEventListener('mousemove', (ev) => {
      if (!hoverLbl) return;
      const rect = tlResCanvas.getBoundingClientRect();
      const mx = (ev.clientX - rect.left) * (W / rect.width);
      const pw = (W - 36) / 2;
      const right = mx > 18 + pw;
      const x0 = right ? (24 + pw) : 12;
      if (st.mode === 'svd') {
        const gx = x0 + 44, gw = pw - 58;
        const u = (mx - gx) / gw;
        if (u >= 0 && u <= 1) {
          const idx = Math.min(15, Math.max(0, Math.floor(u * 16)));
          const a = right ? SVD.realAll[idx] : SVD.fullAll[idx];
          const p = right ? SVD.realProd[idx] : SVD.fullProd[idx];
          hoverLbl.textContent = `${right ? 'Real foil' : 'Full QM'} · σ_${idx + 1}: all=${a < 0.1 ? a.toExponential(1) : a.toFixed(2)}, prod=${p < 0.1 ? p.toExponential(1) : p.toFixed(2)}`;
        }
      } else {
        const gx = x0 + 48, gw = pw - 62;
        const u = (mx - gx) / gw;
        if (u >= 0 && u <= 1) {
          const idx = Math.min(4, Math.max(0, Math.floor(u * 5)));
          const tr = right ? CV.realTrain[idx] : CV.fullTrain[idx];
          const te = right ? CV.realTest[idx] : CV.fullTest[idx];
          hoverLbl.textContent = `${right ? 'D_real' : 'Full D'} · d²=${CV.dims[idx]}: train χ²/pt=${tr}, test χ²/pt=${te}`;
        }
      }
    });

    tlResCanvas.addEventListener('mouseleave', () => {
      if (hoverLbl) hoverLbl.textContent = 'Figs. 4 & 5 · Lismer et al.';
    });

    syncUI();
  }

  // ==========================================================================
  // PLOT 2: HIGHER-ORDER INTERFERENCE — JOINT GPT RANK SWEEP (THEORY VALIDATION)
  // ==========================================================================
  const hoiResCanvas = document.getElementById('hoi-results-canvas');
  if (hoiResCanvas) {
    const ctx = hoiResCanvas.getContext('2d');
    const W = hoiResCanvas.width;   // 920
    const H = hoiResCanvas.height;  // 280
    const hoverLbl = document.getElementById('hoi-res-hover');

    // Representative joint 10-fold CV curve for 4-slit simulation (minimum test error at K = 15 = n^2 - 1)
    const ks = Array.from({ length: 20 }, (_, i) => i + 1);
    const trainChi2 = [
      42.0, 26.5, 18.2, 11.4, 8.1, 5.9, 4.3, 3.1, 2.2, 1.55,
      1.18, 0.92, 0.61, 0.29, 0.176, 0.172, 0.168, 0.165, 0.162, 0.159
    ];
    const testChi2 = [
      43.2, 27.4, 19.0, 12.1, 8.7, 6.4, 4.7, 3.4, 2.5, 1.75,
      1.32, 1.04, 0.72, 0.34, 0.224, 0.238, 0.252, 0.268, 0.285, 0.305
    ];

    const pad = { l: 52, r: 24, t: 28, b: 36 };
    const gw = W - pad.l - pad.r;
    const gh = H - pad.t - pad.b;
    const minLog = -0.85, maxLog = 1.75;
    const xOf = (i) => pad.l + ((i + 0.5) / ks.length) * gw;
    const yOf = (v) => pad.t + gh - ((Math.log10(v) - minLog) / (maxLog - minLog)) * gh;

    function drawHoi(hoverIdx) {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#08090c';
      ctx.fillRect(0, 0, W, H);

      // Grid
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.fillStyle = 'rgba(150,156,168,0.75)';
      ctx.font = '10px "JetBrains Mono", monospace';
      [0.2, 0.5, 1, 5, 20].forEach((v) => {
        const y = yOf(v);
        ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke();
        ctx.fillText(String(v), 12, y + 3.5);
      });
      ctx.fillText('χ²/pt', 12, pad.t - 8);

      // Regime markers: Classical K=4, Quantum K=15 = n^2 - 1
      const markRegime = (k, label, col) => {
        const x = xOf(k - 1);
        ctx.save();
        ctx.strokeStyle = col;
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + gh); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = col;
        ctx.font = '500 10px "JetBrains Mono", monospace';
        ctx.fillText(label, x + 5, pad.t + 14);
        ctx.restore();
      };
      markRegime(4, 'Classical (K=4)', 'rgba(150,156,168,0.75)');
      markRegime(15, 'QM min: K=15 (n²−1)', '#38b2a6');

      // Highlight K=15 column
      const slot = gw / ks.length;
      ctx.fillStyle = 'rgba(56, 178, 166, 0.12)';
      ctx.fillRect(xOf(14) - slot * 0.45, pad.t, slot * 0.9, gh);

      // Paired train/test bars
      const bw = Math.max(6, slot * 0.32);
      ks.forEach((K, i) => {
        const cx = xOf(i);
        const base = pad.t + gh;
        const yTr = yOf(trainChi2[i]);
        const yTe = yOf(testChi2[i]);
        ctx.fillStyle = hoverIdx === i ? '#7bb4d8' : '#4e89ae';
        ctx.fillRect(cx - bw - 1, yTr, bw, base - yTr);
        ctx.fillStyle = K === 15 ? '#38b2a6' : (hoverIdx === i ? '#f07180' : '#e05263');
        ctx.fillRect(cx + 1, yTe, bw, base - yTe);

        ctx.fillStyle = K === 15 ? '#38b2a6' : 'rgba(150,156,168,0.75)';
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.fillText(String(K), cx - (K >= 10 ? 6 : 3), pad.t + gh + 16);
      });

      ctx.fillStyle = 'rgba(150,156,168,0.7)';
      ctx.fillText('Candidate GPT rank K', pad.l + gw / 2 - 58, H - 5);

      // Legend
      ctx.fillStyle = '#4e89ae';
      ctx.fillRect(W - 240, pad.t + 2, 10, 8);
      ctx.fillStyle = '#b8bcc6';
      ctx.fillText('Train χ²/pt', W - 224, pad.t + 10);
      ctx.fillStyle = '#e05263';
      ctx.fillRect(W - 140, pad.t + 2, 10, 8);
      ctx.fillStyle = '#b8bcc6';
      ctx.fillText('Test χ²/pt', W - 124, pad.t + 10);
    }

    drawHoi(null);
    hoiResCanvas.addEventListener('mousemove', (ev) => {
      const rect = hoiResCanvas.getBoundingClientRect();
      const mx = (ev.clientX - rect.left) * (W / rect.width);
      const u = (mx - pad.l) / gw;
      if (u >= 0 && u <= 1) {
        const i = Math.min(ks.length - 1, Math.max(0, Math.floor(u * ks.length)));
        if (hoverLbl) {
          hoverLbl.textContent = `K = ${ks[i]} · train χ²/pt = ${trainChi2[i].toFixed(3)} · test χ²/pt = ${testChi2[i].toFixed(3)}${ks[i] === 15 ? ' (minimum — QM prediction)' : ks[i] > 15 ? ' (overfitting)' : ' (underfitting)'}`;
        }
        drawHoi(i);
      }
    });
    hoiResCanvas.addEventListener('mouseleave', () => {
      if (hoverLbl) hoverLbl.textContent = 'Simulated 4-slit validation · 10-fold CV · shared pixel effects V';
      drawHoi(null);
    });
  }
})();
