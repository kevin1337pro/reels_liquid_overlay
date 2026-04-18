const frame = document.querySelector(".phone-frame");
const stage = document.querySelector(".reel-stage");
const menu = document.querySelector(".menu-anchor");
const menuToggle = document.getElementById("menuToggle");
const scanBtn = document.getElementById("scanBtn");
const edgeTightnessSlider = document.getElementById("edgeTightnessSlider");
const edgeTightnessValue = document.getElementById("edgeTightnessValue");
const edgePresetButtons = [...document.querySelectorAll(".edge-preset-btn")];
const buttons = [...document.querySelectorAll(".menu-btn")];
const label = document.getElementById("menuLabel");
const liquidPath = document.getElementById("liquidPath");
const radius = 86;

const validThemes = new Set(["ocean", "sunset", "mono"]);
const validDensities = new Set(["compact", "comfortable", "spacious"]);
const DURATION = {
  dominant: 420,
  returning: 360,
  neighbor: 300,
  liquid: 430
};
const MENU_SNAP_CLASS_DURATION = 520;
const BASE_BRIDGE_RADII = {
  core: 37,
  button: 31
};
const EDGE_TIGHTNESS_PRESETS = {
  subtle: 1,
  default: 1.25,
  tight: 1.5
};
const EDGE_TIGHTNESS_LIMITS = {
  min: 0.5,
  max: 2
};

let bridgeEdgeCompensation = EDGE_TIGHTNESS_PRESETS.default;
let bridgeRadii = {
  core: BASE_BRIDGE_RADII.core + bridgeEdgeCompensation,
  button: BASE_BRIDGE_RADII.button + bridgeEdgeCompensation
};

let activeButton = null;
let liquidAnimationFrame = 0;
let menuOpen = (menu?.dataset.menuOpen ?? "true") === "true";
let menuMotionTimeout = 0;

const config = {
  theme: stage?.dataset.theme ?? "ocean",
  density: frame?.dataset.density ?? "comfortable",
  edgeTightness: bridgeEdgeCompensation,
  menuActions: {},
  onMenuAction: null,
  onScanAction: null
};

function hasOwn(source, key) {
  return Object.prototype.hasOwnProperty.call(source, key);
}

function sanitizeTheme(theme) {
  return validThemes.has(theme) ? theme : "ocean";
}

function sanitizeDensity(density) {
  return validDensities.has(density) ? density : "comfortable";
}

function clampEdgeTightness(value) {
  return Math.min(EDGE_TIGHTNESS_LIMITS.max, Math.max(EDGE_TIGHTNESS_LIMITS.min, value));
}

function normalizeEdgeTightness(value) {
  if (typeof value === "string" && Object.prototype.hasOwnProperty.call(EDGE_TIGHTNESS_PRESETS, value)) {
    return EDGE_TIGHTNESS_PRESETS[value];
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return clampEdgeTightness(value);
  }
  return EDGE_TIGHTNESS_PRESETS.default;
}

function detectEdgePreset(value) {
  const tolerance = 0.001;
  const entries = Object.entries(EDGE_TIGHTNESS_PRESETS);
  for (const [key, preset] of entries) {
    if (Math.abs(preset - value) <= tolerance) {
      return key;
    }
  }
  return "custom";
}

function formatEdgeTightness(value) {
  return Number(value).toFixed(2);
}

function applyEdgeTightness(value) {
  bridgeEdgeCompensation = normalizeEdgeTightness(value);
  bridgeRadii = {
    core: BASE_BRIDGE_RADII.core + bridgeEdgeCompensation,
    button: BASE_BRIDGE_RADII.button + bridgeEdgeCompensation
  };
  config.edgeTightness = bridgeEdgeCompensation;
}

function syncEdgeTuneControls() {
  const snapshot = getConfig();

  if (edgeTightnessSlider) {
    edgeTightnessSlider.value = String(snapshot.edgeTightness);
  }
  if (edgeTightnessValue) {
    edgeTightnessValue.textContent = formatEdgeTightness(snapshot.edgeTightness);
  }
  if (edgePresetButtons.length > 0) {
    edgePresetButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.edgePreset === snapshot.edgePreset);
    });
  }
}

