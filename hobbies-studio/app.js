// ============================================================
// Creative Studio: Drawing, Mandala Art, Makeup Artist
// ============================================================

// --- User Profile Manager (keeps each person's artwork separate) ---
const PROFILES_KEY = 'creativeStudio_profiles';
const ACTIVE_PROFILE_KEY = 'creativeStudio_activeProfile';

const defaultProfiles = [
  { id: 'student', name: 'Student (Me)' },
  { id: 'teacher', name: 'Teacher' },
];

function getProfiles() {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    return raw ? JSON.parse(raw) : defaultProfiles;
  } catch {
    return defaultProfiles;
  }
}

function getActiveProfile() {
  return localStorage.getItem(ACTIVE_PROFILE_KEY) || 'student';
}

function setActiveProfile(profileId) {
  localStorage.setItem(ACTIVE_PROFILE_KEY, profileId);
  document.dispatchEvent(new CustomEvent('profileChanged', { detail: { profileId } }));
}

function getGalleryKey(type) {
  const profileId = getActiveProfile();
  // Keep original keys for default 'student' profile so existing artworks stay intact
  if (profileId === 'student') {
    if (type === 'drawing') return 'creativeStudio_drawingGallery';
    if (type === 'mandala') return 'creativeStudio_mandalaGallery';
    return 'creativeStudio_makeupGallery';
  }
  if (type === 'drawing') return `creativeStudio_${profileId}_drawingGallery`;
  if (type === 'mandala') return `creativeStudio_${profileId}_mandalaGallery`;
  return `creativeStudio_${profileId}_makeupGallery`;
}

(function initProfileSwitcher() {
  const select = document.getElementById('profile-select');
  const addBtn = document.getElementById('profile-add-btn');
  if (!select || !addBtn) return;

  function populate() {
    const profiles = getProfiles();
    const active = getActiveProfile();
    select.innerHTML = '';
    profiles.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.name;
      if (p.id === active) opt.selected = true;
      select.appendChild(opt);
    });
  }

  select.addEventListener('change', (e) => {
    setActiveProfile(e.target.value);
  });

  addBtn.addEventListener('click', () => {
    const rawName = prompt('Enter new profile name:');
    if (!rawName) return;
    const name = rawName.trim();
    if (!name) return;
    const id = `user_${Date.now()}`;
    const profiles = getProfiles();
    profiles.push({ id, name });
    localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
    localStorage.setItem(ACTIVE_PROFILE_KEY, id);
    populate();
    document.dispatchEvent(new CustomEvent('profileChanged', { detail: { profileId: id } }));
  });

  populate();
})();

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
  const panel = document.getElementById('panel-drawing');
  const canvas = document.getElementById('draw-canvas');
  const ctx = canvas.getContext('2d');
  const colorInput = document.getElementById('draw-color');
  const colorHex = document.getElementById('draw-color-hex');
  const sizeInput = document.getElementById('draw-size');
  const sizeLabel = document.getElementById('draw-size-label');
  const opacityInput = document.getElementById('draw-opacity');
  const opacityLabel = document.getElementById('draw-opacity-label');
  const previewDot = document.getElementById('draw-brush-preview');
  const cursorRing = document.getElementById('draw-cursor');
  const statusEl = document.getElementById('draw-status');
  const expandBtn = document.getElementById('draw-expand');

  const palette = [
    '#2d2a32', '#e11d48', '#f97316', '#facc15',
    '#22c55e', '#06b6d4', '#3b82f6', '#7c3aed',
    '#ec4899', '#a16207', '#64748b', '#ffffff',
  ];

  let brush = 'pencil';
  let color = '#2d2a32';
  let size = 6;
  let opacity = 1;
  let paper = '#ffffff';
  let drawing = false;
  let last = null;
  let prevMid = null;
  const history = [];

  function getToolWidth() {
    if (brush === 'pencil') return Math.max(1, size * 0.45);
    if (brush === 'marker') return size * 1.8;
    if (brush === 'eraser') return size * 2;
    return size;
  }

  function getToolAlpha() {
    if (brush === 'pencil') return opacity * 0.88;
    if (brush === 'marker') return opacity * 0.35;
    if (brush === 'eraser') return 1;
    return opacity;
  }

  function fillPaper(bgColor) {
    ctx.save();
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  function pushHistory() {
    if (history.length >= 30) history.shift();
    history.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
  }

  function updateUI() {
    const brushName = brush.charAt(0).toUpperCase() + brush.slice(1);
    const pct = Math.round(opacity * 100);
    statusEl.textContent = `${brushName} · ${size}px · ${pct}%`;
    colorHex.textContent = color.toUpperCase();

    const previewSize = Math.min(38, Math.max(3, getToolWidth()));
    previewDot.style.width = `${previewSize}px`;
    previewDot.style.height = `${previewSize}px`;
    previewDot.style.opacity = String(getToolAlpha());
    previewDot.style.backgroundColor = brush === 'eraser' ? '#ffffff' : color;
    previewDot.style.border = brush === 'eraser' ? '2px solid #9ca3af' : 'none';
  }

  function setBrush(next) {
    brush = next;
    document.querySelectorAll('[data-brush]').forEach((b) => {
      b.classList.toggle('active', b.dataset.brush === next);
    });
    updateUI();
  }

  function undo() {
    if (history.length > 0) {
      ctx.putImageData(history.pop(), 0, 0);
    }
  }

  fillPaper(paper);
  updateUI();

  buildSwatches('draw-swatches', palette, color, (c) => {
    color = c;
    colorInput.value = c;
    updateUI();
  });

  colorInput.addEventListener('input', (e) => {
    color = e.target.value;
    document.querySelectorAll('#draw-swatches .swatch').forEach((s) => s.classList.remove('active'));
    updateUI();
  });

  sizeInput.addEventListener('input', (e) => {
    size = Number(e.target.value);
    sizeLabel.textContent = String(size);
    updateUI();
  });

  opacityInput.addEventListener('input', (e) => {
    opacity = Number(e.target.value) / 100;
    opacityLabel.textContent = String(e.target.value);
    updateUI();
  });

  document.querySelectorAll('[data-brush]').forEach((btn) => {
    btn.addEventListener('click', () => setBrush(btn.dataset.brush));
  });

  document.querySelectorAll('[data-paper]').forEach((btn) => {
    btn.addEventListener('click', () => {
      pushHistory();
      paper = btn.dataset.paper;
      document.querySelectorAll('[data-paper]').forEach((b) => b.classList.toggle('active', b === btn));
      fillPaper(paper);
    });
  });

  expandBtn.addEventListener('click', () => {
    const expanded = panel.classList.toggle('expanded');
    expandBtn.textContent = expanded ? 'Show Tools' : 'Expand Space';
  });

  function positionCursor(e) {
    const wrapRect = canvas.parentElement.getBoundingClientRect();
    const canvasRect = canvas.getBoundingClientRect();
    const scale = canvasRect.width / canvas.width;
    const displaySize = Math.max(6, getToolWidth() * scale);

    cursorRing.style.left = `${e.clientX - wrapRect.left}px`;
    cursorRing.style.top = `${e.clientY - wrapRect.top}px`;
    cursorRing.style.width = `${displaySize}px`;
    cursorRing.style.height = `${displaySize}px`;
    cursorRing.style.borderColor = brush === 'eraser' ? '#64748b' : color;
    cursorRing.style.opacity = '1';
  }

  function drawDot(pt) {
    ctx.save();
    ctx.globalAlpha = getToolAlpha();
    ctx.fillStyle = brush === 'eraser' ? paper : color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, getToolWidth() / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawSmoothStroke(fromMid, ctrl, toMid) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(fromMid.x, fromMid.y);
    ctx.quadraticCurveTo(ctrl.x, ctrl.y, toMid.x, toMid.y);
    ctx.strokeStyle = brush === 'eraser' ? paper : color;
    ctx.lineWidth = getToolWidth();
    ctx.globalAlpha = getToolAlpha();
    ctx.stroke();
    ctx.restore();
  }

  canvas.addEventListener('pointerdown', (e) => {
    pushHistory();
    drawing = true;
    canvas.setPointerCapture(e.pointerId);
    const pos = getCanvasPos(canvas, e);
    last = pos;
    prevMid = pos;
    drawDot(pos);
    positionCursor(e);
  });

  canvas.addEventListener('pointermove', (e) => {
    positionCursor(e);
    if (!drawing) return;
    const pos = getCanvasPos(canvas, e);
    const mid = { x: (last.x + pos.x) / 2, y: (last.y + pos.y) / 2 };
    drawSmoothStroke(prevMid, last, mid);
    prevMid = mid;
    last = pos;
  });

  const stopDraw = () => {
    drawing = false;
    last = null;
    prevMid = null;
  };
  canvas.addEventListener('pointerup', stopDraw);
  canvas.addEventListener('pointercancel', stopDraw);
  canvas.addEventListener('pointerleave', () => {
    cursorRing.style.opacity = '0';
  });

  document.getElementById('draw-undo').addEventListener('click', undo);

  document.getElementById('draw-new').addEventListener('click', () => {
    pushHistory();
    fillPaper(paper);
    statusEl.textContent = 'Fresh blank canvas ✨';
    setTimeout(updateUI, 1400);
  });

  document.getElementById('draw-clear').addEventListener('click', () => {
    pushHistory();
    fillPaper(paper);
  });

  document.getElementById('draw-save').addEventListener('click', () => {
    downloadCanvas(canvas, 'my-drawing.png');
  });

  // --- Persistent Gallery (never overwrites old drawings) ---
  const GALLERY_KEY = 'creativeStudio_drawingGallery';
  const galleryGrid = document.getElementById('draw-gallery');
  const galleryCount = document.getElementById('gallery-count');
  const galleryEmpty = document.getElementById('gallery-empty');
  const saveGalleryBtn = document.getElementById('draw-save-gallery');

  function loadGallery() {
    try {
      const raw = localStorage.getItem(getGalleryKey('drawing'));
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveGallery(items) {
    localStorage.setItem(getGalleryKey('drawing'), JSON.stringify(items));
  }

  function renderGallery() {
    const items = loadGallery();
    galleryCount.textContent = `${items.length} saved`;
    galleryEmpty.style.display = items.length === 0 ? 'block' : 'none';
    galleryGrid.innerHTML = '';

    items.slice().reverse().forEach((item) => {
      const card = document.createElement('div');
      card.className = 'gallery-card';

      const img = document.createElement('img');
      img.src = item.dataUrl;
      img.alt = item.title;

      const meta = document.createElement('div');
      meta.className = 'gallery-card-meta';
      const title = document.createElement('span');
      title.className = 'gallery-card-title';
      title.textContent = item.title;
      const time = document.createElement('span');
      time.className = 'gallery-card-time';
      time.textContent = item.createdAt;
      meta.append(title, time);

      const actions = document.createElement('div');
      actions.className = 'gallery-card-actions';

      const loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.textContent = 'Load';
      loadBtn.addEventListener('click', () => {
        pushHistory();
        const loader = new Image();
        loader.onload = () => {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(loader, 0, 0, canvas.width, canvas.height);
        };
        loader.src = item.dataUrl;
      });

      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.textContent = 'Download';
      dlBtn.addEventListener('click', () => {
        const a = document.createElement('a');
        a.download = `${item.title.toLowerCase().replace(/\s+/g, '-')}.png`;
        a.href = item.dataUrl;
        a.click();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'del-btn';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => {
        const updated = loadGallery().filter((entry) => entry.id !== item.id);
        saveGallery(updated);
        renderGallery();
  document.addEventListener('profileChanged', renderGallery);
      });

      actions.append(loadBtn, dlBtn, delBtn);
      card.append(img, meta, actions);
      galleryGrid.appendChild(card);
    });
  }

  saveGalleryBtn.addEventListener('click', () => {
    const items = loadGallery();
    const nextNum = items.length + 1;
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: `Drawing #${nextNum}`,
      createdAt: new Date().toLocaleString(),
      dataUrl: canvas.toDataURL('image/png'),
    };
    items.push(entry);
    try {
      saveGallery(items);
      renderGallery();
      const orig = saveGalleryBtn.textContent;
      saveGalleryBtn.textContent = 'Saved ✓';
      setTimeout(() => { saveGalleryBtn.textContent = orig; }, 1200);
      document.dispatchEvent(new CustomEvent('drawingSaved', { detail: { title: entry.title } }));
    } catch {
      alert('Your gallery storage is full. Please download or delete an older drawing to free space.');
    }
  });

  renderGallery();
  document.addEventListener('profileChanged', renderGallery);

  // Helpful keyboard shortcuts while on Drawing tab
  document.addEventListener('keydown', (e) => {
    if (!panel.classList.contains('active')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo();
    } else if (e.key.toLowerCase() === 'p') {
      setBrush('pencil');
    } else if (e.key.toLowerCase() === 'b') {
      setBrush('brush');
    } else if (e.key.toLowerCase() === 'm') {
      setBrush('marker');
    } else if (e.key.toLowerCase() === 'e') {
      setBrush('eraser');
    } else if (e.key === '[') {
      size = Math.max(1, size - 2);
      sizeInput.value = String(size);
      sizeLabel.textContent = String(size);
      updateUI();
    } else if (e.key === ']') {
      size = Math.min(60, size + 2);
      sizeInput.value = String(size);
      sizeLabel.textContent = String(size);
      updateUI();
    }
  });
})();

// ============================================================
// 2. MANDALA ART (Interactive Click-to-Fill SVG Designs)
// ============================================================
(function initMandala() {
  const svg = document.getElementById('mandala-svg');
  const colorInput = document.getElementById('mandala-color');
  const colorHex = document.getElementById('mandala-color-hex');
  const syncChk = document.getElementById('mandala-sync');
  const NS = 'http://www.w3.org/2000/svg';
  const cx = 300;
  const cy = 300;

  const palette = [
    '#e056fd', '#7c3aed', '#ec4899', '#fb7185',
    '#f97316', '#facc15', '#4ade80', '#22c55e',
    '#06b6d4', '#38bdf8', '#3b82f6', '#ffffff',
  ];

  let activeColor = '#e056fd';
  let currentDesign = 'lotus';
  const history = [];

  function el(tag, attrs, ringId) {
    const node = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
    node.classList.add('petal');
    node.dataset.ring = ringId;
    node.style.fill = '#ffffff';
    return node;
  }

  function addPetalRing(count, rIn, rOut, widthFactor, ringId, offsetDeg = 0) {
    const step = (Math.PI * 2) / count;
    for (let i = 0; i < count; i++) {
      const a = i * step + (offsetDeg * Math.PI) / 180;
      const spread = step * widthFactor;
      const rMid = (rIn + rOut) / 2;

      const x0 = cx + Math.cos(a) * rIn;
      const y0 = cy + Math.sin(a) * rIn;
      const x1 = cx + Math.cos(a - spread) * rMid;
      const y1 = cy + Math.sin(a - spread) * rMid;
      const x2 = cx + Math.cos(a) * rOut;
      const y2 = cy + Math.sin(a) * rOut;
      const x3 = cx + Math.cos(a + spread) * rMid;
      const y3 = cy + Math.sin(a + spread) * rMid;

      const d = `M ${x0} ${y0} Q ${x1} ${y1} ${x2} ${y2} Q ${x3} ${y3} ${x0} ${y0} Z`;
      svg.appendChild(el('path', { d }, ringId));
    }
  }

  function addDiamondRing(count, rIn, rOut, widthFactor, ringId, offsetDeg = 0) {
    const step = (Math.PI * 2) / count;
    for (let i = 0; i < count; i++) {
      const a = i * step + (offsetDeg * Math.PI) / 180;
      const spread = step * widthFactor;
      const rMid = (rIn + rOut) / 2;

      const pts = [
        [cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn],
        [cx + Math.cos(a - spread) * rMid, cy + Math.sin(a - spread) * rMid],
        [cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut],
        [cx + Math.cos(a + spread) * rMid, cy + Math.sin(a + spread) * rMid],
      ].map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ');

      svg.appendChild(el('polygon', { points: pts }, ringId));
    }
  }

  function addDotRing(count, radius, dotR, ringId, offsetDeg = 0) {
    const step = (Math.PI * 2) / count;
    for (let i = 0; i < count; i++) {
      const a = i * step + (offsetDeg * Math.PI) / 180;
      svg.appendChild(el('circle', {
        cx: (cx + Math.cos(a) * radius).toFixed(1),
        cy: (cy + Math.sin(a) * radius).toFixed(1),
        r: dotR,
      }, ringId));
    }
  }

  function buildDesign(name) {
    currentDesign = name;
    history.length = 0;
    svg.innerHTML = '';

    // Background rings
    const outerBg = document.createElementNS(NS, 'circle');
    outerBg.setAttribute('cx', cx);
    outerBg.setAttribute('cy', cy);
    outerBg.setAttribute('r', 286);
    outerBg.setAttribute('fill', '#faf7fe');
    outerBg.setAttribute('stroke', '#d8cce8');
    outerBg.setAttribute('stroke-width', '2');
    svg.appendChild(outerBg);

    if (name === 'lotus') {
      addPetalRing(16, 196, 280, 0.48, 'r5', 0);
      addPetalRing(16, 152, 232, 0.44, 'r4', 11.25);
      addPetalRing(12, 108, 188, 0.48, 'r3', 0);
      addPetalRing(12, 66, 134, 0.45, 'r2', 15);
      addPetalRing(8, 28, 86, 0.46, 'r1', 0);
      addDotRing(16, 254, 9, 'd2', 11.25);
      svg.appendChild(el('circle', { cx, cy, r: 30 }, 'center'));
    } else if (name === 'star') {
      addDiamondRing(16, 188, 282, 0.42, 's5', 0);
      addDiamondRing(16, 138, 224, 0.44, 's4', 11.25);
      addDiamondRing(12, 92, 174, 0.48, 's3', 0);
      addDiamondRing(8, 48, 122, 0.5, 's2', 22.5);
      addDotRing(16, 206, 11, 'sd2', 11.25);
      addDotRing(12, 126, 8, 'sd1', 15);
      addPetalRing(8, 18, 66, 0.42, 's1', 0);
      svg.appendChild(el('circle', { cx, cy, r: 24 }, 'center'));
    } else {
      // Floral Lace
      addDotRing(24, 268, 14, 'l6', 0);
      addPetalRing(24, 186, 258, 0.46, 'l5', 7.5);
      addPetalRing(12, 134, 212, 0.52, 'l4', 0);
      addDotRing(12, 198, 12, 'l3d', 15);
      addDiamondRing(12, 82, 152, 0.44, 'l3', 15);
      addPetalRing(12, 40, 102, 0.46, 'l2', 0);
      addDotRing(8, 52, 9, 'l1d', 22.5);
      svg.appendChild(el('circle', { cx, cy, r: 30 }, 'center'));
    }
  }

  function snapshot() {
    const fills = Array.from(svg.querySelectorAll('.petal')).map((p) => p.style.fill || '#ffffff');
    if (history.length >= 25) history.shift();
    history.push(fills);
  }

  function applyFill(target, fillColor) {
    if (!target.classList.contains('petal')) return;
    snapshot();
    if (syncChk.checked && target.dataset.ring) {
      svg.querySelectorAll(`.petal[data-ring="${target.dataset.ring}"]`).forEach((p) => {
        p.style.fill = fillColor;
      });
    } else {
      target.style.fill = fillColor;
    }
  }

  svg.addEventListener('click', (e) => {
    applyFill(e.target, activeColor);
  });

  svg.addEventListener('contextmenu', (e) => {
    if (e.target.classList.contains('petal')) {
      e.preventDefault();
      applyFill(e.target, '#ffffff');
    }
  });

  buildSwatches('mandala-swatches', palette, activeColor, (c) => {
    activeColor = c;
    colorInput.value = c;
    colorHex.textContent = c.toUpperCase();
  });

  colorInput.addEventListener('input', (e) => {
    activeColor = e.target.value;
    colorHex.textContent = activeColor.toUpperCase();
    document.querySelectorAll('#mandala-swatches .swatch').forEach((s) => s.classList.remove('active'));
  });

  document.querySelectorAll('#mandala-designs .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#mandala-designs .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
      buildDesign(btn.dataset.design);
    });
  });

  const designOrder = ['lotus', 'star', 'lace'];
  document.getElementById('mandala-new').addEventListener('click', () => {
    const nextIdx = (designOrder.indexOf(currentDesign) + 1) % designOrder.length;
    const nextDesign = designOrder[nextIdx];
    document.querySelectorAll('#mandala-designs .chip-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.design === nextDesign);
    });
    buildDesign(nextDesign);
  });

  document.getElementById('mandala-undo').addEventListener('click', () => {
    if (history.length === 0) return;
    const prev = history.pop();
    svg.querySelectorAll('.petal').forEach((p, idx) => {
      if (prev[idx]) p.style.fill = prev[idx];
    });
  });

  document.getElementById('mandala-random').addEventListener('click', () => {
    snapshot();
    const vibrant = palette.filter((c) => c !== '#ffffff');
    const rings = new Set();
    svg.querySelectorAll('.petal').forEach((p) => rings.add(p.dataset.ring));
    rings.forEach((ringId) => {
      const c = vibrant[Math.floor(Math.random() * vibrant.length)];
      svg.querySelectorAll(`.petal[data-ring="${ringId}"]`).forEach((p) => {
        p.style.fill = c;
      });
    });
  });

  document.getElementById('mandala-clear').addEventListener('click', () => {
    snapshot();
    svg.querySelectorAll('.petal').forEach((p) => { p.style.fill = '#ffffff'; });
  });

  function renderMandalaToDataUrl(sizePx, callback) {
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svg);
    const img = new Image();
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      const out = document.createElement('canvas');
      out.width = sizePx;
      out.height = sizePx;
      const octx = out.getContext('2d');
      octx.fillStyle = '#ffffff';
      octx.fillRect(0, 0, out.width, out.height);
      octx.drawImage(img, 0, 0, out.width, out.height);
      URL.revokeObjectURL(url);
      callback(out.toDataURL('image/png'));
    };
    img.src = url;
  }

  document.getElementById('mandala-save').addEventListener('click', () => {
    renderMandalaToDataUrl(1200, (dataUrl) => {
      const a = document.createElement('a');
      a.download = `mandala-${currentDesign}.png`;
      a.href = dataUrl;
      a.click();
    });
  });

  // --- Persistent Mandala Gallery (saves each mandala separately) ---
  const MANDALA_GALLERY_KEY = 'creativeStudio_mandalaGallery';
  const mGalleryGrid = document.getElementById('mandala-gallery');
  const mGalleryCount = document.getElementById('mandala-gallery-count');
  const mGalleryEmpty = document.getElementById('mandala-gallery-empty');
  const mSaveGalleryBtn = document.getElementById('mandala-save-gallery');

  const designLabels = {
    lotus: 'Lotus Bloom',
    star: 'Starburst',
    lace: 'Floral Lace',
  };

  function loadMandalaGallery() {
    try {
      const raw = localStorage.getItem(getGalleryKey('mandala'));
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveMandalaGallery(items) {
    localStorage.setItem(getGalleryKey('mandala'), JSON.stringify(items));
  }

  function renderMandalaGallery() {
    const items = loadMandalaGallery();
    mGalleryCount.textContent = `${items.length} saved`;
    mGalleryEmpty.style.display = items.length === 0 ? 'block' : 'none';
    mGalleryGrid.innerHTML = '';

    items.slice().reverse().forEach((item) => {
      const card = document.createElement('div');
      card.className = 'gallery-card';

      const img = document.createElement('img');
      img.src = item.dataUrl;
      img.alt = item.title;
      img.style.aspectRatio = '1 / 1';

      const meta = document.createElement('div');
      meta.className = 'gallery-card-meta';
      const title = document.createElement('span');
      title.className = 'gallery-card-title';
      title.textContent = item.title;
      const time = document.createElement('span');
      time.className = 'gallery-card-time';
      time.textContent = item.createdAt;
      meta.append(title, time);

      const actions = document.createElement('div');
      actions.className = 'gallery-card-actions';

      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.textContent = 'Download';
      dlBtn.addEventListener('click', () => {
        const a = document.createElement('a');
        a.download = `${item.title.toLowerCase().replace(/\s+/g, '-')}.png`;
        a.href = item.dataUrl;
        a.click();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'del-btn';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => {
        const updated = loadMandalaGallery().filter((entry) => entry.id !== item.id);
        saveMandalaGallery(updated);
        renderMandalaGallery();
      });

      actions.append(dlBtn, delBtn);
      card.append(img, meta, actions);
      mGalleryGrid.appendChild(card);
    });
  }

  mSaveGalleryBtn.addEventListener('click', () => {
    renderMandalaToDataUrl(600, (dataUrl) => {
      const items = loadMandalaGallery();
      const nextNum = items.length + 1;
      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: `${designLabels[currentDesign] || 'Mandala'} #${nextNum}`,
        createdAt: new Date().toLocaleString(),
        dataUrl,
      };
      items.push(entry);
      try {
        saveMandalaGallery(items);
        renderMandalaGallery();
        const orig = mSaveGalleryBtn.textContent;
        mSaveGalleryBtn.textContent = 'Saved ✓';
        setTimeout(() => { mSaveGalleryBtn.textContent = orig; }, 1200);
        document.dispatchEvent(new CustomEvent('mandalaSaved', { detail: { title: entry.title } }));
      } catch {
        alert('Your gallery storage is full. Please download or delete an older mandala to free space.');
      }
    });
  });

  renderMandalaGallery();
  document.addEventListener('profileChanged', renderMandalaGallery);
  buildDesign('lotus');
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

  const lipsCustom = document.getElementById('mu-lips-custom');
  const shadowCustom = document.getElementById('mu-shadow-custom');
  const blushCustom = document.getElementById('mu-blush-custom');
  const shimmerChk = document.getElementById('mu-shimmer');
  const statusEl = document.getElementById('mu-status');

  const defaultState = {
    skin: '#f1c2a5',
    lips: '#e1496b',
    shadow: '#a78bfa',
    blush: '#fda4af',
    hair: '#2b1e19',
    liner: 'classic',
    shimmer: true,
  };

  const state = { ...defaultState };

  function updateStatus() {
    const parts = [];
    if (state.lips) parts.push('Lipstick');
    if (state.shadow) parts.push('Eyeshadow');
    if (state.blush) parts.push('Blush');
    if (state.liner !== 'none') parts.push(`${state.liner} liner`);
    if (state.shimmer) parts.push('Shimmer');
    statusEl.textContent = parts.length ? `Look: ${parts.join(' · ')}` : 'Natural fresh face';
  }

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

      // Subtle shimmer sparkles on eyelids
      if (state.shimmer) {
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = '#ffffff';
        [
          [cx - 66, 258, 2.2], [cx - 46, 255, 1.8], [cx - 34, 261, 1.6],
          [cx + 66, 258, 2.2], [cx + 46, 255, 1.8], [cx + 34, 261, 1.6],
        ].forEach(([sx, sy, sr]) => {
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, Math.PI * 2);
          ctx.fill();
        });
      }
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
    buildSwatches('mu-skin', skinTones, state.skin, (c) => { state.skin = c; render(); updateStatus(); });
    buildSwatches('mu-lips', lipShades, state.lips, (c) => {
      state.lips = c;
      if (c) lipsCustom.value = c;
      render();
      updateStatus();
    }, true);
    buildSwatches('mu-shadow', shadowShades, state.shadow, (c) => {
      state.shadow = c;
      if (c) shadowCustom.value = c;
      render();
      updateStatus();
    }, true);
    buildSwatches('mu-blush', blushShades, state.blush, (c) => {
      state.blush = c;
      if (c) blushCustom.value = c;
      render();
      updateStatus();
    }, true);
    buildSwatches('mu-hair', hairColors, state.hair, (c) => { state.hair = c; render(); updateStatus(); });

    if (state.lips) lipsCustom.value = state.lips;
    if (state.shadow) shadowCustom.value = state.shadow;
    if (state.blush) blushCustom.value = state.blush;
    shimmerChk.checked = state.shimmer;

    document.querySelectorAll('#mu-liner .chip-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.liner === state.liner);
    });
    updateStatus();
  }

  lipsCustom.addEventListener('input', (e) => {
    state.lips = e.target.value;
    document.querySelectorAll('#mu-lips .swatch').forEach((s) => s.classList.remove('active'));
    render();
    updateStatus();
  });

  shadowCustom.addEventListener('input', (e) => {
    state.shadow = e.target.value;
    document.querySelectorAll('#mu-shadow .swatch').forEach((s) => s.classList.remove('active'));
    render();
    updateStatus();
  });

  blushCustom.addEventListener('input', (e) => {
    state.blush = e.target.value;
    document.querySelectorAll('#mu-blush .swatch').forEach((s) => s.classList.remove('active'));
    render();
    updateStatus();
  });

  shimmerChk.addEventListener('change', (e) => {
    state.shimmer = e.target.checked;
    render();
    updateStatus();
  });

  document.querySelectorAll('#mu-liner .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.liner = btn.dataset.liner;
      document.querySelectorAll('#mu-liner .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
      render();
      updateStatus();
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
    state.shimmer = Math.random() > 0.3;
    syncUI();
    render();
  });

  document.getElementById('mu-new').addEventListener('click', () => {
    state.lips = null;
    state.shadow = null;
    state.blush = null;
    state.liner = 'none';
    state.shimmer = false;
    syncUI();
    render();
    statusEl.textContent = 'Fresh face template ✨';
  });

  document.getElementById('mu-reset').addEventListener('click', () => {
    Object.assign(state, defaultState);
    syncUI();
    render();
  });

  document.getElementById('mu-save').addEventListener('click', () => {
    downloadCanvas(canvas, 'my-makeup-look.png');
  });

  // --- Persistent Makeup Gallery (keeps every look separately) ---
  const MAKEUP_GALLERY_KEY = 'creativeStudio_makeupGallery';
  const muGalleryGrid = document.getElementById('mu-gallery');
  const muGalleryCount = document.getElementById('mu-gallery-count');
  const muGalleryEmpty = document.getElementById('mu-gallery-empty');
  const muSaveGalleryBtn = document.getElementById('mu-save-gallery');

  function loadMakeupGallery() {
    try {
      const raw = localStorage.getItem(getGalleryKey('makeup'));
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveMakeupGallery(items) {
    localStorage.setItem(getGalleryKey('makeup'), JSON.stringify(items));
  }

  function renderMakeupGallery() {
    const items = loadMakeupGallery();
    muGalleryCount.textContent = `${items.length} saved`;
    muGalleryEmpty.style.display = items.length === 0 ? 'block' : 'none';
    muGalleryGrid.innerHTML = '';

    items.slice().reverse().forEach((item) => {
      const card = document.createElement('div');
      card.className = 'gallery-card';

      const img = document.createElement('img');
      img.src = item.dataUrl;
      img.alt = item.title;
      img.style.aspectRatio = '600 / 640';

      const meta = document.createElement('div');
      meta.className = 'gallery-card-meta';
      const title = document.createElement('span');
      title.className = 'gallery-card-title';
      title.textContent = item.title;
      const time = document.createElement('span');
      time.className = 'gallery-card-time';
      time.textContent = item.createdAt;
      meta.append(title, time);

      const actions = document.createElement('div');
      actions.className = 'gallery-card-actions';

      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.textContent = 'Download';
      dlBtn.addEventListener('click', () => {
        const a = document.createElement('a');
        a.download = `${item.title.toLowerCase().replace(/\s+/g, '-')}.png`;
        a.href = item.dataUrl;
        a.click();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'del-btn';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => {
        const updated = loadMakeupGallery().filter((entry) => entry.id !== item.id);
        saveMakeupGallery(updated);
        renderMakeupGallery();
      });

      actions.append(dlBtn, delBtn);
      card.append(img, meta, actions);
      muGalleryGrid.appendChild(card);
    });
  }

  muSaveGalleryBtn.addEventListener('click', () => {
    const items = loadMakeupGallery();
    const nextNum = items.length + 1;
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: `Makeup Look #${nextNum}`,
      createdAt: new Date().toLocaleString(),
      dataUrl: canvas.toDataURL('image/png'),
    };
    items.push(entry);
    try {
      saveMakeupGallery(items);
      renderMakeupGallery();
      const orig = muSaveGalleryBtn.textContent;
      muSaveGalleryBtn.textContent = 'Saved ✓';
      setTimeout(() => { muSaveGalleryBtn.textContent = orig; }, 1200);
      document.dispatchEvent(new CustomEvent('makeupSaved', { detail: { title: entry.title } }));
    } catch {
      alert('Your gallery storage is full. Please download or delete an older look to free space.');
    }
  });

  renderMakeupGallery();
  document.addEventListener('profileChanged', renderMakeupGallery);
  syncUI();
  render();
})();

