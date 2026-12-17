# AI Social Content Generator

A NestJS API for user accounts, OAuth 2.0 authorization, Google account linking, and an authenticated Model Context Protocol (MCP) endpoint.

## Features

- User registration and JWT login.
- OAuth client registration and an authorization-code flow using PKCE (`S256`), one-time authorization codes, and refresh-token rotation.
- Scope-protected OAuth profile endpoints. Supported scopes are `profile:read`, `profile:write`, `content:read`, and `content:write`.
- Google OAuth account linking, token refresh, and disconnect. Google access and refresh tokens are encrypted at rest.
- An MCP HTTP endpoint with `get_application_info` and authenticated `get_user_profile` tools.
- PostgreSQL persistence for users and linked Google accounts; Redis-backed Google OAuth state; JSON-file storage for OAuth authorization and token records.

## Requirements

- Node.js compatible with the versions in `package.json`.
- PostgreSQL.
- Redis.
- Google OAuth credentials for Google account linking.

## Setup

Install dependencies:

```bash
npm install
```

Create a `.env` file in the project root. `.env` is ignored by Git; do not commit credentials.

```dotenv
PORT=3000
JWT_SECRET=replace-with-a-long-random-secret

DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=replace-me
DB_DATABASE=ai_content

REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_DB=0
# Optional:
# REDIS_PASSWORD=

GOOGLE_CLIENT_ID=your-google-oauth-client-id
GOOGLE_CLIENT_SECRET=your-google-oauth-client-secret
GOOGLE_CALLBACK_URL=http://localhost:3000/auth/google/callback
GOOGLE_TOKEN_ENCRYPTION_KEY=64-hexadecimal-characters
```

Generate a 32-byte encryption key and put its 64-character hexadecimal output in `GOOGLE_TOKEN_ENCRYPTION_KEY`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

The server loads configuration from `.env`. PostgreSQL schema synchronization is disabled; apply the migrations before starting the application:

```bash
npm run migration:run
```

## Run

```bash
# Start in development mode
npm run start:dev

# Build
npm run build

# Start the compiled application
npm run start:prod
```

The API listens on port `3000` unless `PORT` is set.

## API overview

All routes below are relative to the API origin.

### Users and login

| Method | Route | Description |
| --- | --- | --- |
| `POST` | `/auth/register` | Register with `email`, `firstName`, `lastName`, and `password`. |
| `POST` | `/auth/login` | Log in with email and password; returns a 15-minute bearer JWT. |
| `GET` | `/auth/profile` | Return the authenticated JWT user's profile. |
| `POST` | `/users` | Create a user. |
| `GET` | `/users` | List users. |
| `GET` | `/users/:id` | Get a user. |
| `PATCH` | `/users/:id` | Update a user. |
| `DELETE` | `/users/:id` | Delete a user. |

Example registration and login:

```bash
curl -X POST http://localhost:3000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"person@example.com","firstName":"Ada","lastName":"Lovelace","password":"change-this-password"}'

curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"person@example.com","password":"change-this-password"}'
```

### OAuth 2.0

Register an OAuth client with `POST /oauth-client`:

```json
{
  "client_name": "Example application",
  "client_type": "public",
  "redirect_uris": ["http://localhost:4000/callback"],
  "allowed_scopes": ["profile:read"]
}
```

Use the returned `client_id` in the authorization flow:

1. Generate a PKCE verifier with `GET /auth/verifier` and derive its SHA-256 base64url challenge.
2. Request authorization with `GET /auth/oauth/authorize` using `response_type=code`, `client_id`, `redirect_uri`, `scope`, `state`, `code_challenge`, and `code_challenge_method=S256`.
3. Submit the user's decision to `POST /auth/oauth/authorize/:id/consent` with `{"decision":"approve"}` or `{"decision":"deny"}`. Approval redirects to the registered callback with a one-time code.
4. Exchange the code at `POST /auth/oauth/token`:

   ```json
   {
     "grant_type": "authorization_code",
     "client_id": "your-client-id",
     "code": "authorization-code-from-callback",
     "code_verifier": "the-original-pkce-verifier",
     "redirect_uri": "http://localhost:4000/callback"
   }
   ```

   The response contains an access token and refresh token. Exchange a refresh token at the same endpoint with `grant_type: "refresh_token"` and `refresh_token`.
5. Revoke tokens with `POST /auth/oauth/revoke` (access token) or `POST /auth/oauth/revoke-refresh` (refresh token).

OAuth profile endpoints include `GET /auth/oauth/me` (requires `profile:read`) and `PATCH /auth/oauth/me` (requires `profile:write`).

### Google account linking

- `GET /auth/google` starts the Google OAuth flow and redirects to Google.
- `GET /auth/google/callback` handles Google's callback.
- `POST /auth/google/refresh` refreshes the linked account's access token.
- `DELETE /auth/google/disconnect` revokes the token and disconnects the account.

### MCP

The MCP HTTP endpoint is mounted at `/mcp`. Send a bearer JWT in the `Authorization` header. The server currently exposes:

- `get_application_info` — basic application metadata.
- `get_user_profile` — the authenticated user's profile.

## Development notes

The authorization-consent and Google-linking routes currently use `MockAuthMiddleware`, which assigns a fixed development user (`user-123`). Replace this with real user authentication before exposing those routes in production.

## Migrations

```bash
# Apply migrations
npm run migration:run

# Revert the latest migration
npm run migration:revert

# Generate a migration (supply a name/path after --)
npm run migration:generate -- database/migrations/DescribeChange
```

Migrations use the `DB_*` PostgreSQL settings in `.env`.

## Tests

```bash
# Run all Jest tests
npm test

# Run a focused test file or folder
npm test -- --runInBand src/modules/google-auth

# Run end-to-end tests
npm run test:e2e

# Generate coverage
npm run test:cov
```

Database integration tests require a test PostgreSQL database. Set `DB_TEST_DATABASE` in `.env` for the Google account storage integration test; keep it separate from `DB_DATABASE`. The authentication integration tests also require the configured Redis service. Run integration tests only against disposable test resources.
