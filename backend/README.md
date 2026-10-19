# Node.js template project

## About

This template provides a production-ready foundation for building Node.js backend applications with NestJS. It comes pre-configured with essential tools and best practices to help you start developing immediately without spending time on initial setup.

**Key features:**
- **NestJS framework** - Modern, scalable Node.js framework with TypeScript support
- **Prisma ORM** - Type-safe database access with migration management
- **Zod validation** - Runtime type validation for API inputs
- **Development tools** - Pre-configured linting, formatting, and TypeScript checking
- **Modular architecture** - Example module structure to guide your development

This template is designed as a starting point for new projects, providing a solid foundation while remaining flexible enough to adapt to your specific needs.

## Getting Started

To start a new project, clone the `node-template` repository. This repository is intended to serve as a starting point, not as a base for ongoing development. After cloning, make sure to remove the `.git` folder so your project is not linked to the original Git history.

You should also rename the folder to match your project's name.

Follow these steps:

```bash
git clone git@gitlab.com:s.litvin.work/infrastructure-node-template.git <your-project-name>
cd <your-project-name>
rm -rf .git
```

Then initialize a new Git repository:

```bash
git init
git add .
git commit -m "Initial commit"
```

**Note about the users module:** The included `users` module is a showcase example to demonstrate the folder structure, architecture patterns, and code style. Real-world implementations would require additional features like authorization, authentication, role management, and other security measures that are not included in this template. Use it as inspiration for your own modules, then either adapt it to your actual requirements or delete it if you don't need user management in your application.

## Prerequisites

- Node.js >=22.0.0
- pnpm >=8.0.0

## Installation

```bash
pnpm install
```

## Database Setup

Generate Prisma client and run migrations:

```bash
# Generate Prisma client
pnpm run db:generate

# Run database migrations
pnpm run db:migrate
```

## Running the Application

```bash
# Development mode
pnpm run start:dev

# OpenAPI/Swagger UI (dev / test only; disabled when NODE_ENV=production)
# http://localhost:3000/docs

# Debug mode
pnpm run start:debug

# Production mode
pnpm run build
pnpm run start:prod
```

### Docker Compose (API + Postgres)

Start the API with hot reload and PostgreSQL (`docker-compose.dev.yml`):

```bash
docker compose -f docker-compose.dev.yml up --build
```

The Nest container gets `DATABASE_URL` pointed at the `postgres` service. Copy `.env.example` to `.env` if you want to tune `POSTGRES_*` / `POSTGRES_PORT`. Apply the schema the first time (interactive migration name if you have no `prisma/migrations` yet):

```bash
docker compose exec -it api pnpm run db:migrate
```

You can also run `pnpm run db:migrate` on the host with `DATABASE_URL=postgresql://app:dev@localhost:5432/app` (match `POSTGRES_*` and `POSTGRES_PORT` if you changed them).

**Hot reload:** The stack sets `TSC_WATCHFILE` / `TSC_WATCHDIRECTORY` polling and `consistent` bind mounts so edits under `src/` (and `prisma/`) on the host reliably trigger `nest start --watch` inside the container. If changes still do not apply, recreate the stack (`docker compose ... down` then `up`).

## Development Tools

```bash
# Check TypeScript compilation
pnpm run tsc:check

# Format code
pnpm run format

# Lint code
pnpm run lint
```

## Database Management

```bash
# Generate Prisma client after schema changes
pnpm run db:generate

# Create and apply new migrations
pnpm run db:migrate

# Deploy migrations (production)
pnpm run db:migrate:deploy
```

## License

UNLICENSED - All rights reserved