// ============================================================
// GLOBAL SHORTCUT: Ctrl+S saves ONLY the current active activity
// ============================================================
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 's') return;
  e.preventDefault();

  const activePanel = document.querySelector('.panel.active');
  if (!activePanel) return;

  if (activePanel.id === 'panel-drawing') {
    document.getElementById('draw-save-gallery')?.click();
  } else if (activePanel.id === 'panel-mandala') {
    document.getElementById('mandala-save-gallery')?.click();
  } else if (activePanel.id === 'panel-makeup') {
    document.getElementById('mu-save-gallery')?.click();
  }
});

// ============================================================
// 4. UNIFIED MY GALLERY PAGE
// ============================================================
(function initUnifiedGallery() {
  const SOURCES = [
    { key: 'creativeStudio_drawingGallery', type: 'drawing', label: '✏️ Drawing', ratio: '1080 / 680' },
    { key: 'creativeStudio_mandalaGallery', type: 'mandala', label: '🌸 Mandala Art', ratio: '1 / 1' },
    { key: 'creativeStudio_makeupGallery', type: 'makeup', label: '💄 Makeup Artist', ratio: '600 / 640' },
  ];

  const grid = document.getElementById('all-gallery-grid');
  const totalEl = document.getElementById('all-gallery-total');
  const emptyEl = document.getElementById('all-gallery-empty');
  let activeFilter = 'all';

  function readKey(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function getAllItems() {
    const all = [];
    SOURCES.forEach((src) => {
      const storageKey = getGalleryKey(src.type);
      readKey(storageKey).forEach((item) => {
        all.push({ ...item, type: src.type, label: src.label, key: storageKey, ratio: src.ratio });
      });
    });
    // Sort newest first using timestamp prefix in id if available
    all.sort((a, b) => {
      const ta = Number(String(a.id).split('-')[0]) || 0;
      const tb = Number(String(b.id).split('-')[0]) || 0;
      return tb - ta;
    });
    return all;
  }

  function renderAll() {
    const all = getAllItems();
    const filtered = activeFilter === 'all' ? all : all.filter((i) => i.type === activeFilter);

    totalEl.textContent = `${all.length} total saved`;
    emptyEl.style.display = filtered.length === 0 ? 'block' : 'none';
    grid.innerHTML = '';

    filtered.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'gallery-card';

      const img = document.createElement('img');
      img.src = item.dataUrl;
      img.alt = item.title;
      img.style.aspectRatio = item.ratio;

      const meta = document.createElement('div');
      meta.className = 'gallery-card-meta';

      const badge = document.createElement('span');
      badge.className = `gallery-badge ${item.type}`;
      badge.textContent = item.label;

      const title = document.createElement('span');
      title.className = 'gallery-card-title';
      title.textContent = item.title;

      const time = document.createElement('span');
      time.className = 'gallery-card-time';
      time.textContent = item.createdAt;

      meta.append(badge, title, time);

      const actions = document.createElement('div');
      actions.className = 'gallery-card-actions';

      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.textContent = 'Download';
      dlBtn.addEventListener('click', () => {
        const a = document.createElement('a');
        a.download = `${item.title.toLowerCase().replace(/\s+/g, '-')}.png`;
        a.href = item.dataUrl;
        a.click();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'del-btn';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => {
        const updated = readKey(item.key).filter((entry) => entry.id !== item.id);
        localStorage.setItem(item.key, JSON.stringify(updated));
        renderAll();
      });

      actions.append(dlBtn, delBtn);
      card.append(img, meta, actions);
      grid.appendChild(card);
    });
  }

  document.querySelectorAll('#all-gallery-filters .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.filter;
      document.querySelectorAll('#all-gallery-filters .chip-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      renderAll();
    });
  });

  const downloadAllBtn = document.getElementById('all-gallery-download-all');
  if (downloadAllBtn) {
    downloadAllBtn.addEventListener('click', () => {
      const all = getAllItems();
      const filtered = activeFilter === 'all' ? all : all.filter((i) => i.type === activeFilter);
      if (filtered.length === 0) return;
      filtered.forEach((item, idx) => {
        setTimeout(() => {
          const a = document.createElement('a');
          a.download = `${item.title.toLowerCase().replace(/\s+/g, '-')}.png`;
          a.href = item.dataUrl;
          a.click();
        }, idx * 200);
      });
    });
  }

  // Refresh whenever the user clicks the My Gallery tab or switches profile
  document.querySelector('.tab[data-tab="gallery"]')?.addEventListener('click', renderAll);
  document.addEventListener('profileChanged', renderAll);

  renderAll();
})();

// ============================================================
// 5. OLD ARTWORK SIDE PANELS (shown beside each activity)
// ============================================================
(function initSideHistoryPanels() {
  const PANELS = [
    { type: 'drawing', listId: 'side-draw-list', emptyId: 'side-draw-empty', ratio: '1080 / 680' },
    { type: 'mandala', listId: 'side-mandala-list', emptyId: 'side-mandala-empty', ratio: '1 / 1' },
    { type: 'makeup', listId: 'side-makeup-list', emptyId: 'side-makeup-empty', ratio: '600 / 640' },
  ];

  function readItems(type) {
    try {
      const raw = localStorage.getItem(getGalleryKey(type));
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function renderPanel(cfg) {
    const list = document.getElementById(cfg.listId);
    const empty = document.getElementById(cfg.emptyId);
    if (!list || !empty) return;

    const items = readItems(cfg.type);
    empty.style.display = items.length === 0 ? 'block' : 'none';
    list.innerHTML = '';

    items.slice().reverse().forEach((item) => {
      const card = document.createElement('div');
      card.className = 'side-history-card';

      const img = document.createElement('img');
      img.src = item.dataUrl;
      img.alt = item.title;
      img.style.aspectRatio = cfg.ratio;

      const info = document.createElement('div');
      info.className = 'side-history-card-info';
      const title = document.createElement('span');
      title.className = 'side-history-card-title';
      title.textContent = item.title;
      const time = document.createElement('span');
      time.className = 'side-history-card-time';
      time.textContent = item.createdAt;

      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.className = 'side-history-dl';
      dlBtn.textContent = 'Download';
      dlBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const a = document.createElement('a');
        a.download = `${item.title.toLowerCase().replace(/\s+/g, '-')}.png`;
        a.href = item.dataUrl;
        a.click();
      });

      info.append(title, time, dlBtn);
      card.append(img, info);
      list.appendChild(card);
    });
  }

  function refreshAllSides() {
    PANELS.forEach(renderPanel);
  }

  // Refresh after any Save to Gallery click, tab switch, or profile switch
  ['draw-save-gallery', 'mandala-save-gallery', 'mu-save-gallery'].forEach((id) => {
    document.getElementById(id)?.addEventListener('click', () => {
      setTimeout(refreshAllSides, 350);
    });
  });

  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', refreshAllSides);
  });

  document.addEventListener('profileChanged', refreshAllSides);

  refreshAllSides();
})();

// ============================================================
// 6. READ-ONLY ARTWORK PREVIEW MODAL (Prompt 16)
// ============================================================
(function initArtworkModal() {
  const modal = document.getElementById('artwork-modal');
  const backdrop = document.getElementById('modal-backdrop');
  const closeBtn = document.getElementById('modal-close');
  const modalImg = document.getElementById('modal-img');
  const modalTitle = document.getElementById('modal-title');
  const modalDate = document.getElementById('modal-date');
  const downloadBtn = document.getElementById('modal-download');
  if (!modal) return;

  let currentSrc = '';
  let currentName = 'artwork';

  function openModal(src, title, dateText) {
    currentSrc = src;
    currentName = (title || 'artwork').toLowerCase().replace(/\s+/g, '-');
    modalImg.src = src;
    modalImg.alt = title || 'Saved artwork';
    modalTitle.textContent = title || 'Artwork Preview';
    modalDate.textContent = dateText || '';
    modal.hidden = false;
  }

  function closeModal() {
    modal.hidden = true;
    modalImg.src = '';
  }

  closeBtn.addEventListener('click', closeModal);
  backdrop.addEventListener('click', closeModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) closeModal();
  });

  downloadBtn.addEventListener('click', () => {
    if (!currentSrc) return;
    const a = document.createElement('a');
    a.download = `${currentName}.png`;
    a.href = currentSrc;
    a.click();
  });

  // Event delegation: clicking any old artwork card/thumbnail opens preview without altering canvas
  document.addEventListener('click', (e) => {
    const sideCard = e.target.closest('.side-history-card');
    if (sideCard) {
      const img = sideCard.querySelector('img');
      const title = sideCard.querySelector('.side-history-card-title')?.textContent;
      const dateText = sideCard.querySelector('.side-history-card-time')?.textContent;
      if (img?.src) openModal(img.src, title, dateText);
      return;
    }

    if (e.target.matches('.gallery-card img')) {
      const card = e.target.closest('.gallery-card');
      const title = card?.querySelector('.gallery-card-title')?.textContent;
      const dateText = card?.querySelector('.gallery-card-time')?.textContent;
      openModal(e.target.src, title, dateText);
    }
  });
})();

