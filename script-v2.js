const menu = document.getElementById("v2Menu");
const menuToggle = document.getElementById("v2MenuToggle");
const buttons = [...document.querySelectorAll(".v2-btn")];
const label = document.getElementById("v2Label");
const liquidPath = document.getElementById("v2LiquidPath");
const thresholdSlider = document.getElementById("thresholdSlider");
const thresholdValue = document.getElementById("thresholdValue");
const gridSlider = document.getElementById("gridSlider");
const gridValue = document.getElementById("gridValue");
const surfaceButtons = [...document.querySelectorAll(".v2-surface-btn")];

const validSurfaces = new Set(["aurora", "graphite", "pearl"]);

const VIEWBOX_SIZE = 260;
const CENTER = VIEWBOX_SIZE / 2;
const ORBIT_RADIUS = 92;
const CORE_RADIUS = 38;
const TARGET_RADIUS = 33;
const MENU_CLASS_DURATION = 500;
const METABALL_STEP_DEFAULT = 2.5;
const THRESHOLD_DEFAULT = 0.74;
const DURATION = {
  switch: 430,
  hover: 220,
  neighbor: 280,
  dominant: 340
};

// Cases for marching-squares with corner order: TL, TR, BR, BL
const CASE_SEGMENTS = [
  [],
  [[3, 0]],
  [[0, 1]],
  [[3, 1]],
  [[1, 2]],
  [[3, 0], [1, 2]],
  [[0, 2]],
  [[3, 2]],
  [[2, 3]],
  [[0, 2]],
  [[0, 1], [2, 3]],
  [[1, 2]],
  [[1, 3]],
  [[0, 1]],
  [[0, 3]],
  []
];

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const state = {
  menuOpen: (menu?.dataset.menuOpen ?? "true") === "true",
  threshold: Number(thresholdSlider?.value ?? THRESHOLD_DEFAULT),
  gridStep: Number(gridSlider?.value ?? METABALL_STEP_DEFAULT),
  surface:
    validSurfaces.has(document.body?.dataset.surface ?? "")
      ? document.body.dataset.surface
      : "aurora",
  activeButton: null,
  hoverButton: null,
  currentTarget: { x: CENTER, y: CENTER - ORBIT_RADIUS, r: TARGET_RADIUS },
  morphFrame: 0,
  motionTimer: 0
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function lerp(from, to, t) {
  return from + (to - from) * t;
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2;
}

function edgeKey(a, b) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function pointKey(point) {
  return `${point.x.toFixed(3)},${point.y.toFixed(3)}`;
}

function polygonArea(points) {
  let area = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p = points[i];
    const next = points[i + 1];
    area += p.x * next.y - next.x * p.y;
  }
  return area / 2;
}

function pointInPolygon(point, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersects = yi > point.y !== yj > point.y &&
      point.x < ((xj - xi) * (point.y - yi)) / (yj - yi + 1e-8) + xi;
    if (intersects) {
      inside = !inside;
    }
  }
  return inside;
}

function smoothLoop(loop, iterations = 2) {
  let points = loop.slice(0, -1);
  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const next = [];
    for (let i = 0; i < points.length; i += 1) {
      const p = points[i];
      const q = points[(i + 1) % points.length];
      next.push({
        x: p.x * 0.75 + q.x * 0.25,
        y: p.y * 0.75 + q.y * 0.25
      });
      next.push({
        x: p.x * 0.25 + q.x * 0.75,
        y: p.y * 0.25 + q.y * 0.75
      });
    }
    points = next;
  }
  points.push({ ...points[0] });
  return points;
}

function loopToPath(loop) {
  const smoothed = smoothLoop(loop, 2);
  let d = `M ${smoothed[0].x.toFixed(2)} ${smoothed[0].y.toFixed(2)}`;
  for (let i = 1; i < smoothed.length; i += 1) {
    d += ` L ${smoothed[i].x.toFixed(2)} ${smoothed[i].y.toFixed(2)}`;
  }
  return `${d} Z`;
}

function resolveTarget(button) {
  if (!button) {
    return { x: CENTER, y: CENTER, r: TARGET_RADIUS };
  }
  return {
    x: CENTER + Number(button.dataset.x),
    y: CENTER + Number(button.dataset.y),
    r: TARGET_RADIUS
  };
}

function updateControlOutputs() {
  if (thresholdValue) {
    thresholdValue.textContent = state.threshold.toFixed(3);
  }
  if (gridValue) {
    gridValue.textContent = `${state.gridStep.toFixed(2)} px`;
  }
}

