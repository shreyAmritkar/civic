# CivicTrack

A civic complaint management platform. Citizens report community issues (potholes, broken streetlights, uncollected garbage), the system routes each complaint to the right department and official with a deadline, and a complaint only closes after the citizen confirms the fix.

> College project. It demonstrates a production-style backend (transactional outbox, presigned uploads, background jobs, rate limiting) on a deliberately small stack: one Spring Boot application and one PostgreSQL database.

## Table of contents

1. [Features](#features)
2. [Tech stack](#tech-stack)
3. [Architecture](#architecture)
4. [Complaint lifecycle and roles](#complaint-lifecycle-and-roles)
5. [Getting started](#getting-started)
6. [Configuration](#configuration)
7. [Demo data](#demo-data)
8. [API reference](#api-reference)
9. [Data model](#data-model)
10. [Background jobs](#background-jobs)
11. [Security](#security)
12. [Project structure](#project-structure)
13. [Testing](#testing)
14. [Running more than one instance](#running-more-than-one-instance)
15. [Known limitations and roadmap](#known-limitations-and-roadmap)
16. [Troubleshooting](#troubleshooting)

## Features

- **Complaint tracking:** report an issue, attach photos or video, and follow it through a five-step progress line with a full timeline.
- **Automatic routing:** a complaint goes to a department and official automatically when exactly one department matches its category and exactly one official covers its ward. Anything ambiguous lands in an admin review queue.
- **Deadlines:** every complaint gets an SLA deadline based on priority (urgent 24 h, high 48 h, medium 72 h, low 120 h). Overdue complaints are flagged and the official is notified.
- **Citizen verification:** an official can mark a complaint resolved, but only the citizen can verify it (closing it) or reopen it.
- **Notifications:** every status change creates an in-app notification and, when someone other than the citizen acted, an email.
- **Evidence uploads:** up to 5 files per complaint (images up to 10 MB, videos up to 50 MB), uploaded directly from the browser to S3.
- **AI classification (optional):** a local LLM (Ollama) adds an advisory classification in the background. It never blocks the citizen and never overwrites their text.
- **Role-based dashboards:** citizens, officials and admins each see only their own screens.
- **Rate limiting:** protects login, registration, complaint creation, upload signing and the rest of the API.

## Tech stack

| Area | Technology |
|---|---|
| Language / runtime | Java 21 |
| Framework | Spring Boot 3.4 (Web, Data JPA, Security, Validation, Mail) |
| Database | PostgreSQL 16, migrations with Flyway |
| Authentication | Stateless JWT (jjwt), BCrypt password hashing |
| Background jobs | JobRunr 7 (stored in the same PostgreSQL) |
| File storage | AWS S3 with presigned URLs (AWS SDK v2) |
| Email | SMTP via Spring Mail (Mailpit for local development) |
| AI (optional) | Ollama (`llama3.1:8b` by default) |
| Frontend | Plain HTML, CSS and JavaScript served by Spring Boot (no build step) |
| Local infrastructure | Docker Compose |

## Architecture

CivicTrack is a modular monolith: one deployable application, one database. External systems (S3, SMTP, Ollama) are optional and isolated behind small services so that a failure in any of them never breaks the core complaint flow.

```mermaid
flowchart LR
    Browser["Browser<br/>(HTML / CSS / JS)"]
    subgraph App["Spring Boot application"]
        Filters["Security filters<br/>JWT + rate limiting"]
        API["REST controllers"]
        Svc["Services<br/>(complaints, media, outbox)"]
        Jobs["JobRunr workers"]
    end
    DB[("PostgreSQL<br/>data + outbox + job queue")]
    S3[("AWS S3<br/>evidence files")]
    SMTP["SMTP server"]
    LLM["Ollama (optional)"]

    Browser -->|"HTTPS + JWT"| Filters --> API --> Svc --> DB
    Browser -.->|"presigned PUT / GET<br/>(file bytes never touch the app)"| S3
    Svc -->|"sign URLs, verify uploads"| S3
    Jobs --> DB
    Jobs --> SMTP
    Jobs --> LLM
```

### Design decisions

| Decision | Why |
|---|---|
| One application serving the frontend | No CORS configuration, one thing to deploy. |
| PostgreSQL for data **and** jobs | JobRunr stores its queue in the same database, so there is no message broker to run. |
| Transactional outbox for email | The status change and the email request commit together or not at all (see below). |
| Presigned S3 uploads | Large files never pass through the application, so there is no memory pressure and no upload thread held open. |
| Stateless JWT | Any instance can serve any request. |
| Flyway owns the schema | Hibernate runs with `ddl-auto: validate` and never changes tables. |

### Notification flow (transactional outbox)

Sending email inside the request would let a slow SMTP server block an official, and a rolled-back change could still send an email. Instead, the email is requested inside the same database transaction as the change, and sent later by a background job.

```mermaid
sequenceDiagram
    participant O as Official
    participant API as Spring Boot API
    participant DB as PostgreSQL
    participant D as Outbox dispatcher (JobRunr)
    participant W as Notification worker (JobRunr)
    participant S as SMTP server

    O->>API: Update complaint status
    API->>DB: ONE transaction: status + history + in-app notification + outbox row
    API-->>O: 200 OK (no waiting for email)
    loop every 15 seconds
        D->>DB: SELECT pending rows FOR UPDATE SKIP LOCKED
        D->>W: enqueue one job per event, mark DISPATCHED
    end
    W->>S: send email
    alt success
        W->>DB: mark SENT
    else failure
        W->>DB: record error, attempts + 1
        W-->>W: JobRunr retries with back-off
        Note over W,DB: after 5 attempts the row becomes DEAD
    end
```

- **Delivery guarantee:** at-least-once. A crash after SMTP accepts the email but before the row is marked `SENT` can send a duplicate.
- **Recovery:** rows still `PENDING` are picked up again, and rows stuck in `DISPATCHED` for 2 hours return to `PENDING`.
- **In-app notifications** are written in the same transaction and do not depend on email.

### Evidence upload flow (presigned URLs)

```mermaid
sequenceDiagram
    participant B as Browser
    participant API as Spring Boot API
    participant DB as PostgreSQL
    participant S3 as AWS S3

    B->>API: POST /media/presign (name, type, size)
    API->>API: check owner, type, size, file count
    API->>DB: store PENDING row (object key + metadata)
    API-->>B: signed PUT URL + required headers
    B->>S3: PUT file (signature locks type and size)
    B->>API: POST /media/{id}/confirm
    API->>S3: HEAD object (verify size and type)
    API->>DB: mark UPLOADED
    B->>API: GET /media
    API-->>B: files with short-lived signed GET URLs
```

Object keys contain only UUIDs, never user-supplied names. Unconfirmed uploads older than an hour are purged and no longer count toward the file limit.

## Complaint lifecycle and roles

```mermaid
stateDiagram-v2
    [*] --> SUBMITTED
    SUBMITTED --> ASSIGNED: auto-routed or assigned by admin
    ASSIGNED --> IN_PROGRESS: official starts work
    IN_PROGRESS --> RESOLVED: official records what was done
    RESOLVED --> VERIFIED: citizen confirms the fix
    RESOLVED --> REOPENED: citizen says it is still broken
    REOPENED --> IN_PROGRESS: official resumes work
    VERIFIED --> [*]
```

Every transition is validated in the service layer and writes an immutable history row (who, from, to, note, when).

| Role | How you get it | Can do |
|---|---|---|
| **Citizen** | Public sign-up (always creates a citizen) | File complaints, upload evidence, view own complaints, verify or reopen a resolution |
| **Official** | Created directly in the database | View and update complaints of the departments they are assigned to |
| **Admin** | Created directly in the database | See all complaints, create departments, assign complaints and officials |

Officials and admins are intentionally not self-service. Access is enforced twice: by URL rules in the security filter chain, and again by ownership and department checks inside the services.

## Getting started

### Prerequisites

- Java 21 and Maven 3.9+
- Docker (for PostgreSQL and the local mail catcher)
- Optional: [Ollama](https://ollama.com) for AI classification, an AWS S3 bucket for evidence uploads

### 1. Configure environment

```bash
cp .env.example .env
```

Open `.env` and set a new `JWT_SECRET` (see [Configuration](#configuration)). `.env` is git-ignored. The application reads it automatically on startup.

### 2. Start PostgreSQL and the mail catcher

```bash
docker compose up -d postgres mailpit
```

PostgreSQL data is kept in a named Docker volume. Mailpit catches every outgoing email so you can read it in a browser at http://localhost:8025.

### 3. Run the application

```bash
mvn spring-boot:run
```

Flyway creates and migrates the schema on startup. Then open:

| URL | What |
|---|---|
| http://localhost:8080 | Home page |
| http://localhost:8080/login.html | Log in |
| http://localhost:8080/signup.html | Sign up |
| http://localhost:8080/app.html | Dashboard (after login) |
| http://localhost:8000 | JobRunr dashboard (jobs, retries, recurring tasks) |
| http://localhost:8025 | Mailpit inbox |

### Stop and reset

```bash
docker compose down        # stop, keep data
docker compose down -v     # stop and delete the database volume
```

### Optional: AI classification

```bash
ollama pull llama3.1:8b
```

With Ollama running on its default port, classification works with no further setup. If it is unavailable, the complaint's AI status becomes `FAILED` and everything else continues normally.

### Optional: evidence uploads (S3)

1. Create a **private** S3 bucket (keep "Block all public access" on).
2. Add this CORS rule to the bucket (browser uploads fail without it):

   ```json
   [{"AllowedOrigins":["http://localhost:8080"],"AllowedMethods":["PUT","GET","HEAD"],"AllowedHeaders":["*"],"ExposeHeaders":["ETag"],"MaxAgeSeconds":3000}]
   ```

3. Create an IAM user with this policy (replace `YOUR_BUCKET`):

   ```json
   {"Version":"2012-10-17","Statement":[
     {"Effect":"Allow","Action":["s3:PutObject","s3:GetObject","s3:DeleteObject"],"Resource":"arn:aws:s3:::YOUR_BUCKET/complaints/*"},
     {"Effect":"Allow","Action":"s3:ListBucket","Resource":"arn:aws:s3:::YOUR_BUCKET"}]}
   ```

4. Put the bucket name, region and keys in `.env`. If `S3_BUCKET` is empty the app still starts and uploads are simply switched off.

## Configuration

All settings come from environment variables (or `.env`). Nothing secret is hard-coded.

| Variable | Default | Purpose |
|---|---|---|
| `DB_URL` | `jdbc:postgresql://localhost:5432/civictrack` | Database connection |
| `DB_USERNAME` / `DB_PASSWORD` | `civictrack` / `civictrack` | Database credentials |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT` | `civictrack` ... `5432` | Used by Docker Compose |
| `JWT_SECRET` | development placeholder | **Must be changed.** Long random string that signs tokens. Generate one with `openssl rand -base64 48`. |
| `JWT_EXPIRATION_MS` | `86400000` (24 h) | Token lifetime |
| `LLM_API_URL` | `http://localhost:11434/api/generate` | Ollama endpoint |
| `LLM_MODEL` | `llama3.1:8b` | Model name |
| `LLM_API_KEY` | empty | Only for a compatible remote gateway |
| `S3_BUCKET` | empty (uploads off) | Evidence bucket |
| `S3_REGION` | `ap-south-1` | Must match the bucket's region |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | empty (uses the AWS default credential chain) | S3 credentials |
| `S3_ENDPOINT` | empty | Optional override for MinIO or LocalStack |
| `MAIL_HOST` / `MAIL_PORT` | `localhost` / `1025` | SMTP server (Mailpit by default) |
| `MAIL_USERNAME` / `MAIL_PASSWORD` | empty | SMTP credentials |
| `MAIL_AUTH` / `MAIL_STARTTLS` | `false` / `false` | Set both to `true` for providers such as Gmail |
| `MAIL_FROM` | `noreply@civictrack.local` | Sender address |
| `RATE_LIMIT_ENABLED` | `true` | Set to `false` to turn rate limiting off while testing |

For real email through Gmail: `MAIL_HOST=smtp.gmail.com`, `MAIL_PORT=587`, `MAIL_AUTH=true`, `MAIL_STARTTLS=true`, and use an app password.

**Never commit real secrets.** `.env` is ignored by git. Keep `.env.example` to placeholders only.

## Demo data

For a realistic data set (users in every role, departments, complaints in every state), load the seed script. It is not a Flyway migration, so it never runs automatically.

```bash
# Git Bash, macOS, Linux
docker exec -i civictrack-postgres psql -U civictrack -d civictrack -v ON_ERROR_STOP=1 < seed/seed.sql
```

```powershell
# PowerShell
Get-Content seed/seed.sql -Raw | docker exec -i civictrack-postgres psql -U civictrack -d civictrack -v ON_ERROR_STOP=1
```

All demo accounts use the password `Civic@123`.

| Role | Email |
|---|---|
| Admin | `admin@civictrack.test` |
| Official (roads) | `ravi.roads@civictrack.test` |
| Officials (water, waste, power) | `priya.water@`, `dev.water@`, `sunil.waste@`, `anita.power@`, `kiran.power@civictrack.test` |
| Citizens | `asha@`, `rohan@`, `meera@civictrack.test` |

`seed/reset.sql` removes the demo data again. `TESTING.md` has a step-by-step guide for testing the full lifecycle with a citizen in one browser and an official in another. Use two different browsers (or a normal and a private window), because the login token is stored per browser.

## API reference

All endpoints are under `/api`, send and receive JSON, and need `Authorization: Bearer <token>` except the auth endpoints. Errors return `{"error": "message"}` with status 400 (bad input), 403 (not allowed), 429 (rate limited, with a `Retry-After` header) or 503 (storage unavailable).

### Auth

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Create a citizen account, returns a token |
| POST | `/api/auth/login` | Log in, returns `{token, name, role}` |

### Complaints (any signed-in user, scoped by role)

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/complaints` | Create a complaint (citizen) |
| GET | `/api/complaints` | List my complaints |
| GET | `/api/complaints/{id}` | One complaint (owner, assigned department, or admin) |
| GET | `/api/complaints/{id}/history` | Status timeline |
| POST | `/api/complaints/{id}/transition` | Citizen verifies or reopens |
| GET | `/api/complaints/notifications` | My in-app notifications |

### Evidence (S3)

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/complaints/{id}/media/presign` | Get a signed upload URL (owner only) |
| POST | `/api/complaints/{id}/media/{mediaId}/confirm` | Verify the upload reached S3 |
| GET | `/api/complaints/{id}/media` | List files with signed download links |

### Officials and admins

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/api/official/complaints` | Official, Admin | Complaints of my departments |
| POST | `/api/official/complaints/{id}/transition` | Official, Admin | Move to the next status with a note |
| GET | `/api/admin/complaints` | Admin | All complaints |
| GET / POST | `/api/admin/departments` | Admin | List or create departments |
| POST | `/api/admin/assignments` | Admin | Assign an official to a department (and optional ward) |
| POST | `/api/admin/complaints/{id}/assign` | Admin | Assign a complaint to a department and official |

## Data model

```mermaid
erDiagram
    users ||--o{ complaints : files
    users ||--o{ official_assignments : "assigned as"
    departments ||--o{ official_assignments : has
    departments ||--o{ complaints : handles
    complaints ||--o{ complaint_status_history : records
    complaints ||--o{ complaint_media : has
    complaints ||--o{ outbox_events : triggers
    users ||--o{ notifications : receives
    users ||--o{ outbox_events : "email to"
```

| Table | Purpose |
|---|---|
| `users` | Accounts with role (CITIZEN, OFFICIAL, ADMIN) |
| `departments` | Name and the categories each department handles |
| `official_assignments` | Which official covers which department and ward |
| `complaints` | The complaint, status, SLA deadline, assignment and AI result |
| `complaint_status_history` | Immutable audit trail of every transition |
| `notifications` | In-app notifications |
| `complaint_media` | Evidence metadata and S3 object key (`PENDING` / `UPLOADED`) |
| `outbox_events` | Pending emails (`PENDING` / `DISPATCHED` / `SENT` / `DEAD`) |

Migrations live in `src/main/resources/db/migration`. Never edit one that has been applied; add a new version instead. Child rows that have no meaning without their parent (history, media, outbox) are removed with `ON DELETE CASCADE`.

## Background jobs

| Job | Schedule | What it does |
|---|---|---|
| `sla-check` | every 15 minutes | Flags overdue complaints and notifies the assigned official |
| `outbox-dispatcher` | every 15 seconds | Turns pending outbox rows into email jobs |
| Send notification e-mail | on demand | Sends one email, retries with back-off, gives up after 5 attempts |
| Classify complaint | on demand | Asks the local LLM for an advisory classification |

Open http://localhost:8000 to see queued, running, failed and recurring jobs.

To see emails that could not be delivered:

```sql
select status, attempts, last_error, subject from outbox_events order by created_at desc;
```

## Security

- **Authentication:** BCrypt password hashes, stateless JWT with a configurable lifetime. Secrets come from the environment.
- **Authorization:** URL rules per role, plus ownership and department checks inside each service operation (a citizen can never read another citizen's complaint, and an official only sees their department).
- **Role escalation:** public registration always creates a citizen.
- **Uploads:** the signature locks the exact content type and size, the server verifies the object after upload, keys never contain user text, and only the complaint owner can upload.
- **Rate limiting:** a token-bucket filter that returns HTTP 429 with `Retry-After`.

| Rule | Limit | Counted per |
|---|---|---|
| Log in | 10 per minute | IP |
| Register | 10 per hour | IP |
| Create complaint | 10 per hour | user |
| Request upload URL | 20 per 10 minutes | user |
| All other API calls | 120 per minute | user |

- **XSS:** the frontend escapes all user-supplied text before rendering.

## Project structure

```
.
├── compose.yaml                  PostgreSQL and Mailpit for local development
├── pom.xml
├── seed/                         demo data (seed.sql, reset.sql)
├── TESTING.md                    two-browser test guide
└── src/main
    ├── java/com/civictrack
    │   ├── config/               security, job schedule
    │   ├── controller/           REST endpoints
    │   ├── service/              business logic (complaints, media, outbox, S3, auth)
    │   ├── repository/           Spring Data JPA repositories
    │   ├── entity/               JPA entities and enums
    │   ├── dto/                  request and response records
    │   ├── security/             JWT filter and rate limiter
    │   ├── job/                  JobRunr jobs (SLA, AI, outbox dispatcher, email worker)
    │   └── exception/            error handling
    └── resources
        ├── application.yml
        ├── db/migration/         Flyway migrations (V1 schema, V2 media, V3 outbox)
        └── static/               index, login, signup and app pages, styles.css, JavaScript
```

## Testing

The project has **no automated test suite**, by design for this prototype. It is verified manually:

- `TESTING.md` walks through the whole lifecycle with seeded accounts (citizen in one browser, official in another), including checks that permissions are enforced.
- The SQL migrations, seed and reset scripts were run against a real PostgreSQL 16.
- The frontend was checked in a headless browser against a mocked API.

Suggested next step: integration tests with Testcontainers for the status state machine, the outbox and the rate limiter.

## Running more than one instance

Most of the design already works with several instances behind a load balancer:

- JobRunr coordinates through PostgreSQL, so each recurring job runs once, not once per instance.
- The outbox dispatcher uses `FOR UPDATE SKIP LOCKED`, so two dispatchers never take the same row.
- Flyway locks the database, so instances can start together.
- JWTs are stateless. **Every instance must use the same `JWT_SECRET`.**
- S3 is shared by nature.

What does not work yet:

- **Rate-limit counters live in each instance's memory,** so the real limit is multiplied by the number of instances. The fix is shared counters in Redis.
- **Client IP address:** behind a load balancer every request looks like it comes from the proxy. Set `server.forward-headers-strategy: native` and have a trusted proxy send `X-Forwarded-For`.

## Known limitations and roadmap

Known limitations:

- **Email is at-least-once:** a crash at the wrong moment can send one email twice.
- **Dual write on complaint creation:** the AI classification job is enqueued inside the database transaction, so it can start before the commit. It retries, but the clean fix is to route it through the outbox.
- **No optimistic locking:** two people changing the same complaint at once means the last write wins.
- **JWTs cannot be revoked** before they expire.
- **Re-assigning an already-assigned complaint is not supported** (the state machine rejects ASSIGNED to ASSIGNED).
- **Some endpoints return JPA entities directly,** which can include related user fields. Replace them with response DTOs before any real deployment.
- **Orphaned S3 files:** deleting complaints (for example with `reset.sql`) does not delete their files in S3.
- **Dead emails** are only visible through SQL.

Roadmap:

- Redis-backed shared rate limiting (Bucket4j's Redis module is a drop-in path)
- Optimistic locking with HTTP 409 on conflict
- Idempotency keys on complaint creation
- Circuit breaker and timeout around the LLM call
- Real-time notifications (Server-Sent Events)
- Admin view for dead emails with a retry button
- Metrics and correlation IDs (outbox lag, job failures)
- Integration tests with Testcontainers

## Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| Pages return 403 | The security config must allow the static files: `requestMatchers("/", "/*.html", "/*.js", "/*.css", "/api/auth/**")`. |
| Old styling after an update | Hard-refresh the browser (Ctrl+F5). |
| Everyone was logged out after an update | `JWT_SECRET` changed. Log in again. |
| Startup fails with a schema validation error | An entity and a Flyway migration disagree. Add a migration; do not edit applied ones. |
| `.env` values seem ignored | Run from the project root so `.env` is found, and check `spring.config.import: optional:file:.env[.properties]` is in `application.yml`. |
| Upload fails with a CORS error | The bucket's CORS rule must list `http://localhost:8080` and allow `PUT`, `GET` and `HEAD`. |
| Upload fails with `SignatureDoesNotMatch` | `S3_REGION` does not match the bucket's region. |
| Uploads show "not configured" | `S3_BUCKET` is empty. |
| No emails arrive | Check Mailpit is running (`docker compose ps`), then check the `outbox_events` query above. Failures show in `last_error`. |
| Jobs stay queued | Check the JobRunr dashboard at http://localhost:8000 and confirm the background job server is enabled in `application.yml`. |
| Windows Git Bash: `psql: ... No such file` with `docker exec -f /tmp/...` | Git Bash rewrites `/tmp` paths. Use the `< seed/seed.sql` form shown above. |
| HTTP 429 while testing | You hit a rate limit. Wait for the `Retry-After` time, or set `RATE_LIMIT_ENABLED=false`. |

## License

Educational project. Add a license of your choice before sharing the code publicly.