// ============================================================
// 7. FRIENDLY DRAWING QUIZ MODAL (Prompt 18)
// ============================================================
(function initDrawingQuiz() {
  const modal = document.getElementById('quiz-modal');
  const backdrop = document.getElementById('quiz-backdrop');
  const closeBtn = document.getElementById('quiz-close');
  const skipBtn = document.getElementById('quiz-skip');
  const form = document.getElementById('quiz-form');
  const thanksEl = document.getElementById('quiz-thanks');
  if (!modal || !form) return;

  let selectedFeeling = '';
  let selectedEnjoy = '';

  function openQuiz() {
    selectedFeeling = '';
    selectedEnjoy = '';
    thanksEl.hidden = true;
    thanksEl.textContent = '';
    form.querySelectorAll('.quiz-options .chip-btn').forEach((b) => b.classList.remove('active'));
    modal.hidden = false;
  }

  function closeQuiz() {
    modal.hidden = true;
  }

  document.querySelectorAll('#quiz-feeling .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedFeeling = btn.dataset.val;
      document.querySelectorAll('#quiz-feeling .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  document.querySelectorAll('#quiz-enjoy .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedEnjoy = btn.dataset.val;
      document.querySelectorAll('#quiz-enjoy .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!selectedFeeling && !selectedEnjoy) {
      thanksEl.textContent = 'Pick at least one option, or press Skip!';
      thanksEl.hidden = false;
      return;
    }
    const msg = selectedEnjoy === 'yes'
      ? 'Yay! So glad you loved drawing today! Keep creating! 🌟'
      : 'Thanks for sharing! Every sketch helps your creativity grow! 💜';
    thanksEl.textContent = msg;
    thanksEl.hidden = false;
    setTimeout(() => {
      closeQuiz();
      document.dispatchEvent(new CustomEvent('activityCompleted', { detail: { activity: 'Drawing' } }));
    }, 1200);
  });

  closeBtn.addEventListener('click', closeQuiz);
  skipBtn.addEventListener('click', closeQuiz);
  backdrop.addEventListener('click', closeQuiz);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) closeQuiz();
  });

  document.addEventListener('drawingSaved', openQuiz);
})();

// ============================================================
// 8. FRIENDLY MANDALA QUIZ MODAL (Prompt 19)
// ============================================================
(function initMandalaQuiz() {
  const modal = document.getElementById('mandala-quiz-modal');
  const backdrop = document.getElementById('mquiz-backdrop');
  const closeBtn = document.getElementById('mquiz-close');
  const skipBtn = document.getElementById('mquiz-skip');
  const form = document.getElementById('mquiz-form');
  const thanksEl = document.getElementById('mquiz-thanks');
  if (!modal || !form) return;

  let colorChoice = '';
  let relaxChoice = '';
  let enjoyChoice = '';

  function openQuiz() {
    colorChoice = '';
    relaxChoice = '';
    enjoyChoice = '';
    thanksEl.hidden = true;
    thanksEl.textContent = '';
    form.querySelectorAll('.quiz-options .chip-btn').forEach((b) => b.classList.remove('active'));
    modal.hidden = false;
  }

  function closeQuiz() {
    modal.hidden = true;
  }

  document.querySelectorAll('#mquiz-colors .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      colorChoice = btn.dataset.val;
      document.querySelectorAll('#mquiz-colors .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  document.querySelectorAll('#mquiz-relax .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      relaxChoice = btn.dataset.val;
      document.querySelectorAll('#mquiz-relax .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  document.querySelectorAll('#mquiz-enjoy .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      enjoyChoice = btn.dataset.val;
      document.querySelectorAll('#mquiz-enjoy .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!colorChoice && !relaxChoice && !enjoyChoice) {
      thanksEl.textContent = 'Pick at least one option, or press Skip!';
      thanksEl.hidden = false;
      return;
    }
    const msg = enjoyChoice === 'loved' || relaxChoice === 'very'
      ? 'Wonderful! Your mandala looks lovely and peaceful! 🌸'
      : 'Thanks for sharing! Keep enjoying your mandala art! 💜';
    thanksEl.textContent = msg;
    thanksEl.hidden = false;
    setTimeout(() => {
      closeQuiz();
      document.dispatchEvent(new CustomEvent('activityCompleted', { detail: { activity: 'Drawing' } }));
    }, 1200);
  });

  closeBtn.addEventListener('click', closeQuiz);
  skipBtn.addEventListener('click', closeQuiz);
  backdrop.addEventListener('click', closeQuiz);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) closeQuiz();
  });

  document.addEventListener('mandalaSaved', openQuiz);
})();

// ============================================================
// 9. FRIENDLY MAKEUP QUIZ MODAL (Prompt 20)
// ============================================================
(function initMakeupQuiz() {
  const modal = document.getElementById('makeup-quiz-modal');
  const backdrop = document.getElementById('muquiz-backdrop');
  const closeBtn = document.getElementById('muquiz-close');
  const skipBtn = document.getElementById('muquiz-skip');
  const form = document.getElementById('muquiz-form');
  const thanksEl = document.getElementById('muquiz-thanks');
  if (!modal || !form) return;

  let enjoyChoice = '';
  let easyChoice = '';

  function openQuiz() {
    enjoyChoice = '';
    easyChoice = '';
    thanksEl.hidden = true;
    thanksEl.textContent = '';
    form.querySelectorAll('.quiz-options .chip-btn').forEach((b) => b.classList.remove('active'));
    modal.hidden = false;
  }

  function closeQuiz() {
    modal.hidden = true;
  }

  document.querySelectorAll('#muquiz-enjoy .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      enjoyChoice = btn.dataset.val;
      document.querySelectorAll('#muquiz-enjoy .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  document.querySelectorAll('#muquiz-easy .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      easyChoice = btn.dataset.val;
      document.querySelectorAll('#muquiz-easy .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!enjoyChoice && !easyChoice) {
      thanksEl.textContent = 'Pick at least one option, or press Skip!';
      thanksEl.hidden = false;
      return;
    }
    const msg = enjoyChoice === 'loved' || easyChoice === 'super_easy'
      ? 'Fabulous! You are a natural makeup artist! 💄✨'
      : 'Thanks for sharing! Have fun styling your next look! 💜';
    thanksEl.textContent = msg;
    thanksEl.hidden = false;
    setTimeout(() => {
      closeQuiz();
      document.dispatchEvent(new CustomEvent('activityCompleted', { detail: { activity: 'Drawing' } }));
    }, 1200);
  });

  closeBtn.addEventListener('click', closeQuiz);
  skipBtn.addEventListener('click', closeQuiz);
  backdrop.addEventListener('click', closeQuiz);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) closeQuiz();
  });

  document.addEventListener('makeupSaved', openQuiz);
})();

// ============================================================
// 10. SIMPLE MOOD TRACKER - BEFORE & AFTER (Prompt 21)
// ============================================================
(function initMoodTracker() {
  const bar = document.getElementById('mood-tracker-bar');
  const labelEl = document.getElementById('mood-activity-label');
  const beforeWrap = document.getElementById('mood-before');
  const afterWrap = document.getElementById('mood-after');
  if (!bar || !labelEl || !beforeWrap || !afterWrap) return;

  const activityNames = {
    drawing: 'Drawing Mood',
    mandala: 'Mandala Mood',
    makeup: 'Makeup Mood',
  };

  function getActiveActivity() {
    const activeTab = document.querySelector('.tab.active');
    return activeTab ? activeTab.dataset.tab : 'drawing';
  }

  function storageKey(activity) {
    return `creativeStudio_${getActiveProfile()}_mood_${activity}`;
  }

  function readMood(activity) {
    try {
      const raw = localStorage.getItem(storageKey(activity));
      return raw ? JSON.parse(raw) : { before: '', after: '' };
    } catch {
      return { before: '', after: '' };
    }
  }

  function saveMood(activity, data) {
    localStorage.setItem(storageKey(activity), JSON.stringify(data));
  }

  function renderMoodBar() {
    const activity = getActiveActivity();
    if (!activityNames[activity]) {
      bar.style.display = 'none';
      return;
    }
    bar.style.display = 'flex';
    labelEl.textContent = activityNames[activity];
    const data = readMood(activity);

    beforeWrap.querySelectorAll('.chip-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mood === data.before);
    });
    afterWrap.querySelectorAll('.chip-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mood === data.after);
    });
  }

  [beforeWrap, afterWrap].forEach((wrap) => {
    const when = wrap.dataset.when;
    wrap.addEventListener('click', (e) => {
      const btn = e.target.closest('.chip-btn');
      if (!btn) return;
      const activity = getActiveActivity();
      if (!activityNames[activity]) return;
      const data = readMood(activity);
      data[when] = btn.dataset.mood;
      saveMood(activity, data);
      renderMoodBar();
    });
  });

  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', renderMoodBar);
  });
  document.addEventListener('profileChanged', renderMoodBar);

  renderMoodBar();
})();

// ============================================================
// 11. ACTIVITY COMPLETED MESSAGE (Prompt 22)
// ============================================================
(function initActivityCompleted() {
  const toast = document.getElementById('activity-completed-toast');
  const textEl = document.getElementById('completed-toast-text');
  if (!toast || !textEl) return;
  let timer = null;

  document.addEventListener('activityCompleted', (e) => {
    const name = e.detail?.activity || 'Activity';
    textEl.textContent = `Activity Completed! Amazing ${name} work!`;
    toast.hidden = false;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { toast.hidden = true; }, 3500);
  });
})();

// ============================================================
// 12. DAILY NEW DESIGNS CHALLENGE (Prompt 23)
// ============================================================
(function initDailyChallenge() {
  const dateEl = document.getElementById('daily-date');
  const drawEl = document.getElementById('daily-drawing-prompt');
  const mandalaEl = document.getElementById('daily-mandala-prompt');
  const makeupEl = document.getElementById('daily-makeup-prompt');
  if (!dateEl || !drawEl || !mandalaEl || !makeupEl) return;

  const drawingPrompts = [
    'Sketch a cozy rainy-day window',
    'Draw a blooming garden butterfly',
    'Doodle a dreamy night sky & moon',
    'Paint a colorful sunset beach',
    'Sketch your favorite dessert cup',
    'Draw a peaceful mountain lake',
    'Create a playful geometric pattern',
  ];

  const mandalaPrompts = [
    'Lotus Bloom in sunset pinks & golds',
    'Starburst in cool ocean blues',
    'Floral Lace in pastel lavender & mint',
    'Lotus Bloom with emerald & gold rings',
    'Starburst using warm autumn shades',
    'Floral Lace in classic berry & cream',
    'Rainbow petals — one color per ring',
  ];

  const makeupPrompts = [
    'Soft peach blush & glossy rose lips',
    'Shimmering gold eyeshadow & winged liner',
    'Lavender glam with berry lipstick',
    'Fresh natural glow & coral lips',
    'Bronze goddess eyes & nude lip',
    'Sky-blue pop of eyeshadow & pink blush',
    'Plum evening glam with classic liner',
  ];

  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now - start) / 86400000);

  dateEl.textContent = now.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  drawEl.textContent = drawingPrompts[dayOfYear % drawingPrompts.length];
  mandalaEl.textContent = mandalaPrompts[dayOfYear % mandalaPrompts.length];
  makeupEl.textContent = makeupPrompts[dayOfYear % makeupPrompts.length];
})();

// ============================================================
// 13. PROGRESS PAGE (Prompt 24)
// ============================================================
(function initProgressPage() {
  const profileLabel = document.getElementById('progress-profile-label');
  const totalSavedEl = document.getElementById('stat-total-saved');
  const totalCompletedEl = document.getElementById('stat-total-completed');
  const totalMoodsEl = document.getElementById('stat-total-moods');
  const grid = document.getElementById('progress-hobbies-grid');
  if (!grid || !totalSavedEl) return;

  const HOBBIES = [
    { type: 'drawing', name: '✏️ Drawing', activity: 'Drawing' },
    { type: 'mandala', name: '🌸 Mandala Art', activity: 'Mandala' },
    { type: 'makeup', name: '💄 Makeup Artist', activity: 'Makeup' },
  ];

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function completedKey(type) {
    return `creativeStudio_${getActiveProfile()}_completed_${type}`;
  }

  function bumpCompleted(type) {
    const count = Number(localStorage.getItem(completedKey(type)) || 0) + 1;
    localStorage.setItem(completedKey(type), String(count));
  }

  function renderProgress() {
    const activeId = getActiveProfile();
    const profileObj = getProfiles().find((p) => p.id === activeId);
    if (profileLabel) profileLabel.textContent = `Profile: ${profileObj ? profileObj.name : activeId}`;

    let totalSaved = 0;
    let totalCompleted = 0;
    let totalMoods = 0;
    grid.innerHTML = '';

    HOBBIES.forEach((h) => {
      const saved = readJSON(getGalleryKey(h.type), []).length;
      const completed = Number(localStorage.getItem(completedKey(h.type)) || 0);
      const mood = readJSON(`creativeStudio_${activeId}_mood_${h.type}`, { before: '', after: '' });
      const hasMood = mood.before || mood.after;
      if (hasMood) totalMoods += 1;

      totalSaved += saved;
      totalCompleted += completed;

      const card = document.createElement('div');
      card.className = 'hobby-progress-card';
      card.innerHTML = `
        <h3>${h.name}</h3>
        <div class="hobby-progress-row"><span>Saved Artworks</span><strong>${saved}</strong></div>
        <div class="hobby-progress-row"><span>Completed Quizzes</span><strong>${completed}</strong></div>
        <div class="hobby-progress-row"><span>Mood Before</span><strong>${mood.before || '—'}</strong></div>
        <div class="hobby-progress-row"><span>Mood After</span><strong>${mood.after || '—'}</strong></div>
      `;
      grid.appendChild(card);
    });

    totalSavedEl.textContent = String(totalSaved);
    totalCompletedEl.textContent = String(totalCompleted);
    totalMoodsEl.textContent = String(totalMoods);
  }

  document.addEventListener('activityCompleted', (e) => {
    const name = String(e.detail?.activity || '').toLowerCase();
    if (name.includes('mandala')) bumpCompleted('mandala');
    else if (name.includes('makeup')) bumpCompleted('makeup');
    else bumpCompleted('drawing');
    renderProgress();
  });

  document.querySelector('.tab[data-tab="progress"]')?.addEventListener('click', renderProgress);
  document.addEventListener('profileChanged', renderProgress);

  renderProgress();
})();

// ============================================================
// 14. TEACHER QUICK-TRY MODE (Prompt 25)
// ============================================================
(function initTeacherTry() {
  const btn = document.getElementById('teacher-try-btn');
  const profileSelect = document.getElementById('profile-select');
  if (!btn || !profileSelect) return;

  btn.addEventListener('click', () => {
    setActiveProfile('teacher');
    profileSelect.value = 'teacher';

    // Open Drawing tab with a fresh blank canvas so the teacher can start immediately
    const drawTab = document.querySelector('.tab[data-tab="drawing"]');
    drawTab?.click();
    document.getElementById('draw-new')?.click();

    const status = document.getElementById('draw-status');
    if (status) {
      status.textContent = 'Teacher mode: Draw → Save to Gallery → Quiz!';
    }
  });
})();

// ============================================================
// 15. EXTRA 6-QUESTION FEEDBACK QUIZZES (Prompt 28)
// ============================================================
(function initExtraQuizzes() {
  const modal = document.getElementById('extra-quiz-modal');
  const backdrop = document.getElementById('eq-modal-backdrop');
  const closeBtn = document.getElementById('eq-modal-close');
  const skipBtn = document.getElementById('eq-modal-skip');
  const form = document.getElementById('eq-modal-form');
  const titleEl = document.getElementById('eq-modal-title');
  const subEl = document.getElementById('eq-modal-sub');
  const questionsEl = document.getElementById('eq-questions-container');
  const thanksEl = document.getElementById('eq-modal-thanks');
  if (!modal || !form || !questionsEl) return;

  const QUIZZES = {
    room: {
      title: '🛏️ Dream Room Designer Quiz',
      sub: 'Tell us about your favorite room designs, colors & decor!',
      thanks: 'Lovely! Your Dream Room feedback is saved! 🛏️✨',
      questions: [
        { id: 'q1', text: '1. Which room style is your favorite?', opts: ['Cozy Aesthetic', 'Minimal Modern', 'Boho Chic', 'Pastel Dream'] },
        { id: 'q2', text: '2. Favorite color palette for your room?', opts: ['Soft Lavender', 'Warm Beige', 'Sky Blue', 'Blush Pink'] },
        { id: 'q3', text: '3. Favorite room decoration?', opts: ['Fairy Lights', 'Indoor Plants', 'Wall Posters', 'Fluffy Rugs'] },
        { id: 'q4', text: '4. Did you find designing easy to use?', opts: ['Super Easy', 'Mostly Easy', 'A Bit Tricky'] },
        { id: 'q5', text: '5. How did designing make you feel?', opts: ['Happy', 'Relaxed', 'Inspired', 'Creative'] },
        { id: 'q6', text: '6. Would you design another dream room?', opts: ['Yes, definitely!', 'Maybe later', 'Not sure'] },
      ],
    },
    garden: {
      title: '🌷 Garden Creator Quiz',
      sub: 'Share your favorite flowers, garden colors & experience!',
      thanks: 'Wonderful! Your Garden Creator feedback is saved! 🌷✨',
      questions: [
        { id: 'q1', text: '1. Favorite garden design style?', opts: ['Flower Meadow', 'Zen Corner', 'Cottage Garden', 'Balcony Oasis'] },
        { id: 'q2', text: '2. Favorite flower color theme?', opts: ['Sunflower Gold', 'Rose Pink', 'Lavender Purple', 'Rainbow Mix'] },
        { id: 'q3', text: '3. Favorite garden decoration?', opts: ['Fountain', 'Wooden Bench', 'Lanterns', 'Stone Path'] },
        { id: 'q4', text: '4. How relaxing was the activity?', opts: ['Very Relaxing', 'Somewhat', 'Neutral'] },
        { id: 'q5', text: '5. Was placing items easy and fun?', opts: ['Super Easy', 'Pretty Good', 'Needs Polish'] },
        { id: 'q6', text: '6. Would you create another garden?', opts: ['Yes, definitely!', 'Maybe later', 'Not sure'] },
      ],
    },
    pet: {
      title: '🐶 Cute Pet Creator Quiz',
      sub: 'Tell us about your favorite pet, colors & accessories!',
      thanks: 'Adorable! Your Cute Pet Creator feedback is saved! 🐶✨',
      questions: [
        { id: 'q1', text: '1. Favorite pet to design?', opts: ['Puppy', 'Kitten', 'Bunny', 'Hamster'] },
        { id: 'q2', text: '2. Favorite fur or theme color?', opts: ['Cream & Brown', 'Soft Grey', 'Golden', 'Pastel Fantasy'] },
        { id: 'q3', text: '3. Favorite cute accessory?', opts: ['Bow Tie', 'Flower Crown', 'Tiny Hat', 'Bell Collar'] },
        { id: 'q4', text: '4. How fun was customizing your pet?', opts: ['Loved It!', 'Pretty Fun', 'It Was Okay'] },
        { id: 'q5', text: '5. Did you find the controls easy?', opts: ['Super Easy', 'Mostly Easy', 'A Bit Tricky'] },
        { id: 'q6', text: '6. Would you make more cute pets?', opts: ['Yes, definitely!', 'Maybe later', 'Not sure'] },
      ],
    },
  };

  let currentKey = 'room';
  let answers = {};

  function storageKey(key) {
    return `creativeStudio_${getActiveProfile()}_extraQuiz_${key}`;
  }

  function readSaved(key) {
    try {
      const raw = localStorage.getItem(storageKey(key));
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function updateStatuses() {
    Object.keys(QUIZZES).forEach((key) => {
      const el = document.getElementById(`eq-status-${key}`);
      if (!el) return;
      const saved = readSaved(key);
      el.textContent = saved ? `Saved ✓ (${saved.date})` : 'Not submitted yet';
    });
  }

  function openQuiz(key) {
    const cfg = QUIZZES[key];
    if (!cfg) return;
    currentKey = key;
    const saved = readSaved(key);
    answers = saved ? { ...saved.answers } : {};

    titleEl.textContent = cfg.title;
    subEl.textContent = cfg.sub;
    thanksEl.hidden = true;
    thanksEl.textContent = '';
    questionsEl.innerHTML = '';

    cfg.questions.forEach((q) => {
      const group = document.createElement('div');
      group.className = 'control-group';

      const label = document.createElement('label');
      label.textContent = q.text;
      group.appendChild(label);

      const row = document.createElement('div');
      row.className = 'btn-row quiz-options';
      q.opts.forEach((opt) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip-btn';
        btn.textContent = opt;
        if (answers[q.id] === opt) btn.classList.add('active');
        btn.addEventListener('click', () => {
          answers[q.id] = opt;
          row.querySelectorAll('.chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
        });
        row.appendChild(btn);
      });

      group.appendChild(row);
      questionsEl.appendChild(group);
    });

    modal.hidden = false;
  }

  function closeQuiz() {
    modal.hidden = true;
  }

  document.querySelectorAll('[data-open-extra-quiz]').forEach((btn) => {
    btn.addEventListener('click', () => openQuiz(btn.dataset.openExtraQuiz));
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const cfg = QUIZZES[currentKey];
    if (Object.keys(answers).length === 0) {
      thanksEl.textContent = 'Please answer at least one question, or press Skip!';
      thanksEl.hidden = false;
      return;
    }
    const payload = {
      answers,
      date: new Date().toLocaleDateString(),
    };
    localStorage.setItem(storageKey(currentKey), JSON.stringify(payload));
    updateStatuses();
    thanksEl.textContent = cfg.thanks;
    thanksEl.hidden = false;
    setTimeout(() => {
      closeQuiz();
      document.dispatchEvent(new CustomEvent('activityCompleted', { detail: { activity: cfg.title } }));
    }, 1200);
  });

  closeBtn.addEventListener('click', closeQuiz);
  skipBtn.addEventListener('click', closeQuiz);
  backdrop.addEventListener('click', closeQuiz);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) closeQuiz();
  });
  document.addEventListener('profileChanged', updateStatuses);

  updateStatuses();
})();

