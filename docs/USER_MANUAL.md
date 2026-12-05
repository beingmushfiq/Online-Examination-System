# User Manual — Online Examination System

---

## 1. Roles & Access Model

| Role | Workspace URL | Capabilities |
| --- | --- | --- |
| **Student** | `/student` | Browse published exams, confirm pre-exam instructions, complete timed MCQ sessions, view released transcripts/answer keys, manage notifications, configure TOTP MFA, revoke sessions |
| **Administrator** | `/admin` | Author categories & MCQs, bulk CSV dry-run/import/export, create & publish versioned exams, manage exam windows, void stuck attempts, release/withhold results, govern accounts, audit telemetry & operations sweeps |

---

## 2. Student Portal Guide

### 2.1 Signing In or Registering
- **Seeded Demo Students (Local Dev):** Visit `/login` and sign in with `toufiq@gmail.com` / `12345678` (`Khandaker Mostafizur Rahman`, ID `2233081416`), `noorjahan@gmail.com` / `12345678` (`Noorjahan Khatun`, ID `2233081401`), `sumaiya@gmail.com` / `12345678` (`Sumaiya`, ID `2241081241`), or `student@oes.local` / `StudentPass123!`.
- **Self-Registration:** Visit `/register`. Public registration always creates a `student` account and enforces a minimum 10-character mixed-case + numeric password.

### 2.2 Taking a Timed Examination
1. **Catalogue & Briefing:** Open **Examinations** (`/student/exams`), filter by status (`available`, `upcoming`, `ended`), and select **View Details**.
2. **Acknowledgment & Start:** Review duration, attempt quota, negative marking policy, and server-authoritative clock rules. Check the acknowledgment checkbox and click **Start Examination** (or **Resume Examination** if already `in_progress`).
3. **Distraction-Free Runner (`/student/attempts/:attemptId`):**
   - **Countdown Clock:** Synchronized from `meta.server_time` and `expires_at` (displayed in `Asia/Dhaka` / configured user timezone).
   - **Saving Answers:** Selecting an option (`A`–`D`) or clicking **Clear Selection** persists immediately with optimistic `revision` control. Status indicator shows `Saving…`, `Saved`, or `Queued (Offline)`.
   - **Question Navigation & Flagging:** Jump directly via the question palette grid or **Previous / Next** buttons; toggle **Flag for Review** locally.
   - **Offline Protection:** If connectivity drops, selections queue safely in `sessionStorage` with earliest unsynced revision tracking and auto-flush upon reconnect (or via **Sync Now**).
   - **Single-Tab Protection:** Opening the same active attempt in a second browser tab locks the stale tab via `BroadcastChannel` + server lease verification (`Take Over Session` explicitly transfers the active lease).
4. **Submitting:** Click **Submit Exam** -> confirm **Submit Final Answers**. On timer zero, the client triggers auto-submission cleanly; even if the browser closes, the queued deadline job and minute scheduler finalize the attempt automatically.

### 2.3 Results, Notifications & Account Security
- Open **Results** (`/student/results`) to review score breakdowns. Pending or withheld results hide scores until released; answer keys and explanations remain hidden until released, `show_correct_answers` is enabled, **and** the examination window has ended.
- Open **Notifications** (`/student/notifications`) to track released transcript alerts.
- Open **Account & Security** (`/account/security`) to toggle Light/Dark/System theme preferences, update profile/password, enroll TOTP MFA, and inspect/revoke active browser sessions.

---

## 3. Admin Studio Guide

### 3.1 Signing In with MFA & Sudo Mode
- Sign in at `/login` with `admin@gmail.com` / `12345678` (local dev) or MFA-enabled `admin@oes.local`.
- High-impact governance actions (`Release`, `Withhold`, `Void Attempt`, `Suspend`, `Deactivate`, `Provision Admin`, `Operations Sweeps`) prompt the **Confirm your identity (`SudoModal`)** overlay, granting a 15-minute elevated sudo session after verifying password (+ TOTP when MFA is active).

### 3.2 Managing Categories, Questions & CSV Batches (`/admin/questions`)
- Create/edit/delete unused categories via **Manage Categories** (categories attached to questions are protected against deletion).
- Create/edit MCQs, archive active questions (preserving snapshot history), or restore archived items.
- **CSV Bulk Import:** Click **Import CSV**, upload a `.csv` file (`<= 2 MiB`, uploaded via `multipart/form-data`) or paste RFC 4180 CSV, click **Validate (Dry Run)** to inspect valid/duplicate/error counts before clicking **Commit Import**. Click **Export CSV** for formula-safe exports.

### 3.3 Creating, Versioning & Monitoring Exams (`/admin/exams`)
- Use the 5-step **Exam Builder** (`/admin/exams/new` or `/admin/exams/:id/builder`) to configure basics, select questions, assign marks/negative marks, set result release & visibility policies, and publish an immutable version snapshot.
- Operational window updates (`available_from`, `available_until`, `hard_cutoff`, `max_attempts`) and lifecycle transitions (`Close`, `Reopen`, `Archive`) preserve historical exam snapshots and active attempt deadlines.
- Open **Analytics** on any exam (`/admin/exams/:id/analytics`) to inspect pass rates, median scores, option distractor histograms, facility rates, and top/bottom 27% discrimination indices.

### 3.4 Results, Active Attempts Voiding, Governance & Operations
- **Results & Attempts (`/admin/results`):** Inspect per-question grading breakdowns, **Release** or **Withhold** scores with mandatory audit reasons under Sudo mode, export filtered CSVs, or switch to the **Examination Attempts** tab to monitor `in_progress` sessions and **Void Attempt** with a mandatory audit reason.
- **Students & Admins (`/admin/users`):** Filter candidates, click **Profile** to view student standing and recent results drawer, transition account states (`Suspend` revoking live sessions & voiding active attempts without consuming retry quota, `Reactivate`, `Deactivate`), or provision peer administrators.
- **Audit Logs (`/admin/audit-logs`) & Operations (`/admin/ops`):** Review append-only security events, inspect live MySQL/Redis latency and queue telemetry, or run Sudo-gated **Overdue Attempt Reconciliation** and **Due Result Release** sweeps.
