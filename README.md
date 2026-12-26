# Shipcheck

A simple Node.js + Express app that runs locally or with Docker Compose.

## Run locally

```bash
npm install
npm test
npm start
```

Open http://localhost:3000

## Run with Docker Compose

```bash
docker compose up --build
```

Open http://localhost:8080

To stop:

```bash
docker compose down
```

## Routes

| Route | Response |
| --- | --- |
| `GET /` | Simple status page |
| `GET /api/hello` | Greeting, environment, and revision JSON |
| `GET /health` | Health status and uptime JSON |
