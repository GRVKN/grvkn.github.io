import {api as advertisingApi,escapeHtml as esc,money,stateLabel} from '../werbung/shared.js';

export function campaignState(booking,now=Date.now()){
 if(['active','paused'].includes(booking.state)&&Date.parse(booking.ends_at)<=now)return 'Abgelaufen';
 if(booking.state==='active'&&Date.parse(booking.starts_at)>now)return 'Freigegeben · geplant';
 if(booking.state==='reserved'&&Date.parse(booking.reserved_until)<=now)return 'Reservierung abgelaufen';
 return stateLabel(booking.state);
}
export function campaignTotals(bookings){
 return bookings.reduce((n,b)=>{
  if(b.payment_confirmed_at){n.manuallyConfirmedMinor+=Number(b.amount_minor)||0;n.confirmedBookings++;}
  if(b.state==='requested')n.requests++;
  for(const s of b.stats||[]){n.impressions+=Number(s.impressions)||0;n.clicks+=Number(s.clicks)||0;}
  return n;
 },{manuallyConfirmedMinor:0,confirmedBookings:0,requests:0,impressions:0,clicks:0});
}
const date=value=>value?new Date(value).toLocaleString('de-DE',{timeZone:'Europe/Berlin'}):'—';
export function advertisingAdministrationMarkup(catalog,account){
 if(account.founder!==true)throw Error('Die Werbeverwaltung ist nur für GRVKN freigegeben.');
 const bookings=account.bookings||[],totals=campaignTotals(bookings);
 return `<h2>Werbeplätze und Kampagnen</h2><p>Bestehender B2B-Anfrage- und Rechnungsprozess. Eine Anfrage löst keine Abbuchung aus. Die verbindliche Kapazitätsprüfung erfolgt bei der Reservierung.</p>
 <div class="counts"><div class="count"><strong>${totals.requests}</strong>Neue Anfragen</div><div class="count"><strong>${totals.impressions}</strong>Gemessene sichtbare Einblendungen</div><div class="count"><strong>${totals.clicks}</strong>Gemessene Klicks</div></div>
 <p>Manuell als bezahlt bestätigte Buchungssummen: ${money(totals.manuallyConfirmedMinor)} aus ${totals.confirmedBookings} Buchungen. Kein automatisch abgeglichener Zahlungseingang, kein Gewinn und keine garantierte Reichweite.</p>
 <h3>Vorhandene Plätze</h3>${(catalog.placements||[]).map(p=>`<div class="history"><strong>${esc(p.name)}</strong><p>Bis zu ${Number(p.capacity)} gleichzeitig gebuchte Partner je Region${p.code==='category'?' und Kategorie':''}.</p><div class="actions">${(catalog.products||[]).filter(x=>x.placements.includes(p.code)).map(x=>`<a href="/werbung/?product=${encodeURIComponent(x.code)}">${esc(x.name)} · ${money(x.amountMinor)} / ${Number(x.days)} Tage · Unternehmen zuordnen</a>`).join('')}</div></div>`).join('')}
 <p>Verfügbare Zielregionen: ${(catalog.regions||[]).map(r=>esc(r.name)).join(' · ')||'Keine freigegebene Region'}. Weitere Reichweiten werden erst nach Einrichtung angeboten.</p>
 <h3>Kampagnen und Laufzeiten</h3><div class="finance-scroll"><table><thead><tr><th>Unternehmen / Kampagne</th><th>Platz / Region</th><th>Status / Laufzeit</th><th>Zahlung / Messung</th></tr></thead><tbody>${bookings.map(b=>`<tr><td>${esc(b.advertiser)}<br>${esc(b.headline)}<br><small>${esc(b.id)}</small></td><td>${esc((catalog.products||[]).find(p=>p.code===b.product_code)?.placements.join(', ')||b.product_code)}<br>${esc(b.region_slug)}${b.category_id?'<br>Kategorie '+esc(b.category_id):''}</td><td>${esc(campaignState(b))}<br>${esc(date(b.starts_at))} – ${esc(date(b.ends_at))}</td><td>${b.payment_confirmed_at?'Zahlung manuell bestätigt':'Zahlung unbestätigt'} · ${money(b.amount_minor)}<br>${esc(b.payment_reference||'Kein Beleg erfasst')}<br>${(b.stats||[]).reduce((n,s)=>n+Number(s.impressions||0),0)} Einblendungen · ${(b.stats||[]).reduce((n,s)=>n+Number(s.clicks||0),0)} Klicks</td></tr>`).join('')||'<tr><td colspan="4">Keine Werbebuchungen vorhanden.</td></tr>'}</tbody></table></div>
 <p>Übersicht der letzten höchstens 200 Kampagnen. Abgelaufene Kampagnen liefern serverseitig keine neue Werbung aus; ihre Nachweise bleiben erhalten.</p><a href="/werbung/">Bestehende Kampagnenverwaltung öffnen · Material prüfen, reservieren und gezielt freigeben</a>`;
}
export function createAdvertisingAdministration(doc,{getToken,request=advertisingApi}={}){
 const root=doc.getElementById('advertising-administration');let epoch=0,loading=false;
 function clear(){epoch++;loading=false;root?.replaceChildren();}
 async function load(){
  if(!root||loading||root.querySelector?.('form:focus-within'))return;loading=true;const generation=epoch;
  try{
   const token=await getToken();if(generation!==epoch)return;
   if(!token)throw Error('Bitte melde dich erneut an.');
   const [catalog,account]=await Promise.all([request('/catalog'),request('/account',{token})]);
   if(generation!==epoch)return;root.innerHTML=advertisingAdministrationMarkup(catalog,account);
   let state;try{state=await request('/admin/operations',{token});}catch{/* Optional additive rollout; existing campaign management remains available. */}
   if(generation!==epoch)return;
   if(state){
    const section=doc.createElement('section');section.innerHTML=`<h3>Unbelegte Plätze</h3><form id="advertising-visibility"><label><input name="houseAdsEnabled" type="checkbox" ${state.houseAdsEnabled?'checked':''}>GRVKN-Eigenwerbung auf unbelegten Plätzen anzeigen</label><label><input name="bookingHintsEnabled" type="checkbox" ${state.bookingHintsEnabled?'checked':''}>Dezente Buchungshinweise für Gäste und angemeldete Nutzer anzeigen</label><p>Bezahlte Kampagnen, Laufzeiten und Zahlungsfreigaben bleiben unverändert. Bereits geöffnete Apps übernehmen die Einstellung beim nächsten Katalogabruf.</p><button>Anzeigeeinstellungen speichern</button><p role="status"></p></form>`;root.append(section);
    section.querySelector('form').addEventListener('submit',async e=>{
     e.preventDefault();const button=section.querySelector('button'),out=section.querySelector('[role=status]');button.disabled=true;
     try{
      const form=new FormData(e.target);await request('/admin/visibility',{method:'POST',token:await getToken(),data:{houseAdsEnabled:form.has('houseAdsEnabled'),bookingHintsEnabled:form.has('bookingHintsEnabled'),expectedUpdatedAt:state.updatedAt}});
      if(generation!==epoch)return;loading=false;await load();
     }catch(error){if(generation===epoch){out.textContent=error.message;button.disabled=false;}}
    });
    const catalogControls=doc.createElement('section');catalogControls.innerHTML=`<details><summary>Werbekatalog und weitere Zielregionen verwalten</summary><p>Preise und Laufzeiten gelten nur für neue Anfragen. Bereits gespeicherte Angebote und bezahlte Zeiträume werden nicht umgeschrieben. Neue Regionen nutzen die bestehende Auslieferung nach grobem Standort oder gewählter Region; keine nachgewiesene Zuschauerzahl.</p>
     ${(state.products||[]).length?`<form data-catalog-action="price"><h4>Preis und Laufzeit eines bestehenden Pakets</h4><label>Paket<select name="productCode">${state.products.map(p=>`<option value="${esc(p.code)}">${esc(p.name)} · bisher ${money(p.amount_minor)} / ${Number(p.days)} Tage</option>`).join('')}</select></label><label>Neuer Gesamtpreis in Euro-Cent<input name="amountMinor" type="number" min="100" max="100000000" step="1" required></label><label>Kalendertage<input name="days" type="number" min="1" max="90" step="1" required></label><label><input name="confirmed" type="checkbox" required>Ich bestätige diesen Preis und die Laufzeit für künftige Anfragen.</label><button>Katalogpreis speichern</button><p role="status"></p></form>`:''}
     <form data-catalog-action="region"><h4>Zusätzliche lokale oder regionale Auslieferung</h4><label>Neue eindeutige Regionskennung<input name="slug" pattern="[a-z0-9][a-z0-9-]{2,79}" required></label><label>Anzeigename<input name="name" minlength="2" maxlength="100" required></label><label>Breitengrad<input name="latitude" type="number" min="-90" max="90" step="any" required></label><label>Längengrad<input name="longitude" type="number" min="-180" max="180" step="any" required></label><label>Radius in km<input name="radiusKm" type="number" min="1" max="150" step="any" required></label><p>Standortangaben werden zum Schutz der Besucher nur grob verwendet. Bestehende Gebiete werden nicht verändert. Deutschlandweite und europaweite Pakete sind hier nicht eingerichtet.</p><label><input name="confirmed" type="checkbox" required>Ich habe Gebiet und technische Auslieferung geprüft und möchte diese Region für Anfragen anbieten.</label><button>Zielregion ergänzen</button><p role="status"></p></form></details>`;root.append(catalogControls);
    for(const form of catalogControls.querySelectorAll('form'))form.addEventListener('submit',async e=>{
     e.preventDefault();const button=form.querySelector('button'),out=form.querySelector('[role=status]');button.disabled=true;
     try{
      const fields=new FormData(form);if(!fields.has('confirmed'))throw Error('Bitte bestätige die Änderung.');
      const data=Object.fromEntries(fields);delete data.confirmed;for(const key of ['amountMinor','days','latitude','longitude','radiusKm'])if(key in data)data[key]=Number(data[key]);data.expectedUpdatedAt=state.updatedAt;
      await request('/admin/'+form.dataset.catalogAction,{method:'POST',token:await getToken(),data});
      if(generation!==epoch)return;loading=false;await load();
     }catch(error){if(generation===epoch){out.textContent=error.message;button.disabled=false;}}
    });
   }else{const p=doc.createElement('p');p.textContent='Der zentrale Sichtbarkeitsschalter ist noch nicht bereitgestellt.';root.append(p);}
  }catch(error){if(generation===epoch){root.replaceChildren();const text=doc.createElement('p');text.setAttribute('role','status');text.textContent='Werbeverwaltung gerade nicht abrufbar: '+error.message;root.append(text);}}
  finally{if(generation===epoch)loading=false;}
 }
 return {load,clear};
}
