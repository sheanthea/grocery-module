// BACKEND: Express API + SQLite database. All data is saved in ./data/grocery.db
import express from "express";
import { DatabaseSync } from "node:sqlite";
import fs from "fs";
import path from "path";

fs.mkdirSync("data", { recursive: true });
const DB_PATH = path.resolve("data", "grocery.db");
const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA foreign_keys = ON");
const tx = (fn: () => void) => {
  db.exec("BEGIN");
  try { fn(); db.exec("COMMIT"); } catch (e) { db.exec("ROLLBACK"); throw e; }
};

db.exec(`
CREATE TABLE IF NOT EXISTS products(
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, supplier TEXT,
  price REAL NOT NULL CHECK(price >= 0), stock INTEGER NOT NULL CHECK(stock >= 0));
CREATE TABLE IF NOT EXISTS list_items(
  id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id),
  required TEXT NOT NULL, qty INTEGER NOT NULL DEFAULT 1 CHECK(qty BETWEEN 1 AND 99),
  selected INTEGER NOT NULL DEFAULT 0, removed INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS cart_items(
  product_id INTEGER PRIMARY KEY REFERENCES products(id), qty INTEGER NOT NULL);
`);

if (!db.prepare("SELECT 1 FROM products").get()) {
  const seed: [string, string, string, number, number, number][] = [
    ["Rolled oats", "Home Made Food", "700 g", 4.25, 40, 1],
    ["Red lentils", "Home Made Food", "500 g", 3.8, 25, 1],
    ["Brown rice", "Home Made Food", "1.4 kg", 5.9, 30, 1],
    ["Seasonal vegetable mix", "Home Made Food", "3.5 kg", 12.5, 15, 1],
    ["Fresh coriander", "No supplier stock", "2 bunches", 1.2, 0, 0],
    ["Coconut milk", "Home Made Food", "400 ml", 2.4, 6, 0],
  ];
  tx(() => {
    for (const [name, sup, req, price, stock, sel] of seed) {
      const id = db.prepare("INSERT INTO products(name,supplier,price,stock) VALUES(?,?,?,?)")
        .run(name, sup, price, stock).lastInsertRowid;
      db.prepare("INSERT INTO list_items(product_id,required,selected) VALUES(?,?,?)").run(id, req, sel);
    }
  });
}

const app = express();
app.use(express.json());

const LIST_SQL = `SELECT l.id, p.name, p.supplier, l.required, l.qty, l.selected, p.price, p.stock
  FROM list_items l JOIN products p ON p.id = l.product_id WHERE l.removed = 0 ORDER BY l.id`;

app.get("/api/list", (_q, r) => r.json(db.prepare(LIST_SQL).all()));

app.patch("/api/list/:id", (q, r) => {
  const { qty, selected } = q.body;
  if (qty !== undefined) {
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) return r.status(400).json({ error: "Quantity must be 1-99" });
    db.prepare("UPDATE list_items SET qty = ? WHERE id = ?").run(qty, q.params.id);
  }
  if (selected !== undefined)
    db.prepare(`UPDATE list_items SET selected = ? WHERE id = ?
      AND product_id IN (SELECT id FROM products WHERE stock > 0)`).run(selected ? 1 : 0, q.params.id);
  r.json({ ok: true });
});

app.delete("/api/list/:id", (q, r) => {
  db.prepare("DELETE FROM cart_items WHERE product_id = (SELECT product_id FROM list_items WHERE id = ?)").run(q.params.id);
  db.prepare("UPDATE list_items SET removed = 1, selected = 0 WHERE id = ?").run(q.params.id);
  r.json({ ok: true });
});

app.post("/api/list/select", (q, r) => {
  if (q.body.all)
    db.prepare("UPDATE list_items SET selected = 1 WHERE removed = 0 AND product_id IN (SELECT id FROM products WHERE stock > 0)").run();
  else db.prepare("UPDATE list_items SET selected = 0").run();
  r.json({ ok: true });
});

app.post("/api/list", (q, r) => {
  const { name, supplier, required, price, stock } = q.body;
  if (!String(name ?? "").trim() || !String(required ?? "").trim()) return r.status(400).json({ error: "Name and amount are required" });
  if (!(Number(price) >= 0) || !(Number.isInteger(Number(stock)) && Number(stock) >= 0))
    return r.status(400).json({ error: "Price must be >= 0 and stock a whole number >= 0" });
  tx(() => {
    const id = db.prepare("INSERT INTO products(name,supplier,price,stock) VALUES(?,?,?,?)")
      .run(String(name).trim(), String(supplier || "Home Made Food"), Number(price), Number(stock)).lastInsertRowid;
    db.prepare("INSERT INTO list_items(product_id,required) VALUES(?,?)").run(id, String(required).trim());
  });
  r.json({ ok: true });
});

app.post("/api/cart/add", (q, r) => {
  db.prepare(`INSERT INTO cart_items(product_id, qty)
    SELECT l.product_id, l.qty FROM list_items l JOIN products p ON p.id = l.product_id
    WHERE l.removed = 0 AND p.stock > 0 ${q.body.onlySelected ? "AND l.selected = 1" : ""}
    ON CONFLICT(product_id) DO UPDATE SET qty = excluded.qty`).run();
  r.json({ ok: true });
});

app.get("/api/cart", (_q, r) =>
  r.json(db.prepare(`SELECT p.id, p.name, p.price, c.qty, ROUND(p.price * c.qty, 2) AS total
    FROM cart_items c JOIN products p ON p.id = c.product_id`).all()));

app.delete("/api/cart/:productId", (q, r) => {
  db.prepare("DELETE FROM cart_items WHERE product_id = ?").run(q.params.productId);
  r.json({ ok: true });
});

app.delete("/api/cart", (_q, r) => {
  db.prepare("DELETE FROM cart_items").run();
  r.json({ ok: true });
});

app.get("/api/db", (_q, r) => {
  const tables: Record<string, unknown[]> = {};
  for (const t of ["products", "list_items", "cart_items"]) tables[t] = db.prepare(`SELECT * FROM ${t}`).all();
  r.json({ path: DB_PATH, size: fs.statSync(DB_PATH).size, tables });
});

app.listen(3001, () => console.log("API running on http://localhost:3001  |  DB file:", DB_PATH));
