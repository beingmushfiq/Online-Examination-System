# Accessibility Test Report (WCAG 2.2 AA)

**Target Standard:** WCAG 2.2 Level AA

## Phase 1 Automated Baseline (2026-12-05)

Executed via `@axe-core/playwright` with tags `['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']` on Chromium:

| Route | Critical Violations | Serious Violations | Status |
|---|---|---|---|
| `/` (Landing Page) | 0 | 0 | **PASS** |
| `/login` (Sign In) | 0 | 0 | **PASS** |
| `/register` (Student Registration) | 0 | 0 | **PASS** |

## Phase 3 Admin Studio Scan (2026-12-05)

| Route | Critical Violations | Serious Violations | Status |
|---|---|---|---|
| `/admin` (Admin Studio Dashboard) | 0 | 0 | **PASS** |
| `/admin/questions` (Question Bank) | 0 | 0 | **PASS** |
| `/admin/exams` (Examinations List) | 0 | 0 | **PASS** |
| `/admin/results` (Student Results) | 0 | 0 | **PASS** |
| `/admin/users` (Students & Admins) | 0 | 0 | **PASS** |
| `/admin/audit-logs` (Audit Log Viewer) | 0 | 0 | **PASS** |

## Phase 4 Student Portal Scan (2026-12-05)

| Route | Critical Violations | Serious Violations | Status |
|---|---|---|---|
| `/student` (Student Dashboard) | 0 | 0 | **PASS** |
| `/student/exams` (Examination Catalogue) | 0 | 0 | **PASS** |
| `/student/attempts/:attemptId` (Active Exam Runner) | 0 | 0 | **PASS** |
| `/student/results` (Results & History) | 0 | 0 | **PASS** |
| `/student/notifications` (Notifications) | 0 | 0 | **PASS** |

## Phase 7 — Dark Theme & Full Light/Dark Audit (2026-12-05)

User-controlled dark mode (`ThemeProvider`, `ThemeToggle`, `localStorage` persistence under `oes-theme`, and CSP-safe pre-mount `applyStoredTheme()` before React hydration) was audited across Public, Student Portal, and Admin Studio views in both themes using `@axe-core/playwright` (`['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']`):

| Scope | Light Mode Violations | Dark Mode Violations | Status |
|---|---|---|---|
| Public & Auth (`/`, `/login`, `/register`) + reload persistence | 0 critical / 0 serious | 0 critical / 0 serious | **PASS** |
| Student Portal (`/student`, `/student/exams`, `/student/results`) | 0 critical / 0 serious | 0 critical / 0 serious | **PASS** |
| Admin Studio (`/admin`, `/admin/questions`, `/admin/ops`) | 0 critical / 0 serious | 0 critical / 0 serious | **PASS** |

## Built-In Accessibility Controls (Phases 1–7)
- Headless Radix UI focus traps, ARIA roles, and keyboard navigation across Dialog, Select, Dropdown, Tabs, RadioGroup, Checkbox, Tooltip, and Toast.
- Visible `:focus-visible` ring (`2px solid #3157E8`), `prefers-reduced-motion` CSS and `<MotionConfig reducedMotion="user">` enforcement.
- Keyboard-accessible scrollable data tables (`role="region"` + `tabIndex={0}` on horizontal overflow wrapper) fixing `scrollable-region-focusable`.
- ESLint `eslint-plugin-jsx-a11y` recommended rules enforced on every PR.
- Semantic foreground tokens (`--oes-accent-fg`, `--oes-danger-fg`, and `--color-surface` brand marks) ensuring `>= 4.5:1` contrast across primary/danger buttons, checkboxes, active question navigator tiles, badges, and tooltips in both Light (`#F7F8F6` / `#FFFFFF`) and Dark (`#11151C` / `#181E28`) palettes.
