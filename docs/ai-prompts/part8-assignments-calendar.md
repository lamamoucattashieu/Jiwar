# Prompt: assignments with deadlines, grading, announcements and a calendar

Brief given to Claude Code for this part, consolidated from the working session. Referenced from [AI_USAGE.md](../../AI_USAGE.md).

---

# Task: the learning-platform basics the professor asked for (Sprint 3)

Courses should work like a learning platform: homework with deadlines, submissions, grading with feedback, course announcements, and a calendar. Build on the accounts, enrolments and course content from the previous part, in the learning service.

## Rules
- Staff of a course (its instructor or an admin) set assignments: title, instructions in Markdown, a due date, points, and how students submit: a written answer, a link, or a pull request from their coding workspace for this course. Late work is accepted and marked late, unless the instructor turns it off. Drafts are hidden from students.
- Only enrolled trainees submit; one submission each, replaceable until it is graded. A workspace submission must be one of the trainee's own pull requests in this course.
- Grades cannot exceed the points; grading notifies the trainee. Announcements notify enrolled trainees. Staff only see people of their own kind (demo or real).
- The calendar shows due dates and live sessions of the courses I take or teach; the to-do list shows overdue work, work due within two weeks and recent grades. Nothing extra is stored for them.
- Admins can hand a course to another instructor (seeded courses belong to demo instructors). Editing a course must never clear fields the form does not show.

## Scope
Migration `010` (assignments, submissions, announcements, course events, with seed data from the courses' exercises); an `assignments` module with memory and SQL adapters; the course page's Assignments and Announcements tabs; an assignment page for submitting and grading; a "To grade" queue; a calendar page with a month grid, an agenda and a form for live sessions; a to-do panel on the trainee dashboard; notification texts; English and Arabic.

## Process
Tests for every rule (roles, drafts, late and refused work, resubmission, link and pull request checks, grade limits, notifications, demo separation, calendar range, to-do grouping, course hand-over, SQL adapter with a fake executor). Run migration 010 on SQL Server; in the browser, a demo trainee enrols, sees the to-do list and the calendar and submits a written assignment, and a demo instructor grades it from the queue.
