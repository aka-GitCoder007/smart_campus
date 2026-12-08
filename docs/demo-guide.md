# Client Demonstration Walkthrough — Smart Campus

> **SIMULATION NOTICE:**  
> All credentials, user profiles, grades, attendance records, and notices shown in this application are **fictional development-only placeholder data** stored locally in your browser (`localStorage`). Real server authentication, PHP APIs, and MySQL persistence are still pending backend integration.

---

### Demo Credentials (Development Only)

| Role | Email | Shared Demo Password | Portal Route |
| :--- | :--- | :--- | :--- |
| **Student** (`Aarav Mehta`) | `student@smartcampus.demo` | `CampusDemo123!` | `#/student/dashboard` |
| **Faculty** (`Dr. Kavita Nair`) | `faculty@smartcampus.demo` | `CampusDemo123!` | `#/faculty/dashboard` |
| **Administrator** (`Rohan Deshmukh`) | `admin@smartcampus.demo` | `CampusDemo123!` | `#/admin/dashboard` |

*(Quick-autofill chips are also provided directly on the Login screen.)*

---

### Recommended 16-Step Demonstration Flow

1. **Open Login Page:** Navigate to `http://localhost:4173/#/auth/login` to present the split Digital Campus workspace.
2. **Demonstrate Campus Eclipse:** Click the animated celestial toggle in the top bar (or open Login theme selector) to showcase the **Campus Daylight -> Campus Midnight** circular reveal animation and reduced-motion/fallback behavior.
3. **Log in as Demo Student:** Select the **Student** role chip or autofill `student@smartcampus.demo` (`CampusDemo123!`).
4. **Show Student Dashboard:** Highlight the Premium Bento Grid greeting, 4 live KPI cards (attendance %, enrolled subjects, unread notices, active tickets), interactive attendance Chart.js graph, and today's class status.
5. **Show Academics & Attendance:** Open **Academics** (`#/student/academics`) for enrolled subjects, published marks, and weekly timetable; open **Attendance** (`#/student/attendance`) to demonstrate subject filters and ratio calculation.
6. **Create a Support Request:** Open **Student Support** (`#/student/support`), submit a new support ticket, and verify its immediate appearance in the ticket list with `Open` status.
7. **Log in as Demo Faculty:** Use the profile menu **Logout**, then sign in as **Faculty** (`faculty@smartcampus.demo`).
8. **Mark Attendance:** Open **Mark Attendance** (`#/faculty/attendance`), choose an assigned class & today's date, mark students Present/Absent, and save.
9. **Publish Demonstration Marks:** Open **Manage Marks** (`#/faculty/marks`), save draft scores for an assessment (noting drafts stay hidden from students), fill all missing entries, and click **Publish Results**.
10. **Log in as Demo Administrator:** Logout and sign in as **Admin** (`admin@smartcampus.demo`).
11. **Show Admin Command Centre:** Review `#/admin/dashboard` KPIs, 4 institutional Chart.js analytics panels, **Action Required** counters, and the structured **Recent Activity** feed reflecting the student's ticket and faculty's published marks.
12. **Open Student's Support Request:** Go to `#/admin/tickets`, filter or click the student's newly created ticket.
13. **Reply & Update Ticket Status:** Post an admin reply and change status to `Resolved` (or `In Progress`).
14. **Publish an Announcement:** Open `#/admin/announcements`, publish a notice targeted to `Students` or `Department` (`DEPT-CS`).
15. **Return to Student Portal:** Logout and sign back in as **Student** (`student@smartcampus.demo`).
16. **Show Synchronized Updates:** Confirm the updated attendance percentage, newly published assessment grade, unread badge + new announcement, and Admin ticket reply + status history are all live across the Student portal.
