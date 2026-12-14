"use client";
import {useEffect,useState,type FormEvent} from "react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Dialog,DialogContent,DialogHeader,DialogTitle} from "@/components/ui/dialog";
import {PushButton} from "./push-button";
import type {StaffProfile,StaffRpc} from "./shared";
import {KEY,SUPABASE_URL} from "@/lib/negocios/config";

export function AccountMenu({profile,token,rpc,logout}:{profile:StaffProfile;token:string;rpc:StaffRpc;logout:()=>void}){
 const [name,setName]=useState(profile.full_name),[avatar,setAvatar]=useState(""),[light,setLight]=useState(false);
 const [edit,setEdit]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{
  let active=true;
  rpc<{name:string;avatar:string|null}>("get_staff_preferences").then(p=>{if(active&&p){setName(p.name);setAvatar(p.avatar||"");}}).catch(()=>{});
  const saved=localStorage.getItem("barberia.appearance")==="light";
  setLight(saved);document.documentElement.classList.toggle("staff-light",saved);
  return ()=>{active=false;document.documentElement.classList.remove("staff-light");};
 },[rpc]);
 function toggle(){
  const value=!light;setLight(value);localStorage.setItem("barberia.appearance",value?"light":"dark");
  document.documentElement.classList.toggle("staff-light",value);
 }
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy)return;setBusy(true);setError("");
  try{
   const data=new FormData(e.currentTarget);
   const image=data.get("photo");
   let url=avatar;
   if(image instanceof File&&image.size){
    if(image.size>5*1024*1024||!["image/jpeg","image/png","image/webp"].includes(image.type))throw Error("Selecciona una imagen JPG, PNG o WebP de hasta 5 MB.");
    const path="profiles/"+profile.user_id+"/"+crypto.randomUUID();
    const response=await fetch(SUPABASE_URL+"/storage/v1/object/barberia-branding/"+path,{method:"POST",headers:{apikey:KEY,Authorization:"Bearer "+token,"Content-Type":image.type},body:image});
    if(!response.ok)throw Error("No se pudo guardar la foto.");
    url=SUPABASE_URL+"/storage/v1/object/public/barberia-branding/"+path;
   }
   await rpc("save_staff_preferences",{p_name:name,p_avatar:url||null});
   setAvatar(url);setEdit(false);
  }catch(e){setError(e instanceof Error?e.message:"No se pudo guardar el perfil.");}
  finally{setBusy(false);}
 }
 return <>
 <details className="account-menu"><summary>{avatar&&<img src={avatar} alt=""/>}<span>{name}</span><span aria-hidden="true">⌄</span></summary>
 <div className="account-menu-content">
  <Button variant="outline" onClick={()=>setEdit(true)}>Editar perfil</Button>
  <Button variant="outline" onClick={toggle} aria-pressed={light}>{light?"Activar modo oscuro":"Desactivar modo oscuro"}</Button>
  <PushButton token={token}/>
  <Button variant="outline" onClick={logout}>Cerrar sesión</Button>
 </div></details>
 <Dialog open={edit} onOpenChange={setEdit}><DialogContent><DialogHeader><DialogTitle>Editar mi perfil</DialogTitle></DialogHeader>
 <form className="field-stack" onSubmit={save}>
 <Label htmlFor="profile-name">Nombre</Label><Input id="profile-name" value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={100} required/>
 {profile.role!=="barber"&&<><Label htmlFor="profile-photo">Foto de perfil</Label><Input id="profile-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp"/></>}
 {error&&<p role="alert">{error}</p>}<Button disabled={busy}>{busy?"Guardando…":"Guardar perfil"}</Button>
 </form></DialogContent></Dialog>
 </>;
}
