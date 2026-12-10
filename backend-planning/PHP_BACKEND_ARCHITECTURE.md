# PHP 8+ Backend Architecture Plan — Smart Campus

**Runtime:** PHP 8.1+ on Apache (XAMPP) with `mod_rewrite` enabled  
**Database:** MySQL 8+ via PDO (`PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION`, `PDO::ATTR_EMULATE_PREPARES => false`, `utf8mb4`)

---

## 1. Proposed Directory Structure

```text
api/
├── index.php                  # Front controller (CORS/headers, exception handler, router dispatch)
├── .htaccess                  # Rewrite /api/* -> api/index.php
├── config/
│   ├── app.php                # Environment, timezone, session & cookie settings
│   └── database.php           # PDO singleton factory (credentials via env / untracked config.local.php)
├── routes/
│   └── api.php                # Declarative route table mapping HTTP method + URI -> Controller@method + middleware
├── middleware/
│   ├── AuthMiddleware.php     # Verifies $_SESSION['user_id'], hydrates live user, checks active status
│   ├── RoleMiddleware.php     # Enforces allowed roles (student | faculty | admin)
│   ├── CsrfMiddleware.php     # Validates X-CSRF-Token against $_SESSION['csrf_token'] on mutations
│   └── RateLimitMiddleware.php# File/DB/APCu rate limiting on login & forgot-password
├── controllers/
│   ├── AuthController.php
│   ├── PublicController.php
│   ├── StudentController.php
│   ├── FacultyController.php
│   ├── AdminController.php
│   ├── AcademicController.php
│   ├── AttendanceController.php
│   ├── AnnouncementController.php
│   ├── TicketController.php
│   ├── CampusController.php
│   └── SettingsController.php
├── services/                  # Business logic & DB transactions (BEGIN ... COMMIT)
│   ├── AuthService.php
│   ├── StudentService.php
│   ├── FacultyService.php
│   ├── AcademicService.php
│   ├── AttendanceService.php
│   ├── AnnouncementService.php
│   ├── TicketService.php
│   ├── CampusService.php
│   └── AuditLogService.php
├── models/                    # PDO data access repositories (prepared statements only)
│   ├── UserModel.php
│   ├── StudentModel.php
│   ├── FacultyModel.php
│   ├── DepartmentModel.php
│   ├── AcademicModel.php
│   ├── AttendanceModel.php
│   ├── AnnouncementModel.php
│   ├── TicketModel.php
│   ├── CampusModel.php
│   └── SettingsModel.php
├── validators/
│   ├── RequestValidator.php   # Generic field rules (required, email, minLength, range, date, enum)
│   └── DomainValidator.php    # Academic hierarchy, timetable 3-way overlap, sole-admin guard
├── utils/
│   ├── Response.php           # Standardized { ok, status, data, timestamp } & error envelopes
│   ├── ApiException.php       # Typed exceptions (ValidationException 422, ConflictException 409, ForbiddenException 403, etc.)
│   └── IdGenerator.php        # Prefix-based ID generator (STU-..., ATT-..., TKT-...)
└── database/
    ├── schema.sql             # Complete MySQL 8+ DDL (26 InnoDB tables)
    └── seed.sql               # Initial institutional seed matching mockData.js (with password_hash())
```

---

## 2. Security & Session Architecture

1. **Session Configuration:**
   - `session.use_strict_mode = 1`, `session.use_only_cookies = 1`
   - Cookie params: `httponly => true`, `samesite => 'Lax'`, `secure => true` (when HTTPS; auto-detected for local XAMPP `http://localhost` development).
   - Call `session_regenerate_id(true)` immediately on successful `POST /api/auth/login`.
   - `rememberMe`: Extend session/cookie lifetime or issue a separate rotating selector/validator cookie hashed in DB.
2. **Password Hashing:**
   - Use `password_hash($password, PASSWORD_ARGON2ID)` (fallback `PASSWORD_BCRYPT` if Argon2id is unavailable in XAMPP PHP build).
   - Verify via `password_verify()`. Never log or return `password_hash` in any JSON response.
3. **CSRF Protection:**
   - Generate `$_SESSION['csrf_token'] = bin2hex(random_bytes(32))` on session start; expose via `GET /api/auth/csrf`.
   - `CsrfMiddleware` validates `hash_equals($_SESSION['csrf_token'], $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '')` on all `POST`, `PUT`, `PATCH`, `DELETE` requests.
4. **Centralized Exception Handling:**
   - `set_exception_handler` in `api/index.php` catches `ApiException` subclasses (emitting exact HTTP status, `code`, `error`, and optional `fields`) and logs unexpected `Throwable` errors to server error log while returning generic `500 SERVICE_ERROR` (never leaking SQL or stack traces to the client).
5. **Apache XAMPP Routing:**
   - Root `.htaccess` or `api/.htaccess` routes `/api/...` to `api/index.php`, while static frontend files (`index.html`, `assets/*`) continue to be served directly by Apache without modification.

