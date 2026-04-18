import { useEffect, useMemo, useRef, useState } from "react";
import "./liquidReelsOverlay.css";

const MENU_ITEMS = [
  { key: "plus", action: "plus", label: "Plus", angle: -90, icon: "/icons/plus-white.svg" },
  { key: "heart", action: "like", label: "Herz", angle: -38, icon: "/icons/heart-white.svg" },
  { key: "share", action: "share", label: "Weiterleiten", angle: 10, icon: "/icons/share-white.svg" },
  { key: "save", action: "save", label: "Speichern", angle: 58, icon: "/icons/save-white.svg" },
  { key: "settings", action: "settings", label: "Einstellungen", angle: 106, icon: "/icons/settings-white.svg" },
  { key: "expand", action: "expand", label: "Aufklappen", angle: 154, icon: "/icons/expand-white.svg" },
  { key: "send", action: "send", label: "Absenden", angle: 202, icon: "/icons/send-white.svg" }
];

const DURATION = {
  dominant: 420,
  returning: 360,
  neighbor: 300,
  clicked: 450,
  liquid: 430
};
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

const validThemes = new Set(["ocean", "sunset", "mono"]);
const validDensities = new Set(["compact", "comfortable", "spacious"]);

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

function resolveBridgeRadii(edgeTightness) {
  const compensation = normalizeEdgeTightness(edgeTightness);
  return {
    compensation,
    core: BASE_BRIDGE_RADII.core + compensation,
    button: BASE_BRIDGE_RADII.button + compensation
  };
}

function easeInOutQuad(t) {
  return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
}