// ============================================================
// 16. HUB NAVIGATION, JOURNAL & QUIZ PAGE LAUNCHERS (Prompt 29)
// ============================================================
(function initHubPages() {
  // Quick-jump buttons on Home & Hobbies pages
  document.addEventListener('click', (e) => {
    const goBtn = e.target.closest('[data-go-tab]');
    if (!goBtn) return;
    const target = goBtn.dataset.goTab;
    document.querySelector(`.tab[data-tab="${target}"]`)?.click();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // Separate quiz launcher buttons on the Quiz page
  document.getElementById('open-drawing-quiz-btn')?.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('drawingSaved'));
  });
  document.getElementById('open-mandala-quiz-btn')?.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('mandalaSaved'));
  });
  document.getElementById('open-makeup-quiz-btn')?.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('makeupSaved'));
  });

  // Creative Journal (saved separately per profile)
  const form = document.getElementById('journal-form');
  const titleInput = document.getElementById('journal-title');
  const textInput = document.getElementById('journal-text');
  const listEl = document.getElementById('journal-list');
  const countEl = document.getElementById('journal-count');
  if (!form || !listEl) return;

  function journalKey() {
    return `creativeStudio_${getActiveProfile()}_journal`;
  }

  function loadEntries() {
    try {
      const raw = localStorage.getItem(journalKey());
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveEntries(items) {
    localStorage.setItem(journalKey(), JSON.stringify(items));
  }

  function renderJournal() {
    const items = loadEntries();
    if (countEl) countEl.textContent = `${items.length} ${items.length === 1 ? 'entry' : 'entries'}`;
    listEl.innerHTML = '';

    if (items.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'gallery-empty';
      empty.textContent = 'No journal entries yet. Write about your creative session above!';
      listEl.appendChild(empty);
      return;
    }

    items.slice().reverse().forEach((entry) => {
      const card = document.createElement('div');
      card.className = 'journal-entry';

      const head = document.createElement('div');
      head.className = 'journal-entry-head';
      const title = document.createElement('strong');
      title.textContent = entry.title;
      const date = document.createElement('span');
      date.className = 'hint';
      date.style.margin = '0';
      date.textContent = entry.date;
      head.append(title, date);

      const body = document.createElement('p');
      body.style.fontSize = '0.92rem';
      body.style.color = 'var(--text)';
      body.textContent = entry.text;

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'chip-btn';
      delBtn.style.alignSelf = 'flex-end';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => {
        saveEntries(loadEntries().filter((e) => e.id !== entry.id));
        renderJournal();
      });

      card.append(head, body, delBtn);
      listEl.appendChild(card);
    });
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = titleInput.value.trim();
    const text = textInput.value.trim();
    if (!title || !text) return;
    const items = loadEntries();
    items.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      text,
      date: new Date().toLocaleString(),
    });
    saveEntries(items);
    titleInput.value = '';
    textInput.value = '';
    renderJournal();
  });

  document.querySelector('.tab[data-tab="journal"]')?.addEventListener('click', renderJournal);
  document.addEventListener('profileChanged', renderJournal);
  renderJournal();
})();

// ============================================================
// 17. 7-DAY CHALLENGE FOR ALL 6 HOBBIES
// ============================================================
(function initSevenDayChallenge() {
  const grid = document.getElementById('challenge7-grid');
  const overallEl = document.getElementById('challenge7-overall');
  if (!grid || !overallEl) return;

  const CHALLENGES = [
    {
      id: 'drawing',
      title: '✏️ Drawing',
      days: [
        'Day 1: Sketch a simple flower',
        'Day 2: Draw your favorite fruit',
        'Day 3: Doodle a cozy window',
        'Day 4: Create a night sky & moon',
        'Day 5: Sketch a butterfly',
        'Day 6: Try a sunset landscape',
        'Day 7: Free creative masterpiece',
      ],
    },
    {
      id: 'mandala',
      title: '🌸 Mandala Art',
      days: [
        'Day 1: Color Lotus in pink & gold',
        'Day 2: Try Starburst in cool blues',
        'Day 3: Floral Lace with pastels',
        'Day 4: Use only 3 matching colors',
        'Day 5: Rainbow ring mandala',
        'Day 6: Warm autumn shades',
        'Day 7: Your own dream palette',
      ],
    },
    {
      id: 'makeup',
      title: '💄 Makeup Artist',
      days: [
        'Day 1: Fresh natural everyday look',
        'Day 2: Soft peach blush & rose lip',
        'Day 3: Shimmer gold eyes & liner',
        'Day 4: Lavender fantasy glam',
        'Day 5: Bold classic red lip',
        'Day 6: Sky-blue pop eyeshadow',
        'Day 7: Party glam with shimmer',
      ],
    },
    {
      id: 'room',
      title: '🛏️ Dream Room Designer',
      days: [
        'Day 1: Pick a cozy color theme',
        'Day 2: Choose fairy lights & glow',
        'Day 3: Plan a reading corner',
        'Day 4: Add indoor plants',
        'Day 5: Pick rugs & soft pillows',
        'Day 6: Design wall art layout',
        'Day 7: Take the Room quiz!',
      ],
    },
    {
      id: 'garden',
      title: '🌷 Garden Creator',
      days: [
        'Day 1: Plan a flower meadow',
        'Day 2: Choose sunflower & rose colors',
        'Day 3: Add a peaceful stone path',
        'Day 4: Place a cozy wooden bench',
        'Day 5: Include a tiny fountain',
        'Day 6: Add glowing lanterns',
        'Day 7: Take the Garden quiz!',
      ],
    },
    {
      id: 'pet',
      title: '🐶 Cute Pet Creator',
      days: [
        'Day 1: Design a playful puppy',
        'Day 2: Imagine a fluffy kitten',
        'Day 3: Pick pastel fur colors',
        'Day 4: Add a cute bow tie',
        'Day 5: Try a flower crown',
        'Day 6: Style a tiny hat & collar',
        'Day 7: Take the Cute Pet quiz!',
      ],
    },
  ];

  function storageKey() {
    return `creativeStudio_${getActiveProfile()}_sevenDayChallenge`;
  }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(storageKey());
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveProgress(data) {
    localStorage.setItem(storageKey(), JSON.stringify(data));
  }

  function render() {
    const data = loadProgress();
    grid.innerHTML = '';
    let totalDone = 0;

    CHALLENGES.forEach((hobby) => {
      const checkedMap = data[hobby.id] || {};
      let hobbyDone = 0;

      const card = document.createElement('div');
      card.className = 'challenge7-card';

      const head = document.createElement('div');
      head.className = 'challenge7-card-head';
      const title = document.createElement('h4');
      title.textContent = hobby.title;
      const badge = document.createElement('span');
      badge.className = 'stage-status';
      head.append(title, badge);

      const list = document.createElement('div');
      list.className = 'challenge7-days';

      hobby.days.forEach((text, idx) => {
        const isDone = Boolean(checkedMap[idx]);
        if (isDone) {
          hobbyDone += 1;
          totalDone += 1;
        }
        const label = document.createElement('label');
        label.className = 'challenge7-day' + (isDone ? ' done' : '');

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = isDone;
        cb.addEventListener('change', () => {
          const fresh = loadProgress();
          if (!fresh[hobby.id]) fresh[hobby.id] = {};
          fresh[hobby.id][idx] = cb.checked;
          saveProgress(fresh);
          render();
        });

        const span = document.createElement('span');
        span.textContent = text;

        label.append(cb, span);
        list.appendChild(label);
      });

      badge.textContent = `${hobbyDone} / 7`;
      card.append(head, list);
      grid.appendChild(card);
    });

    overallEl.textContent = `${totalDone} / 42 completed`;
  }

  document.addEventListener('profileChanged', render);
  render();
})();

// ============================================================
// 18. HOBBY DETAIL MODAL: 7-DAY CHALLENGE + STARTER LIST
// ============================================================
(function initHobbyDetailModal() {
  const modal = document.getElementById('hobby-detail-modal');
  const backdrop = document.getElementById('hd-backdrop');
  const closeBtn = document.getElementById('hd-close');
  const doneBtn = document.getElementById('hd-done');
  const startBtn = document.getElementById('hd-start');
  const titleEl = document.getElementById('hd-title');
  const badgeEl = document.getElementById('hd-day-badge');
  const daysEl = document.getElementById('hd-days');
  const starterEl = document.getElementById('hd-starter');
  if (!modal || !daysEl || !starterEl) return;

  const DATA = {
    drawing: {
      title: '✏️ Drawing',
      tab: 'drawing',
      days: [
        'Day 1: Sketch a simple flower',
        'Day 2: Draw your favorite fruit',
        'Day 3: Doodle a cozy window',
        'Day 4: Create a night sky & moon',
        'Day 5: Sketch a butterfly',
        'Day 6: Try a sunset landscape',
        'Day 7: Free creative masterpiece',
      ],
      starter: [
        'Drawing Pencil — Rs 5',
        'Eraser — Rs 5',
        'Sharpener — Rs 5',
        'Sketchbook (A4) — Rs 60',
        'Color Pencils (12 shades) — Rs 80',
        'Black Outline Pen — Rs 15',
      ],
    },
    mandala: {
      title: '🌸 Mandala Art',
      tab: 'mandala',
      days: [
        'Day 1: Color Lotus in pink & gold',
        'Day 2: Try Starburst in cool blues',
        'Day 3: Floral Lace with pastels',
        'Day 4: Use only 3 matching colors',
        'Day 5: Rainbow ring mandala',
        'Day 6: Warm autumn shades',
        'Day 7: Your own dream palette',
      ],
      starter: [
        'Fine Tip Black Pen (0.5mm) — Rs 25',
        'Drawing Compass — Rs 45',
        'Scale / Ruler — Rs 15',
        'Mandala Coloring Book / Sheet — Rs 50',
        'Gel Pens / Sketch Pens (12 pack) — Rs 90',
        'Eraser — Rs 5',
      ],
    },
    makeup: {
      title: '💄 Makeup Artist',
      tab: 'makeup',
      days: [
        'Day 1: Fresh natural everyday look',
        'Day 2: Soft peach blush & rose lip',
        'Day 3: Shimmer gold eyes & liner',
        'Day 4: Lavender fantasy glam',
        'Day 5: Bold classic red lip',
        'Day 6: Sky-blue pop eyeshadow',
        'Day 7: Party glam with shimmer',
      ],
      starter: [
        'Lip Gloss / Lipstick — Rs 120',
        'Mini Eyeshadow Palette — Rs 180',
        'Blush Compact — Rs 150',
        'Kajal / Eyeliner Pencil — Rs 60',
        'Makeup Brush Set — Rs 200',
        'Compact Mirror — Rs 80',
      ],
    },
    room: {
      title: '🛏️ Dream Room Designer',
      quiz: 'room',
      days: [
        'Day 1: Pick a cozy color theme',
        'Day 2: Choose fairy lights & glow',
        'Day 3: Plan a reading corner',
        'Day 4: Add indoor plants',
        'Day 5: Pick rugs & soft pillows',
        'Day 6: Design wall art layout',
        'Day 7: Take the Room quiz!',
      ],
      starter: [
        'Color Chart Paper — Rs 10',
        'Sketch Pencil — Rs 5',
        'Fairy Lights (LED string) — Rs 120',
        'Wall Stickers / Posters — Rs 90',
        'Small Indoor Plant Pot — Rs 150',
        'Decorative Washi Tape — Rs 40',
      ],
    },
    garden: {
      title: '🌷 Garden Creator',
      quiz: 'garden',
      days: [
        'Day 1: Plan a flower meadow',
        'Day 2: Choose sunflower & rose colors',
        'Day 3: Add a peaceful stone path',
        'Day 4: Place a cozy wooden bench',
        'Day 5: Include a tiny fountain',
        'Day 6: Add glowing lanterns',
        'Day 7: Take the Garden quiz!',
      ],
      starter: [
        'Flower Seed Packet — Rs 30',
        'Small Ceramic Pot — Rs 80',
        'Gardening Soil Bag — Rs 50',
        'Mini Watering Can — Rs 120',
        'Decorative Pebbles — Rs 40',
        'Plant Name Tags — Rs 25',
      ],
    },
    pet: {
      title: '🐶 Cute Pet Creator',
      quiz: 'pet',
      days: [
        'Day 1: Design a playful puppy',
        'Day 2: Imagine a fluffy kitten',
        'Day 3: Pick pastel fur colors',
        'Day 4: Add a cute bow tie',
        'Day 5: Try a flower crown',
        'Day 6: Style a tiny hat & collar',
        'Day 7: Take the Cute Pet quiz!',
      ],
      starter: [
        'Drawing Pencil — Rs 5',
        'Pastel Color Pencils — Rs 80',
        'Craft Paper Sheet — Rs 10',
        'Cute Ribbon / Bow — Rs 20',
        'Mini Sticker Pack — Rs 30',
        'Glue Stick — Rs 25',
      ],
    },
  };

  let activeKey = 'drawing';

  function storageKey() {
    return `creativeStudio_${getActiveProfile()}_sevenDayChallenge`;
  }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(storageKey());
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveProgress(data) {
    localStorage.setItem(storageKey(), JSON.stringify(data));
  }

  function renderModal(key) {
    const cfg = DATA[key];
    if (!cfg) return;
    activeKey = key;
    titleEl.textContent = cfg.title;

    const allData = loadProgress();
    const checkedMap = allData[key] || {};
    let doneCount = 0;

    daysEl.innerHTML = '';
    cfg.days.forEach((text, idx) => {
      const isDone = Boolean(checkedMap[idx]);
      if (isDone) doneCount += 1;
      const label = document.createElement('label');
      label.className = 'challenge7-day' + (isDone ? ' done' : '');

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = isDone;
      cb.addEventListener('change', () => {
        const fresh = loadProgress();
        if (!fresh[key]) fresh[key] = {};
        fresh[key][idx] = cb.checked;
        saveProgress(fresh);
        renderModal(key);
        document.dispatchEvent(new CustomEvent('profileChanged'));
      });

      const span = document.createElement('span');
      span.textContent = text;
      label.append(cb, span);
      daysEl.appendChild(label);
    });

    badgeEl.textContent = `${doneCount} / 7`;

    starterEl.innerHTML = '';
    cfg.starter.forEach((item) => {
      const li = document.createElement('li');
      li.textContent = `• ${item}`;
      starterEl.appendChild(li);
    });

    startBtn.textContent = cfg.tab ? 'Start Activity →' : 'Take 6-Q Quiz →';
    modal.hidden = false;
  }

  function closeModal() {
    modal.hidden = true;
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-open-hobby-detail]');
    if (btn) renderModal(btn.dataset.openHobbyDetail);
  });

  startBtn.addEventListener('click', () => {
    const cfg = DATA[activeKey];
    closeModal();
    if (!cfg) return;
    if (cfg.tab) {
      document.querySelector(`.tab[data-tab="${cfg.tab}"]`)?.click();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (cfg.quiz) {
      document.querySelector(`[data-open-extra-quiz="${cfg.quiz}"]`)?.click();
    }
  });

  closeBtn.addEventListener('click', closeModal);
  doneBtn.addEventListener('click', closeModal);
  backdrop.addEventListener('click', closeModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) closeModal();
  });
})();

// ============================================================
// 12. DAILY NEW DESIGNS CHALLENGE (Prompt 23)
// ============================================================
(function initDailyChallenge() {
  const dateEl = document.getElementById('daily-date');
  const drawEl = document.getElementById('daily-drawing-prompt');
  const mandalaEl = document.getElementById('daily-mandala-prompt');
  const makeupEl = document.getElementById('daily-makeup-prompt');
  if (!dateEl || !drawEl || !mandalaEl || !makeupEl) return;

  const drawingPrompts = [
    'Sketch a cozy rainy-day window',
    'Draw a blooming garden butterfly',
    'Doodle a dreamy night sky & moon',
    'Paint a colorful sunset beach',
    'Sketch your favorite dessert cup',
    'Draw a peaceful mountain lake',
    'Create a playful geometric pattern',
  ];

  const mandalaPrompts = [
    'Lotus Bloom in sunset pinks & golds',
    'Starburst in cool ocean blues',
    'Floral Lace in pastel lavender & mint',
    'Lotus Bloom with emerald & gold rings',
    'Starburst using warm autumn shades',
    'Floral Lace in classic berry & cream',
    'Rainbow petals — one color per ring',
  ];

  const makeupPrompts = [
    'Soft peach blush & glossy rose lips',
    'Shimmering gold eyeshadow & winged liner',
    'Lavender glam with berry lipstick',
    'Fresh natural glow & coral lips',
    'Bronze goddess eyes & nude lip',
    'Sky-blue pop of eyeshadow & pink blush',
    'Plum evening glam with classic liner',
  ];

  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now - start) / 86400000);

  dateEl.textContent = now.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  drawEl.textContent = drawingPrompts[dayOfYear % drawingPrompts.length];
  mandalaEl.textContent = mandalaPrompts[dayOfYear % mandalaPrompts.length];
  makeupEl.textContent = makeupPrompts[dayOfYear % makeupPrompts.length];
})();

// ============================================================
// 13. PROGRESS PAGE (Prompt 24)
// ============================================================
(function initProgressPage() {
  const profileLabel = document.getElementById('progress-profile-label');
  const totalSavedEl = document.getElementById('stat-total-saved');
  const totalCompletedEl = document.getElementById('stat-total-completed');
  const totalMoodsEl = document.getElementById('stat-total-moods');
  const grid = document.getElementById('progress-hobbies-grid');
  if (!grid || !totalSavedEl) return;

  const HOBBIES = [
    { type: 'drawing', name: '✏️ Drawing', activity: 'Drawing' },
    { type: 'mandala', name: '🌸 Mandala Art', activity: 'Mandala' },
    { type: 'makeup', name: '💄 Makeup Artist', activity: 'Makeup' },
  ];

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function completedKey(type) {
    return `creativeStudio_${getActiveProfile()}_completed_${type}`;
  }

  function bumpCompleted(type) {
    const count = Number(localStorage.getItem(completedKey(type)) || 0) + 1;
    localStorage.setItem(completedKey(type), String(count));
  }

  function renderProgress() {
    const activeId = getActiveProfile();
    const profileObj = getProfiles().find((p) => p.id === activeId);
    if (profileLabel) profileLabel.textContent = `Profile: ${profileObj ? profileObj.name : activeId}`;

    let totalSaved = 0;
    let totalCompleted = 0;
    let totalMoods = 0;
    grid.innerHTML = '';

    HOBBIES.forEach((h) => {
      const saved = readJSON(getGalleryKey(h.type), []).length;
      const completed = Number(localStorage.getItem(completedKey(h.type)) || 0);
      const mood = readJSON(`creativeStudio_${activeId}_mood_${h.type}`, { before: '', after: '' });
      const hasMood = mood.before || mood.after;
      if (hasMood) totalMoods += 1;

      totalSaved += saved;
      totalCompleted += completed;

      const card = document.createElement('div');
      card.className = 'hobby-progress-card';
      card.innerHTML = `
        <h3>${h.name}</h3>
        <div class="hobby-progress-row"><span>Saved Artworks</span><strong>${saved}</strong></div>
        <div class="hobby-progress-row"><span>Completed Quizzes</span><strong>${completed}</strong></div>
        <div class="hobby-progress-row"><span>Mood Before</span><strong>${mood.before || '—'}</strong></div>
        <div class="hobby-progress-row"><span>Mood After</span><strong>${mood.after || '—'}</strong></div>
      `;
      grid.appendChild(card);
    });

    totalSavedEl.textContent = String(totalSaved);
    totalCompletedEl.textContent = String(totalCompleted);
    totalMoodsEl.textContent = String(totalMoods);
  }

  document.addEventListener('activityCompleted', (e) => {
    const name = String(e.detail?.activity || '').toLowerCase();
    if (name.includes('mandala')) bumpCompleted('mandala');
    else if (name.includes('makeup')) bumpCompleted('makeup');
    else bumpCompleted('drawing');
    renderProgress();
  });

  document.querySelector('.tab[data-tab="progress"]')?.addEventListener('click', renderProgress);
  document.addEventListener('profileChanged', renderProgress);

  renderProgress();
})();

// ============================================================
// 14. TEACHER QUICK-TRY MODE (Prompt 25)
// ============================================================
(function initTeacherTry() {
  const btn = document.getElementById('teacher-try-btn');
  const profileSelect = document.getElementById('profile-select');
  if (!btn || !profileSelect) return;

  btn.addEventListener('click', () => {
    setActiveProfile('teacher');
    profileSelect.value = 'teacher';

    // Open Drawing tab with a fresh blank canvas so the teacher can start immediately
    const drawTab = document.querySelector('.tab[data-tab="drawing"]');
    drawTab?.click();
    document.getElementById('draw-new')?.click();

    const status = document.getElementById('draw-status');
    if (status) {
      status.textContent = 'Teacher mode: Draw → Save to Gallery → Quiz!';
    }
  });
})();

