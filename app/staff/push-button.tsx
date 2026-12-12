"use client";
import {useState} from "react";
import {SUPABASE_URL,KEY} from "@/lib/negocios/config";

export function PushButton({token,bookingToken}:{token?:string;bookingToken?:string}){
 const [message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 async function enable(disable=false){
  setBusy(true);setMessage("");
  try{
   if(!("serviceWorker" in navigator)||!("PushManager" in window))throw Error("Instala la PWA y abre este enlace desde un navegador compatible.");
   if(!disable && await Notification.requestPermission()!=="granted")throw Error("Permite las notificaciones desde los ajustes de tu navegador.");
   async function rpc(name:string,body:object={}){
    const r=await fetch(SUPABASE_URL+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:KEY,Authorization:"Bearer "+(token||KEY),"Content-Type":"application/json"},body:JSON.stringify(body)});
    if(!r.ok)throw Error("No se pudo vincular este dispositivo. Vuelve a iniciar sesión e inténtalo de nuevo.");
    return r.json();
   }
   const registration=await navigator.serviceWorker.ready;
   if(disable){
    const subscription=await registration.pushManager.getSubscription();
    if(subscription)await rpc("push_unsubscribe",{p_subscription:subscription.toJSON(),p_booking_token:bookingToken||null});
    setMessage("Avisos desactivados para este acceso.");return;
   }
   const publicKey=await rpc("push_public_key");
   const bytes=Uint8Array.from(atob(publicKey.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
   const subscription=await registration.pushManager.getSubscription()||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
   await rpc("push_subscribe",{p_subscription:subscription.toJSON(),p_booking_token:bookingToken||null});
   setMessage("Notificaciones activadas en este dispositivo.");
  }catch(e){setMessage(e instanceof Error?e.message:"No se pudieron activar las notificaciones.");}finally{setBusy(false)}
 }
 return <div className="push-enrollment"><button type="button" disabled={busy} onClick={()=>enable()}>{busy?"Activando…":"Activar notificaciones"}</button> <button type="button" disabled={busy} onClick={()=>enable(true)}>Desactivar avisos</button>{message&&<p role="status">{message}</p>}</div>;
}