function bridgePath(x1, y1, r1, x2, y2, r2) {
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

function bridgeGeometry(fromX, fromY, fromRadius, toX, toY, toRadius) {
  return {
    fromX,
    fromY,
    fromRadius,
    toX,
    toY,
    toRadius
  };
}

function coreGeometryForItem(
  item,
  bridgeRadii,
  coreRadius = bridgeRadii.core,
  targetRadius = bridgeRadii.button
) {
  return bridgeGeometry(0, 0, coreRadius, item.x, item.y, targetRadius);
}

export default function LiquidReelsOverlay({
  theme = "ocean",
  density = "comfortable",
  edgeTightness = "default",
  initialActiveKey = MENU_ITEMS[0].key,
  initialMenuOpen = true,
  menuActions = {},
  onMenuAction,
  onScanAction,
  motionPreset = "staged",
  scanLabel = "QR öffnen",
  className = ""
}) {
  const radius = 86;
  const positioned = useMemo(
    () =>
      MENU_ITEMS.map((item) => {
        const angle = (item.angle * Math.PI) / 180;
        return { ...item, x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
      }),
    []
  );

  const initialItem = useMemo(
    () => positioned.find((item) => item.key === initialActiveKey) ?? positioned[0],
    [initialActiveKey, positioned]
  );
  const bridgeRadii = useMemo(() => resolveBridgeRadii(edgeTightness), [edgeTightness]);

  const [activeKey, setActiveKey] = useState(initialItem.key);
  const [menuOpen, setMenuOpen] = useState(Boolean(initialMenuOpen));
  const [menuMotionClass, setMenuMotionClass] = useState("");
  const [hoveredKey, setHoveredKey] = useState(null);
  const [clickedKey, setClickedKey] = useState(null);
  const [dominantKey, setDominantKey] = useState(null);
  const [returningKey, setReturningKey] = useState(null);
  const [neighborKeys, setNeighborKeys] = useState([]);
  const [isReady, setIsReady] = useState(motionPreset === "none");
  const [liquidGeometry, setLiquidGeometry] = useState(() => coreGeometryForItem(initialItem, bridgeRadii));

  const activeItem = useMemo(
    () => positioned.find((item) => item.key === activeKey) ?? positioned[0],
    [activeKey, positioned]
  );

  const liquidFrameRef = useRef(0);
  const liquidAnimatingRef = useRef(false);
  const menuMotionTimerRef = useRef(0);

  useEffect(() => {
    setMenuOpen(Boolean(initialMenuOpen));
    setMenuMotionClass("");
  }, [initialMenuOpen]);

  useEffect(() => {
    if (!menuOpen) {
      setHoveredKey(null);
    }
  }, [menuOpen]);

  useEffect(() => {
    if (positioned.some((item) => item.key === initialActiveKey)) {
      const next = positioned.find((item) => item.key === initialActiveKey);
      setActiveKey(initialActiveKey);
      if (next) {
        setLiquidGeometry(coreGeometryForItem(next, bridgeRadii));
      }
    }
  }, [bridgeRadii, initialActiveKey, positioned]);

  useEffect(() => {
    if (!clickedKey) {
      return undefined;
    }
    const timer = window.setTimeout(() => setClickedKey(null), DURATION.clicked);
    return () => window.clearTimeout(timer);
  }, [clickedKey]);

  useEffect(() => {
    if (!dominantKey) {
      return undefined;
    }
    const timer = window.setTimeout(() => setDominantKey(null), DURATION.dominant);
    return () => window.clearTimeout(timer);
  }, [dominantKey]);

  useEffect(() => {
    if (!returningKey) {
      return undefined;
    }
    const timer = window.setTimeout(() => setReturningKey(null), DURATION.returning);
    return () => window.clearTimeout(timer);
  }, [returningKey]);

  useEffect(() => {
    if (!neighborKeys.length) {
      return undefined;
    }
    const timer = window.setTimeout(() => setNeighborKeys([]), DURATION.neighbor);
    return () => window.clearTimeout(timer);
  }, [neighborKeys]);

  useEffect(() => {
    if (motionPreset === "none" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setIsReady(true);
      return undefined;
    }
    setIsReady(false);
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => setIsReady(true));
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [motionPreset]);

  useEffect(
    () => () => {
      if (menuMotionTimerRef.current) {
        window.clearTimeout(menuMotionTimerRef.current);
      }
      if (liquidFrameRef.current) {
        window.cancelAnimationFrame(liquidFrameRef.current);
      }
    },
    []
  );

  useEffect(() => {
    if (!menuOpen) {
      if (liquidFrameRef.current) {
        window.cancelAnimationFrame(liquidFrameRef.current);
        liquidFrameRef.current = 0;
      }
      liquidAnimatingRef.current = false;
      return;
    }
    if (liquidAnimatingRef.current) {
      return;
    }
    if (hoveredKey) {
      const hoveredItem = positioned.find((item) => item.key === hoveredKey);
      if (hoveredItem) {
        setLiquidGeometry(coreGeometryForItem(hoveredItem, bridgeRadii));
        return;
      }
    }
    setLiquidGeometry(coreGeometryForItem(activeItem, bridgeRadii));
  }, [activeItem, bridgeRadii, hoveredKey, menuOpen, positioned]);

  function getNeighborKeys(nextKey) {
    const index = positioned.findIndex((item) => item.key === nextKey);
    if (index < 0 || positioned.length < 3) {
      return [];
    }
    return [
      positioned[(index - 1 + positioned.length) % positioned.length].key,
      positioned[(index + 1) % positioned.length].key
    ];
  }

  function animateLiquidTravel(fromItem, toItem) {
    if (!fromItem || !toItem) {
      return;
    }
    if (liquidFrameRef.current) {
      window.cancelAnimationFrame(liquidFrameRef.current);
    }

    const startX = fromItem.x;
    const startY = fromItem.y;
    const targetX = toItem.x;
    const targetY = toItem.y;
    const startedAt = performance.now();
    liquidAnimatingRef.current = true;

    function step(now) {
      const t = Math.min((now - startedAt) / DURATION.liquid, 1);
      const eased = easeInOutQuad(t);
      if (eased < 0.62) {
        const phase = eased / 0.62;
        const burst = Math.sin(Math.PI * phase);
        const fromRadius = bridgeRadii.button + burst * 0.7;
        const toRadius = bridgeRadii.button + burst * 1.05;
        setLiquidGeometry(bridgeGeometry(startX, startY, fromRadius, targetX, targetY, toRadius));
      } else {
        const phase = (eased - 0.62) / 0.38;
        const pulse = Math.sin(Math.PI * phase);
        const anchorX = startX + (0 - startX) * phase;
        const anchorY = startY + (0 - startY) * phase;
        const coreRadius =
          bridgeRadii.button + (bridgeRadii.core - bridgeRadii.button) * phase + pulse * 0.5;
        const targetRadius = bridgeRadii.button + pulse * 0.4;
        setLiquidGeometry(bridgeGeometry(anchorX, anchorY, coreRadius, targetX, targetY, targetRadius));
      }

      if (t < 1) {
        liquidFrameRef.current = window.requestAnimationFrame(step);
        return;
      }
      liquidAnimatingRef.current = false;
      liquidFrameRef.current = 0;
      setLiquidGeometry(coreGeometryForItem(toItem, bridgeRadii));
    }

    liquidFrameRef.current = window.requestAnimationFrame(step);
  }

  const path = bridgePath(
    liquidGeometry.fromX + 110,
    liquidGeometry.fromY + 110,
    liquidGeometry.fromRadius,
    liquidGeometry.toX + 110,
    liquidGeometry.toY + 110,
    liquidGeometry.toRadius
  );
  const resolvedTheme = sanitizeTheme(theme);
  const resolvedDensity = sanitizeDensity(density);

  const frameClassName = ["lr-phone-frame", className].filter(Boolean).join(" ");
  const shouldAnimateEntry = motionPreset !== "none";
  const stageClassName = [
    "lr-reel-stage",
    shouldAnimateEntry ? "is-entering" : "",
    shouldAnimateEntry && isReady ? "is-ready" : ""
  ]
    .filter(Boolean)
    .join(" ");

  function emitMenuAction(item, source) {
    const payload = {
      key: item.action,
      id: item.key,
      label: item.label,
      item,
      source
    };
    const directActionHandler = menuActions?.[item.action];
    const keyHandler = menuActions?.[item.key];
    const handler = typeof directActionHandler === "function" ? directActionHandler : keyHandler;
    if (typeof handler === "function") {
      handler(payload);
    }
    if (typeof onMenuAction === "function") {
      onMenuAction(payload);
    }
  }

  function emitScanAction(source) {
    if (typeof onScanAction !== "function") {
      return;
    }
    onScanAction({
      key: "open_qr",
      id: "open_qr",
      label: scanLabel,
      source
    });
  }

  function handleMenuClick(item) {
    if (!menuOpen) {
      return;
    }
    const previousItem = activeItem;
    setClickedKey(item.key);
    setDominantKey(item.key);
    setNeighborKeys(getNeighborKeys(item.key));
    if (previousItem.key !== item.key) {
      setReturningKey(previousItem.key);
    }
    setActiveKey(item.key);
    animateLiquidTravel(previousItem, item);
    emitMenuAction(item, "click");
  }

  function toggleMenu() {
    setMenuOpen((prevOpen) => {
      const nextOpen = !prevOpen;
      setMenuMotionClass(nextOpen ? "is-opening" : "is-closing");
      if (menuMotionTimerRef.current) {
        window.clearTimeout(menuMotionTimerRef.current);
      }
      menuMotionTimerRef.current = window.setTimeout(() => {
        setMenuMotionClass("");
        menuMotionTimerRef.current = 0;
      }, 520);
      return nextOpen;
    });
  }

  return (
    <main className={frameClassName} data-density={resolvedDensity}>
      <section className={stageClassName} data-theme={resolvedTheme}>
        <div className="lr-bg-orb lr-orb-a" />
        <div className="lr-bg-orb lr-orb-b" />
        <div className="lr-grain" />

        <div className="lr-top-bar lr-glass">
          <div>
            <p className="lr-eyebrow">PHINIX · LIQUID UI</p>
            <h1>Future Motion Screen</h1>
          </div>
          <div className="lr-live-pill">LIVE</div>
        </div>

        <div className="lr-content-copy lr-glass lr-soft">
          <h2>Scroll-stoppende DOOH-Oberfläche</h2>
          <p>
            Ein 9:16 Premium-Overlay mit radialem Liquid-Menü, das wie ein Social-Reel wirkt
            und deinen Screen sofort futuristisch macht.
          </p>
          <div className="lr-cta-row">
            <span>Mehr Interaktion</span>
            <span>Mehr Aufmerksamkeit</span>
          </div>
        </div>

        <div className="lr-bottom-meta lr-glass lr-soft">
          <div>
            <strong>@phinix.screens</strong>
            <p>liquid navigation concept · premium UI prototype</p>
          </div>
          <button
            className="lr-scan-btn"
            type="button"
            data-action="open_qr"
            onClick={() => emitScanAction("scan-button")}
          >
            {scanLabel}
          </button>
        </div>

        <div
          className={["lr-menu-anchor", menuOpen ? "" : "is-collapsed", menuMotionClass].filter(Boolean).join(" ")}
          data-menu-open={menuOpen ? "true" : "false"}
          onPointerLeave={() => {
            if (!menuOpen) {
              return;
            }
            setHoveredKey(null);
            if (!liquidAnimatingRef.current) {
              setLiquidGeometry(coreGeometryForItem(activeItem, bridgeRadii));
            }
          }}
        >
          <svg className="lr-liquid-link" viewBox="0 0 220 220" aria-hidden="true">
            <defs>
              <linearGradient id="lrLiquidBridgeBase" x1="20%" y1="12%" x2="82%" y2="88%">
                <stop offset="0%" stopColor="rgba(255,255,255,0.18)" />
                <stop offset="46%" stopColor="rgba(255,255,255,0.13)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0.1)" />
              </linearGradient>
              <linearGradient id="lrLiquidBridgeGloss" x1="18%" y1="8%" x2="78%" y2="90%">
                <stop offset="0%" stopColor="rgba(255,255,255,0.26)" />
                <stop offset="38%" stopColor="rgba(255,255,255,0.08)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0)" />
              </linearGradient>
              <filter id="lrLiquidGlassFx" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur in="SourceGraphic" stdDeviation="1.35" result="liquidSoft" />
                <feBlend in="SourceGraphic" in2="liquidSoft" mode="normal" result="liquidBase" />
                <feDropShadow in="liquidBase" dx="0" dy="9" stdDeviation="8.5" floodColor="#000000" floodOpacity="0.22" />
              </filter>
            </defs>
            <path
              d={menuOpen ? path : ""}
              className="lr-liquid-bridge-base"
              fill="url(#lrLiquidBridgeBase)"
              filter="url(#lrLiquidGlassFx)"
              opacity="0.88"
            />
            <path
              d={menuOpen ? path : ""}
              className="lr-liquid-bridge-rim"
              fill="none"
              stroke="rgba(255,255,255,0.2)"
              strokeWidth="1"
            />
            <path
              d={menuOpen ? path : ""}
              className="lr-liquid-bridge-gloss"
              fill="none"
              stroke="url(#lrLiquidBridgeGloss)"
              strokeWidth="4.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          <button
            className={["lr-menu-core", "lr-glass", menuOpen ? "is-open" : ""].filter(Boolean).join(" ")}
            type="button"
            aria-label="Menü umschalten"
            aria-expanded={menuOpen}
            onClick={toggleMenu}
          >
            MENU
          </button>

          {positioned.map((item, index) => {
            const isActive = activeKey === item.key;
            const isClicked = clickedKey === item.key;
            const isDominant = dominantKey === item.key;
            const isReturning = returningKey === item.key;
            const isNeighbor = neighborKeys.includes(item.key);
            return (
              <button
                key={item.key}
                type="button"
                className={[
                  "lr-menu-btn",
                  isActive ? "active" : "",
                  isClicked ? "is-clicked" : "",
                  isDominant ? "is-dominant" : "",
                  isReturning ? "is-returning" : "",
                  isNeighbor ? "is-neighbor-react" : ""
                ]
                  .filter(Boolean)
                  .join(" ")}
                style={{
                  "--tx": `${item.x}px`,
                  "--ty": `${item.y}px`,
                  "--menu-scale": isActive ? "1.12" : "1",
                  "--open-delay": `${index * 22}ms`,
                  "--close-delay": `${(positioned.length - index - 1) * 16}ms`
                }}
                data-action={item.action}
                onClick={() => handleMenuClick(item)}
                onPointerEnter={() => {
                  if (!menuOpen) {
                    return;
                  }
                  setHoveredKey(item.key);
                  if (!liquidAnimatingRef.current) {
                    setLiquidGeometry(coreGeometryForItem(item, bridgeRadii));
                  }
                }}
                onFocus={() => {
                  if (!menuOpen) {
                    return;
                  }
                  setHoveredKey(item.key);
                  if (!liquidAnimatingRef.current) {
                    setLiquidGeometry(coreGeometryForItem(item, bridgeRadii));
                  }
                }}
                onBlur={() => {
                  if (!menuOpen) {
                    return;
                  }
                  setHoveredKey(null);
                  if (!liquidAnimatingRef.current) {
                    setLiquidGeometry(coreGeometryForItem(activeItem, bridgeRadii));
                  }
                }}
                aria-label={item.label}
                aria-pressed={isActive}
                tabIndex={menuOpen ? 0 : -1}
              >
                <img src={item.icon} alt={item.label} />
              </button>
            );
          })}

          <div className="lr-menu-label lr-glass lr-soft" aria-live="polite">
            {activeItem.label}
          </div>
        </div>
      </section>
    </main>
  );
}
