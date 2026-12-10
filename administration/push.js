import {account} from '../studio/client.js';

export function createAdminPushControls(root){
 const section=root.getElementById('push-controls'),enable=root.getElementById('push-enable'),test=root.getElementById('push-test'),disable=root.getElementById('push-disable'),status=root.getElementById('push-status');
 let epoch=0,authorized=false,busy=false,config=null,device=null,subscription=null;
 const supported=()=>window.isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
 const say=text=>{status.textContent=text;};
 const render=()=>{enable.disabled=busy||!supported()||device?.active===true;test.disabled=busy||device?.active!==true;disable.disabled=busy||!subscription;};
 async function request(route,body){
  const {data:{session}}=await account.client.auth.getSession();if(!session?.access_token)throw Error('Bitte melde dich erneut an.');
  const r=await fetch(account.client.supabaseUrl+'/functions/v1/grvkn-admin-notifications/'+route,{method:body?'POST':'GET',cache:'no-store',credentials:'omit',headers:{apikey:account.client.supabaseKey,Authorization:'Bearer '+session.access_token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
  const value=await r.json();if(!r.ok)throw Error(value.error||'Benachrichtigungen sind gerade nicht erreichbar.');return value;
 }
 async function registration(){const r=await navigator.serviceWorker.getRegistration(new URL('/administration/',location.origin).href);return r?.scope===new URL('/administration/',location.origin).href?r:null;}
 async function activeWorker(r){
  if(r.active)return;const worker=r.installing||r.waiting;if(!worker)throw Error('Der Benachrichtigungsdienst konnte nicht gestartet werden.');
  await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>{worker.removeEventListener('statechange',changed);reject(Error('Bitte öffne das Dashboard erneut und aktiviere Benachrichtigungen noch einmal.'));},15000);
   function changed(){if(worker.state==='activated'){clearTimeout(timeout);worker.removeEventListener('statechange',changed);resolve();}else if(worker.state==='redundant'){clearTimeout(timeout);worker.removeEventListener('statechange',changed);reject(Error('Der Benachrichtigungsdienst konnte nicht gestartet werden.'));}}
   worker.addEventListener('statechange',changed);changed();
  });
 }
 const applicationKey=value=>Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
 async function start(){
  authorized=true;const current=++epoch;section.hidden=false;device=null;subscription=null;render();
  if(!supported()){say('Dieser Browser unterstützt keine Push-Mitteilungen. Öffne das Admin-Dashboard auf deinem Android-Handy in Chrome oder Firefox.');return;}
  if(Notification.permission==='denied'){say('Benachrichtigungen sind im Browser blockiert. Erlaube sie in den Website-Einstellungen für grvkn.github.io und lade diese Seite neu.');return;}
  busy=true;render();say('Benachrichtigungsstatus wird geprüft …');
  try{
   const nextConfig=await request('config');if(current!==epoch)return;config=nextConfig;
   const r=await registration(),nextSub=await r?.pushManager.getSubscription();if(current!==epoch)return;subscription=nextSub||null;
   if(subscription){const nextDevice=await request('device',{endpoint:subscription.endpoint});if(current!==epoch)return;device=nextDevice;}
   say(device?.active?'Auf diesem Gerät aktiv. Neue Einreichungen können dich auch bei geschlossenem Dashboard erreichen.':'Aktiviere Mitteilungen einmal auf diesem Gerät. Das Dashboard muss danach nicht offen bleiben.');
  }catch(error){if(current===epoch)say(error.message);}finally{if(current===epoch){busy=false;render();}}
 }
 async function run(action){if(busy||!authorized)return;const current=epoch;busy=true;render();try{await action(current);}catch(error){if(current===epoch)say(error.message);}finally{if(current===epoch){busy=false;render();}}}
 enable.onclick=()=>run(async current=>{
  // Ask only from the user's explicit click, never during page initialization.
  const permission=await Notification.requestPermission();if(current!==epoch)return;
  if(permission!=='granted'){say(permission==='denied'?'Erlaube Benachrichtigungen in den Website-Einstellungen deines Browsers.':'Du kannst Benachrichtigungen später jederzeit aktivieren.');return;}
  config=await request('config');if(current!==epoch)return;
  const r=await navigator.serviceWorker.register('/administration/admin-push-worker.js',{scope:'/administration/'});await activeWorker(r);if(current!==epoch)return;
  let sub=await r.pushManager.getSubscription();
  if(!sub)sub=await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:applicationKey(config.publicKey)});
  if(current!==epoch){await sub.unsubscribe();return;}
  const next=await request('subscribe',sub.toJSON());if(current!==epoch){await sub.unsubscribe();return;}subscription=sub;device=next;
  say('Aktiviert. Mit „Testmeldung senden“ kannst du die Zustellung auf diesem Gerät prüfen.');
 });
 test.onclick=()=>run(async current=>{await request('test',{id:device.id});if(current===epoch)say('Testmeldung an dieses Gerät gesendet. Prüfe deine Android-Benachrichtigungen.');});
 async function unsubscribe(){
  const r=supported()?await registration():null,sub=subscription||await r?.pushManager.getSubscription();
  if(!sub)return;let error;
  try{await request('unsubscribe',{endpoint:sub.endpoint});}catch(e){error=e;}finally{await sub.unsubscribe();subscription=null;device=null;}
  if(error)throw error;
 }
 disable.onclick=()=>run(async current=>{await unsubscribe();if(current===epoch)say('Benachrichtigungen auf diesem Gerät sind ausgeschaltet.');});
 function clear(){epoch++;authorized=false;busy=false;device=null;subscription=null;config=null;section.hidden=true;say('');render();}
 async function signOut(){try{await unsubscribe();}catch{/* Browser unsubscribe still revokes this endpoint when offline. */}}
 return {start,clear,signOut};
}