function setMenuOpen(nextOpen) {
  const wasOpen = menuOpen;
  menuOpen = Boolean(nextOpen);

  if (menu) {
    menu.dataset.menuOpen = String(menuOpen);
    menu.classList.toggle("is-collapsed", !menuOpen);
    if (wasOpen !== menuOpen) {
      menu.classList.remove("is-opening", "is-closing");
      void menu.offsetWidth;
      menu.classList.add(menuOpen ? "is-opening" : "is-closing");
      if (menuMotionTimeout) {
        window.clearTimeout(menuMotionTimeout);
      }
      menuMotionTimeout = window.setTimeout(() => {
        menu.classList.remove("is-opening", "is-closing");
        menuMotionTimeout = 0;
      }, MENU_SNAP_CLASS_DURATION);
    }
  }
  if (menuToggle) {
    menuToggle.setAttribute("aria-expanded", String(menuOpen));
    menuToggle.classList.toggle("is-open", menuOpen);
  }
  buttons.forEach((btn) => {
    btn.tabIndex = menuOpen ? 0 : -1;
  });

  if (!menuOpen) {
    if (liquidAnimationFrame) {
      cancelAnimationFrame(liquidAnimationFrame);
      liquidAnimationFrame = 0;
    }
    if (liquidPath) {
      liquidPath.setAttribute("d", "");
    }
    return;
  }

  if (activeButton) {
    updateLiquid(activeButton);
  }
}

function applyVisualConfig() {
  if (frame) {
    frame.dataset.density = sanitizeDensity(config.density);
  }
  if (stage) {
    stage.dataset.theme = sanitizeTheme(config.theme);
  }
}

function setButtonTransform(btn, x, y, scale) {
  btn.style.setProperty("--tx", `${x}px`);
  btn.style.setProperty("--ty", `${y}px`);
  btn.style.setProperty("--menu-scale", String(scale));
}

function positionButtons() {
  const total = buttons.length;
  buttons.forEach((btn, index) => {
    const angle = (Number(btn.dataset.angle) * Math.PI) / 180;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    const scale = btn.classList.contains("active") ? 1.12 : 1;
    btn.dataset.x = x.toFixed(2);
    btn.dataset.y = y.toFixed(2);
    btn.style.setProperty("--open-delay", `${index * 22}ms`);
    btn.style.setProperty("--close-delay", `${(total - index - 1) * 16}ms`);
    setButtonTransform(btn, x, y, scale);
  });
}

function liquidBridge(x1, y1, r1, x2, y2, r2) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const perp = angle + Math.PI / 2;
  const c1x = x1 + Math.cos(angle) * 34;
  const c1y = y1 + Math.sin(angle) * 34;
  const c2x = x2 - Math.cos(angle) * 34;
  const c2y = y2 - Math.sin(angle) * 34;
  const p1 = [x1 + Math.cos(perp) * r1, y1 + Math.sin(perp) * r1];
  const p2 = [x2 + Math.cos(perp) * r2, y2 + Math.sin(perp) * r2];
  const p3 = [x2 - Math.cos(perp) * r2, y2 - Math.sin(perp) * r2];
  const p4 = [x1 - Math.cos(perp) * r1, y1 - Math.sin(perp) * r1];
  return `M ${p1[0]} ${p1[1]} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2[0]} ${p2[1]} L ${p3[0]} ${p3[1]} C ${c2x} ${c2y}, ${c1x} ${c1y}, ${p4[0]} ${p4[1]} Z`;
}

function setLiquidBridge(fromX, fromY, fromRadius, toX, toY, toRadius) {
  if (!liquidPath) {
    return;
  }
  liquidPath.setAttribute(
    "d",
    liquidBridge(fromX + 110, fromY + 110, fromRadius, toX + 110, toY + 110, toRadius)
  );
}

function setLiquidFromCore(
  targetX,
  targetY,
  coreRadius = bridgeRadii.core,
  targetRadius = bridgeRadii.button
) {
  setLiquidBridge(0, 0, coreRadius, targetX, targetY, targetRadius);
}

function updateLiquid(targetBtn) {
  if (!targetBtn) {
    return;
  }
  setLiquidFromCore(Number(targetBtn.dataset.x), Number(targetBtn.dataset.y));
}

function triggerClickEffect(btn) {
  btn.classList.remove("is-clicked");
  // Restart the animation for rapid repeated clicks.
  void btn.offsetWidth;
  btn.classList.add("is-clicked");
}

