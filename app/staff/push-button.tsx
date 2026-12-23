"use client";
import {useCallback,useEffect,useState} from "react";
import {SUPABASE_URL,KEY} from "@/lib/negocios/config";
import {readPushRpcResponse} from "@/lib/push-rpc";

export function PushButton({token,bookingToken}:{token?:string;bookingToken?:string}){
 const [message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const [enabled,setEnabled]=useState<boolean|null>(null);
 const rpc=useCallback(async (name:string,body:object={})=>{
    const r=await fetch(SUPABASE_URL+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:KEY,Authorization:"Bearer "+(token||KEY),"Content-Type":"application/json"},body:JSON.stringify(body)});
    return readPushRpcResponse(r);
   },[token]);
 useEffect(()=>{
  let current=true;
  setEnabled(null);
  async function check(){
   if(!("serviceWorker" in navigator)||!("PushManager" in window))return false;
   const registration=await navigator.serviceWorker.ready;
   const subscription=await registration.pushManager.getSubscription();
   if(!subscription)return false;
   const status=await rpc("push_subscription_status",{
    p_subscription:subscription.toJSON(),p_booking_token:bookingToken||null,
   });
   if(typeof status!=="boolean")throw Error("No se pudo comprobar el estado de los avisos.");
   return status;
  }
  check().then(value=>{if(current)setEnabled(value);}).catch(()=>{
   if(current){setMessage("No se pudo consultar el estado de los avisos.");setEnabled(null);}
  });
  return ()=>{current=false;};
 },[rpc,bookingToken]);
 async function enable(disable=false){
  setBusy(true);setMessage("");
  try{
   if(!("serviceWorker" in navigator)||!("PushManager" in window))throw Error("Instala la PWA y abre este enlace desde un navegador compatible.");
   if(!disable && await Notification.requestPermission()!=="granted")throw Error("Permite las notificaciones desde los ajustes de tu navegador.");
   const registration=await navigator.serviceWorker.ready;
   if(disable){
    const subscription=await registration.pushManager.getSubscription();
    if(subscription)await rpc("push_unsubscribe",{p_subscription:subscription.toJSON(),p_booking_token:bookingToken||null});
    setEnabled(false);
    setMessage("Avisos desactivados para este acceso.");return;
   }
   const publicKey=await rpc("push_public_key");
   if(typeof publicKey!=="string"||!publicKey.trim())throw Error("No se pudo obtener la configuración de notificaciones. Inténtalo de nuevo.");
   const bytes=Uint8Array.from(atob(publicKey.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
   const subscription=await registration.pushManager.getSubscription()||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
   await rpc("push_subscribe",{p_subscription:subscription.toJSON(),p_booking_token:bookingToken||null});
   setEnabled(true);
   setMessage("Notificaciones activadas en este dispositivo.");
  }catch(e){setMessage(e instanceof Error?e.message:"No se pudieron activar las notificaciones.");}finally{setBusy(false)}
 }
 return <div className="push-enrollment">
  <button type="button" disabled={busy || enabled===null} onClick={()=>enable(enabled===true)}>
   {busy?"Guardando…":enabled===null?"Estado de notificaciones":enabled?"Desactivar notificaciones":"Activar notificaciones"}
  </button>
  {bookingToken&&<p className="staff-help">Recibe en la app los cambios y el recordatorio previo a tu cita. Activa los avisos para recibirlos también con la PWA cerrada.</p>}
  {message&&<p role="status">{message}</p>}
 </div>;
}
