# Prompt: real accounts, a landing page with demo accounts, and ready-to-take courses

Brief given to Claude Code for this part, consolidated from the working session. Referenced from [AI_USAGE.md](../../AI_USAGE.md).

---

# Task: make Jiwar usable by real people tomorrow (Sprint 3)

At the Sprint 2 review the professor asked for a product people can actually use: real sign-up and sign-in by role instead of the "Acting as" switcher, and courses that feel like a learning platform. Keep the coding workspace as it is. Keep the demo accounts, but on a landing page.

## Rules
- Still exactly two services, no new Azure service, no new npm packages. Accounts live in the learning service; projects only checks tokens.
- Nobody can give themselves a higher role: trainees and businesses sign up (a business waits for an admin's approval); instructors and admins only through an admin's one-time invitation link.
- Passwords hashed with scrypt; lockout after five wrong passwords; rate limits on sign-in and sign-up; short access tokens plus rotating refresh tokens stored only as hashes; reuse of an old refresh token signs the user out everywhere.
- No email service: invitations and password resets are links the admin passes on. A script creates the first real admin's invitation.
- The demo people keep their ids (so every existing row stays valid), have no password, sign in from landing-page cards, and never mix with real people.
- One token secret shared by both services as a Container Apps secret; a production container refuses to start without it.

## Scope
1. Learning: `identity` module (migration `008`, users, refresh tokens, one-time links, audit log), `/auth/*`, `/users/*` for admins, `/people` (names only), the credit rules reading trainees from the user directory, an internal endpoint listing trainee eligibility by kind.
2. Projects: verify tokens; store the business and trainee names and an `is_demo` flag on projects (migration `003`); admins only see their own kind.
3. Courses: migration `009` with modules, items (reading, exercise, link), enrolments and progress; catalogue fields (category, difficulty, hours); six new courses with real content and content for the four existing ones; outline, enrol, drop, tick off, "My courses", roster; instructor names on every course.
4. UI: landing page (how it works, for trainees, for businesses, courses, "Try a demo" cards, status), sign in, sign up by role with terms, invitation and reset pages, account page, admin People page, role dashboards, catalogue with search and filters, a course page with outline, reader, progress, tutor, students and grades tabs; English and Arabic.
5. Infra and docs: `AUTH_TOKEN_SECRET` in Bicep, setup, compose and `.env.example`; the smoke test signs in and checks both services accept the token; ADR-4 rewritten; data model; README.

## Process
Tests for every rule (roles, lockout, rotation and reuse, invitations, resets, demo separation, enrolment and progress, SQL adapters with a fake executor), coverage above 70%. Run the stack on SQL Server with docker compose; sign up, enrol, tick off, demo instructor roster, demo admin project page in the browser; smoke test against the local stack.