// ============================================================
// 15. EXTRA 6-QUESTION FEEDBACK QUIZZES (Prompt 28)
// ============================================================
(function initExtraQuizzes() {
  const modal = document.getElementById('extra-quiz-modal');
  const backdrop = document.getElementById('eq-modal-backdrop');
  const closeBtn = document.getElementById('eq-modal-close');
  const skipBtn = document.getElementById('eq-modal-skip');
  const form = document.getElementById('eq-modal-form');
  const titleEl = document.getElementById('eq-modal-title');
  const subEl = document.getElementById('eq-modal-sub');
  const questionsEl = document.getElementById('eq-questions-container');
  const thanksEl = document.getElementById('eq-modal-thanks');
  if (!modal || !form || !questionsEl) return;

  const QUIZZES = {
    room: {
      title: '🛏️ Dream Room Designer Quiz',
      sub: 'Tell us about your favorite room designs, colors & decor!',
      thanks: 'Lovely! Your Dream Room feedback is saved! 🛏️✨',
      questions: [
        { id: 'q1', text: '1. Which room style is your favorite?', opts: ['Cozy Aesthetic', 'Minimal Modern', 'Boho Chic', 'Pastel Dream'] },
        { id: 'q2', text: '2. Favorite color palette for your room?', opts: ['Soft Lavender', 'Warm Beige', 'Sky Blue', 'Blush Pink'] },
        { id: 'q3', text: '3. Favorite room decoration?', opts: ['Fairy Lights', 'Indoor Plants', 'Wall Posters', 'Fluffy Rugs'] },
        { id: 'q4', text: '4. Did you find designing easy to use?', opts: ['Super Easy', 'Mostly Easy', 'A Bit Tricky'] },
        { id: 'q5', text: '5. How did designing make you feel?', opts: ['Happy', 'Relaxed', 'Inspired', 'Creative'] },
        { id: 'q6', text: '6. Would you design another dream room?', opts: ['Yes, definitely!', 'Maybe later', 'Not sure'] },
      ],
    },
    garden: {
      title: '🌷 Garden Creator Quiz',
      sub: 'Share your favorite flowers, garden colors & experience!',
      thanks: 'Wonderful! Your Garden Creator feedback is saved! 🌷✨',
      questions: [
        { id: 'q1', text: '1. Favorite garden design style?', opts: ['Flower Meadow', 'Zen Corner', 'Cottage Garden', 'Balcony Oasis'] },
        { id: 'q2', text: '2. Favorite flower color theme?', opts: ['Sunflower Gold', 'Rose Pink', 'Lavender Purple', 'Rainbow Mix'] },
        { id: 'q3', text: '3. Favorite garden decoration?', opts: ['Fountain', 'Wooden Bench', 'Lanterns', 'Stone Path'] },
        { id: 'q4', text: '4. How relaxing was the activity?', opts: ['Very Relaxing', 'Somewhat', 'Neutral'] },
        { id: 'q5', text: '5. Was placing items easy and fun?', opts: ['Super Easy', 'Pretty Good', 'Needs Polish'] },
        { id: 'q6', text: '6. Would you create another garden?', opts: ['Yes, definitely!', 'Maybe later', 'Not sure'] },
      ],
    },
    pet: {
      title: '🐶 Cute Pet Creator Quiz',
      sub: 'Tell us about your favorite pet, colors & accessories!',
      thanks: 'Adorable! Your Cute Pet Creator feedback is saved! 🐶✨',
      questions: [
        { id: 'q1', text: '1. Favorite pet to design?', opts: ['Puppy', 'Kitten', 'Bunny', 'Hamster'] },
        { id: 'q2', text: '2. Favorite fur or theme color?', opts: ['Cream & Brown', 'Soft Grey', 'Golden', 'Pastel Fantasy'] },
        { id: 'q3', text: '3. Favorite cute accessory?', opts: ['Bow Tie', 'Flower Crown', 'Tiny Hat', 'Bell Collar'] },
        { id: 'q4', text: '4. How fun was customizing your pet?', opts: ['Loved It!', 'Pretty Fun', 'It Was Okay'] },
        { id: 'q5', text: '5. Did you find the controls easy?', opts: ['Super Easy', 'Mostly Easy', 'A Bit Tricky'] },
        { id: 'q6', text: '6. Would you make more cute pets?', opts: ['Yes, definitely!', 'Maybe later', 'Not sure'] },
      ],
    },
  };

  let currentKey = 'room';
  let answers = {};

  function storageKey(key) {
    return `creativeStudio_${getActiveProfile()}_extraQuiz_${key}`;
  }

  function readSaved(key) {
    try {
      const raw = localStorage.getItem(storageKey(key));
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function updateStatuses() {
    Object.keys(QUIZZES).forEach((key) => {
      const el = document.getElementById(`eq-status-${key}`);
      if (!el) return;
      const saved = readSaved(key);
      el.textContent = saved ? `Saved ✓ (${saved.date})` : 'Not submitted yet';
    });
  }

  function openQuiz(key) {
    const cfg = QUIZZES[key];
    if (!cfg) return;
    currentKey = key;
    const saved = readSaved(key);
    answers = saved ? { ...saved.answers } : {};

    titleEl.textContent = cfg.title;
    subEl.textContent = cfg.sub;
    thanksEl.hidden = true;
    thanksEl.textContent = '';
    questionsEl.innerHTML = '';

    cfg.questions.forEach((q) => {
      const group = document.createElement('div');
      group.className = 'control-group';

      const label = document.createElement('label');
      label.textContent = q.text;
      group.appendChild(label);

      const row = document.createElement('div');
      row.className = 'btn-row quiz-options';
      q.opts.forEach((opt) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip-btn';
        btn.textContent = opt;
        if (answers[q.id] === opt) btn.classList.add('active');
        btn.addEventListener('click', () => {
          answers[q.id] = opt;
          row.querySelectorAll('.chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
        });
        row.appendChild(btn);
      });

      group.appendChild(row);
      questionsEl.appendChild(group);
    });

    modal.hidden = false;
  }

  function closeQuiz() {
    modal.hidden = true;
  }

  document.querySelectorAll('[data-open-extra-quiz]').forEach((btn) => {
    btn.addEventListener('click', () => openQuiz(btn.dataset.openExtraQuiz));
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const cfg = QUIZZES[currentKey];
    if (Object.keys(answers).length === 0) {
      thanksEl.textContent = 'Please answer at least one question, or press Skip!';
      thanksEl.hidden = false;
      return;
    }
    const payload = {
      answers,
      date: new Date().toLocaleDateString(),
    };
    localStorage.setItem(storageKey(currentKey), JSON.stringify(payload));
    updateStatuses();
    thanksEl.textContent = cfg.thanks;
    thanksEl.hidden = false;
    setTimeout(() => {
      closeQuiz();
      document.dispatchEvent(new CustomEvent('activityCompleted', { detail: { activity: cfg.title } }));
    }, 1200);
  });

  closeBtn.addEventListener('click', closeQuiz);
  skipBtn.addEventListener('click', closeQuiz);
  backdrop.addEventListener('click', closeQuiz);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) closeQuiz();
  });
  document.addEventListener('profileChanged', updateStatuses);

  updateStatuses();
})();

// ============================================================
// 16. HUB NAVIGATION, JOURNAL & QUIZ PAGE LAUNCHERS (Prompt 29)
// ============================================================
(function initHubPages() {
  // Quick-jump buttons on Home & Hobbies pages
  document.addEventListener('click', (e) => {
    const goBtn = e.target.closest('[data-go-tab]');
    if (!goBtn) return;
    const target = goBtn.dataset.goTab;
    document.querySelector(`.tab[data-tab="${target}"]`)?.click();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // Separate quiz launcher buttons on the Quiz page
  document.getElementById('open-drawing-quiz-btn')?.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('drawingSaved'));
  });
  document.getElementById('open-mandala-quiz-btn')?.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('mandalaSaved'));
  });
  document.getElementById('open-makeup-quiz-btn')?.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('makeupSaved'));
  });

  // Creative Journal (saved separately per profile)
  const form = document.getElementById('journal-form');
  const titleInput = document.getElementById('journal-title');
  const textInput = document.getElementById('journal-text');
  const listEl = document.getElementById('journal-list');
  const countEl = document.getElementById('journal-count');
  if (!form || !listEl) return;

  function journalKey() {
    return `creativeStudio_${getActiveProfile()}_journal`;
  }

  function loadEntries() {
    try {
      const raw = localStorage.getItem(journalKey());
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveEntries(items) {
    localStorage.setItem(journalKey(), JSON.stringify(items));
  }

  function renderJournal() {
    const items = loadEntries();
    if (countEl) countEl.textContent = `${items.length} ${items.length === 1 ? 'entry' : 'entries'}`;
    listEl.innerHTML = '';

    if (items.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'gallery-empty';
      empty.textContent = 'No journal entries yet. Write about your creative session above!';
      listEl.appendChild(empty);
      return;
    }

    items.slice().reverse().forEach((entry) => {
      const card = document.createElement('div');
      card.className = 'journal-entry';

      const head = document.createElement('div');
      head.className = 'journal-entry-head';
      const title = document.createElement('strong');
      title.textContent = entry.title;
      const date = document.createElement('span');
      date.className = 'hint';
      date.style.margin = '0';
      date.textContent = entry.date;
      head.append(title, date);

      const body = document.createElement('p');
      body.style.fontSize = '0.92rem';
      body.style.color = 'var(--text)';
      body.textContent = entry.text;

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'chip-btn';
      delBtn.style.alignSelf = 'flex-end';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => {
        saveEntries(loadEntries().filter((e) => e.id !== entry.id));
        renderJournal();
      });

      card.append(head, body, delBtn);
      listEl.appendChild(card);
    });
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = titleInput.value.trim();
    const text = textInput.value.trim();
    if (!title || !text) return;
    const items = loadEntries();
    items.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      text,
      date: new Date().toLocaleString(),
    });
    saveEntries(items);
    titleInput.value = '';
    textInput.value = '';
    renderJournal();
  });

  document.querySelector('.tab[data-tab="journal"]')?.addEventListener('click', renderJournal);
  document.addEventListener('profileChanged', renderJournal);
  renderJournal();
})();

// ============================================================
// 17. 7-DAY CHALLENGE FOR ALL 6 HOBBIES
// ============================================================
(function initSevenDayChallenge() {
  const grid = document.getElementById('challenge7-grid');
  const overallEl = document.getElementById('challenge7-overall');
  if (!grid || !overallEl) return;

  const CHALLENGES = [
    {
      id: 'drawing',
      title: '✏️ Drawing',
      days: [
        'Day 1: Sketch a simple flower',
        'Day 2: Draw your favorite fruit',
        'Day 3: Doodle a cozy window',
        'Day 4: Create a night sky & moon',
        'Day 5: Sketch a butterfly',
        'Day 6: Try a sunset landscape',
        'Day 7: Free creative masterpiece',
      ],
    },
    {
      id: 'mandala',
      title: '🌸 Mandala Art',
      days: [
        'Day 1: Color Lotus in pink & gold',
        'Day 2: Try Starburst in cool blues',
        'Day 3: Floral Lace with pastels',
        'Day 4: Use only 3 matching colors',
        'Day 5: Rainbow ring mandala',
        'Day 6: Warm autumn shades',
        'Day 7: Your own dream palette',
      ],
    },
    {
      id: 'makeup',
      title: '💄 Makeup Artist',
      days: [
        'Day 1: Fresh natural everyday look',
        'Day 2: Soft peach blush & rose lip',
        'Day 3: Shimmer gold eyes & liner',
        'Day 4: Lavender fantasy glam',
        'Day 5: Bold classic red lip',
        'Day 6: Sky-blue pop eyeshadow',
        'Day 7: Party glam with shimmer',
      ],
    },
    {
      id: 'room',
      title: '🛏️ Dream Room Designer',
      days: [
        'Day 1: Pick a cozy color theme',
        'Day 2: Choose fairy lights & glow',
        'Day 3: Plan a reading corner',
        'Day 4: Add indoor plants',
        'Day 5: Pick rugs & soft pillows',
        'Day 6: Design wall art layout',
        'Day 7: Take the Room quiz!',
      ],
    },
    {
      id: 'garden',
      title: '🌷 Garden Creator',
      days: [
        'Day 1: Plan a flower meadow',
        'Day 2: Choose sunflower & rose colors',
        'Day 3: Add a peaceful stone path',
        'Day 4: Place a cozy wooden bench',
        'Day 5: Include a tiny fountain',
        'Day 6: Add glowing lanterns',
        'Day 7: Take the Garden quiz!',
      ],
    },
    {
      id: 'pet',
      title: '🐶 Cute Pet Creator',
      days: [
        'Day 1: Design a playful puppy',
        'Day 2: Imagine a fluffy kitten',
        'Day 3: Pick pastel fur colors',
        'Day 4: Add a cute bow tie',
        'Day 5: Try a flower crown',
        'Day 6: Style a tiny hat & collar',
        'Day 7: Take the Cute Pet quiz!',
      ],
    },
  ];

  function storageKey() {
    return `creativeStudio_${getActiveProfile()}_sevenDayChallenge`;
  }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(storageKey());
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveProgress(data) {
    localStorage.setItem(storageKey(), JSON.stringify(data));
  }

  function render() {
    const data = loadProgress();
    grid.innerHTML = '';
    let totalDone = 0;

    CHALLENGES.forEach((hobby) => {
      const checkedMap = data[hobby.id] || {};
      let hobbyDone = 0;

      const card = document.createElement('div');
      card.className = 'challenge7-card';

      const head = document.createElement('div');
      head.className = 'challenge7-card-head';
      const title = document.createElement('h4');
      title.textContent = hobby.title;
      const badge = document.createElement('span');
      badge.className = 'stage-status';
      head.append(title, badge);

      const list = document.createElement('div');
      list.className = 'challenge7-days';

      hobby.days.forEach((text, idx) => {
        const isDone = Boolean(checkedMap[idx]);
        if (isDone) {
          hobbyDone += 1;
          totalDone += 1;
        }
        const label = document.createElement('label');
        label.className = 'challenge7-day' + (isDone ? ' done' : '');

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = isDone;
        cb.addEventListener('change', () => {
          const fresh = loadProgress();
          if (!fresh[hobby.id]) fresh[hobby.id] = {};
          fresh[hobby.id][idx] = cb.checked;
          saveProgress(fresh);
          render();
        });

        const span = document.createElement('span');
        span.textContent = text;

        label.append(cb, span);
        list.appendChild(label);
      });

      badge.textContent = `${hobbyDone} / 7`;
      card.append(head, list);
      grid.appendChild(card);
    });

    overallEl.textContent = `${totalDone} / 42 completed`;
  }

  document.addEventListener('profileChanged', render);
  render();
})();

// ============================================================
// 18. HOBBY DETAIL MODAL: 7-DAY CHALLENGE + STARTER LIST
// ============================================================
(function initHobbyDetailModal() {
  const modal = document.getElementById('hobby-detail-modal');
  const backdrop = document.getElementById('hd-backdrop');
  const closeBtn = document.getElementById('hd-close');
  const doneBtn = document.getElementById('hd-done');
  const startBtn = document.getElementById('hd-start');
  const titleEl = document.getElementById('hd-title');
  const badgeEl = document.getElementById('hd-day-badge');
  const daysEl = document.getElementById('hd-days');
  const starterEl = document.getElementById('hd-starter');
  if (!modal || !daysEl || !starterEl) return;

  const DATA = {
    drawing: {
      title: '✏️ Drawing',
      tab: 'drawing',
      days: [
        'Day 1: Sketch a simple flower',
        'Day 2: Draw your favorite fruit',
        'Day 3: Doodle a cozy window',
        'Day 4: Create a night sky & moon',
        'Day 5: Sketch a butterfly',
        'Day 6: Try a sunset landscape',
        'Day 7: Free creative masterpiece',
      ],
      starter: [
        'Drawing Pencil — Rs 5',
        'Eraser — Rs 5',
        'Sharpener — Rs 5',
        'Sketchbook (A4) — Rs 60',
        'Color Pencils (12 shades) — Rs 80',
        'Black Outline Pen — Rs 15',
      ],
    },
    mandala: {
      title: '🌸 Mandala Art',
      tab: 'mandala',
      days: [
        'Day 1: Color Lotus in pink & gold',
        'Day 2: Try Starburst in cool blues',
        'Day 3: Floral Lace with pastels',
        'Day 4: Use only 3 matching colors',
        'Day 5: Rainbow ring mandala',
        'Day 6: Warm autumn shades',
        'Day 7: Your own dream palette',
      ],
      starter: [
        'Fine Tip Black Pen (0.5mm) — Rs 25',
        'Drawing Compass — Rs 45',
        'Scale / Ruler — Rs 15',
        'Mandala Coloring Book / Sheet — Rs 50',
        'Gel Pens / Sketch Pens (12 pack) — Rs 90',
        'Eraser — Rs 5',
      ],
    },
    makeup: {
      title: '💄 Makeup Artist',
      tab: 'makeup',
      days: [
        'Day 1: Fresh natural everyday look',
        'Day 2: Soft peach blush & rose lip',
        'Day 3: Shimmer gold eyes & liner',
        'Day 4: Lavender fantasy glam',
        'Day 5: Bold classic red lip',
        'Day 6: Sky-blue pop eyeshadow',
        'Day 7: Party glam with shimmer',
      ],
      starter: [
        'Lip Gloss / Lipstick — Rs 120',
        'Mini Eyeshadow Palette — Rs 180',
        'Blush Compact — Rs 150',
        'Kajal / Eyeliner Pencil — Rs 60',
        'Makeup Brush Set — Rs 200',
        'Compact Mirror — Rs 80',
      ],
    },
    room: {
      title: '🛏️ Dream Room Designer',
      quiz: 'room',
      days: [
        'Day 1: Pick a cozy color theme',
        'Day 2: Choose fairy lights & glow',
        'Day 3: Plan a reading corner',
        'Day 4: Add indoor plants',
        'Day 5: Pick rugs & soft pillows',
        'Day 6: Design wall art layout',
        'Day 7: Take the Room quiz!',
      ],
      starter: [
        'Color Chart Paper — Rs 10',
        'Sketch Pencil — Rs 5',
        'Fairy Lights (LED string) — Rs 120',
        'Wall Stickers / Posters — Rs 90',
        'Small Indoor Plant Pot — Rs 150',
        'Decorative Washi Tape — Rs 40',
      ],
    },
    garden: {
      title: '🌷 Garden Creator',
      quiz: 'garden',
      days: [
        'Day 1: Plan a flower meadow',
        'Day 2: Choose sunflower & rose colors',
        'Day 3: Add a peaceful stone path',
        'Day 4: Place a cozy wooden bench',
        'Day 5: Include a tiny fountain',
        'Day 6: Add glowing lanterns',
        'Day 7: Take the Garden quiz!',
      ],
      starter: [
        'Flower Seed Packet — Rs 30',
        'Small Ceramic Pot — Rs 80',
        'Gardening Soil Bag — Rs 50',
        'Mini Watering Can — Rs 120',
        'Decorative Pebbles — Rs 40',
        'Plant Name Tags — Rs 25',
      ],
    },
    pet: {
      title: '🐶 Cute Pet Creator',
      quiz: 'pet',
      days: [
        'Day 1: Design a playful puppy',
        'Day 2: Imagine a fluffy kitten',
        'Day 3: Pick pastel fur colors',
        'Day 4: Add a cute bow tie',
        'Day 5: Try a flower crown',
        'Day 6: Style a tiny hat & collar',
        'Day 7: Take the Cute Pet quiz!',
      ],
      starter: [
        'Drawing Pencil — Rs 5',
        'Pastel Color Pencils — Rs 80',
        'Craft Paper Sheet — Rs 10',
        'Cute Ribbon / Bow — Rs 20',
        'Mini Sticker Pack — Rs 30',
        'Glue Stick — Rs 25',
      ],
    },
  };

  let activeKey = 'drawing';

  function storageKey() {
    return `creativeStudio_${getActiveProfile()}_sevenDayChallenge`;
  }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(storageKey());
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveProgress(data) {
    localStorage.setItem(storageKey(), JSON.stringify(data));
  }

  function renderModal(key) {
    const cfg = DATA[key];
    if (!cfg) return;
    activeKey = key;
    titleEl.textContent = cfg.title;

    const allData = loadProgress();
    const checkedMap = allData[key] || {};
    let doneCount = 0;

    daysEl.innerHTML = '';
    cfg.days.forEach((text, idx) => {
      const isDone = Boolean(checkedMap[idx]);
      if (isDone) doneCount += 1;
      const label = document.createElement('label');
      label.className = 'challenge7-day' + (isDone ? ' done' : '');

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = isDone;
      cb.addEventListener('change', () => {
        const fresh = loadProgress();
        if (!fresh[key]) fresh[key] = {};
        fresh[key][idx] = cb.checked;
        saveProgress(fresh);
        renderModal(key);
        document.dispatchEvent(new CustomEvent('profileChanged'));
      });

      const span = document.createElement('span');
      span.textContent = text;
      label.append(cb, span);
      daysEl.appendChild(label);
    });

    badgeEl.textContent = `${doneCount} / 7`;

    starterEl.innerHTML = '';
    cfg.starter.forEach((item) => {
      const li = document.createElement('li');
      li.textContent = `• ${item}`;
      starterEl.appendChild(li);
    });

    startBtn.textContent = cfg.tab ? 'Start Activity →' : 'Take 6-Q Quiz →';
    modal.hidden = false;
  }

  function closeModal() {
    modal.hidden = true;
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-open-hobby-detail]');
    if (btn) renderModal(btn.dataset.openHobbyDetail);
  });

  startBtn.addEventListener('click', () => {
    const cfg = DATA[activeKey];
    closeModal();
    if (!cfg) return;
    if (cfg.tab) {
      document.querySelector(`.tab[data-tab="${cfg.tab}"]`)?.click();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (cfg.quiz) {
      document.querySelector(`[data-open-extra-quiz="${cfg.quiz}"]`)?.click();
    }
  });

  closeBtn.addEventListener('click', closeModal);
  doneBtn.addEventListener('click', closeModal);
  backdrop.addEventListener('click', closeModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) closeModal();
  });
})();