function pulseClass(btn, className, durationMs) {
  btn.classList.remove(className);
  void btn.offsetWidth;
  btn.classList.add(className);
  window.setTimeout(() => {
    btn.classList.remove(className);
  }, durationMs);
}

function easeInOutQuad(t) {
  return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
}

function animateLiquidTravel(fromBtn, toBtn) {
  if (!toBtn) {
    return;
  }
  const startBtn = fromBtn ?? toBtn;
  const fromX = Number(startBtn.dataset.x);
  const fromY = Number(startBtn.dataset.y);
  const toX = Number(toBtn.dataset.x);
  const toY = Number(toBtn.dataset.y);
  const startedAt = performance.now();

  if (liquidAnimationFrame) {
    cancelAnimationFrame(liquidAnimationFrame);
  }

  function frameStep(now) {
    const t = Math.min((now - startedAt) / DURATION.liquid, 1);
    const eased = easeInOutQuad(t);
    if (eased < 0.62) {
      const phase = eased / 0.62;
      const burst = Math.sin(Math.PI * phase);
      const fromRadius = bridgeRadii.button + burst * 0.7;
      const toRadius = bridgeRadii.button + burst * 1.05;
      setLiquidBridge(fromX, fromY, fromRadius, toX, toY, toRadius);
    } else {
      const phase = (eased - 0.62) / 0.38;
      const pulse = Math.sin(Math.PI * phase);
      const anchorX = fromX + (0 - fromX) * phase;
      const anchorY = fromY + (0 - fromY) * phase;
      const coreRadius =
        bridgeRadii.button + (bridgeRadii.core - bridgeRadii.button) * phase + pulse * 0.5;
      const targetRadius = bridgeRadii.button + pulse * 0.4;
      setLiquidBridge(anchorX, anchorY, coreRadius, toX, toY, targetRadius);
    }

    if (t < 1) {
      liquidAnimationFrame = requestAnimationFrame(frameStep);
      return;
    }
    liquidAnimationFrame = 0;
    updateLiquid(toBtn);
  }

  liquidAnimationFrame = requestAnimationFrame(frameStep);
}

function dispatchOverlayEvent(name, detail) {
  const event = new CustomEvent(name, { detail });
  stage?.dispatchEvent(event);
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

function menuPayload(btn, source) {
  return {
    key: btn.dataset.action ?? "unknown",
    id: btn.dataset.action ?? "unknown",
    label: btn.dataset.label ?? "",
    source,
    element: btn
  };
}

function scanPayload(source) {
  return {
    key: scanBtn?.dataset.action ?? "open_qr",
    id: scanBtn?.dataset.action ?? "open_qr",
    label: scanBtn?.textContent?.trim() ?? "QR öffnen",
    source,
    element: scanBtn
  };
}

function runMenuActions(payload) {
  const handler = config.menuActions[payload.key];
  if (typeof handler === "function") {
    handler(payload);
  }
  if (typeof config.onMenuAction === "function") {
    config.onMenuAction(payload);
  }
  dispatchOverlayEvent("liquid:menu-action", payload);
}

function runScanActions(payload) {
  if (typeof config.onScanAction === "function") {
    config.onScanAction(payload);
  }
  dispatchOverlayEvent("liquid:scan-action", payload);
}

function getNeighbors(btn) {
  const idx = buttons.indexOf(btn);
  if (idx < 0 || buttons.length < 3) {
    return [];
  }
  return [
    buttons[(idx - 1 + buttons.length) % buttons.length],
    buttons[(idx + 1) % buttons.length]
  ].filter((candidate) => candidate !== btn);
}

function updateActiveState(nextBtn) {
  buttons.forEach((button) => {
    const isActive = button === nextBtn;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
  if (label) {
    label.textContent = nextBtn.dataset.label ?? "";
  }
  activeButton = nextBtn;
  positionButtons();
}

function triggerMenuAction(btn, source) {
  if (!btn) {
    return;
  }
  const previousActive = activeButton;

  updateActiveState(btn);
  triggerClickEffect(btn);
  pulseClass(btn, "is-dominant", DURATION.dominant);

  if (previousActive && previousActive !== btn) {
    pulseClass(previousActive, "is-returning", DURATION.returning);
  }

  getNeighbors(btn).forEach((neighbor) => {
    pulseClass(neighbor, "is-neighbor-react", DURATION.neighbor);
  });

  animateLiquidTravel(previousActive ?? btn, btn);
  runMenuActions(menuPayload(btn, source));
}

function animateStageEntry() {
  if (!stage) {
    return;
  }
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (prefersReducedMotion) {
    stage.classList.remove("is-entering");
    stage.classList.add("is-ready");
    return;
  }
  stage.classList.add("is-entering");
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      stage.classList.add("is-ready");
    });
  });
}

