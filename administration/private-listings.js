import {escapeHtml as esc} from '../studio/core.js';
import {account} from '../studio/client.js';
export async function secondhandAdministrationRequest(action,data={}){
 if(!['moderation','detail','media_read','review'].includes(action))throw new Error('Unbekannte Anzeigenprüfung.');
 const {data:{session},error}=await account.client.auth.getSession();
 if(error||!session?.access_token)throw new Error('Bitte melde dich erneut an.');
 const response=await fetch(account.client.supabaseUrl+'/functions/v1/grvkn-secondhand',{method:'POST',cache:'no-store',headers:{apikey:account.client.supabaseKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,data}),signal:AbortSignal.timeout(30000)});
 const result=await response.json();
 if(!response.ok)throw new Error('Die Anzeigenprüfung konnte nicht abgeschlossen werden. Bitte aktualisieren und die Angaben sowie deine Moderationsberechtigung prüfen.');
 return result;
}

export function privateListingModerationMarkup(data){
 if(!data)return '<h3>Gebrauchtanzeigen zur Prüfung</h3><p>Die Anzeigenprüfung ist gerade nicht abrufbar. Das bedeutet nicht, dass keine Einreichungen vorliegen.</p>';
 const listings=(data.listings||[]).filter(l=>l.state==='pending');
 return `<section id="private-listing-pending"><h3>Gebrauchtanzeigen zur Prüfung (${listings.length})</h3><p>Hier prüfst du die komplette Fotoanzeige. Die Videodatei und ihr bezahltes Recht werden zusätzlich geprüft. Eine reine Videofreigabe veröffentlicht keine Anzeige.</p>${listings.map(l=>`<details class="history" data-private-listing="${esc(l.id)}"><summary>${esc(l.title)} · ${Number(l.priceCents||0)/100} € · ${esc(l.region||'Ort fehlt')}</summary><p>${esc(l.description)}</p><p>Zustand: ${esc(l.condition||'nicht angegeben')} · Bekannte Mängel: ${esc(l.defects||'nicht angegeben')}</p><div data-private-photos>${(l.media||[]).map((m,i)=>`<button data-private-photo="${esc(m.id)}" data-listing="${esc(l.id)}">Foto ${i+1} ansehen</button>`).join('')}</div><form data-private-listing-review="${esc(l.id)}" data-revision="${Number(l.revision)}"><label>Prüfnotiz<input name="note" required minlength="8" maxlength="500"></label><label><input name="publishConfirmed" type="checkbox">Ich habe Angaben und Fotos geprüft. Die Fotoanzeige darf öffentlich sichtbar werden.</label><button name="publish">Anzeige freigeben</button><button name="reject">Anzeige ablehnen</button><p role="status"></p></form></details>`).join('')||'<p>Keine eingereichten Gebrauchtanzeigen warten auf Prüfung. Gespeicherte Entwürfe müssen vom Eigentümer erst bestätigt und eingereicht werden.</p>'}</section>`;
}

export function bindPrivateListingModeration(root,{isCurrent,onReviewed,call=secondhandAdministrationRequest}={}){
 root.querySelectorAll('[data-private-photo]').forEach(button=>button.addEventListener('click',async()=>{
  button.disabled=true;
  try{
   const result=await call('media_read',{id:button.dataset.listing,mediaId:button.dataset.privatePhoto});if(!isCurrent())return;
   const url=new URL(result.url),base=new URL(account.client.supabaseUrl);
   if(url.origin!==base.origin||!url.pathname.startsWith('/storage/v1/object/sign/secondhand-private/'))throw Error('Das private Foto ist nicht verfügbar.');
   const box=button.closest('[data-private-photos]');box.querySelectorAll('img').forEach(image=>image.remove());
   const image=root.ownerDocument.createElement('img');image.alt='Privates Anzeigenfoto zur Moderation';image.loading='lazy';image.style.maxWidth='100%';image.style.maxHeight='420px';image.src=url.href;button.after(image);
  }catch{if(isCurrent())button.textContent='Foto nicht verfügbar';}finally{button.disabled=false;}
 }));
 root.querySelectorAll('[data-private-listing-review]').forEach(form=>form.addEventListener('submit',async e=>{
  e.preventDefault();if(form.dataset.submitting==='true')return;
  const decision=e.submitter?.name,out=form.querySelector('[role=status]'),fields=new FormData(form);
  if(!['publish','reject'].includes(decision))return;
  if(decision==='publish'&&!fields.has('publishConfirmed')){out.textContent='Bitte bestätige die öffentliche Veröffentlichung der geprüften Anzeige ausdrücklich.';return;}
  form.dataset.submitting='true';form.querySelectorAll('button').forEach(b=>b.disabled=true);
  try{
   const current=await call('detail',{id:form.dataset.privateListingReview});if(!isCurrent())return;
   if(current.state!=='pending'||Number(current.revision)!==Number(form.dataset.revision))throw Error('Die Anzeige wurde inzwischen geändert. Bitte neu laden und erneut prüfen.');
   await call('review',{id:form.dataset.privateListingReview,revision:Number(form.dataset.revision),decision,note:fields.get('note')});
   if(isCurrent())await onReviewed();
  }catch(error){if(isCurrent()){out.textContent=error.message;form.dataset.submitting='false';form.querySelectorAll('button').forEach(b=>b.disabled=false);}}
 }));
}
