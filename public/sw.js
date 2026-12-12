const CACHE="la-barberia-static-b-pole-v22";
const SHELL=["/manifest.webmanifest","/icons/b-pole-192.png","/icons/b-pole-512.png","/icons/b-pole-badge.png"];

self.addEventListener("install",event=>{
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)));
});

self.addEventListener("activate",event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});

self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET")return;
  if(event.request.mode==="navigate"){
    event.respondWith(fetch(event.request,{cache:"no-store"}));
    return;
  }
  const url=new URL(event.request.url);
  const cacheable=url.origin===self.location.origin&&(url.pathname.startsWith("/assets/")||SHELL.includes(url.pathname));
  if(!cacheable)return;
  event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request).then(response=>{
    if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));}
    return response;
  })));
});

self.addEventListener("push", event => {
  let message = {};
  try { message = event.data?.json() || {}; } catch { /* Use the shop title. */ }
  event.waitUntil(self.registration.showNotification(message.title || "La BARberia", {
    body: typeof message.body === "string" ? message.body : "",
    icon: "/icons/b-pole-192.png",
    badge: "/icons/b-pole-badge.png"
  }));
});
