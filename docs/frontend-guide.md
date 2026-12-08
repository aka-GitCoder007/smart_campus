# Frontend Developer Guide — Smart Campus

## 1. Technology Stack
- **Markup & Styles:** Semantic HTML5, CSS3 Custom Properties, Bootstrap 5.3.3 (grid/forms/dropdowns via CDN)
- **Scripting:** Native Browser ES6+ Modules (`type="module"`) — zero build step, no Node/bundler runtime dependencies
- **Icons & Charts:** Lucide Icons (`0.468.0` UMD) and Chart.js (`4.4.7` UMD)
- **Typography:** `Plus Jakarta Sans` (headings) and `Inter` (body) via Google Fonts

---

## 2. Architecture & Folder Structure

```text
├── index.html                  # App root, Campus Eclipse pre-paint loader, CDN styles/scripts
├── README.md                   # Project overview & quick start
├── .gitignore                  # Git exclusions
├── docs/                       # Architecture, API contract, data model, permissions, handover, QA
└── assets/
    ├── css/
    │   ├── tokens.css          # Digital Campus + Campus Midnight palette & CSS variables
    │   ├── base.css            # Resets, typography, accessibility helpers (.skip-link, .min-w-0)
    │   ├── animations.css      # Micro-interactions, count-ups, skeleton pulse, reduced-motion rules
    │   ├── theme-eclipse.css   # Celestial toggle visuals & View Transition circular clip-path reveal
    │   ├── shell.css           # Sidebar, Topbar, mobile drawer, student bottom nav, breakpoints
    │   ├── components.css      # Bento grid (.dc-bento-grid), StatCard, DataTable, Modals, Toasts, Badges
    │   ├── auth.css            # Split login/register & recovery card layouts
    │   ├── student.css         # Student Bento hero & attendance bars
    │   ├── faculty.css         # Faculty workspace styles
    │   └── admin.css           # Admin Command Centre KPIs, dense tables, split ticket view
    └── js/
        ├── app.js              # Hash router, role route guards, shell hydration, remote sync listener
        ├── config/
        │   ├── constants.js    # ROLES, TICKET_STATUS, DEFAULT_SYSTEM_CONFIG, APP_META
        │   └── navigation.js   # ROUTES & ROLE_NAVIGATION definitions for all 28 screens
        ├── data/
        │   └── mockData.js     # createInitialMockData() relational dataset (schemaVersion: 6)
        ├── components/         # Reusable UI primitives (Shell, Cards, DataTable, Modal, Drawer, etc.)
        ├── services/           # Promise-based domain services + apiClient, storageService, validationService, eventBus, themeService
        ├── utils/              # dom.js (escapeHtml, refreshIcons, focus trap), formatters.js, validators.js
        └── views/              # AuthViews.js, views/student/* (8), views/faculty/* (7), views/admin/* (10)
```

---

## 3. Running Locally
Native ES6 modules require an HTTP server (opening `index.html` over `file://` triggers CORS restrictions). Serve the project folder using any static server:
```powershell
# Option A: Python built-in server
python -m http.server 4173

# Option B: VS Code "Live Server" extension on index.html
```
Then open `http://localhost:4173`.

---

## 4. Core Mechanisms

### 4.1 Campus Eclipse Theme Engine (`themeService.js` + `index.html`)
- A pre-paint inline `<script>` in `index.html` reads `localStorage['smart_campus_theme']` (`light` | `dark` | `system`) before first paint and sets `data-theme` and `data-bs-theme` on `<html>`, preventing any theme flash.
- `themeService.setPreference()` animates switches with the View Transition API circular reveal from the celestial switch button (with CSS opacity/color fallback for unsupported browsers, and instant switch under `prefers-reduced-motion` or `a11y-reduced-motion`).
- Theme changes emit `APP_EVENTS.THEME_CHANGED`, which `app.js` deliberately ignores for view re-rendering so form inputs, open modals, and chart filters are preserved.

### 4.2 Mock Persistence, Session & Same-Origin Sync
- Canonical dataset lives in `localStorage['smart_campus_db_v6']`. Upgrading from `smart_campus_db_v5` automatically migrates user-created fictional records in `storageService.getDatabase()`.
- Demo sessions live in `sessionStorage['smart_campus_demo_session']` (or `localStorage` when **Remember me** is checked).
- Cross-tab updates in the same browser/origin propagate through `appEvents` (`BroadcastChannel('smart_campus_sync_channel')` with `localStorage['smart_campus_sync_ping']` fallback).

### 4.3 Adding a New Screen or Component
1. Add route key & metadata to `ROUTES` and `ROLE_NAVIGATION` in [`navigation.js`](../assets/js/config/navigation.js).
2. Create the view renderer inside `assets/js/views/<role>/` returning skeleton -> async service load -> `escapeHtml`-safe DOM + `refreshIcons(main)`.
3. Wire the route `case` inside [`app.js`](../assets/js/app.js).
4. Place reusable visual blocks in `assets/js/components/` and style using `tokens.css` variables (`var(--color-*)`) so both Campus Daylight and Campus Midnight work automatically.

### 4.4 Resetting Demo Data & Troubleshooting
- Click **Reset Demo Data** in the topbar profile menu or Admin Settings (`#/admin/settings`) — or execute `localStorage.clear(); sessionStorage.clear(); location.reload();` in browser DevTools.
- **Icons not rendering after DOM update:** Call `refreshIcons(containerEl)` after injecting HTML with `renderIcon(...)`.
- **Charts fail or show stale tooltips:** Always render via `renderChart(canvasId, config)` in `ChartWrapper.js`, which tracks and destroys prior Chart.js instances on route navigation or redraw.