function setSurface(nextSurface) {
  const surface = validSurfaces.has(nextSurface) ? nextSurface : "aurora";
  state.surface = surface;

  if (document.body) {
    document.body.dataset.surface = surface;
  }

  surfaceButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.surface === surface);
  });
}

function positionButtons() {
  const total = buttons.length;
  buttons.forEach((button, index) => {
    const angle = (Number(button.dataset.angle) * Math.PI) / 180;
    const x = Math.cos(angle) * ORBIT_RADIUS;
    const y = Math.sin(angle) * ORBIT_RADIUS;
    button.dataset.x = x.toFixed(2);
    button.dataset.y = y.toFixed(2);
    button.style.setProperty("--tx", `${x}px`);
    button.style.setProperty("--ty", `${y}px`);
    button.style.setProperty("--open-delay", `${index * 22}ms`);
    button.style.setProperty("--close-delay", `${(total - index - 1) * 15}ms`);
  });
}

function getNeighbors(button) {
  const index = buttons.indexOf(button);
  if (index < 0 || buttons.length < 3) {
    return [];
  }
  return [
    buttons[(index - 1 + buttons.length) % buttons.length],
    buttons[(index + 1) % buttons.length]
  ];
}

function pulseClass(element, className, durationMs) {
  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);
  window.setTimeout(() => {
    element.classList.remove(className);
  }, durationMs);
}