// ============================================================
// 8. FRIENDLY MANDALA QUIZ MODAL (Prompt 19)
// ============================================================
(function initMandalaQuiz() {
  const modal = document.getElementById('mandala-quiz-modal');
  const backdrop = document.getElementById('mquiz-backdrop');
  const closeBtn = document.getElementById('mquiz-close');
  const skipBtn = document.getElementById('mquiz-skip');
  const form = document.getElementById('mquiz-form');
  const thanksEl = document.getElementById('mquiz-thanks');
  if (!modal || !form) return;

  let colorChoice = '';
  let relaxChoice = '';
  let enjoyChoice = '';

  function openQuiz() {
    colorChoice = '';
    relaxChoice = '';
    enjoyChoice = '';
    thanksEl.hidden = true;
    thanksEl.textContent = '';
    form.querySelectorAll('.quiz-options .chip-btn').forEach((b) => b.classList.remove('active'));
    modal.hidden = false;
  }

  function closeQuiz() {
    modal.hidden = true;
  }

  document.querySelectorAll('#mquiz-colors .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      colorChoice = btn.dataset.val;
      document.querySelectorAll('#mquiz-colors .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  document.querySelectorAll('#mquiz-relax .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      relaxChoice = btn.dataset.val;
      document.querySelectorAll('#mquiz-relax .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  document.querySelectorAll('#mquiz-enjoy .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      enjoyChoice = btn.dataset.val;
      document.querySelectorAll('#mquiz-enjoy .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!colorChoice && !relaxChoice && !enjoyChoice) {
      thanksEl.textContent = 'Pick at least one option, or press Skip!';
      thanksEl.hidden = false;
      return;
    }
    const msg = enjoyChoice === 'loved' || relaxChoice === 'very'
      ? 'Wonderful! Your mandala looks lovely and peaceful! 🌸'
      : 'Thanks for sharing! Keep enjoying your mandala art! 💜';
    thanksEl.textContent = msg;
    thanksEl.hidden = false;
    setTimeout(() => {
      closeQuiz();
      document.dispatchEvent(new CustomEvent('activityCompleted', { detail: { activity: 'Drawing' } }));
    }, 1200);
  });

  closeBtn.addEventListener('click', closeQuiz);
  skipBtn.addEventListener('click', closeQuiz);
  backdrop.addEventListener('click', closeQuiz);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) closeQuiz();
  });

  document.addEventListener('mandalaSaved', openQuiz);
})();

// ============================================================
// 9. FRIENDLY MAKEUP QUIZ MODAL (Prompt 20)
// ============================================================
(function initMakeupQuiz() {
  const modal = document.getElementById('makeup-quiz-modal');
  const backdrop = document.getElementById('muquiz-backdrop');
  const closeBtn = document.getElementById('muquiz-close');
  const skipBtn = document.getElementById('muquiz-skip');
  const form = document.getElementById('muquiz-form');
  const thanksEl = document.getElementById('muquiz-thanks');
  if (!modal || !form) return;

  let enjoyChoice = '';
  let easyChoice = '';

  function openQuiz() {
    enjoyChoice = '';
    easyChoice = '';
    thanksEl.hidden = true;
    thanksEl.textContent = '';
    form.querySelectorAll('.quiz-options .chip-btn').forEach((b) => b.classList.remove('active'));
    modal.hidden = false;
  }

  function closeQuiz() {
    modal.hidden = true;
  }

  document.querySelectorAll('#muquiz-enjoy .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      enjoyChoice = btn.dataset.val;
      document.querySelectorAll('#muquiz-enjoy .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  document.querySelectorAll('#muquiz-easy .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      easyChoice = btn.dataset.val;
      document.querySelectorAll('#muquiz-easy .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!enjoyChoice && !easyChoice) {
      thanksEl.textContent = 'Pick at least one option, or press Skip!';
      thanksEl.hidden = false;
      return;
    }
    const msg = enjoyChoice === 'loved' || easyChoice === 'super_easy'
      ? 'Fabulous! You are a natural makeup artist! 💄✨'
      : 'Thanks for sharing! Have fun styling your next look! 💜';
    thanksEl.textContent = msg;
    thanksEl.hidden = false;
    setTimeout(() => {
      closeQuiz();
      document.dispatchEvent(new CustomEvent('activityCompleted', { detail: { activity: 'Drawing' } }));
    }, 1200);
  });

  closeBtn.addEventListener('click', closeQuiz);
  skipBtn.addEventListener('click', closeQuiz);
  backdrop.addEventListener('click', closeQuiz);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) closeQuiz();
  });

  document.addEventListener('makeupSaved', openQuiz);
})();

// ============================================================
// 10. SIMPLE MOOD TRACKER - BEFORE & AFTER (Prompt 21)
// ============================================================
(function initMoodTracker() {
  const bar = document.getElementById('mood-tracker-bar');
  const labelEl = document.getElementById('mood-activity-label');
  const beforeWrap = document.getElementById('mood-before');
  const afterWrap = document.getElementById('mood-after');
  if (!bar || !labelEl || !beforeWrap || !afterWrap) return;

  const activityNames = {
    drawing: 'Drawing Mood',
    mandala: 'Mandala Mood',
    makeup: 'Makeup Mood',
  };

  function getActiveActivity() {
    const activeTab = document.querySelector('.tab.active');
    return activeTab ? activeTab.dataset.tab : 'drawing';
  }

  function storageKey(activity) {
    return `creativeStudio_${getActiveProfile()}_mood_${activity}`;
  }

  function readMood(activity) {
    try {
      const raw = localStorage.getItem(storageKey(activity));
      return raw ? JSON.parse(raw) : { before: '', after: '' };
    } catch {
      return { before: '', after: '' };
    }
  }

  function saveMood(activity, data) {
    localStorage.setItem(storageKey(activity), JSON.stringify(data));
  }

  function renderMoodBar() {
    const activity = getActiveActivity();
    if (!activityNames[activity]) {
      bar.style.display = 'none';
      return;
    }
    bar.style.display = 'flex';
    labelEl.textContent = activityNames[activity];
    const data = readMood(activity);

    beforeWrap.querySelectorAll('.chip-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mood === data.before);
    });
    afterWrap.querySelectorAll('.chip-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mood === data.after);
    });
  }

  [beforeWrap, afterWrap].forEach((wrap) => {
    const when = wrap.dataset.when;
    wrap.addEventListener('click', (e) => {
      const btn = e.target.closest('.chip-btn');
      if (!btn) return;
      const activity = getActiveActivity();
      if (!activityNames[activity]) return;
      const data = readMood(activity);
      data[when] = btn.dataset.mood;
      saveMood(activity, data);
      renderMoodBar();
    });
  });

  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', renderMoodBar);
  });
  document.addEventListener('profileChanged', renderMoodBar);

  renderMoodBar();
})();

// ============================================================
// 11. ACTIVITY COMPLETED MESSAGE (Prompt 22)
// ============================================================
(function initActivityCompleted() {
  const toast = document.getElementById('activity-completed-toast');
  const textEl = document.getElementById('completed-toast-text');
  if (!toast || !textEl) return;
  let timer = null;

  document.addEventListener('activityCompleted', (e) => {
    const name = e.detail?.activity || 'Activity';
    textEl.textContent = `Activity Completed! Amazing ${name} work!`;
    toast.hidden = false;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { toast.hidden = true; }, 3500);
  });
})();

// ============================================================
// 12. DAILY NEW DESIGNS CHALLENGE (Prompt 23)
// ============================================================
(function initDailyChallenge() {
  const dateEl = document.getElementById('daily-date');
  const drawEl = document.getElementById('daily-drawing-prompt');
  const mandalaEl = document.getElementById('daily-mandala-prompt');
  const makeupEl = document.getElementById('daily-makeup-prompt');
  if (!dateEl || !drawEl || !mandalaEl || !makeupEl) return;

  const drawingPrompts = [
    'Sketch a cozy rainy-day window',
    'Draw a blooming garden butterfly',
    'Doodle a dreamy night sky & moon',
    'Paint a colorful sunset beach',
    'Sketch your favorite dessert cup',
    'Draw a peaceful mountain lake',
    'Create a playful geometric pattern',
  ];

  const mandalaPrompts = [
    'Lotus Bloom in sunset pinks & golds',
    'Starburst in cool ocean blues',
    'Floral Lace in pastel lavender & mint',
    'Lotus Bloom with emerald & gold rings',
    'Starburst using warm autumn shades',
    'Floral Lace in classic berry & cream',
    'Rainbow petals — one color per ring',
  ];

  const makeupPrompts = [
    'Soft peach blush & glossy rose lips',
    'Shimmering gold eyeshadow & winged liner',
    'Lavender glam with berry lipstick',
    'Fresh natural glow & coral lips',
    'Bronze goddess eyes & nude lip',
    'Sky-blue pop of eyeshadow & pink blush',
    'Plum evening glam with classic liner',
  ];

  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now - start) / 86400000);

  dateEl.textContent = now.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  drawEl.textContent = drawingPrompts[dayOfYear % drawingPrompts.length];
  mandalaEl.textContent = mandalaPrompts[dayOfYear % mandalaPrompts.length];
  makeupEl.textContent = makeupPrompts[dayOfYear % makeupPrompts.length];
})();

// ============================================================
// 13. PROGRESS PAGE (Prompt 24)
// ============================================================
(function initProgressPage() {
  const profileLabel = document.getElementById('progress-profile-label');
  const totalSavedEl = document.getElementById('stat-total-saved');
  const totalCompletedEl = document.getElementById('stat-total-completed');
  const totalMoodsEl = document.getElementById('stat-total-moods');
  const grid = document.getElementById('progress-hobbies-grid');
  if (!grid || !totalSavedEl) return;

  const HOBBIES = [
    { type: 'drawing', name: '✏️ Drawing', activity: 'Drawing' },
    { type: 'mandala', name: '🌸 Mandala Art', activity: 'Mandala' },
    { type: 'makeup', name: '💄 Makeup Artist', activity: 'Makeup' },
  ];

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function completedKey(type) {
    return `creativeStudio_${getActiveProfile()}_completed_${type}`;
  }

  function bumpCompleted(type) {
    const count = Number(localStorage.getItem(completedKey(type)) || 0) + 1;
    localStorage.setItem(completedKey(type), String(count));
  }

  function renderProgress() {
    const activeId = getActiveProfile();
    const profileObj = getProfiles().find((p) => p.id === activeId);
    if (profileLabel) profileLabel.textContent = `Profile: ${profileObj ? profileObj.name : activeId}`;

    let totalSaved = 0;
    let totalCompleted = 0;
    let totalMoods = 0;
    grid.innerHTML = '';

    HOBBIES.forEach((h) => {
      const saved = readJSON(getGalleryKey(h.type), []).length;
      const completed = Number(localStorage.getItem(completedKey(h.type)) || 0);
      const mood = readJSON(`creativeStudio_${activeId}_mood_${h.type}`, { before: '', after: '' });
      const hasMood = mood.before || mood.after;
      if (hasMood) totalMoods += 1;

      totalSaved += saved;
      totalCompleted += completed;

      const card = document.createElement('div');
      card.className = 'hobby-progress-card';
      card.innerHTML = `
        <h3>${h.name}</h3>
        <div class="hobby-progress-row"><span>Saved Artworks</span><strong>${saved}</strong></div>
        <div class="hobby-progress-row"><span>Completed Quizzes</span><strong>${completed}</strong></div>
        <div class="hobby-progress-row"><span>Mood Before</span><strong>${mood.before || '—'}</strong></div>
        <div class="hobby-progress-row"><span>Mood After</span><strong>${mood.after || '—'}</strong></div>
      `;
      grid.appendChild(card);
    });

    totalSavedEl.textContent = String(totalSaved);
    totalCompletedEl.textContent = String(totalCompleted);
    totalMoodsEl.textContent = String(totalMoods);
  }

  document.addEventListener('activityCompleted', (e) => {
    const name = String(e.detail?.activity || '').toLowerCase();
    if (name.includes('mandala')) bumpCompleted('mandala');
    else if (name.includes('makeup')) bumpCompleted('makeup');
    else bumpCompleted('drawing');
    renderProgress();
  });

  document.querySelector('.tab[data-tab="progress"]')?.addEventListener('click', renderProgress);
  document.addEventListener('profileChanged', renderProgress);

  renderProgress();
})();

// ============================================================
// 14. TEACHER QUICK-TRY MODE (Prompt 25)
// ============================================================
(function initTeacherTry() {
  const btn = document.getElementById('teacher-try-btn');
  const profileSelect = document.getElementById('profile-select');
  if (!btn || !profileSelect) return;

  btn.addEventListener('click', () => {
    setActiveProfile('teacher');
    profileSelect.value = 'teacher';

    // Open Drawing tab with a fresh blank canvas so the teacher can start immediately
    const drawTab = document.querySelector('.tab[data-tab="drawing"]');
    drawTab?.click();
    document.getElementById('draw-new')?.click();

    const status = document.getElementById('draw-status');
    if (status) {
      status.textContent = 'Teacher mode: Draw → Save to Gallery → Quiz!';
    }
  });
})();

// ============================================================
// 15. EXTRA 6-QUESTION FEEDBACK QUIZZES (Prompt 28)
// ============================================================
(function initExtraQuizzes() {
  const modal = document.getElementById('extra-quiz-modal');
  const backdrop = document.getElementById('eq-modal-backdrop');
  const closeBtn = document.getElementById('eq-modal-close');
  const skipBtn = document.getElementById('eq-modal-skip');
  const form = document.getElementById('eq-modal-form');
  const titleEl = document.getElementById('eq-modal-title');
  const subEl = document.getElementById('eq-modal-sub');
  const questionsEl = document.getElementById('eq-questions-container');
  const thanksEl = document.getElementById('eq-modal-thanks');
  if (!modal || !form || !questionsEl) return;

  const QUIZZES = {
    room: {
      title: '🛏️ Dream Room Designer Quiz',
      sub: 'Tell us about your favorite room designs, colors & decor!',
      thanks: 'Lovely! Your Dream Room feedback is saved! 🛏️✨',
      questions: [
        { id: 'q1', text: '1. Which room style is your favorite?', opts: ['Cozy Aesthetic', 'Minimal Modern', 'Boho Chic', 'Pastel Dream'] },
        { id: 'q2', text: '2. Favorite color palette for your room?', opts: ['Soft Lavender', 'Warm Beige', 'Sky Blue', 'Blush Pink'] },
        { id: 'q3', text: '3. Favorite room decoration?', opts: ['Fairy Lights', 'Indoor Plants', 'Wall Posters', 'Fluffy Rugs'] },
        { id: 'q4', text: '4. Did you find designing easy to use?', opts: ['Super Easy', 'Mostly Easy', 'A Bit Tricky'] },
        { id: 'q5', text: '5. How did designing make you feel?', opts: ['Happy', 'Relaxed', 'Inspired', 'Creative'] },
        { id: 'q6', text: '6. Would you design another dream room?', opts: ['Yes, definitely!', 'Maybe later', 'Not sure'] },
      ],
    },
    garden: {
      title: '🌷 Garden Creator Quiz',
      sub: 'Share your favorite flowers, garden colors & experience!',
      thanks: 'Wonderful! Your Garden Creator feedback is saved! 🌷✨',
      questions: [
        { id: 'q1', text: '1. Favorite garden design style?', opts: ['Flower Meadow', 'Zen Corner', 'Cottage Garden', 'Balcony Oasis'] },
        { id: 'q2', text: '2. Favorite flower color theme?', opts: ['Sunflower Gold', 'Rose Pink', 'Lavender Purple', 'Rainbow Mix'] },
        { id: 'q3', text: '3. Favorite garden decoration?', opts: ['Fountain', 'Wooden Bench', 'Lanterns', 'Stone Path'] },
        { id: 'q4', text: '4. How relaxing was the activity?', opts: ['Very Relaxing', 'Somewhat', 'Neutral'] },
        { id: 'q5', text: '5. Was placing items easy and fun?', opts: ['Super Easy', 'Pretty Good', 'Needs Polish'] },
        { id: 'q6', text: '6. Would you create another garden?', opts: ['Yes, definitely!', 'Maybe later', 'Not sure'] },
      ],
    },
    pet: {
      title: '🐶 Cute Pet Creator Quiz',
      sub: 'Tell us about your favorite pet, colors & accessories!',
      thanks: 'Adorable! Your Cute Pet Creator feedback is saved! 🐶✨',
      questions: [
        { id: 'q1', text: '1. Favorite pet to design?', opts: ['Puppy', 'Kitten', 'Bunny', 'Hamster'] },
        { id: 'q2', text: '2. Favorite fur or theme color?', opts: ['Cream & Brown', 'Soft Grey', 'Golden', 'Pastel Fantasy'] },
        { id: 'q3', text: '3. Favorite cute accessory?', opts: ['Bow Tie', 'Flower Crown', 'Tiny Hat', 'Bell Collar'] },
        { id: 'q4', text: '4. How fun was customizing your pet?', opts: ['Loved It!', 'Pretty Fun', 'It Was Okay'] },
        { id: 'q5', text: '5. Did you find the controls easy?', opts: ['Super Easy', 'Mostly Easy', 'A Bit Tricky'] },
        { id: 'q6', text: '6. Would you make more cute pets?', opts: ['Yes, definitely!', 'Maybe later', 'Not sure'] },
      ],
    },
  };

  let currentKey = 'room';
  let answers = {};

  function storageKey(key) {
    return `creativeStudio_${getActiveProfile()}_extraQuiz_${key}`;
  }

  function readSaved(key) {
    try {
      const raw = localStorage.getItem(storageKey(key));
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function updateStatuses() {
    Object.keys(QUIZZES).forEach((key) => {
      const el = document.getElementById(`eq-status-${key}`);
      if (!el) return;
      const saved = readSaved(key);
      el.textContent = saved ? `Saved ✓ (${saved.date})` : 'Not submitted yet';
    });
  }

  function openQuiz(key) {
    const cfg = QUIZZES[key];
    if (!cfg) return;
    currentKey = key;
    const saved = readSaved(key);
    answers = saved ? { ...saved.answers } : {};

    titleEl.textContent = cfg.title;
    subEl.textContent = cfg.sub;
    thanksEl.hidden = true;
    thanksEl.textContent = '';
    questionsEl.innerHTML = '';

    cfg.questions.forEach((q) => {
      const group = document.createElement('div');
      group.className = 'control-group';

      const label = document.createElement('label');
      label.textContent = q.text;
      group.appendChild(label);

      const row = document.createElement('div');
      row.className = 'btn-row quiz-options';
      q.opts.forEach((opt) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip-btn';
        btn.textContent = opt;
        if (answers[q.id] === opt) btn.classList.add('active');
        btn.addEventListener('click', () => {
          answers[q.id] = opt;
          row.querySelectorAll('.chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
        });
        row.appendChild(btn);
      });

      group.appendChild(row);
      questionsEl.appendChild(group);
    });

    modal.hidden = false;
  }

  function closeQuiz() {
    modal.hidden = true;
  }

  document.querySelectorAll('[data-open-extra-quiz]').forEach((btn) => {
    btn.addEventListener('click', () => openQuiz(btn.dataset.openExtraQuiz));
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const cfg = QUIZZES[currentKey];
    if (Object.keys(answers).length === 0) {
      thanksEl.textContent = 'Please answer at least one question, or press Skip!';
      thanksEl.hidden = false;
      return;
    }
    const payload = {
      answers,
      date: new Date().toLocaleDateString(),
    };
    localStorage.setItem(storageKey(currentKey), JSON.stringify(payload));
    updateStatuses();
    thanksEl.textContent = cfg.thanks;
    thanksEl.hidden = false;
    setTimeout(() => {
      closeQuiz();
      document.dispatchEvent(new CustomEvent('activityCompleted', { detail: { activity: cfg.title } }));
    }, 1200);
  });

  closeBtn.addEventListener('click', closeQuiz);
  skipBtn.addEventListener('click', closeQuiz);
  backdrop.addEventListener('click', closeQuiz);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) closeQuiz();
  });
  document.addEventListener('profileChanged', updateStatuses);

  updateStatuses();
})();

