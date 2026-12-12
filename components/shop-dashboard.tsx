"use client";
import {useEffect,useRef,useState, type FormEvent,type ReactNode} from "react";
import {KEY,SUPABASE_URL} from "@/lib/negocios/config";
import "./shop-dashboard.css";

type Item={id:string,name:string,price:number,minutes:number,stock:number};
type Visit={id:string,name:string,barber:string,state:string,starts:string};
type Shop={name:string,plan:string,role:string,cover:string,logo:string,opens:string,closes:string,services:Item[],barbers:Item[],visits:Visit[],products:Item[],reports:{day:string,total:number,commission:number,closed:boolean}[]};
async function request(path:string, body:object, token:string) {
  const response=await fetch(SUPABASE_URL+path,{method:"POST",headers:{apikey:KEY,Authorization:"Bearer "+(token||KEY),"Content-Type":"application/json"},body:JSON.stringify(body)});
  const data=await response.json().catch(()=>null);
  if(!response.ok) throw new Error(data?.message||data?.msg||data?.error_description||"No se pudo completar la solicitud.");
  return data;
}
function Field({name,label,type="text",value}:{name:string,label:string,type?:string,value?:string}){
 return <label>{label}<input name={name} type={type} defaultValue={value} required={type!=="url"} step={type==="number"?"any":undefined}/></label>;
}
function Choose({name,label,items}:{name:string,label:string,items:Item[]}){
 return <label>{label}<select name={name} required defaultValue=""><option disabled value="">Selecciona</option>{items.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>;
}
export function ShopDashboard({slug}:{slug?:string}){
 const [token,setToken]=useState(""),[shop,setShop]=useState<Shop|null>(null),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[refresh,setRefresh]=useState(0);
 const lock=useRef(false),saleKey=useRef({payload:"",id:""});
 useEffect(()=>{setToken(sessionStorage.getItem("barber-shop-session")||"")},[]);
 useEffect(()=>{let active=true;setShop(null);if(slug)request("/rest/v1/rpc/barber_shop_view",{p_slug:slug},token).then(data=>{if(active){setShop(data);if(!data)setNotice("Barbería no encontrada.")}}).catch(e=>{if(active)setNotice(e.message)});return()=>{active=false}},[slug,token,refresh]);
 async function submit(e:FormEvent<HTMLFormElement>,action:string){
  e.preventDefault();if(lock.current)return;lock.current=true;setBusy(true);setNotice("");
  const form=e.currentTarget, data=Object.fromEntries(new FormData(form)) as Record<string,string>;
  try{
   if(action==="login"||action==="signup"){
    const auth=await request(action==="login"?"/auth/v1/token?grant_type=password":"/auth/v1/signup",{email:data.email,password:data.password},"");
    if(auth.access_token){sessionStorage.setItem("barber-shop-session",auth.access_token);setToken(auth.access_token)}else setNotice("Revisa tu correo para confirmar la cuenta y después inicia sesión.");
   }else if(action==="create"){
    await request("/rest/v1/rpc/barber_shop_create",{p_slug:data.slug,p_name:data.name},token);location.assign("/b/"+encodeURIComponent(data.slug));
   }else{
    if(action==="sell"){const payload=JSON.stringify([slug,data.product,data.qty]);if(saleKey.current.payload!==payload)saleKey.current={payload,id:crypto.randomUUID()};data.request=saleKey.current.id}
    await request("/rest/v1/rpc/barber_shop_action",{p_slug:slug,p_action:action,p_data:data},token);
    saleKey.current={payload:"",id:""};setNotice("Cambio guardado.");setRefresh(n=>n+1);
   }
  }catch(err){setNotice(err instanceof Error?err.message:"Error de conexión.")}finally{lock.current=false;setBusy(false)}
 }
 function panel(title:string,action:string,children:ReactNode,button:string){
  return <form onSubmit={e=>submit(e,action)}><h2>{title}</h2>{children}<button disabled={busy}>{button}</button></form>;
 }
 const admin=shop?.role==="admin",staff=admin||shop?.role==="barbero",commerce=staff&&shop?.plan==="completo";
 return <main className="shop-dashboard">
 <header>{shop?.cover&&<img className="shop-cover" src={shop.cover} alt=""/>}{shop?.logo&&<img width="64" height="64" src={shop.logo} alt=""/>}<h1>{shop?.name||(slug?"Reservas":"Registrar mi barbería")}</h1>
 {shop&&<p>Horario de Honduras · {shop.opens.slice(0,5)} a {shop.closes.slice(0,5)}</p>}
 {token&&<button onClick={()=>{sessionStorage.removeItem("barber-shop-session");setShop(null);setToken("");setNotice("")}}>Cerrar sesión</button>}</header>
 {notice&&<p role="status">{notice}</p>}
 {!token&&<form onSubmit={e=>submit(e,(e.nativeEvent as SubmitEvent).submitter?.getAttribute("value")||"login")}><h2>Accede a tu cuenta</h2><Field name="email" label="Correo" type="email"/><Field name="password" label="Contraseña" type="password"/><div><button value="login" disabled={busy}>Entrar</button> <button value="signup" disabled={busy}>Crear cuenta</button></div></form>}
 {!slug&&token&&panel("Nueva barbería","create",<><Field name="name" label="Nombre del negocio"/><label>Identificador del enlace<input required pattern="[a-z0-9][a-z0-9-]{2,49}" name="slug" placeholder="barberia-central"/></label></>,"Crear con Plan Citas")}
 {shop&&<>
 <section><h2>Servicios y precios</h2>{shop.services.map(x=><p key={x.id}>{x.name} · {x.minutes} min · L {x.price}</p>)}{!shop.services.length&&<p>Aún no hay servicios registrados.</p>}</section>
 {token&&!staff&&panel("Reservar cita","book",<><Choose name="service" label="Servicio" items={shop.services}/><Choose name="barber" label="Barbero" items={shop.barbers}/><Field name="starts" label="Fecha y hora de Honduras" type="datetime-local"/></>,"Confirmar cita")}
 {token&&<section><h2>{staff?"Agenda":"Mis citas"}</h2>{!shop.visits.length&&<p>No hay citas.</p>}{shop.visits.map(v=><article key={v.id}><strong>{v.name} · {v.barber}</strong><p>{new Date(v.starts).toLocaleString("es-HN",{timeZone:"America/Tegucigalpa"})} · {v.state}</p>{v.state==="reservada"&&<form onSubmit={e=>submit(e,(e.nativeEvent as SubmitEvent).submitter?.getAttribute("value")||"cancel")}><input type="hidden" name="id" value={v.id}/><button disabled={busy} value="cancel">Cancelar cita</button>{staff&&<button disabled={busy} value="complete">Marcar atendida</button>}</form>}</article>)}</section>}
 {token&&!staff&&typeof window!=="undefined"&&new URLSearchParams(window.location.search).has("invitacion")&&panel("Invitación al equipo","accept",null,"Aceptar invitación")}
 {admin&&<>
 {panel("Configuración del negocio","settings",<><Field name="name" label="Nombre" value={shop.name}/><Field name="logo" label="URL del logo" type="url" value={shop.logo||""}/><Field name="cover" label="URL de portada" type="url" value={shop.cover||""}/><Field name="opens" label="Apertura" type="time" value={shop.opens}/><Field name="closes" label="Cierre" type="time" value={shop.closes}/></>,"Guardar")}
 {panel("Agregar servicio","service",<><Field name="name" label="Servicio"/><Field name="minutes" label="Duración en minutos" type="number"/><Field name="price" label="Precio en lempiras" type="number"/></>,"Agregar servicio")}
 {panel("Invitar barbero","invite",<><Field name="email" label="Correo del barbero" type="email"/><Field name="name" label="Nombre público"/><p>Después de guardar, comparte este enlace con el barbero: <a href={'?invitacion=1'}>{'/b/'+slug+'?invitacion=1'}</a></p></>,"Guardar invitación")}
 </>}
 {commerce&&<>
 <section><h2>Inventario</h2>{shop.products.map(p=><p key={p.id}>{p.name} · {p.stock} unidades · L {p.price}</p>)}</section>
 {admin&&panel("Nuevo producto","product",<><Field name="name" label="Producto"/><Field name="stock" label="Existencias" type="number"/><Field name="price" label="Precio" type="number"/></>,"Guardar producto")}
 {panel("Registrar venta","sell",<><Choose name="product" label="Producto" items={shop.products}/><Field name="qty" label="Cantidad" type="number"/></>,"Registrar venta")}
 {admin&&<>{panel("Comisión por venta","commission",<><Choose name="barber" label="Barbero" items={shop.barbers}/><Field name="rate" label="Porcentaje" type="number"/></>,"Guardar comisión")}
 <section><h2>Reporte comercial diario</h2>{shop.reports.map(r=><p key={r.day}>{r.day} · Ventas L {r.total} · Comisiones L {r.commission} · {r.closed?"Cerrada":"Abierta"}</p>)}</section>
 {panel("Caja de hoy","close",<p>El cierre bloquea nuevas ventas de hoy.</p>,"Cerrar caja")}</>}
 </>}</>}</main>
}
