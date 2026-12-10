# Environment Setup — XAMPP (PHP 8.3 + MariaDB 10.11)

## 1. Prerequisites
- **OS:** Windows 11
- **XAMPP:** Installed at `C:\xampp` (PHP `8.3.37`, MariaDB `10.11.19`)
- **Required PHP Extensions:** `pdo_mysql`, `json`, `mbstring` (enabled by default in XAMPP PHP 8.3)

## 2. Backend Environment File
1. Copy `backend/.env.example` to `backend/.env`.
2. Set your local MariaDB credentials in `backend/.env`:
   ```ini
   APP_ENV=local
   APP_DEBUG=false
   APP_TIMEZONE=UTC
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=student_management_system
   DB_USERNAME=root
   DB_PASSWORD=
   DB_CHARSET=utf8mb4
   ```
3. Never commit `backend/.env` to Git (excluded by `backend/.gitignore`).

## 3. Apache Virtual Host Configuration (`C:\xampp`)
To serve the frontend at `/` and future `/api/...` routes cleanly from `E:\SMART CAMPUS\student-management-system-`:

1. Ensure `mod_rewrite` and `httpd-vhosts.conf` are enabled in `C:\xampp\apache\conf\httpd.conf`:
   ```apache
   LoadModule rewrite_module modules/mod_rewrite.so
   Include conf/extra/httpd-vhosts.conf
   ```
2. Add a VirtualHost in `C:\xampp\apache\conf\extra\httpd-vhosts.conf`:
   ```apache
   <VirtualHost *:80>
       ServerName smartcampus.local
       DocumentRoot "E:/SMART CAMPUS/student-management-system-"

       <Directory "E:/SMART CAMPUS/student-management-system-">
           Options Indexes FollowSymLinks
           AllowOverride All
           Require all granted
       </Directory>

       ErrorLog "logs/smartcampus-error.log"
       CustomLog "logs/smartcampus-access.log" common
   </VirtualHost>
   ```
3. Add `127.0.0.1 smartcampus.local` to `C:\Windows\System32\drivers\etc\hosts` and restart Apache from the XAMPP Control Panel.