// ============================================================
// 16. HUB NAVIGATION, JOURNAL & QUIZ PAGE LAUNCHERS (Prompt 29)
// ============================================================
(function initHubPages() {
  // Quick-jump buttons on Home & Hobbies pages
  document.addEventListener('click', (e) => {
    const goBtn = e.target.closest('[data-go-tab]');
    if (!goBtn) return;
    const target = goBtn.dataset.goTab;
    document.querySelector(`.tab[data-tab="${target}"]`)?.click();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // Separate quiz launcher buttons on the Quiz page
  document.getElementById('open-drawing-quiz-btn')?.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('drawingSaved'));
  });
  document.getElementById('open-mandala-quiz-btn')?.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('mandalaSaved'));
  });
  document.getElementById('open-makeup-quiz-btn')?.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('makeupSaved'));
  });

  // Creative Journal (saved separately per profile)
  const form = document.getElementById('journal-form');
  const titleInput = document.getElementById('journal-title');
  const textInput = document.getElementById('journal-text');
  const listEl = document.getElementById('journal-list');
  const countEl = document.getElementById('journal-count');
  if (!form || !listEl) return;

  function journalKey() {
    return `creativeStudio_${getActiveProfile()}_journal`;
  }

  function loadEntries() {
    try {
      const raw = localStorage.getItem(journalKey());
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveEntries(items) {
    localStorage.setItem(journalKey(), JSON.stringify(items));
  }

  function renderJournal() {
    const items = loadEntries();
    if (countEl) countEl.textContent = `${items.length} ${items.length === 1 ? 'entry' : 'entries'}`;
    listEl.innerHTML = '';

    if (items.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'gallery-empty';
      empty.textContent = 'No journal entries yet. Write about your creative session above!';
      listEl.appendChild(empty);
      return;
    }

    items.slice().reverse().forEach((entry) => {
      const card = document.createElement('div');
      card.className = 'journal-entry';

      const head = document.createElement('div');
      head.className = 'journal-entry-head';
      const title = document.createElement('strong');
      title.textContent = entry.title;
      const date = document.createElement('span');
      date.className = 'hint';
      date.style.margin = '0';
      date.textContent = entry.date;
      head.append(title, date);

      const body = document.createElement('p');
      body.style.fontSize = '0.92rem';
      body.style.color = 'var(--text)';
      body.textContent = entry.text;

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'chip-btn';
      delBtn.style.alignSelf = 'flex-end';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => {
        saveEntries(loadEntries().filter((e) => e.id !== entry.id));
        renderJournal();
      });

      card.append(head, body, delBtn);
      listEl.appendChild(card);
    });
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = titleInput.value.trim();
    const text = textInput.value.trim();
    if (!title || !text) return;
    const items = loadEntries();
    items.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      text,
      date: new Date().toLocaleString(),
    });
    saveEntries(items);
    titleInput.value = '';
    textInput.value = '';
    renderJournal();
  });

  document.querySelector('.tab[data-tab="journal"]')?.addEventListener('click', renderJournal);
  document.addEventListener('profileChanged', renderJournal);
  renderJournal();
})();

// ============================================================
// 17. 7-DAY CHALLENGE FOR ALL 6 HOBBIES
// ============================================================
(function initSevenDayChallenge() {
  const grid = document.getElementById('challenge7-grid');
  const overallEl = document.getElementById('challenge7-overall');
  if (!grid || !overallEl) return;

  const CHALLENGES = [
    {
      id: 'drawing',
      title: '✏️ Drawing',
      days: [
        'Day 1: Sketch a simple flower',
        'Day 2: Draw your favorite fruit',
        'Day 3: Doodle a cozy window',
        'Day 4: Create a night sky & moon',
        'Day 5: Sketch a butterfly',
        'Day 6: Try a sunset landscape',
        'Day 7: Free creative masterpiece',
      ],
    },
    {
      id: 'mandala',
      title: '🌸 Mandala Art',
      days: [
        'Day 1: Color Lotus in pink & gold',
        'Day 2: Try Starburst in cool blues',
        'Day 3: Floral Lace with pastels',
        'Day 4: Use only 3 matching colors',
        'Day 5: Rainbow ring mandala',
        'Day 6: Warm autumn shades',
        'Day 7: Your own dream palette',
      ],
    },
    {
      id: 'makeup',
      title: '💄 Makeup Artist',
      days: [
        'Day 1: Fresh natural everyday look',
        'Day 2: Soft peach blush & rose lip',
        'Day 3: Shimmer gold eyes & liner',
        'Day 4: Lavender fantasy glam',
        'Day 5: Bold classic red lip',
        'Day 6: Sky-blue pop eyeshadow',
        'Day 7: Party glam with shimmer',
      ],
    },
    {
      id: 'room',
      title: '🛏️ Dream Room Designer',
      days: [
        'Day 1: Pick a cozy color theme',
        'Day 2: Choose fairy lights & glow',
        'Day 3: Plan a reading corner',
        'Day 4: Add indoor plants',
        'Day 5: Pick rugs & soft pillows',
        'Day 6: Design wall art layout',
        'Day 7: Take the Room quiz!',
      ],
    },
    {
      id: 'garden',
      title: '🌷 Garden Creator',
      days: [
        'Day 1: Plan a flower meadow',
        'Day 2: Choose sunflower & rose colors',
        'Day 3: Add a peaceful stone path',
        'Day 4: Place a cozy wooden bench',
        'Day 5: Include a tiny fountain',
        'Day 6: Add glowing lanterns',
        'Day 7: Take the Garden quiz!',
      ],
    },
    {
      id: 'pet',
      title: '🐶 Cute Pet Creator',
      days: [
        'Day 1: Design a playful puppy',
        'Day 2: Imagine a fluffy kitten',
        'Day 3: Pick pastel fur colors',
        'Day 4: Add a cute bow tie',
        'Day 5: Try a flower crown',
        'Day 6: Style a tiny hat & collar',
        'Day 7: Take the Cute Pet quiz!',
      ],
    },
  ];

  function storageKey() {
    return `creativeStudio_${getActiveProfile()}_sevenDayChallenge`;
  }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(storageKey());
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveProgress(data) {
    localStorage.setItem(storageKey(), JSON.stringify(data));
  }

  function render() {
    const data = loadProgress();
    grid.innerHTML = '';
    let totalDone = 0;

    CHALLENGES.forEach((hobby) => {
      const checkedMap = data[hobby.id] || {};
      let hobbyDone = 0;

      const card = document.createElement('div');
      card.className = 'challenge7-card';

      const head = document.createElement('div');
      head.className = 'challenge7-card-head';
      const title = document.createElement('h4');
      title.textContent = hobby.title;
      const badge = document.createElement('span');
      badge.className = 'stage-status';
      head.append(title, badge);

      const list = document.createElement('div');
      list.className = 'challenge7-days';

      hobby.days.forEach((text, idx) => {
        const isDone = Boolean(checkedMap[idx]);
        if (isDone) {
          hobbyDone += 1;
          totalDone += 1;
        }
        const label = document.createElement('label');
        label.className = 'challenge7-day' + (isDone ? ' done' : '');

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = isDone;
        cb.addEventListener('change', () => {
          const fresh = loadProgress();
          if (!fresh[hobby.id]) fresh[hobby.id] = {};
          fresh[hobby.id][idx] = cb.checked;
          saveProgress(fresh);
          render();
        });

        const span = document.createElement('span');
        span.textContent = text;

        label.append(cb, span);
        list.appendChild(label);
      });

      badge.textContent = `${hobbyDone} / 7`;
      card.append(head, list);
      grid.appendChild(card);
    });

    overallEl.textContent = `${totalDone} / 42 completed`;
  }

  document.addEventListener('profileChanged', render);
  render();
})();

// ============================================================
// 18. HOBBY DETAIL MODAL: 7-DAY CHALLENGE + STARTER LIST
// ============================================================
(function initHobbyDetailModal() {
  const modal = document.getElementById('hobby-detail-modal');
  const backdrop = document.getElementById('hd-backdrop');
  const closeBtn = document.getElementById('hd-close');
  const doneBtn = document.getElementById('hd-done');
  const startBtn = document.getElementById('hd-start');
  const titleEl = document.getElementById('hd-title');
  const badgeEl = document.getElementById('hd-day-badge');
  const daysEl = document.getElementById('hd-days');
  const starterEl = document.getElementById('hd-starter');
  if (!modal || !daysEl || !starterEl) return;

  const DATA = {
    drawing: {
      title: '✏️ Drawing',
      tab: 'drawing',
      days: [
        'Day 1: Sketch a simple flower',
        'Day 2: Draw your favorite fruit',
        'Day 3: Doodle a cozy window',
        'Day 4: Create a night sky & moon',
        'Day 5: Sketch a butterfly',
        'Day 6: Try a sunset landscape',
        'Day 7: Free creative masterpiece',
      ],
      starter: [
        'Drawing Pencil — Rs 5',
        'Eraser — Rs 5',
        'Sharpener — Rs 5',
        'Sketchbook (A4) — Rs 60',
        'Color Pencils (12 shades) — Rs 80',
        'Black Outline Pen — Rs 15',
      ],
    },
    mandala: {
      title: '🌸 Mandala Art',
      tab: 'mandala',
      days: [
        'Day 1: Color Lotus in pink & gold',
        'Day 2: Try Starburst in cool blues',
        'Day 3: Floral Lace with pastels',
        'Day 4: Use only 3 matching colors',
        'Day 5: Rainbow ring mandala',
        'Day 6: Warm autumn shades',
        'Day 7: Your own dream palette',
      ],
      starter: [
        'Fine Tip Black Pen (0.5mm) — Rs 25',
        'Drawing Compass — Rs 45',
        'Scale / Ruler — Rs 15',
        'Mandala Coloring Book / Sheet — Rs 50',
        'Gel Pens / Sketch Pens (12 pack) — Rs 90',
        'Eraser — Rs 5',
      ],
    },
    makeup: {
      title: '💄 Makeup Artist',
      tab: 'makeup',
      days: [
        'Day 1: Fresh natural everyday look',
        'Day 2: Soft peach blush & rose lip',
        'Day 3: Shimmer gold eyes & liner',
        'Day 4: Lavender fantasy glam',
        'Day 5: Bold classic red lip',
        'Day 6: Sky-blue pop eyeshadow',
        'Day 7: Party glam with shimmer',
      ],
      starter: [
        'Lip Gloss / Lipstick — Rs 120',
        'Mini Eyeshadow Palette — Rs 180',
        'Blush Compact — Rs 150',
        'Kajal / Eyeliner Pencil — Rs 60',
        'Makeup Brush Set — Rs 200',
        'Compact Mirror — Rs 80',
      ],
    },
    room: {
      title: '🛏️ Dream Room Designer',
      quiz: 'room',
      days: [
        'Day 1: Pick a cozy color theme',
        'Day 2: Choose fairy lights & glow',
        'Day 3: Plan a reading corner',
        'Day 4: Add indoor plants',
        'Day 5: Pick rugs & soft pillows',
        'Day 6: Design wall art layout',
        'Day 7: Take the Room quiz!',
      ],
      starter: [
        'Color Chart Paper — Rs 10',
        'Sketch Pencil — Rs 5',
        'Fairy Lights (LED string) — Rs 120',
        'Wall Stickers / Posters — Rs 90',
        'Small Indoor Plant Pot — Rs 150',
        'Decorative Washi Tape — Rs 40',
      ],
    },
    garden: {
      title: '🌷 Garden Creator',
      quiz: 'garden',
      days: [
        'Day 1: Plan a flower meadow',
        'Day 2: Choose sunflower & rose colors',
        'Day 3: Add a peaceful stone path',
        'Day 4: Place a cozy wooden bench',
        'Day 5: Include a tiny fountain',
        'Day 6: Add glowing lanterns',
        'Day 7: Take the Garden quiz!',
      ],
      starter: [
        'Flower Seed Packet — Rs 30',
        'Small Ceramic Pot — Rs 80',
        'Gardening Soil Bag — Rs 50',
        'Mini Watering Can — Rs 120',
        'Decorative Pebbles — Rs 40',
        'Plant Name Tags — Rs 25',
      ],
    },
    pet: {
      title: '🐶 Cute Pet Creator',
      quiz: 'pet',
      days: [
        'Day 1: Design a playful puppy',
        'Day 2: Imagine a fluffy kitten',
        'Day 3: Pick pastel fur colors',
        'Day 4: Add a cute bow tie',
        'Day 5: Try a flower crown',
        'Day 6: Style a tiny hat & collar',
        'Day 7: Take the Cute Pet quiz!',
      ],
      starter: [
        'Drawing Pencil — Rs 5',
        'Pastel Color Pencils — Rs 80',
        'Craft Paper Sheet — Rs 10',
        'Cute Ribbon / Bow — Rs 20',
        'Mini Sticker Pack — Rs 30',
        'Glue Stick — Rs 25',
      ],
    },
  };

  let activeKey = 'drawing';

  function storageKey() {
    return `creativeStudio_${getActiveProfile()}_sevenDayChallenge`;
  }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(storageKey());
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveProgress(data) {
    localStorage.setItem(storageKey(), JSON.stringify(data));
  }

  function renderModal(key) {
    const cfg = DATA[key];
    if (!cfg) return;
    activeKey = key;
    titleEl.textContent = cfg.title;

    const allData = loadProgress();
    const checkedMap = allData[key] || {};
    let doneCount = 0;

    daysEl.innerHTML = '';
    cfg.days.forEach((text, idx) => {
      const isDone = Boolean(checkedMap[idx]);
      if (isDone) doneCount += 1;
      const label = document.createElement('label');
      label.className = 'challenge7-day' + (isDone ? ' done' : '');

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = isDone;
      cb.addEventListener('change', () => {
        const fresh = loadProgress();
        if (!fresh[key]) fresh[key] = {};
        fresh[key][idx] = cb.checked;
        saveProgress(fresh);
        renderModal(key);
        document.dispatchEvent(new CustomEvent('profileChanged'));
      });

      const span = document.createElement('span');
      span.textContent = text;
      label.append(cb, span);
      daysEl.appendChild(label);
    });

    badgeEl.textContent = `${doneCount} / 7`;

    starterEl.innerHTML = '';
    cfg.starter.forEach((item) => {
      const li = document.createElement('li');
      li.textContent = `• ${item}`;
      starterEl.appendChild(li);
    });

    startBtn.textContent = cfg.tab ? 'Start Activity →' : 'Take 6-Q Quiz →';
    modal.hidden = false;
  }

  function closeModal() {
    modal.hidden = true;
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-open-hobby-detail]');
    if (btn) renderModal(btn.dataset.openHobbyDetail);
  });

  startBtn.addEventListener('click', () => {
    const cfg = DATA[activeKey];
    closeModal();
    if (!cfg) return;
    if (cfg.tab) {
      document.querySelector(`.tab[data-tab="${cfg.tab}"]`)?.click();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (cfg.quiz) {
      document.querySelector(`[data-open-extra-quiz="${cfg.quiz}"]`)?.click();
    }
  });

  closeBtn.addEventListener('click', closeModal);
  doneBtn.addEventListener('click', closeModal);
  backdrop.addEventListener('click', closeModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) closeModal();
  });
})();

// ============================================================
// 12. DAILY NEW DESIGNS CHALLENGE (Prompt 23)
// ============================================================
(function initDailyChallenge() {
  const dateEl = document.getElementById('daily-date');
  const drawEl = document.getElementById('daily-drawing-prompt');
  const mandalaEl = document.getElementById('daily-mandala-prompt');
  const makeupEl = document.getElementById('daily-makeup-prompt');
  if (!dateEl || !drawEl || !mandalaEl || !makeupEl) return;

  const drawingPrompts = [
    'Sketch a cozy rainy-day window',
    'Draw a blooming garden butterfly',
    'Doodle a dreamy night sky & moon',
    'Paint a colorful sunset beach',
    'Sketch your favorite dessert cup',
    'Draw a peaceful mountain lake',
    'Create a playful geometric pattern',
  ];

  const mandalaPrompts = [
    'Lotus Bloom in sunset pinks & golds',
    'Starburst in cool ocean blues',
    'Floral Lace in pastel lavender & mint',
    'Lotus Bloom with emerald & gold rings',
    'Starburst using warm autumn shades',
    'Floral Lace in classic berry & cream',
    'Rainbow petals — one color per ring',
  ];

  const makeupPrompts = [
    'Soft peach blush & glossy rose lips',
    'Shimmering gold eyeshadow & winged liner',
    'Lavender glam with berry lipstick',
    'Fresh natural glow & coral lips',
    'Bronze goddess eyes & nude lip',
    'Sky-blue pop of eyeshadow & pink blush',
    'Plum evening glam with classic liner',
  ];

  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now - start) / 86400000);

  dateEl.textContent = now.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  drawEl.textContent = drawingPrompts[dayOfYear % drawingPrompts.length];
  mandalaEl.textContent = mandalaPrompts[dayOfYear % mandalaPrompts.length];
  makeupEl.textContent = makeupPrompts[dayOfYear % makeupPrompts.length];
})();

// ============================================================
// 13. PROGRESS PAGE (Prompt 24)
// ============================================================
(function initProgressPage() {
  const profileLabel = document.getElementById('progress-profile-label');
  const totalSavedEl = document.getElementById('stat-total-saved');
  const totalCompletedEl = document.getElementById('stat-total-completed');
  const totalMoodsEl = document.getElementById('stat-total-moods');
  const grid = document.getElementById('progress-hobbies-grid');
  if (!grid || !totalSavedEl) return;

  const HOBBIES = [
    { type: 'drawing', name: '✏️ Drawing', activity: 'Drawing' },
    { type: 'mandala', name: '🌸 Mandala Art', activity: 'Mandala' },
    { type: 'makeup', name: '💄 Makeup Artist', activity: 'Makeup' },
  ];

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function completedKey(type) {
    return `creativeStudio_${getActiveProfile()}_completed_${type}`;
  }

  function bumpCompleted(type) {
    const count = Number(localStorage.getItem(completedKey(type)) || 0) + 1;
    localStorage.setItem(completedKey(type), String(count));
  }

  function renderProgress() {
    const activeId = getActiveProfile();
    const profileObj = getProfiles().find((p) => p.id === activeId);
    if (profileLabel) profileLabel.textContent = `Profile: ${profileObj ? profileObj.name : activeId}`;

    let totalSaved = 0;
    let totalCompleted = 0;
    let totalMoods = 0;
    grid.innerHTML = '';

    HOBBIES.forEach((h) => {
      const saved = readJSON(getGalleryKey(h.type), []).length;
      const completed = Number(localStorage.getItem(completedKey(h.type)) || 0);
      const mood = readJSON(`creativeStudio_${activeId}_mood_${h.type}`, { before: '', after: '' });
      const hasMood = mood.before || mood.after;
      if (hasMood) totalMoods += 1;

      totalSaved += saved;
      totalCompleted += completed;

      const card = document.createElement('div');
      card.className = 'hobby-progress-card';
      card.innerHTML = `
        <h3>${h.name}</h3>
        <div class="hobby-progress-row"><span>Saved Artworks</span><strong>${saved}</strong></div>
        <div class="hobby-progress-row"><span>Completed Quizzes</span><strong>${completed}</strong></div>
        <div class="hobby-progress-row"><span>Mood Before</span><strong>${mood.before || '—'}</strong></div>
        <div class="hobby-progress-row"><span>Mood After</span><strong>${mood.after || '—'}</strong></div>
      `;
      grid.appendChild(card);
    });

    totalSavedEl.textContent = String(totalSaved);
    totalCompletedEl.textContent = String(totalCompleted);
    totalMoodsEl.textContent = String(totalMoods);
  }

  document.addEventListener('activityCompleted', (e) => {
    const name = String(e.detail?.activity || '').toLowerCase();
    if (name.includes('mandala')) bumpCompleted('mandala');
    else if (name.includes('makeup')) bumpCompleted('makeup');
    else bumpCompleted('drawing');
    renderProgress();
  });

  document.querySelector('.tab[data-tab="progress"]')?.addEventListener('click', renderProgress);
  document.addEventListener('profileChanged', renderProgress);

  renderProgress();
})();

// ============================================================
// 14. TEACHER QUICK-TRY MODE (Prompt 25)
// ============================================================
(function initTeacherTry() {
  const btn = document.getElementById('teacher-try-btn');
  const profileSelect = document.getElementById('profile-select');
  if (!btn || !profileSelect) return;

  btn.addEventListener('click', () => {
    setActiveProfile('teacher');
    profileSelect.value = 'teacher';

    // Open Drawing tab with a fresh blank canvas so the teacher can start immediately
    const drawTab = document.querySelector('.tab[data-tab="drawing"]');
    drawTab?.click();
    document.getElementById('draw-new')?.click();

    const status = document.getElementById('draw-status');
    if (status) {
      status.textContent = 'Teacher mode: Draw → Save to Gallery → Quiz!';
    }
  });
})();

