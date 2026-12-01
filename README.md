# Jiwar

Jiwar is a platform that trains Palestinian refugee youth in Jordan in coding and AI and connects them to paid projects from local businesses.

## Live URL

**https://agreeable-sand-0c36bf203.4.azurestaticapps.net**

Sign up as a trainee or a business, or press one of the "Try a demo" cards on the home page to see Jiwar as a trainee, an instructor, a business or an admin without an account.

## What you can do

| Who | What |
|---|---|
| Visitor | Browse the catalogue and course outlines, the showcase and the packs; sign up; try a demo account |
| Trainee | Sign up, enrol in free courses, read lessons and tick them off, submit assignments before their deadline and see grades and feedback, follow a calendar and a to-do list, read announcements, ask the AI tutor, code in a personal workspace with branches and pull requests, earn credits and levels, take paid projects |
| Instructor (invited) | Create and edit courses, set assignments with deadlines (written answer, link or workspace pull request), grade them with feedback from a "To grade" queue, post announcements, schedule live sessions on the calendar, see the students and their progress, review pull requests with an AI draft, record final grades |
| Business | Sign up (approved by an admin), request a fixed-price pack or a custom project in its own words, accept quotes, pay (simulated), follow progress, ask for revisions, rate the work |
| Admin | Approve businesses, invite instructors and admins, suspend people, create password-reset links, verify credits, manage work permits, hand a course to another instructor, quote and assign projects |

## Architecture

Two Express services, each with its own database, and a static React UI that calls both from the browser. Everything runs in the group's resource group `rg-sdd-3a-g4` (West Europe) and is declared in Bicep. See [docs/decisions.md](docs/decisions.md) for the reasons.

```mermaid
flowchart TB
    browser["Browser<br/>(trainee, instructor, business, admin)"]
    subgraph gh["GitHub"]
        repo["Repository<br/>ci.yml on every PR"]
        cd["cd.yml on merge to main"]
        ghcr["GHCR<br/>jiwar-learning, jiwar-projects<br/>tagged with the commit SHA"]
    end
    subgraph rg["Azure: rg-sdd-3a-g4"]
        swa["Static Web App<br/>sdd-3a-g4-ui<br/>React UI + config.js"]
        subgraph env["Container Apps environment sdd-3a-g4-env (0 to 1 replica each)"]
            learning["learning<br/>accounts, courses, content,<br/>assignments, credits, workspace, AI"]
            projects["projects<br/>requests, workflow, payments,<br/>showcase, matching model"]
        end
        subgraph sql["SQL server sdd-3a-g4-sql (serverless, auto-pause)"]
            ldb[("learning-db")]
            pdb[("projects-db")]
        end
        logs["Log Analytics sdd-3a-g4-logs<br/>request logs, saved queries,<br/>Workbook dashboard + SLO"]
        mi["Managed identity<br/>sdd-3a-g4-github"]
    end
    claude["Claude API<br/>(only with ANTHROPIC_API_KEY)"]

    browser -->|static files| swa
    browser -->|"HTTPS + Bearer token (CORS: UI origin only)"| learning
    browser -->|"HTTPS + Bearer token"| projects
    projects -->|"/internal + X-Internal-Key<br/>3 s timeout, circuit breaker"| learning
    learning --> ldb
    projects --> pdb
    learning -. stdout .-> logs
    projects -. stdout .-> logs
    learning -.-> claude
    projects -.-> claude
    repo --> cd
    cd -->|push images| ghcr
    cd -->|"OIDC sign-in"| mi
    mi -->|"update images, deploy UI"| env
    ghcr -->|pull| env
```

Locally, `docker compose up` runs the same two services, one SQL Server container with both databases, and nginx for the UI.

## Monitoring

Request count, error rate, response time and the SLO ("99% of `GET /courses` requests in under 500 ms over 7 days") are on the Azure Workbook **Jiwar: requests, errors, response time and SLO** in the resource group. The queries and how to read them: [docs/monitoring.md](docs/monitoring.md).

## Run locally

Requirements: Docker Desktop (on Apple Silicon, enable Rosetta emulation for the SQL Server image).

```bash
cp .env.example .env        # local-only passwords for the SQL Server container
docker compose up --build
```

| What | URL |
|---|---|
| UI | http://localhost:8080 |
| Learning service | http://localhost:3001/health |
| Projects service | http://localhost:3002/health |

The first start pulls the SQL Server image and takes a few minutes. `db-init` creates the two databases and logins, and `ui-build` builds the UI; both exit once they are done.

To run one service without Docker (Node.js 24):

```bash
cd services/learning   # or services/projects
npm ci
npm start              # http://localhost:8000/health
```

## Run tests

Each service has its own tests and fails if line coverage of `src/` is below 70%:

```bash
cd services/learning && npm ci && npm test
cd services/projects && npm ci && npm test
```

Lint and format checks for the whole repository (run from the root):

```bash
npm ci && (cd ui && npm ci)
npm run lint
npm run format:check
```

## Accounts

Accounts live in the learning service (ADR-4). Trainees and businesses sign up on the site; businesses wait for an admin to approve them. Instructors and admins join only through an invitation link that an admin creates on the **People** page. There is no email service in our Azure allowance, so invitation and password-reset links are shown to the admin to pass on.

