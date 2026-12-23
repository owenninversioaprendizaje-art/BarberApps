import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";

const source=await readFile(new URL("../public/sw.js",import.meta.url),"utf8");
function worker(){
 const listeners={},shown=[],opened=[],waits=[];
 const self={location:{origin:"https://barber.example.invalid"},addEventListener:(n,f)=>listeners[n]=f,
  registration:{showNotification:async(title,options)=>shown.push({title,...options})},
  clients:{matchAll:async()=>[],openWindow:async url=>opened.push(url)}};
 vm.runInNewContext(source,{self,URL,Date});
 return {listeners,shown,opened,waits,waitUntil:p=>waits.push(p)};
}
const code="00000000-0000-4000-8000-000000000001";

test("notification opens its exact appointment and strips unapproved destinations",async()=>{
 for(const [url,expected] of [[`/app?cita=${code}&extra=remove`,`/app?cita=${code}`],
  ["/barbero","/barbero"],["https://outside.invalid/app","/app"],["javascript:alert(1)","/app"],
  ["/app?cita=invalid","/app"]]){
  const w=worker();
  w.listeners.push({data:{json:()=>({title:"Recordatorio",body:"Detalles",url})},waitUntil:w.waitUntil});
  await Promise.all(w.waits);
  assert.equal(w.shown[0].data.url,expected);
  w.listeners.notificationclick({notification:{data:w.shown[0].data,close(){}},waitUntil:w.waitUntil});
  await Promise.all(w.waits);
  assert.equal(w.opened[0],"https://barber.example.invalid"+expected);
 }
});

test("expired reminders are not displayed as upcoming appointments",async()=>{
 const w=worker();
 w.listeners.push({data:{json:()=>({title:"Recordatorio",url:"/app",expiresAt:new Date(Date.now()-60000).toISOString()})},waitUntil:w.waitUntil});
 await Promise.all(w.waits);
 assert.equal(w.shown.length,0);
});