// ============================================================
// 15. EXTRA 6-QUESTION FEEDBACK QUIZZES (Prompt 28)
// ============================================================
(function initExtraQuizzes() {
  const modal = document.getElementById('extra-quiz-modal');
  const backdrop = document.getElementById('eq-modal-backdrop');
  const closeBtn = document.getElementById('eq-modal-close');
  const skipBtn = document.getElementById('eq-modal-skip');
  const form = document.getElementById('eq-modal-form');
  const titleEl = document.getElementById('eq-modal-title');
  const subEl = document.getElementById('eq-modal-sub');
  const questionsEl = document.getElementById('eq-questions-container');
  const thanksEl = document.getElementById('eq-modal-thanks');
  if (!modal || !form || !questionsEl) return;

  const QUIZZES = {
    room: {
      title: '🛏️ Dream Room Designer Quiz',
      sub: 'Tell us about your favorite room designs, colors & decor!',
      thanks: 'Lovely! Your Dream Room feedback is saved! 🛏️✨',
      questions: [
        { id: 'q1', text: '1. Which room style is your favorite?', opts: ['Cozy Aesthetic', 'Minimal Modern', 'Boho Chic', 'Pastel Dream'] },
        { id: 'q2', text: '2. Favorite color palette for your room?', opts: ['Soft Lavender', 'Warm Beige', 'Sky Blue', 'Blush Pink'] },
        { id: 'q3', text: '3. Favorite room decoration?', opts: ['Fairy Lights', 'Indoor Plants', 'Wall Posters', 'Fluffy Rugs'] },
        { id: 'q4', text: '4. Did you find designing easy to use?', opts: ['Super Easy', 'Mostly Easy', 'A Bit Tricky'] },
        { id: 'q5', text: '5. How did designing make you feel?', opts: ['Happy', 'Relaxed', 'Inspired', 'Creative'] },
        { id: 'q6', text: '6. Would you design another dream room?', opts: ['Yes, definitely!', 'Maybe later', 'Not sure'] },
      ],
    },
    garden: {
      title: '🌷 Garden Creator Quiz',
      sub: 'Share your favorite flowers, garden colors & experience!',
      thanks: 'Wonderful! Your Garden Creator feedback is saved! 🌷✨',
      questions: [
        { id: 'q1', text: '1. Favorite garden design style?', opts: ['Flower Meadow', 'Zen Corner', 'Cottage Garden', 'Balcony Oasis'] },
        { id: 'q2', text: '2. Favorite flower color theme?', opts: ['Sunflower Gold', 'Rose Pink', 'Lavender Purple', 'Rainbow Mix'] },
        { id: 'q3', text: '3. Favorite garden decoration?', opts: ['Fountain', 'Wooden Bench', 'Lanterns', 'Stone Path'] },
        { id: 'q4', text: '4. How relaxing was the activity?', opts: ['Very Relaxing', 'Somewhat', 'Neutral'] },
        { id: 'q5', text: '5. Was placing items easy and fun?', opts: ['Super Easy', 'Pretty Good', 'Needs Polish'] },
        { id: 'q6', text: '6. Would you create another garden?', opts: ['Yes, definitely!', 'Maybe later', 'Not sure'] },
      ],
    },
    pet: {
      title: '🐶 Cute Pet Creator Quiz',
      sub: 'Tell us about your favorite pet, colors & accessories!',
      thanks: 'Adorable! Your Cute Pet Creator feedback is saved! 🐶✨',
      questions: [
        { id: 'q1', text: '1. Favorite pet to design?', opts: ['Puppy', 'Kitten', 'Bunny', 'Hamster'] },
        { id: 'q2', text: '2. Favorite fur or theme color?', opts: ['Cream & Brown', 'Soft Grey', 'Golden', 'Pastel Fantasy'] },
        { id: 'q3', text: '3. Favorite cute accessory?', opts: ['Bow Tie', 'Flower Crown', 'Tiny Hat', 'Bell Collar'] },
        { id: 'q4', text: '4. How fun was customizing your pet?', opts: ['Loved It!', 'Pretty Fun', 'It Was Okay'] },
        { id: 'q5', text: '5. Did you find the controls easy?', opts: ['Super Easy', 'Mostly Easy', 'A Bit Tricky'] },
        { id: 'q6', text: '6. Would you make more cute pets?', opts: ['Yes, definitely!', 'Maybe later', 'Not sure'] },
      ],
    },
  };

  let currentKey = 'room';
  let answers = {};

  function storageKey(key) {
    return `creativeStudio_${getActiveProfile()}_extraQuiz_${key}`;
  }

  function readSaved(key) {
    try {
      const raw = localStorage.getItem(storageKey(key));
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function updateStatuses() {
    Object.keys(QUIZZES).forEach((key) => {
      const el = document.getElementById(`eq-status-${key}`);
      if (!el) return;
      const saved = readSaved(key);
      el.textContent = saved ? `Saved ✓ (${saved.date})` : 'Not submitted yet';
    });
  }

  function openQuiz(key) {
    const cfg = QUIZZES[key];
    if (!cfg) return;
    currentKey = key;
    const saved = readSaved(key);
    answers = saved ? { ...saved.answers } : {};

    titleEl.textContent = cfg.title;
    subEl.textContent = cfg.sub;
    thanksEl.hidden = true;
    thanksEl.textContent = '';
    questionsEl.innerHTML = '';

    cfg.questions.forEach((q) => {
      const group = document.createElement('div');
      group.className = 'control-group';

      const label = document.createElement('label');
      label.textContent = q.text;
      group.appendChild(label);

      const row = document.createElement('div');
      row.className = 'btn-row quiz-options';
      q.opts.forEach((opt) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip-btn';
        btn.textContent = opt;
        if (answers[q.id] === opt) btn.classList.add('active');
        btn.addEventListener('click', () => {
          answers[q.id] = opt;
          row.querySelectorAll('.chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
        });
        row.appendChild(btn);
      });

      group.appendChild(row);
      questionsEl.appendChild(group);
    });

    modal.hidden = false;
  }

  function closeQuiz() {
    modal.hidden = true;
  }

  document.querySelectorAll('[data-open-extra-quiz]').forEach((btn) => {
    btn.addEventListener('click', () => openQuiz(btn.dataset.openExtraQuiz));
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const cfg = QUIZZES[currentKey];
    if (Object.keys(answers).length === 0) {
      thanksEl.textContent = 'Please answer at least one question, or press Skip!';
      thanksEl.hidden = false;
      return;
    }
    const payload = {
      answers,
      date: new Date().toLocaleDateString(),
    };
    localStorage.setItem(storageKey(currentKey), JSON.stringify(payload));
    updateStatuses();
    thanksEl.textContent = cfg.thanks;
    thanksEl.hidden = false;
    setTimeout(() => {
      closeQuiz();
      document.dispatchEvent(new CustomEvent('activityCompleted', { detail: { activity: cfg.title } }));
    }, 1200);
  });

  closeBtn.addEventListener('click', closeQuiz);
  skipBtn.addEventListener('click', closeQuiz);
  backdrop.addEventListener('click', closeQuiz);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) closeQuiz();
  });
  document.addEventListener('profileChanged', updateStatuses);

  updateStatuses();
})();

// ============================================================
// 16. HUB NAVIGATION, JOURNAL & QUIZ PAGE LAUNCHERS (Prompt 29)
// ============================================================
(function initHubPages() {
  // Quick-jump buttons on Home & Hobbies pages
  document.addEventListener('click', (e) => {
    const goBtn = e.target.closest('[data-go-tab]');
    if (!goBtn) return;
    const target = goBtn.dataset.goTab;
    document.querySelector(`.tab[data-tab="${target}"]`)?.click();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // Separate quiz launcher buttons on the Quiz page
  document.getElementById('open-drawing-quiz-btn')?.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('drawingSaved'));
  });
  document.getElementById('open-mandala-quiz-btn')?.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('mandalaSaved'));
  });
  document.getElementById('open-makeup-quiz-btn')?.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('makeupSaved'));
  });

  // Creative Journal (saved separately per profile)
  const form = document.getElementById('journal-form');
  const titleInput = document.getElementById('journal-title');
  const textInput = document.getElementById('journal-text');
  const listEl = document.getElementById('journal-list');
  const countEl = document.getElementById('journal-count');
  if (!form || !listEl) return;

  function journalKey() {
    return `creativeStudio_${getActiveProfile()}_journal`;
  }

  function loadEntries() {
    try {
      const raw = localStorage.getItem(journalKey());
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveEntries(items) {
    localStorage.setItem(journalKey(), JSON.stringify(items));
  }

  function renderJournal() {
    const items = loadEntries();
    if (countEl) countEl.textContent = `${items.length} ${items.length === 1 ? 'entry' : 'entries'}`;
    listEl.innerHTML = '';

    if (items.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'gallery-empty';
      empty.textContent = 'No journal entries yet. Write about your creative session above!';
      listEl.appendChild(empty);
      return;
    }

    items.slice().reverse().forEach((entry) => {
      const card = document.createElement('div');
      card.className = 'journal-entry';

      const head = document.createElement('div');
      head.className = 'journal-entry-head';
      const title = document.createElement('strong');
      title.textContent = entry.title;
      const date = document.createElement('span');
      date.className = 'hint';
      date.style.margin = '0';
      date.textContent = entry.date;
      head.append(title, date);

      const body = document.createElement('p');
      body.style.fontSize = '0.92rem';
      body.style.color = 'var(--text)';
      body.textContent = entry.text;

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'chip-btn';
      delBtn.style.alignSelf = 'flex-end';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => {
        saveEntries(loadEntries().filter((e) => e.id !== entry.id));
        renderJournal();
      });

      card.append(head, body, delBtn);
      listEl.appendChild(card);
    });
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = titleInput.value.trim();
    const text = textInput.value.trim();
    if (!title || !text) return;
    const items = loadEntries();
    items.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      text,
      date: new Date().toLocaleString(),
    });
    saveEntries(items);
    titleInput.value = '';
    textInput.value = '';
    renderJournal();
  });

  document.querySelector('.tab[data-tab="journal"]')?.addEventListener('click', renderJournal);
  document.addEventListener('profileChanged', renderJournal);
  renderJournal();
})();

// ============================================================
// 17. 7-DAY CHALLENGE FOR ALL 6 HOBBIES
// ============================================================
(function initSevenDayChallenge() {
  const grid = document.getElementById('challenge7-grid');
  const overallEl = document.getElementById('challenge7-overall');
  if (!grid || !overallEl) return;

  const CHALLENGES = [
    {
      id: 'drawing',
      title: '✏️ Drawing',
      days: [
        'Day 1: Sketch a simple flower',
        'Day 2: Draw your favorite fruit',
        'Day 3: Doodle a cozy window',
        'Day 4: Create a night sky & moon',
        'Day 5: Sketch a butterfly',
        'Day 6: Try a sunset landscape',
        'Day 7: Free creative masterpiece',
      ],
    },
    {
      id: 'mandala',
      title: '🌸 Mandala Art',
      days: [
        'Day 1: Color Lotus in pink & gold',
        'Day 2: Try Starburst in cool blues',
        'Day 3: Floral Lace with pastels',
        'Day 4: Use only 3 matching colors',
        'Day 5: Rainbow ring mandala',
        'Day 6: Warm autumn shades',
        'Day 7: Your own dream palette',
      ],
    },
    {
      id: 'makeup',
      title: '💄 Makeup Artist',
      days: [
        'Day 1: Fresh natural everyday look',
        'Day 2: Soft peach blush & rose lip',
        'Day 3: Shimmer gold eyes & liner',
        'Day 4: Lavender fantasy glam',
        'Day 5: Bold classic red lip',
        'Day 6: Sky-blue pop eyeshadow',
        'Day 7: Party glam with shimmer',
      ],
    },
    {
      id: 'room',
      title: '🛏️ Dream Room Designer',
      days: [
        'Day 1: Pick a cozy color theme',
        'Day 2: Choose fairy lights & glow',
        'Day 3: Plan a reading corner',
        'Day 4: Add indoor plants',
        'Day 5: Pick rugs & soft pillows',
        'Day 6: Design wall art layout',
        'Day 7: Take the Room quiz!',
      ],
    },
    {
      id: 'garden',
      title: '🌷 Garden Creator',
      days: [
        'Day 1: Plan a flower meadow',
        'Day 2: Choose sunflower & rose colors',
        'Day 3: Add a peaceful stone path',
        'Day 4: Place a cozy wooden bench',
        'Day 5: Include a tiny fountain',
        'Day 6: Add glowing lanterns',
        'Day 7: Take the Garden quiz!',
      ],
    },
    {
      id: 'pet',
      title: '🐶 Cute Pet Creator',
      days: [
        'Day 1: Design a playful puppy',
        'Day 2: Imagine a fluffy kitten',
        'Day 3: Pick pastel fur colors',
        'Day 4: Add a cute bow tie',
        'Day 5: Try a flower crown',
        'Day 6: Style a tiny hat & collar',
        'Day 7: Take the Cute Pet quiz!',
      ],
    },
  ];

  function storageKey() {
    return `creativeStudio_${getActiveProfile()}_sevenDayChallenge`;
  }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(storageKey());
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveProgress(data) {
    localStorage.setItem(storageKey(), JSON.stringify(data));
  }

  function render() {
    const data = loadProgress();
    grid.innerHTML = '';
    let totalDone = 0;

    CHALLENGES.forEach((hobby) => {
      const checkedMap = data[hobby.id] || {};
      let hobbyDone = 0;

      const card = document.createElement('div');
      card.className = 'challenge7-card';

      const head = document.createElement('div');
      head.className = 'challenge7-card-head';
      const title = document.createElement('h4');
      title.textContent = hobby.title;
      const badge = document.createElement('span');
      badge.className = 'stage-status';
      head.append(title, badge);

      const list = document.createElement('div');
      list.className = 'challenge7-days';

      hobby.days.forEach((text, idx) => {
        const isDone = Boolean(checkedMap[idx]);
        if (isDone) {
          hobbyDone += 1;
          totalDone += 1;
        }
        const label = document.createElement('label');
        label.className = 'challenge7-day' + (isDone ? ' done' : '');

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = isDone;
        cb.addEventListener('change', () => {
          const fresh = loadProgress();
          if (!fresh[hobby.id]) fresh[hobby.id] = {};
          fresh[hobby.id][idx] = cb.checked;
          saveProgress(fresh);
          render();
        });

        const span = document.createElement('span');
        span.textContent = text;

        label.append(cb, span);
        list.appendChild(label);
      });

      badge.textContent = `${hobbyDone} / 7`;
      card.append(head, list);
      grid.appendChild(card);
    });

    overallEl.textContent = `${totalDone} / 42 completed`;
  }

  document.addEventListener('profileChanged', render);
  render();
})();

// ============================================================
// 18. HOBBY DETAIL MODAL: 7-DAY CHALLENGE + STARTER LIST
// ============================================================
(function initHobbyDetailModal() {
  const modal = document.getElementById('hobby-detail-modal');
  const backdrop = document.getElementById('hd-backdrop');
  const closeBtn = document.getElementById('hd-close');
  const doneBtn = document.getElementById('hd-done');
  const startBtn = document.getElementById('hd-start');
  const titleEl = document.getElementById('hd-title');
  const badgeEl = document.getElementById('hd-day-badge');
  const daysEl = document.getElementById('hd-days');
  const starterEl = document.getElementById('hd-starter');
  if (!modal || !daysEl || !starterEl) return;

  const DATA = {
    drawing: {
      title: '✏️ Drawing',
      tab: 'drawing',
      days: [
        'Day 1: Sketch a simple flower',
        'Day 2: Draw your favorite fruit',
        'Day 3: Doodle a cozy window',
        'Day 4: Create a night sky & moon',
        'Day 5: Sketch a butterfly',
        'Day 6: Try a sunset landscape',
        'Day 7: Free creative masterpiece',
      ],
      starter: [
        'Drawing Pencil — Rs 5',
        'Eraser — Rs 5',
        'Sharpener — Rs 5',
        'Sketchbook (A4) — Rs 60',
        'Color Pencils (12 shades) — Rs 80',
        'Black Outline Pen — Rs 15',
      ],
    },
    mandala: {
      title: '🌸 Mandala Art',
      tab: 'mandala',
      days: [
        'Day 1: Color Lotus in pink & gold',
        'Day 2: Try Starburst in cool blues',
        'Day 3: Floral Lace with pastels',
        'Day 4: Use only 3 matching colors',
        'Day 5: Rainbow ring mandala',
        'Day 6: Warm autumn shades',
        'Day 7: Your own dream palette',
      ],
      starter: [
        'Fine Tip Black Pen (0.5mm) — Rs 25',
        'Drawing Compass — Rs 45',
        'Scale / Ruler — Rs 15',
        'Mandala Coloring Book / Sheet — Rs 50',
        'Gel Pens / Sketch Pens (12 pack) — Rs 90',
        'Eraser — Rs 5',
      ],
    },
    makeup: {
      title: '💄 Makeup Artist',
      tab: 'makeup',
      days: [
        'Day 1: Fresh natural everyday look',
        'Day 2: Soft peach blush & rose lip',
        'Day 3: Shimmer gold eyes & liner',
        'Day 4: Lavender fantasy glam',
        'Day 5: Bold classic red lip',
        'Day 6: Sky-blue pop eyeshadow',
        'Day 7: Party glam with shimmer',
      ],
      starter: [
        'Lip Gloss / Lipstick — Rs 120',
        'Mini Eyeshadow Palette — Rs 180',
        'Blush Compact — Rs 150',
        'Kajal / Eyeliner Pencil — Rs 60',
        'Makeup Brush Set — Rs 200',
        'Compact Mirror — Rs 80',
      ],
    },
    room: {
      title: '🛏️ Dream Room Designer',
      quiz: 'room',
      days: [
        'Day 1: Pick a cozy color theme',
        'Day 2: Choose fairy lights & glow',
        'Day 3: Plan a reading corner',
        'Day 4: Add indoor plants',
        'Day 5: Pick rugs & soft pillows',
        'Day 6: Design wall art layout',
        'Day 7: Take the Room quiz!',
      ],
      starter: [
        'Color Chart Paper — Rs 10',
        'Sketch Pencil — Rs 5',
        'Fairy Lights (LED string) — Rs 120',
        'Wall Stickers / Posters — Rs 90',
        'Small Indoor Plant Pot — Rs 150',
        'Decorative Washi Tape — Rs 40',
      ],
    },
    garden: {
      title: '🌷 Garden Creator',
      quiz: 'garden',
      days: [
        'Day 1: Plan a flower meadow',
        'Day 2: Choose sunflower & rose colors',
        'Day 3: Add a peaceful stone path',
        'Day 4: Place a cozy wooden bench',
        'Day 5: Include a tiny fountain',
        'Day 6: Add glowing lanterns',
        'Day 7: Take the Garden quiz!',
      ],
      starter: [
        'Flower Seed Packet — Rs 30',
        'Small Ceramic Pot — Rs 80',
        'Gardening Soil Bag — Rs 50',
        'Mini Watering Can — Rs 120',
        'Decorative Pebbles — Rs 40',
        'Plant Name Tags — Rs 25',
      ],
    },
    pet: {
      title: '🐶 Cute Pet Creator',
      quiz: 'pet',
      days: [
        'Day 1: Design a playful puppy',
        'Day 2: Imagine a fluffy kitten',
        'Day 3: Pick pastel fur colors',
        'Day 4: Add a cute bow tie',
        'Day 5: Try a flower crown',
        'Day 6: Style a tiny hat & collar',
        'Day 7: Take the Cute Pet quiz!',
      ],
      starter: [
        'Drawing Pencil — Rs 5',
        'Pastel Color Pencils — Rs 80',
        'Craft Paper Sheet — Rs 10',
        'Cute Ribbon / Bow — Rs 20',
        'Mini Sticker Pack — Rs 30',
        'Glue Stick — Rs 25',
      ],
    },
  };

  let activeKey = 'drawing';

  function storageKey() {
    return `creativeStudio_${getActiveProfile()}_sevenDayChallenge`;
  }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(storageKey());
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveProgress(data) {
    localStorage.setItem(storageKey(), JSON.stringify(data));
  }

  function renderModal(key) {
    const cfg = DATA[key];
    if (!cfg) return;
    activeKey = key;
    titleEl.textContent = cfg.title;

    const allData = loadProgress();
    const checkedMap = allData[key] || {};
    let doneCount = 0;

    daysEl.innerHTML = '';
    cfg.days.forEach((text, idx) => {
      const isDone = Boolean(checkedMap[idx]);
      if (isDone) doneCount += 1;
      const label = document.createElement('label');
      label.className = 'challenge7-day' + (isDone ? ' done' : '');

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = isDone;
      cb.addEventListener('change', () => {
        const fresh = loadProgress();
        if (!fresh[key]) fresh[key] = {};
        fresh[key][idx] = cb.checked;
        saveProgress(fresh);
        renderModal(key);
        document.dispatchEvent(new CustomEvent('profileChanged'));
      });

      const span = document.createElement('span');
      span.textContent = text;
      label.append(cb, span);
      daysEl.appendChild(label);
    });

    badgeEl.textContent = `${doneCount} / 7`;

    starterEl.innerHTML = '';
    cfg.starter.forEach((item) => {
      const li = document.createElement('li');
      li.textContent = `• ${item}`;
      starterEl.appendChild(li);
    });

    startBtn.textContent = cfg.tab ? 'Start Activity →' : 'Take 6-Q Quiz →';
    modal.hidden = false;
  }

  function closeModal() {
    modal.hidden = true;
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-open-hobby-detail]');
    if (btn) renderModal(btn.dataset.openHobbyDetail);
  });

  startBtn.addEventListener('click', () => {
    const cfg = DATA[activeKey];
    closeModal();
    if (!cfg) return;
    if (cfg.tab) {
      document.querySelector(`.tab[data-tab="${cfg.tab}"]`)?.click();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (cfg.quiz) {
      document.querySelector(`[data-open-extra-quiz="${cfg.quiz}"]`)?.click();
    }
  });

  closeBtn.addEventListener('click', closeModal);
  doneBtn.addEventListener('click', closeModal);
  backdrop.addEventListener('click', closeModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) closeModal();
  });
})();
