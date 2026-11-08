# Synchro 
We're trying to recreate Trello as a local project. The main feature is reminders, which can be sent just like on the website or as notifications on Telegram. 

## Quick start (development)

Needs Node.js 22+ and, for the bot, Python 3.13+ with `pip install -r notifier/requirements.txt`.

```
npm run dev
```

The first run downloads dependencies and a local PostgreSQL (kept in `.dev/`, git-ignored), applies the
migrations and starts everything: backend (`:3000`), frontend (`http://localhost:5173`) and the Telegram bot
(only if `notifier/config/.env` exists; use `npm run dev:no-bot` to skip it). Ctrl+C stops it all.
If a previous run was closed abruptly and the ports are still taken, run `npm run stop`.
To start with an empty database, delete the `.dev/` folder.

## Documentation

- [Backend API documentation](backend/README.md)
- [OpenAPI contract](backend/docs/openapi.yaml)
- Interactive Swagger UI: `http://localhost:3000/api/docs` when the backend runs outside production

## Notification service (`notifier/`)

Sends reminders to Telegram through one interface:
`send_message(messenger, recipient, text)`.

```
notifier/
├── main.py            # entry point: starts the Telegram bot
├── config.py          # loads config/.env
├── config/.env        # secrets (git-ignored), see .env.example
├── database.py        # DB access (placeholders for now)
├── notification.py    # message texts, same for every messenger
├── handlers/          # Telegram bot commands
└── messengers/        # one sender per messenger behind a common interface
    ├── base.py        # Messenger enum, MessageSender, MessengerError
    └── telegram.py
```

Run from `notifier/`:

```
pip install -r requirements.txt        # add requirements-dev.txt for tests
cp config/.env.example config/.env     # then fill in API_KEY and NOTIFIER_API_TOKEN
python main.py
```

Docker: `docker build -t notifier notifier` and run it with `--env-file notifier/config/.env -p 8080:8080`.
Tests: `python -m pytest` from `notifier/`.

### HTTP API for the website

When `NOTIFIER_API_TOKEN` is set, `python main.py` also serves `POST /notifications`.
The website passes the messenger and the recipient's address in the request:

```
POST /notifications
Authorization: Bearer <NOTIFIER_API_TOKEN>

{"messenger": "telegram", "recipient": "123456789", "task_id": "42"}
```

`POST /sprints/completed` (stub) notifies a whole team and sends "Sprint <id> is completed."
The sprint report is not included yet.

```
{"messenger": "telegram", "recipients": ["123456789", "987654321"], "sprint_id": "5"}
```

Every recipient is tried (up to 20 deliveries at once, Telegram rate limits are waited out and retried).
The response lists `sent` and `failed` (with the error) recipients in request order;
`502` means at least one failed, so the website can notify only those on-site.

`POST /tasks/updated` (stub) works the same way for a changed task and sends
"Task <id> was changed." What exactly changed is not included yet.

```
{"messenger": "telegram", "recipients": ["123456789", "987654321"], "task_id": "42"}
```

`recipient`, `task_id` and `sprint_id` must be a string or an integer (`null`, lists and booleans give `400`).
`recipient` is the user's Telegram chat ID.
Responses: `200` sent, `400` bad request, `401` bad token, `502` delivery failed
(the website should then fall back to an on-site notification).

Authentication

```mermaid
sequenceDiagram
    participant User
    participant Frontend
    participant Backend API
    participant Database

    User->>Frontend: Enter credentials
    Frontend->>Backend API: POST /api/auth/login
    Backend API->>Database: Find user by email
    Database-->>Backend API: User record
    Backend API->>Backend API: Verify hash
    Backend API-->>Frontend: JWT token
    Frontend-->>User: Show dashboard
```

Notification

```mermaid
sequenceDiagram
    participant User
    participant Backend API
    participant Database
    participant Telegram bot
    participant Team member

    User->>Backend API: Create task
    Backend API->>Database: Save task
    Database-->>Backend API: Task saved
    Backend API-->>User: 201 Created
    Backend API->>Telegram bot: Notify(Telegram)
    Telegram bot->>Team member: Message
    Backend API->>Team member: Notify(website)
```

Sprint

```mermaid
sequenceDiagram
    participant Team owner
    participant Backend API
    participant Database
    participant Team members

    Team owner->>Backend API: Complete sprint
    Backend API->>Database: Load sprint tasks
    Database-->>Backend API: Tasks + estimates
    Backend API->>Backend API: Compute stats
    Backend API->>Database: Save report
    Backend API-->>Team owner: Sprint report
    Backend API->>Team members: Notify: sprint done
```
