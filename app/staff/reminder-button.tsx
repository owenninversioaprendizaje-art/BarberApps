"use client";
import {useRef,useState} from "react";
import {BellRing} from "lucide-react";
import {Button} from "@/components/ui/button";
import {toast} from "sonner";
import {messageOf,type StaffRpc} from "./shared";

type ReminderResult = {status:"queued"|"cooldown";push_devices?:number;in_app?:boolean};
export function ReminderButton({bookingId,rpc,disabled=false}:{bookingId:string;rpc:StaffRpc;disabled?:boolean}){
 const [busy,setBusy]=useState(false);
 const sending=useRef(false);
 async function send(){
  if(sending.current||disabled)return;
  sending.current=true;setBusy(true);
  try{
   const result=await rpc<ReminderResult>("request_booking_reminder",{p_booking_id:bookingId});
   if(result.status==="cooldown")toast.info("Ya se pidió un recordatorio. Espera 5 minutos para repetirlo.");
   else if(result.status==="queued"&&Number(result.push_devices)>0)toast.success("Recordatorio en cola para el cliente.");
   else if(result.status==="queued")toast.info("Recordatorio publicado en la ficha. El cliente aún no activó los avisos push; puedes usar WhatsApp como alternativa.");
   else throw Error("No se pudo confirmar el recordatorio. Actualiza la cita antes de reintentar.");
  }catch(error){toast.error(messageOf(error));}
  finally{sending.current=false;setBusy(false);}
 }
 return <Button type="button" size="sm" disabled={disabled||busy} onClick={send}>
  <BellRing aria-hidden="true"/>{busy?"Enviando…":"Enviar recordatorio"}
 </Button>;
}
