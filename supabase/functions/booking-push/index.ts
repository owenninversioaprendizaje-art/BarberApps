import webpush from "npm:web-push@3.6.7";
import { bookingNotification, notificationTtl } from "./payload.ts";
const base=Deno.env.get("SUPABASE_URL")!;
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
async function rpc(name:string,body:object={}){
 const r=await fetch(base+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify(body)});
 if(!r.ok)throw Error("Push database operation failed");
 const raw=await r.text();
 return raw.trim()?JSON.parse(raw):null;
}
Deno.serve(async req=>{
 try{
 const config=await rpc("push_worker_config");
 if(req.headers.get("x-worker-secret")!==config.worker_secret)return new Response("Unauthorized",{status:401});
 webpush.setVapidDetails("https://barberia-pwa-piloto.ingenierowenn.chatgpt.site",config.public_key,config.private_key);
 const jobs=await rpc("push_worker_batch");
 await Promise.all(jobs.map(async (job:any)=>{
  try{
   const u=new URL(job.subscription.endpoint);
   if(u.protocol!=="https:"||u.port||u.username||!["fcm.googleapis.com","updates.push.services.mozilla.com","web.push.apple.com"].includes(u.hostname)){
    await rpc("push_worker_ack",{p_event:job.event,p_device:job.device,p_expired:true});return;
   }
   if(job.preflight===true&&!await rpc("push_worker_can_deliver",{p_event:job.event,p_device:job.device}))return;
   const ttl=notificationTtl(job);
   if(ttl<=0)return;
   await webpush.sendNotification(job.subscription,JSON.stringify(bookingNotification(job)),{TTL:ttl,timeout:15000});
   await rpc("push_worker_ack",{p_event:job.event,p_device:job.device});
  }catch(e){if([404,410].includes(e.statusCode))await rpc("push_worker_ack",{p_event:job.event,p_device:job.device,p_expired:true});}
 }));
 return new Response(JSON.stringify({processed:jobs.length}),{headers:{"Content-Type":"application/json"}});
 }catch{return new Response("Push service unavailable",{status:503});}
});
