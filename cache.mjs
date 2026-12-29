import { readdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
const urls = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) =>
    f.name === "index.html" ? "/" : f.parentPath.slice(4) + "/" + f.name,
  );
writeFileSync(
  "dist/sw.js",
  `
const name='strength-${randomUUID()}'
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(${JSON.stringify(urls)}))))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('strength-')&&key!==name)await caches.delete(key)
 await clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const r=e.request
 if(r.method==='GET'&&new URL(r.url).origin===location.origin)
 e.respondWith(caches.open(name).then(async c=>await c.match(r.mode==='navigate'?'/':r.url,{ignoreVary:true})||fetch(r)))
})
`,
);
