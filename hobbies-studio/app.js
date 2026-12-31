// ============================================================
// Creative Studio: Drawing, Mandala Art, Makeup Artist
// ============================================================

// --- Tab Navigation ---
document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    const target = tab.dataset.tab;
    document.querySelectorAll('.tab').forEach((t) => {
      const active = t === tab;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `panel-${target}`);
    });
  });
});

// Helper: create clickable color swatches
function buildSwatches(containerId, colors, initial, onPick, includeNone = false) {
  const el = document.getElementById(containerId);
  el.innerHTML = '';

  const items = includeNone ? [{ color: null, label: 'None' }, ...colors] : colors;
  items.forEach((item) => {
    const color = typeof item === 'string' ? item : item.color;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch' + (color === null ? ' none-swatch' : '');
    if (color) btn.style.backgroundColor = color;
    btn.title = typeof item === 'string' ? color : item.label;
    if (color === initial) btn.classList.add('active');

    btn.addEventListener('click', () => {
      el.querySelectorAll('.swatch').forEach((s) => s.classList.remove('active'));
      btn.classList.add('active');
      onPick(color);
    });
    el.appendChild(btn);
  });
}

// Helper: pointer coordinates scaled to canvas internal resolution
function getCanvasPos(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * canvas.height,
  };
}

