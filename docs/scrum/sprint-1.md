# Sprint 1 (11–18 Nov)

- **Product Owner:** Adam
- **Scrum Master:** Sanad
- **Developers:** Lama, Salma, Adam, Habib, Issam, Sanad

## Sprint Goal

The skeleton deployed to Azure by the pipeline, then the first core feature end to end: instructors manage courses and trainees browse the catalogue.

## Items selected

| Story | Item |
|---|---|
| #2 | Foundation: migrations on startup, roles, error handling, courses CRUD |
| #4 | Instructor manages courses |
| #5 | Trainee browses the catalogue in Arabic or English on a phone |
| #6 | Presenter switches between demo users |
| #7 | CI runs on every pull request |
| #8 | Merging to main deploys to Azure |
| #9 | Azure resources are created from Bicep |

## Items done / not done

| Item | Status |
|---|---|
| #2, #4, #5, #6 Foundation and courses | Built in the sprint; merged on 22 Nov as [#1](https://github.com/lamamoucattashieu/Jiwar/pull/1) (local skeleton) and [#3](https://github.com/lamamoucattashieu/Jiwar/pull/3) (migrations, roles, courses CRUD), after review |
| #7 CI | Written in the sprint; merged on 22 Nov with [#33](https://github.com/lamamoucattashieu/Jiwar/pull/33) |
| #8, #9 Deploy to Azure from Bicep | Not done: the pipeline and `infra/main.bicep` were ready, but the group's managed identity only existed from 21 Nov and the IE subscription sits in a separate directory. Carried over; first deploy on 30 Nov (Sprint 3) |

## Review

The course catalogue and the course pages worked locally with `docker compose up`, in English and Arabic, with the demo-user switcher. Nothing was live on Azure yet, so the "Hello World on Azure" milestone was missed.

## Retrospective agreements

- Open pull requests early and small, so reviews do not pile up at the end of the sprint.
- Every pull request gets its reviewer named in advance, and is reviewed within a day.
- Ask the professor as soon as an access problem blocks us (Azure), instead of waiting.
