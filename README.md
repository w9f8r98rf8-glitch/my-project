# my-project

A REST API starter built with Node.js (ESM) and Express 5.

## Requirements

- Node.js >= 20

## Project Structure

```text
.
├── package.json
├── src
│   ├── app.js              # Express app factory, middleware, root/health routes, error handling
│   ├── routes
│   │   └── items.js        # /api/items CRUD router and payload validation
│   ├── server.js           # HTTP server entrypoint and graceful shutdown (SIGINT/SIGTERM)
│   └── store
│       └── itemsStore.js   # In-memory Map-backed store for item resources
└── test
    └── app.test.js         # Integration tests using node:test and fetch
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

Example:

```bash
PORT=4000 HOST=127.0.0.1 npm start
```

## Running Tests

Runs the integration test suite in `test/app.test.js` with Node's built-in test runner (`node --test`):

```bash
npm test
```

## API Reference

> **Note:** Items are stored in memory (`Map`). Data resets whenever the server restarts.

### Endpoints Overview

| Method | Path | Success Status | Description |
| --- | --- | --- | --- |
| `GET` | `/` | `200` | API metadata and available endpoint paths |
| `GET` | `/health` | `200` | Health check (`status`, `uptime`, `timestamp`) |
| `GET` | `/api/items` | `200` | List all items in insertion order |
| `GET` | `/api/items/:id` | `200` | Get a single item by ID |
| `POST` | `/api/items` | `201` | Create a new item |
| `PUT` | `/api/items/:id` | `200` | Replace an existing item |
| `PATCH` | `/api/items/:id` | `200` | Partially update an existing item |
| `DELETE` | `/api/items/:id` | `204` | Delete an item (empty response body) |

### Item Schema

```json
{
  "id": "687e5652-d4a0-461f-b1f5-0f8f80b70ccf",
  "name": "Sample Item",
  "description": "Optional description",
  "createdAt": "2026-12-03T16:05:28.228Z",
  "updatedAt": "2026-12-03T16:05:28.228Z"
}
```

### Validation & Error Responses

Errors return JSON in the form `{ "error": "..." }`:

- `400 Bad Request`:
  - Malformed JSON body (`"Malformed JSON request body."`)
  - Non-object JSON body such as `[]` or `null`
  - `POST` / `PUT`: `name` is required and must be a non-empty string (whitespace is trimmed); `description`, if provided, must be a string (trimmed, defaults to `""`)
  - `PATCH`: at least one of `name` (non-empty string) or `description` (string) must be provided
- `404 Not Found`:
  - Unknown route (`"Route not found."`)
  - Unknown item `:id` (`"Item not found."`)

### Example Requests

```bash
# Health check
curl http://localhost:3000/health

# Create an item
curl -X POST http://localhost:3000/api/items \
  -H "Content-Type: application/json" \
  -d '{"name": "Sample Item", "description": "Created via curl"}'

# List all items
curl http://localhost:3000/api/items

# Partially update an item (replace <id> with the created item's id)
curl -X PATCH http://localhost:3000/api/items/<id> \
  -H "Content-Type: application/json" \
  -d '{"description": "Updated description"}'

# Replace an item
curl -X PUT http://localhost:3000/api/items/<id> \
  -H "Content-Type: application/json" \
  -d '{"name": "Renamed Item", "description": "Full replacement"}'

# Delete an item
curl -X DELETE http://localhost:3000/api/items/<id>
```
