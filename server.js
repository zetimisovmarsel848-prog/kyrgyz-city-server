// Кыргыз Сити — онлайн релей сервер (WebSocket). Claude керек эмес.
const http = require("http");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 8080;
const MAX_PER_ROOM = 24;

const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Kyrgyz City relay OK\n");
});
const wss = new WebSocketServer({ server, maxPayload: 2048 });
const rooms = new Map();
let counter = 1;

const num = (v) => (Number.isFinite(+v) ? +v : 0);
// Сан гана өтөт: текст, чат, ат жок (коопсуздук үчүн)
const clean = (d) => ({
  x: num(d.x), z: num(d.z), a: num(d.a), m: num(d.m) | 0,
  h: num(d.h), sw: d.sw ? 1 : 0, c: num(d.c) | 0, i: d.i ? 1 : 0,
});

wss.on("connection", (ws, req) => {
  const q = new URL(req.url, "http://x").searchParams;
  const roomName = String(q.get("room") || "main").replace(/[^\w-]/g, "").slice(0, 24) || "main";
  if (!rooms.has(roomName)) rooms.set(roomName, new Set());
  const room = rooms.get(roomName);
  if (room.size >= MAX_PER_ROOM) { ws.close(1013, "room full"); return; }

  ws.id = "p" + (counter++).toString(36) + Math.random().toString(36).slice(2, 6);
  ws.alive = true; ws.last = 0;
  room.add(ws);
  ws.send(JSON.stringify({ t: "hello", id: ws.id }));

  ws.on("pong", () => { ws.alive = true; });
  ws.on("message", (data) => {
    const now = Date.now();
    if (now - ws.last < 40) return;          // максимум ~25 билдирүү/сек
    ws.last = now;
    let m; try { m = JSON.parse(data); } catch { return; }
    if (!m || m.t !== "p" || typeof m.d !== "object" || m.d === null) return;
    const out = JSON.stringify({ t: "p", id: ws.id, d: clean(m.d) });
    for (const o of room) if (o !== ws && o.readyState === 1) o.send(out);
  });
  ws.on("close", () => {
    room.delete(ws);
    const out = JSON.stringify({ t: "bye", id: ws.id });
    for (const o of room) if (o.readyState === 1) o.send(out);
    if (!room.size) rooms.delete(roomName);
  });
  ws.on("error", () => {});
});

// өлүп калган туташууларды тазалоо
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false; ws.ping();
  }
}, 30000);

server.listen(PORT, () => console.log("Релей сервер иштеп жатат, порт:", PORT));
