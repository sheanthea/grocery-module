# Grocery List Module (Home Made Food)

Weekly grocery list page with a cart, built with React + TypeScript (frontend), Express (backend) and SQLite (database).

## How to run

Requires Node.js 22 or newer.

```
npm install
npm run dev
```

Then open http://localhost:5173

## Structure

| File | Purpose |
|---|---|
| `src/App.tsx` | Frontend (React page: grocery list, cart, database viewer) |
| `server.ts` | Backend (Express API and SQL queries) |
| `data/grocery.db` | SQLite database file where all data is stored |

## Ports

- Frontend: 5173
- Backend API: 3001

## Database tables

`products`, `list_items`, `cart_items`

## API routes

- `/api/list` - grocery list items
- `/api/cart` - cart items
- `/api/db` - shows the stored database tables

## Notes for merging

- Uses Node's built-in `node:sqlite`, so no native packages need compiling.
- Change the ports in `server.ts` and `vite.config.ts` if they clash with another module.
