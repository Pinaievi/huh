# Trello+ 
We're trying to recreate Trello as a local project. The main feature is reminders, which can be sent just like on the website or as notifications on Telegram. 

## Notification service (`notifier/`)

Sends reminders to Telegram, Viber and WhatsApp through one interface:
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
    ├── telegram.py
    ├── viber.py
    └── whatsapp.py
```

Run from `notifier/`: `python main.py`. Viber and WhatsApp are enabled only
when their variables are set in `config/.env`.

Authentication

```mermaid
sequenceDiagram
    participant User
    participant Frontend
    participant Backend API
    participant Database

    User->>Frontend: Enter credentials
    Frontend->>Backend API: POST /auth/login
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