The first real admin is invited from inside the learning container, which already has the database connection:

```bash
az containerapp exec -n sdd-3a-g4-learning -g rg-sdd-3a-g4 \n  --command "node src/identity/createAdminInvite.js you@example.com"
# prints /invite/<token>; open it on the live UI to choose a name and password
```

The eight demo people are kept for the "Try a demo" cards; they have no password and never appear to real users. Set `DEMO_LOGINS=off` on the learning service to hide them.

## AI features

| Feature | Where | How |
|---|---|---|
| AI draft review of a pull request | learning, `POST /pulls/:id/ai-review` | Suggests a grade and feedback; the instructor decides |
| Bilingual tutor | learning, `POST /courses/:id/tutor` | Answers from the course notes (TF-IDF retrieval) in the language of the question |
| Brief-to-quote assistant | projects, `POST /ai/brief` | Turns a business's own words into the request form |
| Trainee matching | projects, `GET /projects/:id/candidates` | Ranks eligible trainees with a model trained in `ml/` |

All four work without a key using offline rules. To use Claude, set the `ANTHROPIC_API_KEY` GitHub secret; the CD pipeline copies it into both Container Apps. Answers are cached for a day and each user gets 20 model calls an hour (ADR-6). To retrain the matching model:

```bash
cd ml && pip install -r requirements.txt && python train.py && python -m pytest
```

## CI/CD

| Workflow | When | What |
|---|---|---|
| [`ci.yml`](.github/workflows/ci.yml) | Every pull request and every push to a branch other than `main` | Lint, format check, tests with coverage (fails below 70%), `npm audit`, UI build, both images built and scanned with Trivy (fails on a fixable HIGH or CRITICAL vulnerability or a secret in a layer), and the matching model (ruff, pytest, reproducible training). Every third-party action is pinned to a commit SHA, and Dependabot ([`.github/dependabot.yml`](.github/dependabot.yml)) proposes weekly updates for npm, pip, the base image and the actions |
| [`cd.yml`](.github/workflows/cd.yml) | Every push to `main` (a merged pull request) | Runs CI, pushes both images to GHCR tagged with the commit SHA, deploys them to Azure Container Apps, waits for `/health` to report that SHA, deploys the UI to Static Web Apps, runs [`scripts/smoke-test.sh`](scripts/smoke-test.sh) against the live URLs, then tags the commit `release-YYYY.MM.DD-N` |

## Azure setup

Everything lives in the group's resource group in `westeurope` and is declared in [`infra/main.bicep`](infra/main.bicep): a Log Analytics workspace, a Container Apps environment, the two Container Apps (scale 0 to 1), one SQL server with two serverless databases (15-minute auto-pause, 2 GB) and one Static Web App. One member runs the setup once; after that only the pipeline changes anything.

1. Accept the Microsoft invitation from IE, then sign in to IE's directory:
   ```bash
   az login --tenant 5ca2bc70-353c-4d1f-b7d7-7f2b2259df68   # add --use-device-code if the browser fails
   gh auth login
   ```
2. Set the group's values and choose three strong passwords (never commit them):
   ```bash
   export PREFIX=sdd-3a-g4                # our group: BCSAI 3A, group 4
   export GITHUB_REPO=lamamoucattashieu/Jiwar
   export SQL_ADMIN_PASSWORD='...' LEARNING_DB_PASSWORD='...' PROJECTS_DB_PASSWORD='...'
   ```
3. Run [`infra/setup.sh`](infra/setup.sh) (Azure Cloud Shell has `az` and `sqlcmd`):
   ```bash
   bash infra/setup.sh
   ```
   It generates the internal key and the sign-in token secret (export `INTERNAL_API_KEY` and `AUTH_TOKEN_SECRET` to keep the old ones on a re-run), deploys the Bicep file, creates one contained user per database (`db_ddladmin`, `db_datareader`, `db_datawriter`) through a temporary firewall rule for your IP that it removes again, registers the federated credentials of `<prefix>-github` for `main`, and sets the GitHub secrets (`AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`) and variables (`PREFIX`, `RESOURCE_GROUP`).
4. Merge to `main`. The first CD run fails to pull the images because new GHCR packages are private: make `jiwar-learning` and `jiwar-projects` public in the package settings on GitHub, then re-run the failed job.

To read a service's logs: `az containerapp logs show -n <prefix>-learning -g rg-<prefix> --follow`.

## Team

Who built and reviewed what: [docs/contributions.md](docs/contributions.md).

| Name | GitHub |
|---|---|
| Lama | [@lamamoucattashieu](https://github.com/lamamoucattashieu) |
| Salma | [@salmansour17](https://github.com/salmansour17) (commits may show as snsourieu2024) |
| Adam | [@adamkhouryedy2308-eng](https://github.com/adamkhouryedy2308-eng) |
| Habib | [@habo212](https://github.com/habo212) |
| Issam | [@issamarida](https://github.com/issamarida) |
| Sanad | [@Sanad-AlBilleh](https://github.com/Sanad-AlBilleh) |
