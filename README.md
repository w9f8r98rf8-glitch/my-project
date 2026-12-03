# my-project

A REST API starter built with Node.js (ESM) and Express 5, featuring Bearer JWT authentication and `scrypt` password hashing using Node's built-in `node:crypto` module.

## Requirements

- Node.js >= 20

## Project Structure

```text
.
├── package.json
├── src
│   ├── app.js                  # Express app factory, middleware, root/health routes, error handling
│   ├── auth
│   │   ├── password.js         # Salted scrypt password hashing and verification
│   │   └── token.js            # HS256 JWT signing and verification
│   ├── middleware
│   │   └── requireAuth.js      # Bearer token authentication middleware
│   ├── routes
│   │   ├── auth.js             # /api/auth endpoints (register, login, me)
│   │   └── items.js            # /api/items CRUD router and payload validation
│   ├── server.js               # HTTP server entrypoint and graceful shutdown (SIGINT/SIGTERM)
│   └── store
│       ├── itemsStore.js       # In-memory Map-backed store for item resources
│       └── usersStore.js       # In-memory Map-backed store for user accounts
└── test
    └── app.test.js             # Integration tests using node:test and fetch
```

## Getting Started

Install dependencies:

```bash
npm install
```

Start the server:

```bash
npm start
```

Or run in watch mode during development (`node --watch`):

```bash
npm run dev
```

### Configuration

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | Port the HTTP server listens on |
| `HOST` | `0.0.0.0` | Host interface to bind |
| `JWT_SECRET` | Random 32-byte hex per startup | Secret key used to sign/verify HS256 Bearer tokens |
| `TOKEN_TTL_SECONDS` | `3600` | Bearer token lifetime in seconds |

Example:

```bash
PORT=4000 HOST=127.0.0.1 JWT_SECRET=change-me npm start
```

## Running Tests

Runs the integration test suite in `test/app.test.js` with Node's built-in test runner (`node --test`):

```bash
npm test
```

## API Reference

> **Note:** Users and items are stored in memory (`Map`). Data resets whenever the server restarts.

### Public Endpoints

| Method | Path | Success Status | Description |
| --- | --- | --- | --- |
| `GET` | `/` | `200` | API metadata and available endpoint paths |
| `GET` | `/health` | `200` | Health check (`status`, `uptime`, `timestamp`) |
| `POST` | `/api/auth/register` | `201` | Register a new user and return `{ user, token }` |
| `POST` | `/api/auth/login` | `200` | Authenticate credentials and return `{ user, token }` |

### Protected Endpoints (`Authorization: Bearer <token>`)

| Method | Path | Success Status | Description |
| --- | --- | --- | --- |
| `GET` | `/api/auth/me` | `200` | Return the authenticated `{ user }` |
| `GET` | `/api/items` | `200` | List all items in insertion order |
| `GET` | `/api/items/:id` | `200` | Get a single item by ID |
| `POST` | `/api/items` | `201` | Create a new item |
| `PUT` | `/api/items/:id` | `200` | Replace an existing item |
| `PATCH` | `/api/items/:id` | `200` | Partially update an existing item |
| `DELETE` | `/api/items/:id` | `204` | Delete an item (empty response body) |

### Schemas

**User:**

```json
{
  "id": "e1a2b3c4-...",
  "username": "alice",
  "createdAt": "2026-12-03T16:05:28.228Z"
}
```

**Item:**

```json
{
  "id": "687e5652-d4a0-461f-b1f5-0f8f80b70ccf",
  "name": "Sample Item",
  "description": "Optional description",
  "createdBy": "e1a2b3c4-...",
  "createdAt": "2026-12-03T16:05:28.228Z",
  "updatedAt": "2026-12-03T16:05:28.228Z"
}
```

### Validation & Error Responses

Errors return JSON in the form `{ "error": "..." }`:

- `400 Bad Request`:
  - Malformed JSON body (`"Malformed JSON request body."`) or non-object JSON body (`[]`, `null`)
  - Auth: `username` must be 3–50 characters on registration; `password` must be at least 8 characters on registration
  - Items (`POST` / `PUT`): `name` is required and must be a non-empty string (trimmed); `description`, if provided, must be a string (trimmed, defaults to `""`)
  - Items (`PATCH`): at least one of `name` (non-empty string) or `description` (string) must be provided
- `401 Unauthorized`:
  - Missing `Authorization: Bearer <token>` header, invalid/tampered token, or expired token
  - Invalid username or password on `/api/auth/login`
- `404 Not Found`:
  - Unknown route (`"Route not found."`) or unknown item `:id` (`"Item not found."`)
- `409 Conflict`:
  - Duplicate username on `/api/auth/register` (`"Username already exists."`)

### Example Requests

```bash
# Register a user and capture the token
TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"username": "alice", "password": "password123"}' | node -e "const d = JSON.parse(require('fs').readFileSync(0, 'utf8')); console.log(d.token);")

# Verify current user
curl http://localhost:3000/api/auth/me \
  -H "Authorization: Bearer $TOKEN"

# Create an item
curl -X POST http://localhost:3000/api/items \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name": "Sample Item", "description": "Created via curl"}'

# List all items
curl http://localhost:3000/api/items \
  -H "Authorization: Bearer $TOKEN"

# Partially update an item (replace <id> with the created item's id)
curl -X PATCH http://localhost:3000/api/items/<id> \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"description": "Updated description"}'

# Replace an item
curl -X PUT http://localhost:3000/api/items/<id> \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name": "Renamed Item", "description": "Full replacement"}'

# Delete an item
curl -X DELETE http://localhost:3000/api/items/<id> \
  -H "Authorization: Bearer $TOKEN"
```
