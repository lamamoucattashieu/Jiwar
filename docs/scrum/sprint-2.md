# Sprint 2 (19–24 Nov)

- **Product Owner:** Habib
- **Scrum Master:** Issam
- **Developers:** Lama, Salma, Adam, Habib, Issam, Sanad

## Sprint Goal

The MVP complete (credits and levels, client projects, the coding workspace, the AI features) through the pipeline, with monitoring and documentation.

## Items selected

| Story | Item |
|---|---|
| #7, #8, #9 | CI/CD and Bicep (carried over) |
| #32 | Platform uses the Jiwar brand |
| #12, #13, #14 | Credits verified by an admin, levels and progress, work permits |
| #15, #16, #17, #18, #25 | Project requests and workflow, mock checkout and payouts, showcase, partial failure |
| #19, #20 | Coding workspace with commits, branches and pull request review |
| #21, #22, #23, #24 | AI draft grade, bilingual tutor, brief-to-quote, trained matching model |
| #26 | Monitoring dashboard and SLO |
| #28 | Documentation and Scrum records |

## Items done / not done

| Item | Status |
|---|---|
| CI/CD, Bicep, smoke test | Done: [#33](https://github.com/lamamoucattashieu/Jiwar/pull/33) (22 Nov). Deploying needed the Azure access that came in Sprint 3 |
| Brand | Done: [#34](https://github.com/lamamoucattashieu/Jiwar/pull/34) (22 Nov) |
| Credits, levels, permits, notifications | Done: [#35](https://github.com/lamamoucattashieu/Jiwar/pull/35) (23 Nov) |
| Client projects, payments, showcase, partial failure | Done: [#36](https://github.com/lamamoucattashieu/Jiwar/pull/36) (23 Nov) |
| Coding workspace | Built and approved in the sprint; merged on 30 Nov as [#37](https://github.com/lamamoucattashieu/Jiwar/pull/37) |
| AI features and the matching model | Built in the sprint; CI failed on the model check (Prettier reformats `model.json`), fixed and merged on 30 Nov as [#38](https://github.com/lamamoucattashieu/Jiwar/pull/38) |
| Monitoring and SLO | Not done; carried over to Sprint 3 |
| Documentation and Scrum records | Partly: ADRs, data model, README and AI_USAGE kept up to date with each pull request; sprint records carried over |

The deadline moved one week later (announcement of 23 Nov), so the team added Sprint 3 instead of stretching this one.

## Review

Every feature worked on SQL Server with `docker compose`, and the CI pipeline ran on each pull request (lint, format, tests with 70% coverage, `npm audit`, image builds, the Python model job). At the review the professor asked for a product people could really use: real sign-up and sign-in by role instead of demo users, and courses that work like a learning platform (homework, deadlines, a calendar).

## Retrospective agreements

- Merge each part as soon as it is approved, in the agreed order, so the next part never waits on an old branch.
- Generated files that a formatter may touch (like `model.json`) are compared by value in CI, not as text.
- Turn the professor's feedback into backlog items the same day.
