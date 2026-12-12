import webpush from "npm:web-push@3.6.7";
const base=Deno.env.get("SUPABASE_URL")!;
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
async function rpc(name:string,body:object={}){
 const r=await fetch(base+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify(body)});
 if(!r.ok)throw Error("Push database operation failed");
 return r.json();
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
   await webpush.sendNotification(job.subscription,JSON.stringify({title:job.title,body:"Abre La BARberia para consultar la cita.",url:job.url,tag:"booking-"+job.event}),{TTL:3600,timeout:15000});
   await rpc("push_worker_ack",{p_event:job.event,p_device:job.device});
  }catch(e){if([404,410].includes(e.statusCode))await rpc("push_worker_ack",{p_event:job.event,p_device:job.device,p_expired:true});}
 }));
 return new Response(JSON.stringify({processed:jobs.length}),{headers:{"Content-Type":"application/json"}});
 }catch{return new Response("Push service unavailable",{status:503});}
});
