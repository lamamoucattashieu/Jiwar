# Data Model

Each service owns its own database. Ids from the other service, or demo user ids (ADR-4), are stored as plain values and checked in code, never as foreign keys across databases.

## learning database

```mermaid
erDiagram
    courses ||--o{ course_results : "graded in"
    course_results ||--o| credit_ledger : "verified into (source_type = course)"
    courses {
        INT id PK
        NVARCHAR(200) title
        NVARCHAR(4000) description
        NVARCHAR(20) type "module | live_class | workshop"
        INT credits "0 to 50"
        INT pass_mark "0 to 100, default 60"
        NVARCHAR(50) instructor_id "demo user id"
        BIT published "default 0"
        INT required_for_level "1 to 3, nullable"
        DATETIME2 created_at
        DATETIME2 updated_at
    }
    course_results {
        INT id PK
        INT course_id FK
        NVARCHAR(50) trainee_id "demo user id"
        INT grade "0 to 100"
        NVARCHAR(30) status "failed | pending_verification | verified | rejected"
        NVARCHAR(50) graded_by
        NVARCHAR(50) reviewed_by "an admin, never graded_by"
        NVARCHAR(500) reject_reason
    }
    credit_ledger {
        INT id PK
        NVARCHAR(50) trainee_id
        INT amount "never 0; negative for corrections"
        NVARCHAR(20) source_type "course | attendance | project | correction"
        INT source_id "e.g. the course_results id"
        NVARCHAR(500) reason
        NVARCHAR(50) created_by
        DATETIME2 created_at
    }
    work_permits {
        NVARCHAR(50) trainee_id PK
        NVARCHAR(20) status "pending | verified"
        DATE expires_on
        NVARCHAR(50) updated_by
    }
    trainee_profiles {
        NVARCHAR(50) trainee_id PK
        INT level "0 to 3, never lowered automatically"
        BIT projects_paused
    }
    notifications {
        INT id PK
        NVARCHAR(50) user_id
        NVARCHAR(40) kind "creditsChanged | levelReached | resultRejected"
        NVARCHAR(1000) data "JSON"
        BIGINT event_id "outbox event that created it"
        DATETIME2 read_at
    }
    outbox {
        BIGINT id PK
        NVARCHAR(60) event_type
        NVARCHAR(2000) payload "JSON"
        DATETIME2 processed_at "NULL while pending"
        INT attempts "given up after 5"
        NVARCHAR(1000) last_error
    }
    schema_migrations {
        INT version PK
        NVARCHAR(200) name
        CHAR(64) checksum
        DATETIME2 applied_at
    }
```

| Table | Migration | Notes |
|---|---|---|
| `courses` | `001_create_courses.sql`, demo rows in `002`; `required_for_level` added in `003` | Full CRUD. Unpublished courses are visible only to their instructor and admins. A course with results cannot be deleted (409). |
| `course_results` | `003_credits_levels_permits.sql` | A filtered unique index allows only one pending or verified result per trainee and course. |
| `credit_ledger` | `003` | Append-only, enforced by the database: the trigger `trg_credit_ledger_append_only` rejects every `UPDATE` and `DELETE`. A trainee's credits are `SUM(amount)`. |
| `work_permits` | `003` | One row per trainee. Only admins (and the trainee) see it. |
| `trainee_profiles` | `003` | The level reached, so a level never drops when, for example, a permit expires; and whether project access is paused. |
| `notifications` | `003` | A unique index on `(event_id, user_id, kind)` makes a redelivered outbox event harmless. |
| `outbox` | `003` | Events written in the same transaction as the change, delivered by the dispatcher (ADR-1). |
| `schema_migrations` | created by the migration runner | One row per applied migration, with its checksum. |

### Coding workspace (migration `006_code_workspace.sql`)

```mermaid
erDiagram
    courses ||--o{ code_repos : "one per trainee"
    code_repos ||--o{ code_commits : contains
    code_commits ||--o{ code_files : "snapshot of"
    code_commits ||--o| code_commits : "parent"
    code_repos ||--o{ code_branches : has
    code_branches }o--|| code_commits : "head"
    code_repos ||--o{ pull_requests : has
    pull_requests ||--o{ review_comments : has
    code_repos {
        INT id PK
        INT course_id FK
        NVARCHAR(50) trainee_id "unique with course_id"
    }
    code_commits {
        INT id PK
        INT repo_id FK
        INT parent_id FK "NULL for the first commit"
        NVARCHAR(500) message
        NVARCHAR(50) author_id
    }
    code_files {
        INT commit_id PK
        NVARCHAR(120) path PK
        NVARCHAR(MAX) content
    }
    code_branches {
        INT id PK
        INT repo_id FK
        NVARCHAR(50) name "unique per repo; main is protected in code"
        INT head_commit_id FK
    }
    pull_requests {
        INT id PK
        INT repo_id FK
        NVARCHAR(50) source_branch
        NVARCHAR(50) target_branch "main"
        NVARCHAR(20) status "open | changes_requested | merged"
        INT merged_commit_id FK
        INT base_commit_id FK "main before the merge"
    }
    review_comments {
        INT id PK
        INT pull_id FK
        NVARCHAR(120) path "NULL = on the whole pull request"
        INT line "line in the new code"
        NVARCHAR(2000) body
    }
```

