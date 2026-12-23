const CACHE="la-barberia-static-booking-push-v25";
const SHELL=["/manifest.webmanifest","/icons/b-3d-192.png","/icons/b-3d-512.png","/icons/b-3d-badge.png"];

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

function notificationPath(value){
 try{
  const url=new URL(typeof value==="string"?value:"/app",self.location.origin);
  if(url.origin!==self.location.origin||!["/app","/barbero","/administracion"].includes(url.pathname))return "/app";
  if(url.pathname!=="/app")return url.pathname;
  const code=url.searchParams.get("cita");
  return code&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(code)?"/app?cita="+code:"/app";
 }catch{return "/app";}
}

self.addEventListener("push", event => {
  let message = {};
  try { message = event.data?.json() || {}; } catch { /* Use the shop title. */ }
  if(typeof message.expiresAt==="string"&&Date.parse(message.expiresAt)<=Date.now())return;
  event.waitUntil(self.registration.showNotification(message.title || "La BARberia", {
    body: typeof message.body === "string" ? message.body : "",
    icon: "/icons/b-3d-192.png",
    badge: "/icons/b-3d-badge.png",
    tag: typeof message.tag === "string" ? message.tag : undefined,
    data: {url: notificationPath(message.url)}
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const url = new URL(notificationPath(event.notification.data?.url), self.location.origin).href;
  event.waitUntil(self.clients.matchAll({type:"window"}).then(windows=>{
    const target=windows.find(client=>client.url===url);
    return target ? target.focus() : self.clients.openWindow(url);
  }));
});