function setConfig(nextConfig = {}) {
  if (hasOwn(nextConfig, "theme")) {
    config.theme = sanitizeTheme(nextConfig.theme);
  }
  if (hasOwn(nextConfig, "density")) {
    config.density = sanitizeDensity(nextConfig.density);
  }
  if (hasOwn(nextConfig, "menuOpen")) {
    setMenuOpen(Boolean(nextConfig.menuOpen));
  }
  if (hasOwn(nextConfig, "edgeTightness")) {
    applyEdgeTightness(nextConfig.edgeTightness);
  }
  if (hasOwn(nextConfig, "menuActions")) {
    config.menuActions = typeof nextConfig.menuActions === "object" && nextConfig.menuActions !== null
      ? { ...nextConfig.menuActions }
      : {};
  }
  if (hasOwn(nextConfig, "onMenuAction")) {
    config.onMenuAction = typeof nextConfig.onMenuAction === "function" ? nextConfig.onMenuAction : null;
  }
  if (hasOwn(nextConfig, "onScanAction")) {
    config.onScanAction = typeof nextConfig.onScanAction === "function" ? nextConfig.onScanAction : null;
  }
  applyVisualConfig();
  if (activeButton) {
    updateLiquid(activeButton);
  }
  syncEdgeTuneControls();
}

function getConfig() {
  return {
    theme: config.theme,
    density: config.density,
    menuOpen,
    edgeTightness: config.edgeTightness,
    edgePreset: detectEdgePreset(config.edgeTightness),
    menuActions: { ...config.menuActions },
    onMenuAction: config.onMenuAction,
    onScanAction: config.onScanAction
  };
}

function activateByKey(actionKey, source = "api") {
  const target = buttons.find((btn) => btn.dataset.action === actionKey);
  if (!target) {
    return false;
  }
  if (!menuOpen) {
    setMenuOpen(true);
  }
  triggerMenuAction(target, source);
  return true;
}

buttons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!menuOpen) {
      return;
    }
    triggerMenuAction(btn, "click");
  });
  btn.addEventListener("pointerenter", () => {
    if (!menuOpen) {
      return;
    }
    updateLiquid(btn);
  });
  btn.addEventListener("focus", () => {
    if (!menuOpen) {
      return;
    }
    updateLiquid(btn);
  });
});

menu?.addEventListener("pointerleave", () => {
  if (menuOpen && activeButton) {
    updateLiquid(activeButton);
  }
});

menuToggle?.addEventListener("click", () => {
  setMenuOpen(!menuOpen);
});

edgePresetButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    setConfig({ edgeTightness: btn.dataset.edgePreset });
  });
});

edgeTightnessSlider?.addEventListener("input", () => {
  setConfig({ edgeTightness: Number(edgeTightnessSlider.value) });
});

scanBtn?.addEventListener("click", () => {
  const payload = scanPayload("scan-button");
  runScanActions(payload);
});

window.LiquidReelsOverlay = {
  setConfig,
  getConfig,
  setTheme: (theme) => setConfig({ theme }),
  setDensity: (density) => setConfig({ density }),
  setMenuOpen: (open) => setConfig({ menuOpen: Boolean(open) }),
  toggleMenu: () => setMenuOpen(!menuOpen),
  setEdgeTightness: (edgeTightness) => setConfig({ edgeTightness }),
  setEdgePreset: (preset) => setConfig({ edgeTightness: preset }),
  activate: (actionKey) => activateByKey(actionKey, "api")
};

positionButtons();
applyEdgeTightness(config.edgeTightness);
applyVisualConfig();
const initialActiveButton = document.querySelector(".menu-btn.active") ?? buttons[0];
if (initialActiveButton) {
  updateActiveState(initialActiveButton);
  updateLiquid(initialActiveButton);
}
setMenuOpen(menuOpen);
syncEdgeTuneControls();
animateStageEntry();
