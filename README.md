# Tick — To-Do List App

A responsive task-management app with email-verified accounts, personal lists, and task tracking.

**Live app:** https://atf-team3.onrender.com  
**Source code:** https://github.com/itsjaneossai/ATF_Team3

##Disposable Test account
Email Address: jane.jeanelle@gmail.com
Password: asdfghjkl

## Features

- Sign up with an email address and password, verify the email with a one-time code, log in, and log out.
- Restore an authenticated session after refreshing the page.
- Create, rename, and delete personal lists (deletion asks for confirmation).
- Add, edit, complete, undo, and delete tasks.
- See the number of open tasks in each list and in an individual list.
- Persist data in Neon Postgres so it is available after refresh and across devices.
- Keep each account's lists and tasks private from other accounts.

## Tech stack

- **Frontend:** HTML, vanilla JavaScript, Tailwind CSS, Vite
- **Backend:** Node.js and Express
- **Authentication:** Neon Auth (managed Better Auth)
- **Database:** Neon Postgres, accessed with `pg`
- **JWT verification:** `jose`
- **Hosting:** Render

## Run locally

### Requirements

- Node.js 20 or newer
- npm
- A Neon Postgres database
- A Neon Auth application configured for the local app origin

### Setup

1. Clone this repository and enter the project directory.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env`.
4. Fill in the four required environment variables:
   - `DATABASE_URL`: Neon Postgres connection string (include `sslmode=require`).
   - `NEON_AUTH_BASE_URL`: base URL of the Neon Auth endpoint used by the server.
   - `NEON_AUTH_JWKS_URL`: Neon Auth JWKS URL used to verify access tokens.
   - `VITE_NEON_AUTH_URL`: Neon Auth URL exposed to the Vite client; use the same Auth endpoint configured in Neon.
5. In Neon Auth, add your local origin (for example, `http://localhost:3000`) to the trusted origins.
6. Build and start the app:
   ```bash
   npm run build
   npm start
   ```
7. Open `http://localhost:3000`.

The server executes `schema.sql` on startup to create or update the application tables. The health endpoint is `/health`.

For local development, `npm run dev` starts the server with Node's `.env` loading support. Build the frontend first with `npm run build`.

## Deployment

The production app is hosted on Render and uses Neon Postgres and Neon Auth.

- **Build command:** `npm install && npm run build`
- **Start command:** `npm start`
- Configure the four required environment variables listed above in the hosting provider's environment settings. Do not commit real credentials or connection strings.
- Add the deployed HTTPS origin (currently `https://atf-team3.onrender.com`) to Neon Auth's trusted origins.

## Data and account security

- The browser obtains an access token from Neon Auth and sends it to the Express API as a bearer token.
- The API verifies the token using the configured Neon Auth JWKS and issuer.
- Every list query and list/task mutation is scoped to the authenticated user's database ID. Item queries and updates also check ownership.
- Postgres foreign keys cascade when a user or list is deleted.
- Password handling is delegated to Neon Auth; this application does not store user passwords in its own task database.

## Verification checklist

The deployed app has been manually checked for:
- Account registration, email verification, and dashboard access.
- List and task data remaining available after a page refresh.
- Separate accounts not seeing each other's lists.

For a fresh evaluation, create a dedicated test account and add at least one list containing both completed and open tasks. Share the test credentials privately with evaluators if requested; do not commit passwords or one-time codes to this repository.

## Known notes

- Email verification depends on the email delivery configured for the Neon Auth project.
- The `/health` endpoint reports server health; it does not test database or authentication availability.
