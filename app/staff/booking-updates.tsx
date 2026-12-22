"use client";
import {useEffect,useState} from "react";
import {Button} from "@/components/ui/button";
import {PushButton} from "./push-button";

type EventRow = {id?:number; title:string; created_at:string};
type Tracking = {service:string;barber:string;date:string;time:string;status:string;reason:string|null;price:number;proposed_date:string|null;proposed_time:string|null;events:EventRow[]};
type Call = (name:string,body?:Record<string, unknown>)=>Promise<any>;
const labels:Record<string,string> = {reservado:"Pendiente de aceptación",confirmado:"Confirmada",cancelado:"Cancelada o rechazada",atendido:"Atendida",no_llego:"No asistió"};

export function BookingUpdates({rpc,code,showPush=true}:{rpc:Call;code?:string;showPush?:boolean}){
 const [tracking,setTracking]=useState<Tracking|null>(null);
 const [events,setEvents]=useState<EventRow[]>([]);
 const [error,setError]=useState("");
 const [revision,setRevision]=useState(0);
 const [saving,setSaving]=useState(false);
 useEffect(()=>{
  let active=true;
  async function load(){
   try{
    if(code){
     const result=await rpc("booking_tracking",{p_code:code});
     if(active){setTracking(result);setError(result?"":"No encontramos la cita.");}
    }else{
     const result=await rpc("staff_booking_notices");
     if(active){setEvents(result);setError("");}
    }
   }catch{if(active)setError("No se pudo actualizar. Reintentaremos en unos segundos.");}
  }
  void load();
  const timer=window.setInterval(load,15000);
  window.addEventListener("focus",load);
  return ()=>{active=false;clearInterval(timer);window.removeEventListener("focus",load);};
 },[rpc,code,revision]);
 async function answer(accept:boolean){
  if(!tracking||saving)return;
  setSaving(true);
  try{
   await rpc("answer_booking_proposal",{p_code:code,p_date:tracking.proposed_date,p_time:tracking.proposed_time,p_accept:accept});
   setRevision(n=>n+1);
  }catch(e){setError(e instanceof Error?e.message:"No se pudo responder a la propuesta.");}
  finally{setSaving(false);}
 }
 return <section className="booking-updates">
  <h2>{code?"Ficha de tu cita":"Notificaciones de citas"}</h2>
  {error&&<p role="status">{error}</p>}
  {tracking&&<>
   <p><strong>{labels[tracking.status]||tracking.status}</strong></p>
   <p>{tracking.service} · {tracking.barber} · L {tracking.price}</p>
   <p>{tracking.date} a las {tracking.time.slice(0,5)}</p>
   {tracking.reason&&<p>Motivo: {tracking.reason}</p>}
   {tracking.proposed_date&&<div>
    <p>Horario propuesto: {tracking.proposed_date} a las {tracking.proposed_time?.slice(0,5)}</p>
    <Button disabled={saving} onClick={()=>answer(true)}>Aceptar horario</Button>{" "}
    <Button disabled={saving} variant="outline" onClick={()=>answer(false)}>Rechazar horario</Button>
   </div>}
   {code&&showPush&&<PushButton bookingToken={code}/>}
  </>}
  <ul>{(code?tracking?.events||[]:events).map((event,index)=><li key={event.id??index}>
   {event.title} · <time dateTime={event.created_at}>{new Date(event.created_at).toLocaleString("es-HN",{timeZone:"America/Tegucigalpa"})}</time>
  </li>)}</ul>
  {!code&&!events.length&&<p>Sin avisos recientes.</p>}
 </section>;
}
