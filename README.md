# Smart Campus Management and Student Support System

A modular, responsive multi-portal frontend web application featuring **Digital Campus** design aesthetics and the **Campus Eclipse** Light/Dark theme engine across **Student**, **Faculty**, and **Administrator** workspaces.

> **Frontend-Only Scope Notice:** This deliverable covers 100% frontend architecture using centralized mock data (`localStorage`) and a Promise-based service adapter. PHP + MySQL backend services will be integrated separately.

---

## Key Features
- **Authentication Workspace (3 screens):** Role-aware demo login, provisional student registration with academic hierarchy validation (`Department -> Course -> Semester`), and simulated recovery workflow.
- **Student Portal (8 screens — Premium Bento Grid):** Personalized overview with Chart.js analytics, profile management, academics (subjects, published marks, Mon–Sat timetable), attendance ratio breakdown, announcement inbox with isolated read tracking, support ticket threads, campus directory, and accessibility/notification preferences.
- **Faculty Portal (7 screens — Productivity Workspace):** Teaching dashboard, profile editor, assigned classes & weekly schedule, scoped student directory, interactive attendance marking (preventing duplicate/future sessions), draft-to-publish gradebook, and class-targeted announcements.
- **Admin Command Centre (10 screens — Command Centre):** Institutional KPIs & 4 Chart.js visualizations, student/faculty lifecycle CRUD with non-destructive archival, department/course/subject dependency guards, class/enrollment/conflict-checked timetable manager, audited attendance corrections, targeted broadcast notices, helpdesk triage, campus catalog publishing, and provisional policy controls.
- **Campus Eclipse Theme System:** Animated celestial switch, View Transition API circular clip-path reveal (with CSS fallback), **Daylight / Midnight / System** modes, `prefers-reduced-motion` support, and form/state preservation across toggles.

---

## Technology Stack
- **Markup & Layout:** Semantic HTML5, CSS3 Custom Properties, Bootstrap 5.3.3
- **Application Logic:** Native Vanilla JavaScript (ES6+ Modules)
- **Icons & Analytics:** Lucide Icons (`0.468.0`), Chart.js (`4.4.7`)

---

## Project Structure

```text
├── index.html
├── README.md
├── .gitignore
├── docs/
│   ├── api-contract.md
│   ├── backend-handover.md
│   ├── data-model.md
│   ├── demo-guide.md
│   ├── frontend-guide.md
│   ├── permissions.md
│   ├── testing-report.md
│   └── BACKEND_API_CONTRACT.md
└── assets/
    ├── css/        (tokens, base, animations, theme-eclipse, shell, components, auth, student, faculty, admin)
    └── js/
        ├── app.js
        ├── config/     (constants.js, navigation.js)
        ├── data/       (mockData.js)
        ├── components/ (Shell, Cards, DataTable, Modal, Drawer, Tabs, Toast, ChartWrapper, etc.)
        ├── services/   (12 domain services + storageService, validationService, apiClient, eventBus, themeService)
        ├── utils/      (dom.js, formatters.js, validators.js)
        └── views/      (AuthViews.js, student/*, faculty/*, admin/*)
```

---

## Installation & Local Execution
No build tools or package installation are required. Because native ES6 modules require HTTP origin serving (not `file://`):

```powershell
# Run from the project root directory
python -m http.server 4173
```
Open **[http://localhost:4173](http://localhost:4173)** in Chrome or Edge.

---

## Demo Accounts (Fictional Development Data)
- **Student:** `student@smartcampus.demo` / `CampusDemo123!`
- **Faculty:** `faculty@smartcampus.demo` / `CampusDemo123!`
- **Administrator:** `admin@smartcampus.demo` / `CampusDemo123!`

---

## Mock Data Limitations & Backend Integration Status
- Persistence (`smart_campus_db_v6`), demo sessions (`smart_campus_demo_session`), and multi-tab sync (`BroadcastChannel` / `storage`) are limited to a single browser profile and origin.
- Route guards and permission checks in JavaScript are UI simulations; **server-side PHP authentication, password hashing, CSRF protection, and MySQL relational constraints remain pending backend implementation**.

---

## Documentation Index
- [API Contract (`docs/api-contract.md`)](./docs/api-contract.md)
- [Backend Handover Guide (`docs/backend-handover.md`)](./docs/backend-handover.md)
- [Data Model & ERD (`docs/data-model.md`)](./docs/data-model.md)
- [Role Permissions Matrix (`docs/permissions.md`)](./docs/permissions.md)
- [Frontend Developer Guide (`docs/frontend-guide.md`)](./docs/frontend-guide.md)
- [Client Demonstration Guide (`docs/demo-guide.md`)](./docs/demo-guide.md)
- [QA & Verification Report (`docs/testing-report.md`)](./docs/testing-report.md)

---

## Known Issues
- Automated multi-browser desktop verification covered Google Chrome; Mozilla Firefox and Safari are not installed in the verification environment and remain **NOT VERIFIED** pending manual cross-browser checks.

Developed by Zero One.
