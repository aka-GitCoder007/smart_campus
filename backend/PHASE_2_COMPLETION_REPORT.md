# Phase 2 Completion Report — Authentication & API Infrastructure

**Project:** Smart Campus Management and Student Support System  
**Environment:** Windows 11, XAMPP (`PHP 8.3.37`, `MariaDB 10.11.19`)  
**Database:** `student_management_system`  
**Status:** COMPLETE — Ready for Developer Review & Phase 3 Approval

---

## 1. Files Created and Modified
*(Zero Phase 1 files and zero frontend files were modified.)*

- `backend/config/security.php` — CORS allowed origins, session timeouts, rate limits, password reset TTL
- `backend/core/Request.php` — HTTP method, normalized path, query, headers, JSON body parsing
- `backend/core/Router.php` — Route registration, parameter extraction, middleware pipeline, 404/405 handling
- `backend/core/Session.php` — Secure native PHP sessions (`HttpOnly`, `SameSite=Lax`, conditional `Secure`, idle/absolute timeouts, regeneration)
- `backend/middleware/CsrfMiddleware.php` — Per-session CSRF token generation & `hash_equals` validation
- `backend/middleware/AuthMiddleware.php` — Session validation, live MariaDB user hydration, `status` restriction check
- `backend/middleware/RoleMiddleware.php` — Authoritative DB role enforcement & resource ownership helper
- `backend/middleware/RateLimitMiddleware.php` — File-backed rate limiting for login and password recovery
- `backend/services/AuthService.php` — Login, logout, authenticated profile, password change
- `backend/services/PasswordResetService.php` — SHA-256 hashed single-use expiring reset tokens
- `backend/controllers/AuthController.php` — Auth & CSRF HTTP handlers
- `backend/controllers/PublicController.php` — Public bootstrap handlers
- `backend/routes/api.php` — Phase 2 route definitions (`/api/*`)
- `backend/public/index.php` — API front controller, PSR-4-style autoloader, restricted CORS, global exception handler
- `backend/public/.htaccess` — Apache `mod_rewrite` + security headers
- `backend/tests/phase2_test.php` — 23-assertion automated verification suite
- `backend/PHASE_2_COMPLETION_REPORT.md` — This report

---

## 2. Endpoints Implemented

