# Sprint 0 (4–10 Nov, closed 17 Nov)

- **Product Owner:** Salma
- **Scrum Master:** Lama
- **Developers:** Lama, Salma, Adam, Habib, Issam, Sanad

## Sprint Goal

Team, product idea, backlog, repo, Definition of Done, local skeleton (`docker compose up` → page + /health).

## Decisions

Two services (learning, projects), Express + Azure SQL, React (Vite) static UI, demo users instead of auth. Recorded in [docs/decisions.md](../decisions.md) (ADR-1 to ADR-4).

## Items selected

1. Form the team and assign Sprint 0 roles
2. Agree on the product idea
3. Write the initial Product Backlog as user stories with acceptance criteria in GitHub Projects
4. Create the team repository with branch protection on `main`
5. Write the Definition of Done
6. Build the local skeleton: two Express services with `GET /health`, a static React UI and SQL Server, started with `docker compose up`

## Items done / not done

| Item | Status |
|---|---|
| 1. Team and roles | Done |
| 2. Product idea | Done |
| 3. Initial Product Backlog | Done |
| 4. Repository and branch protection | Done |
| 5. Definition of Done | Done ([definition-of-done.md](definition-of-done.md)) |
| 6. Local skeleton | Not done by 10 Nov; carried over and finished on 17 Nov in the `feat/local-skeleton` pull request |

## Retrospective agreements

- Finish the local skeleton before planning features, so everyone builds on the same base.
- Every change goes through a reviewed pull request, even small ones, as the Definition of Done says.