Each commit stores a full snapshot of its files, so reading any version is one query and a diff compares two snapshots (`codeDiff.js`). History follows `parent_id` with a recursive query. A filtered unique index allows one open pull request per branch.

### Course notes (migration `007_course_notes.sql`)

`course_notes` (`id`, `course_id` FK to `courses`, `title`, `body`): the material the AI tutor answers from, seeded with notes in English and Arabic for the published courses.

Demo data for credits (`004_seed_demo_credits.sql`): Ahmad is Level 1 (30 credits, Web basics, valid permit), Mariam has 15 credits and a pending permit, and Yousef has a React result waiting for verification and a permit that expires within 30 days.

### Accounts (migration `008_identity.sql`, ADR-4)

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "signed in with"
    users ||--o{ user_tokens : "reset links for"
    users {
        NVARCHAR(50) id PK "demo ids kept; new users u-..."
        NVARCHAR(254) email UK
        NVARCHAR(100) name
        NVARCHAR(20) role "trainee | instructor | company | admin"
        NVARCHAR(120) company "businesses only"
        NVARCHAR(200) password_hash "scrypt; NULL for demo accounts"
        NVARCHAR(20) status "active | pending | suspended"
        BIT is_demo
        INT failed_logins "5 locks for 15 minutes"
        DATETIME2 locked_until
        DATETIME2 last_login_at
    }
    refresh_tokens {
        BIGINT id PK
        NVARCHAR(50) user_id FK
        CHAR(64) token_hash UK "SHA-256 only"
        DATETIME2 expires_at "30 days"
        DATETIME2 revoked_at
    }
    user_tokens {
        INT id PK
        NVARCHAR(10) kind "invite | reset"
        CHAR(64) token_hash UK
        NVARCHAR(254) email
        NVARCHAR(20) role "for invitations"
        NVARCHAR(50) user_id FK "for resets"
        DATETIME2 expires_at "7 days / 24 hours"
        DATETIME2 used_at "single use"
    }
    audit_log {
        BIGINT id PK
        NVARCHAR(50) actor_id
        NVARCHAR(40) action "login, locked, signup, invited_*, status_*, ..."
        NVARCHAR(254) target_id
        NVARCHAR(64) ip
    }
```

Every other table still stores user ids as plain values (`instructor_id`, `trainee_id`, `author_id`), so the demo people kept their ids and no older row changed.

### Course content and enrolment (migration `009_course_content.sql`)

```mermaid
erDiagram
    courses ||--o{ course_modules : "made of"
    course_modules ||--o{ course_items : contains
    courses ||--o{ enrolments : "taken by"
    course_items ||--o{ item_progress : "ticked off in"
    course_modules {
        INT id PK
        INT course_id FK "cascade delete"
        INT position
        NVARCHAR(200) title
        NVARCHAR(1000) summary
    }
    course_items {
        INT id PK
        INT module_id FK "cascade delete"
        INT position
        NVARCHAR(20) kind "page | exercise | link"
        NVARCHAR(200) title
        NVARCHAR(MAX) body "Markdown"
        NVARCHAR(500) url "links only"
        INT minutes
    }
    enrolments {
        INT course_id PK
        NVARCHAR(50) trainee_id PK
        NVARCHAR(20) status "active | dropped (progress kept)"
        DATETIME2 enrolled_at
    }
    item_progress {
        INT item_id PK
        NVARCHAR(50) trainee_id PK
        DATETIME2 completed_at
    }
```

`courses` also gains `category`, `difficulty` (beginner, intermediate, advanced) and `hours` for the catalogue. The migration adds six ready-to-take courses (JavaScript fundamentals, Python for beginners, Databases and SQL, Git and GitHub for teams, Freelancing and client work, English for tech work) and fills the existing ones, ten courses with modules, readings, exercises and links to free resources in all.

### Assignments, announcements and the calendar (migration `010_assignments_calendar.sql`)

```mermaid
erDiagram
    courses ||--o{ assignments : sets
    assignments ||--o{ submissions : receives
    courses ||--o{ announcements : posts
    courses ||--o{ course_events : schedules
    assignments {
        INT id PK
        INT course_id FK "cascade delete"
        NVARCHAR(200) title
        NVARCHAR(MAX) instructions "Markdown"
        DATETIME2 due_at
        INT points "1 to 1000"
        NVARCHAR(20) submission_type "text | link | workspace"
        BIT allow_late "late work is marked late"
        BIT published
    }
    submissions {
        INT id PK
        INT assignment_id FK "unique with trainee_id"
        NVARCHAR(50) trainee_id
        NVARCHAR(MAX) body
        NVARCHAR(500) url
        INT pull_id "a workspace pull request of this trainee and course"
        DATETIME2 submitted_at
        BIT late
        NVARCHAR(20) status "submitted | graded"
        INT grade
        NVARCHAR(4000) feedback
        NVARCHAR(50) graded_by
    }
    announcements {
        INT id PK
        INT course_id FK
        NVARCHAR(200) title
        NVARCHAR(4000) body
        NVARCHAR(50) author_id
    }
    course_events {
        INT id PK
        INT course_id FK
        NVARCHAR(200) title
        DATETIME2 starts_at
        DATETIME2 ends_at "after starts_at"
        NVARCHAR(300) location
    }
```

A trainee has one submission per assignment and may replace it until it is graded. Grades and announcements are delivered through the existing `notifications` table (kinds `assignmentGraded` and `announcement`, with no outbox event). The calendar and the to-do list are read from these tables; nothing is stored for them. The migration turns every course exercise into an assignment due a week apart from the deploy, posts a welcome announcement in each published course, and schedules two live sessions.

## projects database

```mermaid
erDiagram
    packs ||--o{ projects : "requested as"
    projects ||--o{ project_events : "moves through"
    projects ||--o{ messages : "discussed in"
    projects ||--o{ invoices : "paid by"
    projects ||--o| payouts : "pays the trainee"
    packs {
        NVARCHAR(30) code PK "website | whatsapp-bot | ai-assistant"
        NVARCHAR(100) name
        INT delivery_days
        DECIMAL setup_fee_jd
        DECIMAL price_jd
        INT level_required "1 to 3"
    }
    projects {
        INT id PK
        NVARCHAR(50) company_id "demo user id"
        NVARCHAR(30) pack_code FK "NULL = custom request"
        NVARCHAR(200) title
        NVARCHAR(2000) goals
        DATE deadline
        NVARCHAR(20) status "requested | quoted | accepted | in_progress | in_review | approved | cancelled"
        INT level_required
        DECIMAL setup_fee_jd
        DECIMAL price_jd
        NVARCHAR(50) preferred_trainee_id "a wish; the admin decides"
        NVARCHAR(50) trainee_id "learning demo user id"
        INT revisions_used "max_revisions default 2"
        INT rating "1 to 5"
        NVARCHAR(1000) testimonial
        BIT testimonial_public "company consent"
    }
    project_events {
        INT id PK
        INT project_id FK
        NVARCHAR(30) action
        NVARCHAR(20) from_status
        NVARCHAR(20) to_status
        NVARCHAR(50) actor_id
    }
    messages {
        INT id PK
        INT project_id FK
        NVARCHAR(50) author_id
        NVARCHAR(2000) body
    }
    invoices {
        INT id PK
        INT project_id FK
        NVARCHAR(20) kind "setup_fee | project_price, unique per project"
        DECIMAL amount_jd
        NVARCHAR(100) payment_ref "from the mock payment provider"
    }
    payouts {
        INT id PK
        INT project_id FK "unique"
        NVARCHAR(50) trainee_id
        DECIMAL amount_jd "80% of the price"
        DECIMAL jiwar_share_jd "20%"
    }
    outbox {
        BIGINT id PK
        NVARCHAR(60) event_type "project.approved"
        NVARCHAR(2000) payload "JSON"
        DATETIME2 processed_at
        INT attempts "given up after 8"
    }
```

| Table | Migration | Notes |
|---|---|---|
| `packs` | `001_create_projects.sql`, rows in `002` | Fixed prices are placeholders from the proposal. |
| `projects` | `001`, demo rows in `002` | The status follows the state machine in `projectRules.js`; every change is also written to `project_events`. |
| `project_events`, `messages` | `001` | The timeline and the thread on the project page. |
| `invoices`, `payouts` | `001` | Money in from companies (mock payments) and out to trainees. Unique keys stop a project being charged or paid out twice. |
| `outbox` | `001` | `project.approved` events, delivered to the learning service's `POST /internal/project-credits` and retried while it is down. |
| `schema_migrations` | created by the migration runner | One row per applied migration, with its checksum. |

Migration `003_names_and_demo_flag.sql` adds `company_name` (from the business's token when it asks), `trainee_name` (first name, saved when the admin assigns) and `is_demo` to `projects`, so pages show names without a fixed list and real and demo projects stay apart.

Across the two databases: `credit_ledger.source_id` in learning (with `source_type = 'project'`) holds `projects.id`, and a unique index there (`005_project_credits.sql`) means a retried event never adds the credits twice. Project 1 (approved, Ahmad) and its 5 credits are seeded in both databases.
