# ATF Team 3 — To-Do App

A simple task management application built with Express, Tailwind CSS, and Neon Postgres.

## Run locally

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and set `DATABASE_URL` and `SESSION_SECRET`.
4. Run `npm run build`.
5. Run `npm start`.

The server initializes the database schema on startup. The health endpoint is `/health`.

## Deployment

Deploy as a Node web service. Build command: `npm install && npm run build`. Start command: `npm start`. Set `DATABASE_URL` and `SESSION_SECRET` as environment variables in the hosting dashboard.