function downloadCanvas(canvas, filename) {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

// ============================================================
// 1. DRAWING
// ============================================================
(function initDrawing() {
  const canvas = document.getElementById('draw-canvas');
  const ctx = canvas.getContext('2d');
  const colorInput = document.getElementById('draw-color');
  const sizeInput = document.getElementById('draw-size');
  const sizeLabel = document.getElementById('draw-size-label');

  const palette = [
    '#2d2a32', '#e11d48', '#f97316', '#facc15',
    '#22c55e', '#06b6d4', '#3b82f6', '#7c3aed',
    '#ec4899', '#a16207', '#64748b', '#ffffff',
  ];

  let brush = 'pen';
  let color = '#2d2a32';
  let size = 6;
  let paper = '#ffffff';
  let drawing = false;
  let last = null;
  const history = [];

  function fillPaper(bgColor) {
    ctx.save();
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  function pushHistory() {
    if (history.length >= 25) history.shift();
    history.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
  }

  fillPaper(paper);

  buildSwatches('draw-swatches', palette, color, (c) => {
    color = c;
    colorInput.value = c;
  });

  colorInput.addEventListener('input', (e) => {
    color = e.target.value;
    document.querySelectorAll('#draw-swatches .swatch').forEach((s) => s.classList.remove('active'));
  });

  sizeInput.addEventListener('input', (e) => {
    size = Number(e.target.value);
    sizeLabel.textContent = String(size);
  });

  document.querySelectorAll('[data-brush]').forEach((btn) => {
    btn.addEventListener('click', () => {
      brush = btn.dataset.brush;
      document.querySelectorAll('[data-brush]').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  document.querySelectorAll('[data-paper]').forEach((btn) => {
    btn.addEventListener('click', () => {
      pushHistory();
      paper = btn.dataset.paper;
      document.querySelectorAll('[data-paper]').forEach((b) => b.classList.toggle('active', b === btn));
      fillPaper(paper);
    });
  });

  function drawStroke(from, to) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (brush === 'spray') {
      ctx.fillStyle = color;
      const density = Math.max(12, size * 2);
      for (let i = 0; i < density; i++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.random() * size * 1.4;
        ctx.globalAlpha = 0.25;
        ctx.fillRect(to.x + Math.cos(angle) * radius, to.y + Math.sin(angle) * radius, 2, 2);
      }
    } else {
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      if (brush === 'eraser') {
        ctx.strokeStyle = paper;
        ctx.lineWidth = size * 2.2;
      } else if (brush === 'marker') {
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = size * 2;
      } else {
        ctx.strokeStyle = color;
        ctx.lineWidth = size;
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  canvas.addEventListener('pointerdown', (e) => {
    pushHistory();
    drawing = true;
    canvas.setPointerCapture(e.pointerId);
    last = getCanvasPos(canvas, e);
    drawStroke(last, { x: last.x + 0.1, y: last.y + 0.1 });
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const pos = getCanvasPos(canvas, e);
    drawStroke(last, pos);
    last = pos;
  });

  const stopDraw = () => { drawing = false; last = null; };
  canvas.addEventListener('pointerup', stopDraw);
  canvas.addEventListener('pointercancel', stopDraw);

  document.getElementById('draw-undo').addEventListener('click', () => {
    if (history.length > 0) {
      ctx.putImageData(history.pop(), 0, 0);
    }
  });

  document.getElementById('draw-clear').addEventListener('click', () => {
    pushHistory();
    fillPaper(paper);
  });

  document.getElementById('draw-save').addEventListener('click', () => {
    downloadCanvas(canvas, 'my-drawing.png');
  });
})();

// ============================================================
// 2. MANDALA ART
// ============================================================
(function initMandala() {
  const bgCanvas = document.getElementById('mandala-bg');
  const bgCtx = bgCanvas.getContext('2d');
  const canvas = document.getElementById('mandala-canvas');
  const ctx = canvas.getContext('2d');
  const guideCanvas = document.getElementById('mandala-guide');
  const guideCtx = guideCanvas.getContext('2d');

  const colorInput = document.getElementById('mandala-color');
  const sizeInput = document.getElementById('mandala-size');
  const sizeLabel = document.getElementById('mandala-size-label');
  const mirrorChk = document.getElementById('mandala-mirror');
  const guidesChk = document.getElementById('mandala-guides');
  const rainbowChk = document.getElementById('mandala-rainbow');

  const palette = [
    '#e056fd', '#7c3aed', '#ec4899', '#f97316',
    '#facc15', '#22c55e', '#06b6d4', '#38bdf8',
    '#ffffff', '#fb7185', '#a3e635', '#f472b6',
  ];

  const cx = canvas.width / 2;
  const cy = canvas.height / 2;

  let segments = 8;
  let color = '#e056fd';
  let size = 4;
  let hue = 0;
  let drawing = false;
  let last = null;
  const history = [];

  // Dark backdrop makes glowing mandalas pop
  bgCtx.fillStyle = '#14111c';
  bgCtx.fillRect(0, 0, bgCanvas.width, bgCanvas.height);

  function drawGuides() {
    guideCtx.clearRect(0, 0, guideCanvas.width, guideCanvas.height);
    if (!guidesChk.checked) return;

    guideCtx.save();
    guideCtx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    guideCtx.lineWidth = 1;

    // Rings
    [60, 120, 180, 240, 285].forEach((r) => {
      guideCtx.beginPath();
      guideCtx.arc(cx, cy, r, 0, Math.PI * 2);
      guideCtx.stroke();
    });

    // Spokes
    const step = (Math.PI * 2) / segments;
    for (let i = 0; i < segments; i++) {
      const a = i * step;
      guideCtx.beginPath();
      guideCtx.moveTo(cx, cy);
      guideCtx.lineTo(cx + Math.cos(a) * 290, cy + Math.sin(a) * 290);
      guideCtx.stroke();
    }
    guideCtx.restore();
  }

  function pushHistory() {
    if (history.length >= 25) history.shift();
    history.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
  }

  drawGuides();

  buildSwatches('mandala-swatches', palette, color, (c) => {
    color = c;
    colorInput.value = c;
    rainbowChk.checked = false;
  });

  colorInput.addEventListener('input', (e) => {
    color = e.target.value;
    rainbowChk.checked = false;
    document.querySelectorAll('#mandala-swatches .swatch').forEach((s) => s.classList.remove('active'));
  });

  sizeInput.addEventListener('input', (e) => {
    size = Number(e.target.value);
    sizeLabel.textContent = String(size);
  });

  document.querySelectorAll('#mandala-symmetry .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      segments = Number(btn.dataset.sym);
      document.querySelectorAll('#mandala-symmetry .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
      drawGuides();
    });
  });

  guidesChk.addEventListener('change', drawGuides);

  function drawSymmetricLine(from, to) {
    const strokeColor = rainbowChk.checked ? `hsl(${hue % 360}, 90%, 68%)` : color;
    if (rainbowChk.checked) hue += 1.5;

    const dx1 = from.x - cx;
    const dy1 = from.y - cy;
    const dx2 = to.x - cx;
    const dy2 = to.y - cy;
    const step = (Math.PI * 2) / segments;

    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.translate(cx, cy);

    for (let i = 0; i < segments; i++) {
      ctx.save();
      ctx.rotate(i * step);

      ctx.beginPath();
      ctx.moveTo(dx1, dy1);
      ctx.lineTo(dx2, dy2);
      ctx.stroke();

      if (mirrorChk.checked) {
        ctx.scale(1, -1);
        ctx.beginPath();
        ctx.moveTo(dx1, dy1);
        ctx.lineTo(dx2, dy2);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  canvas.addEventListener('pointerdown', (e) => {
    pushHistory();
    drawing = true;
    canvas.setPointerCapture(e.pointerId);
    last = getCanvasPos(canvas, e);
    drawSymmetricLine(last, { x: last.x + 0.1, y: last.y + 0.1 });
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const pos = getCanvasPos(canvas, e);
    drawSymmetricLine(last, pos);
    last = pos;
  });

  const stopDraw = () => { drawing = false; last = null; };
  canvas.addEventListener('pointerup', stopDraw);
  canvas.addEventListener('pointercancel', stopDraw);

  document.getElementById('mandala-undo').addEventListener('click', () => {
    if (history.length > 0) ctx.putImageData(history.pop(), 0, 0);
  });

  document.getElementById('mandala-clear').addEventListener('click', () => {
    pushHistory();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  });

  document.getElementById('mandala-save').addEventListener('click', () => {
    const out = document.createElement('canvas');
    out.width = canvas.width;
    out.height = canvas.height;
    const octx = out.getContext('2d');
    octx.drawImage(bgCanvas, 0, 0);
    octx.drawImage(canvas, 0, 0);
    downloadCanvas(out, 'my-mandala.png');
  });
})();

// ============================================================
// 3. MAKEUP ARTIST
// ============================================================
(function initMakeup() {
  const canvas = document.getElementById('makeup-canvas');
  const ctx = canvas.getContext('2d');

  const skinTones = [
    { color: '#fbe0cf', label: 'Fair' },
    { color: '#f1c2a5', label: 'Light' },
    { color: '#e0a37d', label: 'Warm' },
    { color: '#c07e57', label: 'Tan' },
    { color: '#8d5536', label: 'Deep' },
  ];

  const lipShades = [
    { color: '#e1496b', label: 'Rose' },
    { color: '#a81c45', label: 'Berry' },
    { color: '#f06c5b', label: 'Coral' },
    { color: '#c98878', label: 'Nude' },
    { color: '#c81e1e', label: 'Classic Red' },
    { color: '#7e2a5c', label: 'Plum' },
  ];

  const shadowShades = [
    { color: '#eab308', label: 'Gold' },
    { color: '#a78bfa', label: 'Lavender' },
    { color: '#b45309', label: 'Bronze' },
    { color: '#38bdf8', label: 'Sky' },
    { color: '#f472b6', label: 'Rose Gold' },
    { color: '#10b981', label: 'Emerald' },
  ];

  const blushShades = [
    { color: '#fda4af', label: 'Pink' },
    { color: '#fdba74', label: 'Peach' },
    { color: '#f87171', label: 'Coral' },
    { color: '#be185d', label: 'Berry' },
  ];

  const hairColors = [
    { color: '#2b1e19', label: 'Espresso' },
    { color: '#6b3e26', label: 'Chestnut' },
    { color: '#a1432d', label: 'Auburn' },
    { color: '#d4a359', label: 'Honey' },
    { color: '#e879a8', label: 'Rose Pink' },
    { color: '#1e1b4b', label: 'Midnight' },
  ];

  const defaultState = {
    skin: '#f1c2a5',
    lips: '#e1496b',
    shadow: '#a78bfa',
    blush: '#fda4af',
    hair: '#2b1e19',
    liner: 'classic',
  };

  const state = { ...defaultState };

  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = 300;

    // Soft studio background glow
    const bgGrad = ctx.createRadialGradient(cx, 260, 40, cx, 300, 360);
    bgGrad.addColorStop(0, '#fff5f9');
    bgGrad.addColorStop(1, '#e9e0fb');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Back Hair
    ctx.fillStyle = state.hair;
    ctx.beginPath();
    ctx.ellipse(cx, 290, 195, 235, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.roundRect(cx - 190, 320, 380, 290, [0, 0, 120, 120]);
    ctx.fill();

    // Neck & Shoulders
    ctx.fillStyle = state.skin;
    ctx.fillRect(cx - 48, 445, 96, 120);
    ctx.beginPath();
    ctx.ellipse(cx, 595, 195, 85, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Soft neck shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
    ctx.beginPath();
    ctx.ellipse(cx, 468, 52, 22, 0, 0, Math.PI);
    ctx.fill();

    // Top / Dress
    ctx.fillStyle = '#7c3aed';
    ctx.beginPath();
    ctx.ellipse(cx, 635, 185, 80, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Ears
    ctx.fillStyle = state.skin;
    ctx.beginPath();
    ctx.ellipse(cx - 134, 305, 18, 30, -0.1, 0, Math.PI * 2);
    ctx.ellipse(cx + 134, 305, 18, 30, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Face oval
    ctx.fillStyle = state.skin;
    ctx.beginPath();
    ctx.ellipse(cx, 295, 134, 174, 0, 0, Math.PI * 2);
    ctx.fill();

    // Blush
    if (state.blush) {
      ctx.save();
      [cx - 72, cx + 72].forEach((bx) => {
        const g = ctx.createRadialGradient(bx, 345, 6, bx, 345, 42);
        g.addColorStop(0, state.blush);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, 345, 42, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }

    // Eyeshadow
    if (state.shadow) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = state.shadow;
      ctx.beginPath();
      ctx.ellipse(cx - 54, 266, 36, 18, -0.05, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx + 54, 266, 36, 18, 0.05, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Eyes (sclera + iris + pupil + sparkle)
    [cx - 54, cx + 54].forEach((ex) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex, 272, 26, 13, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#4a3228';
      ctx.beginPath();
      ctx.arc(ex, 272, 11, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#111111';
      ctx.beginPath();
      ctx.arc(ex, 272, 5.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 4, 268, 3, 0, Math.PI * 2);
      ctx.fill();
    });

    // Eyeliner
    if (state.liner !== 'none') {
      ctx.save();
      ctx.strokeStyle = '#1a1520';
      ctx.lineWidth = state.liner === 'winged' ? 4.5 : 3.5;
      ctx.lineCap = 'round';

      // Left eye
      ctx.beginPath();
      ctx.ellipse(cx - 54, 272, 27, 13.5, 0, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();

      // Right eye
      ctx.beginPath();
      ctx.ellipse(cx + 54, 272, 27, 13.5, 0, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();

      if (state.liner === 'winged') {
        ctx.beginPath();
        ctx.moveTo(cx - 79, 269);
        ctx.lineTo(cx - 94, 258);
        ctx.moveTo(cx + 79, 269);
        ctx.lineTo(cx + 94, 258);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Eyebrows
    ctx.save();
    ctx.strokeStyle = state.hair;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 86, 240);
    ctx.quadraticCurveTo(cx - 54, 224, cx - 22, 236);
    ctx.moveTo(cx + 86, 240);
    ctx.quadraticCurveTo(cx + 54, 224, cx + 22, 236);
    ctx.stroke();
    ctx.restore();

    // Nose
    ctx.save();
    ctx.strokeStyle = 'rgba(110, 62, 42, 0.35)';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 6, 336);
    ctx.quadraticCurveTo(cx, 344, cx + 6, 336);
    ctx.stroke();
    ctx.restore();

    // Lips
    const lipColor = state.lips || '#d99a8c';
    ctx.fillStyle = lipColor;
    // Upper lip
    ctx.beginPath();
    ctx.moveTo(cx - 38, 392);
    ctx.quadraticCurveTo(cx - 16, 374, cx, 384);
    ctx.quadraticCurveTo(cx + 16, 374, cx + 38, 392);
    ctx.quadraticCurveTo(cx, 398, cx - 38, 392);
    ctx.fill();
    // Lower lip
    ctx.beginPath();
    ctx.moveTo(cx - 36, 392);
    ctx.quadraticCurveTo(cx, 422, cx + 36, 392);
    ctx.quadraticCurveTo(cx, 396, cx - 36, 392);
    ctx.fill();
    // Lip gloss highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.beginPath();
    ctx.ellipse(cx - 6, 402, 12, 4, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // Hair bangs framing the forehead
    ctx.fillStyle = state.hair;
    ctx.beginPath();
    ctx.moveTo(cx - 148, 250);
    ctx.quadraticCurveTo(cx - 95, 118, cx + 25, 122);
    ctx.quadraticCurveTo(cx + 135, 130, cx + 152, 260);
    ctx.quadraticCurveTo(cx + 95, 175, cx + 5, 168);
    ctx.quadraticCurveTo(cx - 85, 175, cx - 148, 250);
    ctx.fill();
  }

  function syncUI() {
    buildSwatches('mu-skin', skinTones, state.skin, (c) => { state.skin = c; render(); });
    buildSwatches('mu-lips', lipShades, state.lips, (c) => { state.lips = c; render(); }, true);
    buildSwatches('mu-shadow', shadowShades, state.shadow, (c) => { state.shadow = c; render(); }, true);
    buildSwatches('mu-blush', blushShades, state.blush, (c) => { state.blush = c; render(); }, true);
    buildSwatches('mu-hair', hairColors, state.hair, (c) => { state.hair = c; render(); });

    document.querySelectorAll('#mu-liner .chip-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.liner === state.liner);
    });
  }

  document.querySelectorAll('#mu-liner .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.liner = btn.dataset.liner;
      document.querySelectorAll('#mu-liner .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
      render();
    });
  });

  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)].color;
  document.getElementById('mu-random').addEventListener('click', () => {
    state.skin = pick(skinTones);
    state.lips = pick(lipShades);
    state.shadow = pick(shadowShades);
    state.blush = pick(blushShades);
    state.hair = pick(hairColors);
    state.liner = ['none', 'classic', 'winged'][Math.floor(Math.random() * 3)];
    syncUI();
    render();
  });

  document.getElementById('mu-reset').addEventListener('click', () => {
    Object.assign(state, defaultState);
    syncUI();
    render();
  });

  document.getElementById('mu-save').addEventListener('click', () => {
    downloadCanvas(canvas, 'my-makeup-look.png');
  });

  syncUI();
  render();
})();
