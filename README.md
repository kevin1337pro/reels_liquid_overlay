# Liquid Reels Overlay (9:16)

Liquid-Reels-UI als sofort nutzbare Browser-Demo plus React-Komponente.

## Projektstatus

Dieses Repository ist als vollständiges Demo-Projekt initialisiert und erweitert:

- lokaler Node-Dev-Server über `npm run dev`
- echte Action-Callbacks für Menü und Scan-Button
- Variantenmodus für `theme` und `density`
- gestaffelte Entry-Animation (ohne externe Lib)
- Menü-Transition mit Dominanzwechsel (Grow, Neighbor-Reaction, Liquid-Pull, Return)
- konsistente Umsetzung für Vanilla und React
- V2-Demo mit Metaball-Field + Marching-Squares-Contour (`index-v2.html`)
- V2-Surface-Presets: `Aurora`, `Graphite`, `Pearl` (rein visuell)

## Struktur

```text
reels_liquid_overlay/
├─ index.html
├─ index-v2.html
├─ styles.css
├─ styles-v2.css
├─ script.js
├─ script-v2.js
├─ LiquidReelsOverlay.jsx
├─ liquidReelsOverlay.css
├─ icons/
├─ scripts/
│  └─ dev-server.mjs
├─ package.json
├─ package-recommendations.md
└─ README.md
```

## Schnellstart

```bash
npm run dev
```

Dann öffnen: `http://localhost:4173`

- V1: `http://localhost:4173/index.html`
- V2 (Metaball): `http://localhost:4173/index-v2.html`

## Vanilla API (`script.js`)

Nach dem Laden steht `window.LiquidReelsOverlay` zur Verfügung.

### Konfiguration setzen

```html
<script>
  window.LiquidReelsOverlay.setConfig({
    theme: "sunset",         // ocean | sunset | mono
    density: "spacious",     // compact | comfortable | spacious
    edgeTightness: "tight",  // subtle | default | tight | number (0.5 - 2.0)
    onMenuAction: (payload) => {
      console.log("menu action", payload.key, payload.label);
    },
    onScanAction: (payload) => {
      console.log("scan action", payload.key);
    },
    menuActions: {
      share: (payload) => console.log("share handler", payload),
      save: (payload) => console.log("save handler", payload)
    }
  });

  // Optional: programmatisch aktivieren
  window.LiquidReelsOverlay.activate("share");
  window.LiquidReelsOverlay.setEdgePreset("subtle");
  window.LiquidReelsOverlay.setEdgeTightness(1.35);
</script>
```

### Events abhören

```js
window.addEventListener("liquid:menu-action", (event) => {
  console.log(event.detail);
});

window.addEventListener("liquid:scan-action", (event) => {
  console.log(event.detail);
});
```

## React-Nutzung

1. Kopiere `LiquidReelsOverlay.jsx`, `liquidReelsOverlay.css` und `icons/` in dein React-Projekt.
2. Verwende die Komponente mit Props:

```jsx
import LiquidReelsOverlay from "./LiquidReelsOverlay";

export default function App() {
  return (
    <LiquidReelsOverlay
      theme="ocean"
      density="comfortable"
      edgeTightness="tight"
      motionPreset="staged"
      onMenuAction={(payload) => {
        console.log("menu", payload.key, payload.label);
      }}
      onScanAction={(payload) => {
        console.log("scan", payload.key);
      }}
      menuActions={{
        share: (payload) => console.log("share", payload),
        settings: (payload) => console.log("settings", payload)
      }}
    />
  );
}
```

### Relevante React-Props

- `theme`: `ocean | sunset | mono`
- `density`: `compact | comfortable | spacious`
- `edgeTightness`: `subtle | default | tight | number (0.5 - 2.0)`
- `motionPreset`: `staged | none`
- `menuActions`: Objekt mit Handlern pro Action-Key (`plus`, `like`, `share`, `save`, `settings`, `expand`, `send`)
- `onMenuAction(payload)`: globaler Callback für jede Menüaktion
- `onScanAction(payload)`: Callback für den QR-Button
- `initialActiveKey`: initial aktiver Button-Key
- `scanLabel`: Label des QR-Buttons

## Nächste sinnvolle Schritte

1. Reale Produkt-Features an Action-Handler koppeln (Share API, Save API, Routing).
2. Playwright-Screenshots für visuelle Regression (Themes + Density-Kombis) ergänzen.
3. Komponente als internes UI-Package exportieren.

## Optionale Pakete

Siehe [package-recommendations.md](package-recommendations.md).