| Method | Path | Middleware | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/public/system-config` *(alias `/api/public/config`)* | Public | Non-sensitive system config for login/register |
| `GET` | `/api/public/departments` | Public | Active departments list |
| `GET` | `/api/public/courses` | Public | Active courses list |
| `GET` | `/api/auth/csrf` | Public | Generate/retrieve per-session CSRF token |
| `POST` | `/api/auth/login` | Public + RateLimit | Verify credentials, role, and status; issue session |
| `POST` | `/api/auth/forgot-password` | Public + RateLimit | Issue hashed single-use reset token without enumeration |
| `POST` | `/api/auth/reset-password` | Public | Validate token expiry/single-use and update password |
| `GET` | `/api/auth/me` *(alias `/api/auth/session`)* | `AuthMiddleware` | Return live authenticated user from MariaDB |
| `POST` | `/api/auth/logout` | `AuthMiddleware`, `CsrfMiddleware` | Destroy session and expire cookie |
| `POST` | `/api/auth/change-password` | `AuthMiddleware`, `CsrfMiddleware` | Verify current password and update hash |

---

## 3. Authentication Architecture
- Credentials accept `email` or `institutional_id` (`AuthService::login`) via PDO prepared statements.
- Passwords are verified with `password_verify()` and hashed with `password_hash(..., PASSWORD_DEFAULT)`.
- Authoritative `users.role` is compared against the requested portal role (`403 ROLE_MISMATCH` on mismatch).
- `users.status` and linked `students.status` / `faculty.status` are checked on both login and every authenticated request (`AuthMiddleware::handle`), rejecting `Inactive`, `Archived`, and `Pending Approval` with `403 ACCOUNT_RESTRICTED`.

---

## 4. Session & CSRF Architecture
- **Sessions (`Session.php`):** `session.use_strict_mode=1`, `session.use_only_cookies=1`, `httponly=true`, `samesite=Lax`, `secure` auto-enabled on HTTPS, `session_regenerate_id(true)` on login, `1800s` idle timeout, `86400s` max lifetime (`604800s` with `rememberMe`), and full cookie + session destruction on logout. Session IDs are never returned in JSON.
- **CSRF (`CsrfMiddleware.php`):** 64-char hex token (`random_bytes(32)`) stored in `$_SESSION['csrf_token']`, delivered via `GET /api/auth/csrf` and rotated on login, validated via `hash_equals()` against `X-CSRF-Token` on authenticated mutations (`403 CSRF_MISSING` / `403 CSRF_INVALID`).

---

## 5. Authorization Behavior
- `AuthMiddleware` never trusts client-supplied user IDs or roles; it hydrates the user from MariaDB using `$_SESSION['user_id']`.
- `RoleMiddleware::require([...])` validates the DB-hydrated `role` (`403 FORBIDDEN`).
- `RoleMiddleware::enforceOwnership()` enforces resource ownership at the authorization layer.

---

## 6. Password Reset Implementation
- `PasswordResetService::requestReset()` validates email, applies rate limiting, invalidates prior unused tokens in a transaction, stores `hash('sha256', $rawToken)` in `password_resets` with a 30-minute UTC expiry, logs local mail dispatch simulation to `backend/logs/password_reset_mail.log`, and always returns a generic `200 OK` message.
- `PasswordResetService::resetPassword()` locks the matching `used_at IS NULL AND expires_at > UTC_TIMESTAMP()` row (`FOR UPDATE`), updates `users.password_hash`, and marks `used_at = UTC_TIMESTAMP()` atomically.

---

## 7. Automated Test Results (`backend/tests/phase2_test.php`)
- **Result:** **23 passed, 0 failed** (using isolated test users `TEST-USR-STU-999`, `TEST-USR-INACT-999`, `TEST-USR-ADM-999`, cleaned up in `finally{}` without altering demo accounts).
- Covered: DB connection (`student_management_system`), public bootstrap endpoints (3), 404, 405, JSON envelope, invalid login (`401`), inactive user rejection (`403`), valid login + session ID omission, `/api/auth/me` session persistence, role-based access (`403` student / `200` admin), ownership enforcement (`403`), missing/invalid/valid CSRF (`403`/`200`), logout + session destruction (`401`), forgot-password non-enumeration, expired token (`422`), valid reset (`200`), single-use token replay rejection (`422`), and DB connection failure handling (`500 SERVICE_ERROR` without credential leak).

---

## 8. PHP Syntax Validation Results
- `php -l` executed across all **20** PHP files in `backend/`: **20/20 passed** (`No syntax errors detected`).

---

## 9. Database Integration Results
- Verified via existing `Database::getConnection()` and `config/database.php` against MariaDB 10.11.19 (`student_management_system`).
- All queries use PDO prepared statements with `EMULATE_PREPARES = false`.

---

## 10. Security Test Results
- CORS restricted to `CORS_ALLOWED_ORIGINS` (never `*` with credentials).
- Rate limiting active on login (`10` attempts / 15 min) and recovery (`5` attempts / 15 min).
- Reset tokens never exposed in API responses; DB connection failures return generic `500 SERVICE_ERROR`.

---

## 11. Known Limitations
- Apache VirtualHost (`C:\xampp\apache\conf\extra\httpd-vhosts.conf`) requires an `Alias /api "E:/SMART CAMPUS/student-management-system-/backend/public"` directive (or dedicated VirtualHost mapping) so `/api/*` routes reach `backend/public/index.php` while keeping project root files untouched.
- Email delivery for `forgot-password` is logged to `backend/logs/password_reset_mail.log` pending SMTP configuration.
- `POST /api/auth/register` (student self-registration) and domain endpoints belong to Phase 3.

---

## 12. Exact Commands to Run & Test
```powershell
# 1. PHP syntax check across all backend files
Get-ChildItem -Path "backend" -Filter "*.php" -Recurse | ForEach-Object { C:\xampp\php\php.exe -l $_.FullName }

# 2. Run Phase 2 automated test suite
C:\xampp\php\php.exe "E:\SMART CAMPUS\student-management-system-\backend\tests\phase2_test.php"
```

