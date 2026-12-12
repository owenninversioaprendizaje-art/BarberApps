import assert from 'node:assert/strict';
import test,{after} from 'node:test';
import {fileURLToPath} from 'node:url';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'vite';

const root=fileURLToPath(new URL('..',import.meta.url));
// SSR-only fixtures: these initial states are injected by this test server.
// No test account, credential, route or auth bypass is included in the app.
const vite=await createServer({configFile:false,appType:'custom',root,
 resolve:{alias:{'@':root}},server:{middlewareMode:true,hmr:false,ws:false},
 plugins:[{name:'admin-panel-fixture',enforce:'pre',transform(source,id){
  if(!id.includes('/app/page.tsx?qa-panel=')) return;
  const params=new URL(id,'http://fixture').searchParams;
  const panel=params.get('qa-panel');
  if(params.get('qa-report')==='error') source=source.replace('[reportError, setReportError] = useState("")','[reportError, setReportError] = useState("Conexión interrumpida")');
  if(params.get('qa-report')==='ready') source=source.replace('useState<ReportSummary | null>(null)','useState<ReportSummary | null>({grand_total:290, services_net:130, products_total:160})');
  return source
   .replace('useState<StaffProfile | null>(null)',`useState<StaffProfile | null>({user_id:"qa", full_name:"QA Owner", role:"owner", barber_id:null, barber_name:null, commission_percentage:null})`)
   .replace('[session, setSession] = useState<string | null>(null)','[session, setSession] = useState<string | null>("qa-render-only")')
   .replace('defaultValue="agenda"',`defaultValue="${panel}"`)
   .replace('useState("agenda")',`useState("${panel}")`);
 }}]});
after(()=>vite.close());
const sections={agenda:'Agenda de citas',services:'Servicios y precios',team:'Horarios bloqueados',settings:'Guardar información',clients:'Directorio de clientes',products:'Ventas recientes',closures:'Historial de cierres',reports:'Reportes por período'};
for(const [panel,marker] of Object.entries(sections)) test(`admin ${panel} renders only its assigned section`,async()=>{
 const {default:Home}=await vite.ssrLoadModule(`/app/page.tsx?qa-panel=${panel}`);
 const {StaffPortal}=await vite.ssrLoadModule('/app/staff/portal.tsx');
 const html=renderToStaticMarkup(React.createElement(StaffPortal,{role:'admin'},React.createElement(Home)));
 assert.ok(html.includes(marker),`${panel} must render ${marker}`);
 for(const [other,text] of Object.entries(sections)) if(other!==panel) assert.ok(!html.includes(text),`${panel} must not render ${other}: ${text}`);
 assert.equal(html.includes('Jornadas semanales'),panel==='team');
 assert.equal(html.includes('Vincular cuenta de barbero'),panel==='team');
 assert.ok(!html.includes('Sin llamadas, sin filas'), 'public promotional copy belongs only to Client');
 assert.equal((html.match(/Cerrar sesión/g)||[]).length,1);
 assert.match(html,/Ingeniero Owenn Chavarria/);
 if(panel==='settings') { assert.match(html,/Subir logo/); assert.match(html,/Subir portada/); }
});
for(const state of ['empty','error','ready']) test(`report ${state} never confuses unavailable results with zero revenue`,async()=>{
 const {default:Home}=await vite.ssrLoadModule(`/app/page.tsx?qa-panel=reports&qa-report=${state}`);
 const {StaffPortal}=await vite.ssrLoadModule('/app/staff/portal.tsx');
 const html=renderToStaticMarkup(React.createElement(StaffPortal,{role:'admin'},React.createElement(Home)));
 assert.equal(html.includes('Ingresos totales'),state==='ready');
 if(state==='error') assert.match(html,/Conexión interrumpida/);
 if(state==='empty') assert.match(html,/Genera el reporte/);
 if(state==='ready') {assert.match(html,/290/);assert.match(html,/Período consultado/);}
});
