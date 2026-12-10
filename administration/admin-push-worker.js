// Notifications only: no offline cache, account token or customer data storage.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 let payload={};try{payload=event.data?.json()||{};}catch{}
 let target=new URL('/administration/',self.location.origin);
 try{const candidate=new URL(payload.url,self.location.origin);if(candidate.origin===self.location.origin&&candidate.pathname==='/administration/')target=candidate;}catch{}
 event.waitUntil(self.registration.showNotification(typeof payload.title==='string'?payload.title.slice(0,100):'GRVKN · Neue Einreichung',{
  body:typeof payload.body==='string'?payload.body.slice(0,200):'Im Admin-Dashboard wartet etwas auf deine Prüfung.',
  icon:'/app/icons/grvkn-192.png',tag:typeof payload.tag==='string'?payload.tag.slice(0,120):'grvkn-admin',
  data:{url:target.href},renotify:false
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{let target=new URL('/administration/',self.location.origin);
  try{const candidate=new URL(event.notification.data?.url);if(candidate.origin===self.location.origin&&candidate.pathname==='/administration/')target=candidate;}catch{}
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const existing=windows.find(client=>{try{const u=new URL(client.url);return u.origin===target.origin&&u.pathname==='/administration/';}catch{return false;}});
  if(existing){await existing.navigate(target.href);await existing.focus();}else await self.clients.openWindow(target.href);
 })());
});
