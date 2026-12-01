# Sprint 3 (25 Nov – 1 Dec)

- **Product Owner:** Lama
- **Scrum Master:** Salma
- **Developers:** Lama, Salma, Adam, Habib, Issam, Sanad

## Sprint Goal

Jiwar live on Azure, deployed only by the pipeline, and usable by real people from the day after the deadline: sign-up and sign-in by role, ready-to-take courses, homework with deadlines and grading, a calendar, and monitoring with an SLO.

## Items selected

| Story | Item |
|---|---|
| #8, #9 | First deploy to Azure through the pipeline (carried over) |
| #19, #20, #21–#24 | Merge the workspace and the AI features (carried over) |
| new | Supply-chain checks: Trivy, pinned actions, Dependabot |
| new | Real accounts: sign-up by role, admin approvals and invitations, a landing page with demo accounts (professor's feedback) |
| new | Course modules, readings and exercises, enrolment and progress, six new courses |
| #10 | Trainee submits homework and sees a grade with feedback, plus announcements and a calendar |
| #26 | Monitoring dashboard and SLO |
| #28 | Documentation and Scrum records complete |

## Items done / not done

| Item | Status |
|---|---|
| Azure setup and first deploy | Done (30 Nov): `infra/setup.sh` with the group's managed identity and OIDC; every merge since deploys itself, and the smoke test runs against the live URLs |
| Workspace and AI features | Done: [#37](https://github.com/lamamoucattashieu/Jiwar/pull/37), [#38](https://github.com/lamamoucattashieu/Jiwar/pull/38) |
| Supply-chain checks | Done: [#39](https://github.com/lamamoucattashieu/Jiwar/pull/39) |
| Real accounts, landing page, course content | Done: [#57](https://github.com/lamamoucattashieu/Jiwar/pull/57) |
| Homework, grading, announcements, calendar, to-do | Done: [#58](https://github.com/lamamoucattashieu/Jiwar/pull/58) |
| Monitoring and SLO | Done: saved queries and an Azure Workbook from `infra/monitoring.bicep`, SLO measured on live traffic ([monitoring.md](../monitoring.md)) |
| Documentation and Scrum records | Done in this sprint's last pull request |

## Not done: next sprint

From the professor's feedback, still to build:

- A course builder in the UI (add, reorder and schedule modules and lessons; copy a course). Today content comes from migrations.
- Rubrics, a set number of attempts, and "return for another try".
- A grade centre: students × assignments, weighted total, CSV export (#27).
- Roster management (approve enrolment requests, remove a student) and messages to one student.
- Attendance for live classes with a QR check-in (#11), course analytics, discussions.
- Course approval by an admin, a company profile page, and email (verification and self-service password reset) once an email service is allowed.
- Stretch: run trainee code in the browser (#29), a dropout-risk model (#30), an AI review bot on pull requests (#31).

## Review

Live at https://agreeable-sand-0c36bf203.4.azurestaticapps.net. A new trainee signs up, enrols in a course, reads the lessons, ticks them off, submits homework and gets a grade with feedback; a business signs up and waits for approval; the "Try a demo" cards show every role. The dashboard shows requests, error rate, response time and the SLO.

## Retrospective agreements

- Set up the cloud environment on the first day of a project, before writing features.
- Keep demo data and real data apart from the start; adding the separation later touched every list.
- Keep one shared, written definition of the next sprint's top items so presentations and the backlog say the same thing.