function setActiveButton(nextButton) {
  buttons.forEach((button) => {
    const active = button === nextButton;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  if (label) {
    label.textContent = nextButton.dataset.label ?? "";
  }
  state.activeButton = nextButton;
}

function applyMenuMotionClass(opening) {
  if (!menu) {
    return;
  }
  menu.classList.remove("is-opening", "is-closing");
  void menu.offsetWidth;
  menu.classList.add(opening ? "is-opening" : "is-closing");

  if (state.motionTimer) {
    window.clearTimeout(state.motionTimer);
  }
  state.motionTimer = window.setTimeout(() => {
    menu.classList.remove("is-opening", "is-closing");
    state.motionTimer = 0;
  }, MENU_CLASS_DURATION);
}

function setMenuOpen(nextOpen) {
  const wasOpen = state.menuOpen;
  state.menuOpen = Boolean(nextOpen);

  if (menu) {
    menu.dataset.menuOpen = String(state.menuOpen);
    menu.classList.toggle("is-collapsed", !state.menuOpen);
  }
  if (menuToggle) {
    menuToggle.setAttribute("aria-expanded", String(state.menuOpen));
  }
  buttons.forEach((button) => {
    button.tabIndex = state.menuOpen ? 0 : -1;
  });

  if (wasOpen !== state.menuOpen) {
    applyMenuMotionClass(state.menuOpen);
  }

  if (!state.menuOpen) {
    state.hoverButton = null;
    if (state.morphFrame) {
      cancelAnimationFrame(state.morphFrame);
      state.morphFrame = 0;
    }
    if (liquidPath) {
      liquidPath.setAttribute("d", "");
    }
    return;
  }

  const target = resolveTarget(state.hoverButton ?? state.activeButton ?? buttons[0]);
  if (!wasOpen) {
    state.currentTarget = { x: CENTER, y: CENTER, r: TARGET_RADIUS };
    animateToTarget(target, 300);
    return;
  }
  state.currentTarget = target;
  renderMetaball();
}

function circlesForTarget(target) {
  const circles = [
    { x: CENTER, y: CENTER, r: CORE_RADIUS, weight: 1 },
    { x: target.x, y: target.y, r: target.r, weight: 1 }
  ];

  const distance = Math.hypot(target.x - CENTER, target.y - CENTER);
  if (distance > 28) {
    circles.push({
      x: lerp(CENTER, target.x, 0.5),
      y: lerp(CENTER, target.y, 0.5),
      r: Math.max(10, Math.min(CORE_RADIUS, target.r) * 0.34),
      weight: 0.42
    });
  }
  return circles;
}

function fieldValueAt(x, y, circles) {
  let total = 0;
  for (const circle of circles) {
    const dx = x - circle.x;
    const dy = y - circle.y;
    const distanceSquared = dx * dx + dy * dy + 0.0001;
    const radiusSquared = circle.r * circle.r;
    total += (circle.weight ?? 1) * ((radiusSquared * radiusSquared) / (distanceSquared * distanceSquared));
  }
  return total;
}

function interpolate(v1, v2, threshold) {
  const delta = v2 - v1;
  if (Math.abs(delta) < 1e-8) {
    return 0.5;
  }
  return clamp((threshold - v1) / delta, 0, 1);
}

function edgePoint(edge, x, y, step, a, b, c, d, threshold) {
  if (edge === 0) {
    const t = interpolate(a, b, threshold);
    return { x: x + t * step, y };
  }
  if (edge === 1) {
    const t = interpolate(b, c, threshold);
    return { x: x + step, y: y + t * step };
  }
  if (edge === 2) {
    const t = interpolate(d, c, threshold);
    return { x: x + t * step, y: y + step };
  }
  const t = interpolate(a, d, threshold);
  return { x, y: y + t * step };
}

function buildSegments(circles, step, threshold) {
  const cols = Math.floor(VIEWBOX_SIZE / step) + 1;
  const rows = Math.floor(VIEWBOX_SIZE / step) + 1;
  const values = new Array(rows);

  for (let row = 0; row < rows; row += 1) {
    const y = row * step;
    const line = new Float32Array(cols);
    for (let col = 0; col < cols; col += 1) {
      const x = col * step;
      line[col] = fieldValueAt(x, y, circles);
    }
    values[row] = line;
  }

  const segments = [];

  for (let row = 0; row < rows - 1; row += 1) {
    const y = row * step;
    for (let col = 0; col < cols - 1; col += 1) {
      const x = col * step;
      const a = values[row][col];
      const b = values[row][col + 1];
      const c = values[row + 1][col + 1];
      const d = values[row + 1][col];

      const index =
        (a >= threshold ? 1 : 0) |
        (b >= threshold ? 2 : 0) |
        (c >= threshold ? 4 : 0) |
        (d >= threshold ? 8 : 0);

      const pairs = CASE_SEGMENTS[index];
      if (pairs.length === 0) {
        continue;
      }

      for (const [fromEdge, toEdge] of pairs) {
        const p1 = edgePoint(fromEdge, x, y, step, a, b, c, d, threshold);
        const p2 = edgePoint(toEdge, x, y, step, a, b, c, d, threshold);
        if (p1.x === p2.x && p1.y === p2.y) {
          continue;
        }
        segments.push([p1, p2]);
      }
    }
  }

  return segments;
}

function stitchLoops(segments) {
  const points = new Map();
  const adjacency = new Map();
  const edges = new Map();

  function connect(a, b) {
    if (!adjacency.has(a)) {
      adjacency.set(a, []);
    }
    adjacency.get(a).push(b);
  }

  for (const [p1, p2] of segments) {
    const k1 = pointKey(p1);
    const k2 = pointKey(p2);
    if (k1 === k2) {
      continue;
    }
    const key = edgeKey(k1, k2);
    if (edges.has(key)) {
      continue;
    }
    edges.set(key, [k1, k2]);
    points.set(k1, p1);
    points.set(k2, p2);
    connect(k1, k2);
    connect(k2, k1);
  }

  const visited = new Set();
  const loops = [];

  for (const [key, [start, next]] of edges) {
    if (visited.has(key)) {
      continue;
    }

    const loopKeys = [start];
    let previous = start;
    let current = next;
    visited.add(key);

    let guard = 0;
    while (guard < 12000) {
      guard += 1;
      loopKeys.push(current);

      if (current === start) {
        break;
      }

      const candidates = (adjacency.get(current) ?? [])
        .filter((neighbor) => !visited.has(edgeKey(current, neighbor)));

      const nextNeighbor = candidates.find((neighbor) => neighbor !== previous) ?? candidates[0];

      if (!nextNeighbor) {
        const closeKey = edgeKey(current, start);
        const canClose = (adjacency.get(current) ?? []).includes(start) && !visited.has(closeKey);
        if (canClose) {
          visited.add(closeKey);
          current = start;
          continue;
        }
        break;
      }

      visited.add(edgeKey(current, nextNeighbor));
      previous = current;
      current = nextNeighbor;
    }

    if (loopKeys.length > 4 && loopKeys[0] === loopKeys[loopKeys.length - 1]) {
      loops.push(loopKeys.map((loopKey) => points.get(loopKey)));
    }
  }

  return loops;
}

function chooseLoop(loops) {
  if (loops.length === 0) {
    return null;
  }
  const corePoint = { x: CENTER, y: CENTER };
  const withCore = loops.filter((loop) => pointInPolygon(corePoint, loop.slice(0, -1)));
  const pool = withCore.length > 0 ? withCore : loops;
  pool.sort((left, right) => Math.abs(polygonArea(right)) - Math.abs(polygonArea(left)));
  return pool[0];
}

function renderMetaball() {
  if (!liquidPath) {
    return;
  }
  if (!state.menuOpen) {
    liquidPath.setAttribute("d", "");
    return;
  }

  const circles = circlesForTarget(state.currentTarget);
  const segments = buildSegments(circles, state.gridStep, state.threshold);
  const loops = stitchLoops(segments);
  const mainLoop = chooseLoop(loops);
  liquidPath.setAttribute("d", mainLoop ? loopToPath(mainLoop) : "");
}

function animateToTarget(target, duration = DURATION.switch) {
  if (state.morphFrame) {
    cancelAnimationFrame(state.morphFrame);
    state.morphFrame = 0;
  }

  if (reduceMotion || duration <= 0) {
    state.currentTarget = { ...target };
    renderMetaball();
    return;
  }

  const from = { ...state.currentTarget };
  const start = performance.now();

  function step(now) {
    const t = Math.min((now - start) / duration, 1);
    const eased = easeInOutCubic(t);
    const pulse = Math.sin(Math.PI * t) * (duration >= DURATION.switch ? 1.8 : 0.9);

    state.currentTarget = {
      x: lerp(from.x, target.x, eased),
      y: lerp(from.y, target.y, eased),
      r: lerp(from.r, target.r, eased) + pulse
    };
    renderMetaball();

    if (t < 1) {
      state.morphFrame = requestAnimationFrame(step);
      return;
    }

    state.currentTarget = { ...target };
    state.morphFrame = 0;
    renderMetaball();
  }

  state.morphFrame = requestAnimationFrame(step);
}

function activateButton(button) {
  if (!button) {
    return;
  }

  const previous = state.activeButton;
  setActiveButton(button);
  pulseClass(button, "is-dominant", DURATION.dominant);
  getNeighbors(button).forEach((neighbor) => {
    pulseClass(neighbor, "is-neighbor", DURATION.neighbor);
  });

  if (previous && previous !== button) {
    previous.classList.remove("is-dominant");
  }

  animateToTarget(resolveTarget(button), DURATION.switch);
}

buttons.forEach((button) => {
  button.addEventListener("click", () => {
    if (!state.menuOpen) {
      setMenuOpen(true);
    }
    state.hoverButton = null;
    activateButton(button);
  });

  button.addEventListener("pointerenter", () => {
    if (!state.menuOpen) {
      return;
    }
    state.hoverButton = button;
    animateToTarget(resolveTarget(button), DURATION.hover);
  });

  button.addEventListener("focus", () => {
    if (!state.menuOpen) {
      return;
    }
    state.hoverButton = button;
    animateToTarget(resolveTarget(button), DURATION.hover);
  });
});

menu?.addEventListener("pointerleave", () => {
  if (!state.menuOpen) {
    return;
  }
  state.hoverButton = null;
  animateToTarget(resolveTarget(state.activeButton), DURATION.hover);
});

menuToggle?.addEventListener("click", () => {
  setMenuOpen(!state.menuOpen);
});

thresholdSlider?.addEventListener("input", () => {
  state.threshold = Number(thresholdSlider.value);
  updateControlOutputs();
  renderMetaball();
});

gridSlider?.addEventListener("input", () => {
  state.gridStep = Number(gridSlider.value);
  updateControlOutputs();
  renderMetaball();
});

surfaceButtons.forEach((button) => {
  button.addEventListener("click", () => {
    setSurface(button.dataset.surface ?? "aurora");
  });
});

window.LiquidReelsOverlayV2 = {
  setMenuOpen,
  toggleMenu: () => setMenuOpen(!state.menuOpen),
  setThreshold(value) {
    state.threshold = clamp(Number(value), 0.66, 0.9);
    if (thresholdSlider) {
      thresholdSlider.value = state.threshold.toString();
    }
    updateControlOutputs();
    renderMetaball();
  },
  setGridStep(value) {
    state.gridStep = clamp(Number(value), 2, 4.5);
    if (gridSlider) {
      gridSlider.value = state.gridStep.toString();
    }
    updateControlOutputs();
    renderMetaball();
  },
  setSurface,
  activate(actionKey) {
    const target = buttons.find((button) => button.dataset.action === actionKey);
    if (!target) {
      return false;
    }
    if (!state.menuOpen) {
      setMenuOpen(true);
    }
    activateButton(target);
    return true;
  }
};

positionButtons();
setSurface(state.surface);
updateControlOutputs();
const initialActive = document.querySelector(".v2-btn.active") ?? buttons[0];
if (initialActive) {
  setActiveButton(initialActive);
  state.currentTarget = resolveTarget(initialActive);
}
setMenuOpen(state.menuOpen);
renderMetaball();
