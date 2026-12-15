import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

const MAX_MESSAGES = 100;
const MAX_BODY = 128 * 1024;
const validTestAddress = value => typeof value === "string" && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z0-9-]+\.)*(?:example\.(?:com|org|net)|test|test\.local)$/i.test(value);
const page = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Local test inbox</title><body><h1>Local test inbox</h1><p>Only synthetic addresses. Messages disappear when the inbox stops.</p><button id="clear">Clear messages</button><div id="messages"></div><script>
const list = document.getElementById('messages');
async function refresh(){const r=await fetch('/api/messages');const data=await r.json();list.replaceChildren();for(const m of data.messages){const section=document.createElement('section');const title=document.createElement('h2');title.textContent=m.subject;const to=document.createElement('p');to.textContent='To: '+m.to;const body=document.createElement('pre');body.style.whiteSpace='pre-wrap';body.textContent=m.text;section.append(title,to,body);list.append(section)}}
document.getElementById('clear').addEventListener('click',async()=>{await fetch('/api/messages',{method:'DELETE'});await refresh()});refresh();setInterval(refresh,5000);
</script></body></html>`;

/** Loopback-only, ephemeral mailbox for synthetic development data. */
export function createLocalInbox() {
  const messages = [];
  const handle = async (req, res) => {
    const host = req.headers.host ?? "";
    const origin = req.headers.origin;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; script-src 'unsafe-inline'; connect-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'");
    if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(host) || (origin && origin !== `http://${host}`)) { res.writeHead(403).end(); return; }
    if (req.method === "GET" && req.url === "/") { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(page); return; }
    if (req.method === "GET" && req.url === "/api/status") { res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ service: "massagego-local-inbox", version: 1 })); return; }
    if (req.method === "GET" && req.url === "/api/messages") { res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ messages })); return; }
    if (req.method === "DELETE" && req.url === "/api/messages") { messages.length = 0; res.writeHead(204).end(); return; }
    if (req.method !== "POST" || req.url !== "/api/messages" || req.headers["content-type"] !== "application/json" || origin) { res.writeHead(404).end(); return; }
    let size = 0; const chunks = [];
    for await (const chunk of req) { size += chunk.length; if (size > MAX_BODY) { res.writeHead(413).end(); return; } chunks.push(chunk); }
    let data; try { data = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { res.writeHead(400).end(); return; }
    if (!data || !validTestAddress(data.to) || typeof data.subject !== "string" || typeof data.text !== "string") { res.writeHead(400).end(); return; }
    messages.unshift({ to: data.to, subject: data.subject, text: data.text });
    if (messages.length > MAX_MESSAGES) messages.length = MAX_MESSAGES;
    res.writeHead(204).end();
  };
  return createServer((req, res) => {
    void handle(req, res).catch(() => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.env.NODE_ENV === "production" || ["production", "preview"].includes(process.env.VERCEL_ENV ?? "")) {
    console.error("[local-inbox] unavailable in production or preview");
    process.exitCode = 1;
  } else {
    const server = createLocalInbox();
    server.on("error", () => { console.error("[local-inbox] could not start"); process.exitCode = 1; });
    server.listen(8025, "127.0.0.1", () => console.info("[local-inbox] listening on 127.0.0.1:8025"));
  }
}
