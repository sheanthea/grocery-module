// FRONTEND: React + TypeScript. Talks to the backend with fetch("/api/...")
import { useEffect, useState } from "react";

type Item = { id: number; name: string; supplier: string; required: string; qty: number; selected: number; price: number; stock: number };
type CartRow = { id: number; name: string; price: number; qty: number; total: number };
type Db = { path: string; size: number; tables: Record<string, Record<string, unknown>[]> };

async function api(url: string, method = "GET", body?: unknown) {
  const res = await fetch("/api" + url, {
    method, headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data;
}

const avail = (s: number): [string, string] =>
  s === 0 ? ["Unavailable", "bad"] : s <= 10 ? [`Only ${s} left`, "warn"] : ["In stock", "ok"];

export default function App() {
  const [tab, setTab] = useState<"list" | "cart" | "db">("list");
  const [items, setItems] = useState<Item[]>([]);
  const [cart, setCart] = useState<CartRow[]>([]);
  const [db, setDb] = useState<Db | null>(null);
  const [err, setErr] = useState("");
  const [f, setF] = useState({ name: "", supplier: "", required: "", price: "", stock: "" });

  const load = async () => {
    try {
      setItems(await api("/list")); setCart(await api("/cart")); setDb(await api("/db"));
    } catch { setErr("Cannot reach the backend. Is 'npm run dev' running?"); }
  };
  useEffect(() => { load(); }, []);

  const run = async (url: string, method?: string, body?: unknown, goCart = false) => {
    try { setErr(""); await api(url, method, body); await load(); if (goCart) setTab("cart"); }
    catch (e) { setErr((e as Error).message); }
  };

  const total = items.filter(i => i.selected && i.stock > 0).reduce((s, i) => s + i.price * i.qty, 0);
  const cartTotal = cart.reduce((s, c) => s + c.total, 0);

  const addIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    await run("/list", "POST", { ...f, price: Number(f.price), stock: Number(f.stock) });
    setF({ name: "", supplier: "", required: "", price: "", stock: "" });
  };

  return (
    <>
      <nav>
        <b>H</b><strong>Home Made Food</strong><span className="sp" />
        <a className={tab === "list" ? "on" : ""} onClick={() => setTab("list")}>Grocery list</a>
        <a className={tab === "cart" ? "on" : ""} onClick={() => setTab("cart")}>Cart ({cart.length})</a>
        <a className={tab === "db" ? "on" : ""} onClick={() => setTab("db")}>Database</a>
      </nav>
      <main>
        {err && <div className="err">{err}</div>}

        {tab === "list" && (<>
          <div className="top">
            <div>
              <h1>Weekly grocery list</h1>
              <div className="sub">Duplicate ingredients were combined and matched to marketplace products.</div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div className="sub">Estimated selected total</div>
              <div className="tot">৳{total.toFixed(2)}</div>
            </div>
          </div>
          <table>
            <thead><tr><th>Select</th><th>Ingredient &amp; match</th><th>Required</th><th>Selected qty</th><th>Availability</th><th>Price</th><th>Actions</th></tr></thead>
            <tbody>
              {items.map(i => {
                const [label, css] = avail(i.stock);
                return (
                  <tr key={i.id}>
                    <td><input type="checkbox" checked={!!i.selected} disabled={i.stock === 0}
                      onChange={e => run(`/list/${i.id}`, "PATCH", { selected: e.target.checked })} /></td>
                    <td><b>{i.name}</b><small>{i.supplier}</small></td>
                    <td>{i.required}</td>
                    <td className="qty">
                      <button onClick={() => i.qty > 1 && run(`/list/${i.id}`, "PATCH", { qty: i.qty - 1 })}>−</button>
                      {" "}{i.qty}{" "}
                      <button onClick={() => i.qty < 99 && run(`/list/${i.id}`, "PATCH", { qty: i.qty + 1 })}>+</button>
                    </td>
                    <td><span className={`badge ${css}`}>{label}</span></td>
                    <td>৳{i.price.toFixed(2)}<small>per unit</small></td>
                    <td><button className="link" onClick={() => run(`/list/${i.id}`, "DELETE")}>Remove</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="bar">
            <button className="btn" onClick={() => run("/list/select", "POST", { all: true })}>Select all available</button>
            <button className="btn" onClick={() => run("/list/select", "POST", { all: false })}>Clear selection</button>
            <button className="btn p" onClick={() => run("/cart/add", "POST", { onlySelected: true }, true)}>Add Selected Items to Cart</button>
            <button className="btn p" onClick={() => run("/cart/add", "POST", { onlySelected: false }, true)}>Add All Available Items to Cart</button>
          </div>
          <h3>Add an ingredient (saved to the database)</h3>
          <form className="add" onSubmit={addIngredient}>
            <input placeholder="Name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
            <input placeholder="Supplier" value={f.supplier} onChange={e => setF({ ...f, supplier: e.target.value })} />
            <input placeholder="Amount e.g. 500 g" value={f.required} onChange={e => setF({ ...f, required: e.target.value })} />
            <input placeholder="Price" type="number" step="0.01" value={f.price} onChange={e => setF({ ...f, price: e.target.value })} />
            <input placeholder="Stock" type="number" value={f.stock} onChange={e => setF({ ...f, stock: e.target.value })} />
            <button className="btn p">Add</button>
          </form>
        </>)}

        {tab === "cart" && (<>
          <h1>Your grocery cart</h1>
          <div className="sub">Review the ingredients and quantities added from your weekly grocery list.</div>
          <table>
            <thead><tr><th>Item</th><th>Price</th><th>Qty</th><th>Line total</th><th></th></tr></thead>
            <tbody>
              {cart.map(c => <tr key={c.id}><td>{c.name}</td><td>৳{c.price.toFixed(2)}</td><td>{c.qty}</td><td>৳{c.total.toFixed(2)}</td><td><button className="link" onClick={() => run(`/cart/${c.id}`, "DELETE")}>Remove</button></td></tr>)}
              {cart.length === 0 && <tr><td colSpan={5}>Cart is empty.</td></tr>}
            </tbody>
          </table>
          <div className="bar" style={{ alignItems: "center" }}>
            <button className="btn" onClick={() => run("/cart", "DELETE")}>Clear cart</button>
            <div className="tot">Total ৳{cartTotal.toFixed(2)}</div>
          </div>
        </>)}

        {tab === "db" && db && (<>
          <h1>Where the data is stored</h1>
          <div className="info">
            <b>File on disk:</b> <code>{db.path}</code> ({(db.size / 1024).toFixed(1)} KB)<br />
            <b>Flow:</b> React form (<code>src/App.tsx</code>) → <code>fetch("/api/...")</code> → Express (<code>server.ts</code>) → SQL INSERT/UPDATE → <code>data/grocery.db</code> → SELECT → back to this page.<br />
            Stop the server and restart it: your data is still here, because it lives in the file.
          </div>
          {Object.entries(db.tables).map(([name, rows]) => (
            <div key={name}>
              <h3>Table: {name} ({rows.length} rows)</h3>
              <table>
                <thead><tr>{rows[0] && Object.keys(rows[0]).map(k => <th key={k}>{k}</th>)}</tr></thead>
                <tbody>{rows.map((r, n) => <tr key={n}>{Object.values(r).map((v, k) => <td key={k}>{String(v)}</td>)}</tr>)}</tbody>
              </table>
            </div>
          ))}
        </>)}
      </main>
    </>
  );
}
