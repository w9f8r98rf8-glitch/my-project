# my-project

A starter REST API built with Node.js and Express.

## Requirements

- Node.js >= 20

## Getting Started

Install dependencies:

```bash
npm install
```

Start the server:

```bash
npm start
```

Or run in watch mode during development:

```bash
npm run dev
```

By default, the server listens on `http://0.0.0.0:3000` (configurable via `PORT` and `HOST` environment variables).

## Run Tests

```bash
npm test
```

## API Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/` | API metadata and available endpoints |
| `GET` | `/health` | Health check (`status`, `uptime`, `timestamp`) |
| `GET` | `/api/items` | List all items |
| `GET` | `/api/items/:id` | Get a single item by ID |
| `POST` | `/api/items` | Create a new item (`{ "name": "...", "description": "..." }`) |
| `PUT` | `/api/items/:id` | Replace an item |
| `PATCH` | `/api/items/:id` | Partially update an item |
| `DELETE` | `/api/items/:id` | Delete an item |

### Example Requests

```bash
curl http://localhost:3000/health

curl -X POST http://localhost:3000/api/items \
  -H "Content-Type: application/json" \
  -d '{"name": "Sample Item", "description": "Created via curl"}'

curl http://localhost:3000/api/items
```
