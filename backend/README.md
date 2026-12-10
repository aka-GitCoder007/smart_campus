# Smart Campus PHP 8+ Backend (Phase 1 Foundation)

This directory contains the Phase 1 database schema, idempotent reference seed, environment configuration, and core PHP 8+ PDO/Response/Exception foundation for the **Smart Campus Management and Student Support System**.

## Directory Structure

```text
backend/
├── .env.example                 # Environment variable template (copy to .env)
├── .gitignore                   # Excludes .env, .env.*, and *.log from Git
├── README.md                    # Backend overview and quick start
├── ENVIRONMENT_SETUP.md         # XAMPP Apache VirtualHost & PHP 8.3 setup
├── DATABASE_SETUP.md            # MariaDB 10.11 database creation, schema & seed import
├── PHASE_1_COMPLETION_REPORT.md # Phase 1 verification & audit report
├── config/
│   ├── app.php                  # .env loader, timezone, and app runtime settings
│   └── database.php             # PDO MariaDB connection configuration
├── core/
│   ├── Database.php             # Centralized PDO singleton with utf8mb4 & exception mode
│   ├── Response.php             # Standardized JSON { ok, status, message, data, timestamp } utility
│   └── ApiException.php         # Centralized exception & safe error handler
└── database/
    ├── schema.sql               # 27 InnoDB tables (MariaDB 10.11+ / MySQL 8+ compatible)
    └── seed.sql                 # Idempotent reference & demo seed data
```

## Phase Status

- **Phase 0:** Complete (`backend-planning/`)
- **Phase 1:** Complete (Database schema, seed, PDO connection, Response & ApiException foundation)
- **Phase 2+:** Pending approval (Auth/CSRF/Role middleware and REST controllers)

