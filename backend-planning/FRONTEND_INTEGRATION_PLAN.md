# Frontend Integration Plan — Smart Campus

**Objective:** Connect the existing 28-screen Vanilla JS frontend to the PHP 8+ REST backend with zero UI redesign and zero damage to existing components/views.

---

## 1. Integration Strategy

All views (`assets/js/views/**`) interact strictly with the 11 domain services (`assets/js/services/*.js`) and expect `{ ok, status, data, error, code }`. Therefore, **only the service layer and `apiClient.js`** (plus 2 minor auth-view adjustments) need updating when transitioning from mock mode to live PHP mode.

---

## 2. Step-by-Step Frontend Swap Plan

1. **Enhance `assets/js/services/apiClient.js`:**
   - Add `apiFetch(path, { method = 'GET', body = null, query = null })`:
     - Appends query params cleanly via `URLSearchParams`.
     - Sends `credentials: 'include'` and `'Content-Type': 'application/json'`.
     - Automatically attaches `'X-CSRF-Token'` from in-memory CSRF token (bootstrapped via `GET /api/auth/csrf` and refreshed on login/403 CSRF mismatch).
     - Parses JSON response and returns the exact `{ ok, status, data, error, code, fields }` envelope.
2. **Update Each Domain Service (`assets/js/services/*.js`):**
   - Replace `simulateRequest(...)` blocks with `apiFetch('/api/...')` calls matching `API_ENDPOINT_INVENTORY.md`.
   - Keep `themeService.js` completely client-local (`localStorage['smart_campus_theme']`).
   - Retire `storageService.getDatabase()` / `saveDatabase()` / `resetDemoData()` and `BroadcastChannel` DB-sync pings for production.
3. **Minor View Adjustments Required (Documented Gaps):**
   - **`AuthViews.js` (Register):** Pass `password: values.password` into `authService.demoRegister(...)` (currently omitted on line 653–660).
   - **`AuthViews.js` (Login):** Gate or remove the `DEMO_PASSWORD` autofill box behind a `SHOW_DEMO_TOOLS` flag for production.
   - **`AuthViews.js` (Login/Register Bootstrap):** Point unauthenticated `getSystemConfig()`, `departmentService.getAll()`, and `academicService.getCourses()` calls on auth screens to `/api/public/config`, `/api/public/departments`, and `/api/public/courses`.
   - **`StudentSettingsView.js` (Change Password):** Wire `#settings-password-form` submit handler to `POST /api/auth/change-password`.
   - **`StudentSupportView.js` (Optional Enhancement Check):** Verify if student reply UI is present or only admin reply; `POST /api/student/support-tickets/{id}/reply` is ready on the backend.

---

## 3. Integration Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **Unauthenticated Auth Views calling Admin APIs** | Login/Register screens fail with `401` | Provide dedicated `GET /api/public/config`, `/departments`, `/courses` endpoints |
| **Missing `password` in `AuthViews.js` registration** | `POST /api/auth/register` fails `422` | Pass `values.password` in `AuthViews.js` during integration phase |
| **Null vs `0` Marks Coercion** | `0` displayed as graded instead of Missing | Use `DECIMAL(6,2) NULL` in MySQL and preserve PHP `null` in JSON |
| **XAMPP Localhost Cookie / `Secure` Flag** | Session cookie dropped over `http://localhost` | Set `cookie_secure` dynamically (`!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'`) |
| **Enum Mismatch (`assessments.category`)** | Validation fails on seed or UI submit | Align MySQL validation with `ASSESSMENT_CATEGORIES` in `constants.js` |
| **Timezone Mismatch on `date <= TODAY`** | Faculty marking today's attendance rejected | Standardize PHP `date_default_timezone_set` and MySQL `time_zone` |

