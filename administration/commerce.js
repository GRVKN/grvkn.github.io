import {privateListingModerationMarkup,bindPrivateListingModeration,secondhandAdministrationRequest} from './private-listings.js';
import {calculateVideoContribution,calculatePrivateSubscriptionContribution} from '../studio/video-economics.js';
import {administrationRequest as api} from '../studio/administration-client.js';
import {escapeHtml as esc} from '../studio/core.js';

const money=(minor,currency='eur')=>{const f=new Intl.NumberFormat('de-DE',{style:'currency',currency});return f.format(Number(minor||0)/10**f.resolvedOptions().maximumFractionDigits);};
const usd=micro=>micro==null?'noch nicht belegt':new Intl.NumberFormat('de-DE',{style:'currency',currency:'USD'}).format(Number(micro)/1e6);
const stamp=value=>value?new Date(value).toLocaleString('de-DE'):'ausstehend';
const status={pending:'Zahlung ausstehend',active:'Aktiv',grace:'Zahlungsfrist',canceled:'Gekündigt, Restlaufzeit',hold:'Zahlung gesperrt',paused:'Pausiert',expired:'Abgelaufen',revoked:'Widerrufen',failed:'Fehlgeschlagen'};
const privateProExample=calculatePrivateSubscriptionContribution({priceEur:4.99,includedVideos:3,transferredFraction:.65,feeVat:.19});
const privateProStress=calculatePrivateSubscriptionContribution({priceEur:4.99,includedVideos:3,transferredFraction:.65,feeVat:.19,views:5000,deliveryLegs:2});

export function summarizeCommerce(data){
 const byCurrency=new Map(),active=new Map();
 if(Array.isArray(data.totals)){
  for(const p of data.totals){
   if(p.active>0)active.set(p.product_code+':'+p.provider,{...p,count:Number(p.active)});
   if(!p.currency)continue;
   const item=byCurrency.get(p.currency)||{currency:p.currency,gross:0,tax:0,unknownTax:0,knownFees:0,unknownFees:0,refundedOrders:0,estimatedLow:0,estimatedHigh:0};
   const gross=Number(p.grossminor||0);item.gross+=gross;item.tax+=Number(p.knowntaxminor||0);item.unknownTax+=Number(p.unknowntax||0);item.knownFees+=Number(p.knownfeeminor||0);item.unknownFees+=Number(p.unknownfees||0);item.refundedOrders+=Number(p.revokedorders||0);
   const recurring=p.kind==='subscription';
   if(p.provider==='google_play'){item.estimatedLow+=gross*.15;item.estimatedHigh+=gross*.30;}
   else{const estimate=gross*.015+Number(p.paidorders||0)*25+(recurring?gross*.007:gross*.004);item.estimatedLow+=estimate;item.estimatedHigh+=estimate;}
   byCurrency.set(p.currency,item);
  }
  return {currencies:[...byCurrency.values()],active:[...active.values()],activeCount:[...active.values()].reduce((n,p)=>n+p.count,0)};
 }
 for(const p of data.purchases||[]){
  if(p.test)continue;
  if(['active','grace','canceled'].includes(p.state)&&!p.revoked&&Date.parse(p.ends_at)>Date.now())active.set(p.id,p);
  if(!p.order_id)continue;
  const key=p.currency||'eur',item=byCurrency.get(key)||{currency:key,gross:0,tax:0,knownFees:0,unknownFees:0,refundedOrders:0};
  if(p.revoked)item.refundedOrders++;else{item.gross+=Number(p.amount_minor||0);item.tax+=Number(p.tax_minor||0);if(p.fee_minor==null)item.unknownFees++;else item.knownFees+=Number(p.fee_minor);}
  byCurrency.set(key,item);
 }
 return {currencies:[...byCurrency.values()],active:[...active.values()],activeCount:active.size};
}

export function privateVideoModerationMarkup(assets=[]){
 const pending=assets.filter(v=>v.state==='ready'&&v.listing_id&&v.review_state==='pending');
 const history=assets.filter(v=>!pending.includes(v));
 const card=(v,waiting)=>{
  const ready=v.state==='ready'&&v.listing_id;
  const label=v.state==='purged'?'Aufnahme entfernt':v.state==='failed'?'Verarbeitung fehlgeschlagen':v.state!=='ready'?'Video wird vorbereitet':v.review_state==='approved'?'Video freigegeben':v.review_state==='rejected'?'Video abgelehnt':'Video wartet auf Prüfung';
  const form=(buttons)=>`<form data-video-review="${esc(v.id)}" data-listing="${esc(v.listing_id)}"><label>Prüfnotiz<input name="note" required minlength="8" maxlength="500"></label>${buttons}<p role="status"></p></form>`;
  return `<div class="history" data-video-card="${esc(v.id)}"><strong>${esc(label)}</strong><p>Video ${esc(v.id)} · Anzeige ${esc(v.listing_id||'gelöscht')} · ${Number(v.duration_seconds||0)} s · ${Number(v.output_bytes||0)} Bytes</p><p class="muted">Verarbeitungsdauer: ${v.processing_ms==null?'noch nicht belegt':Number(v.processing_ms)+' ms (keine CPU-Abrechnung)'}</p>${ready?`<button data-video-preview="${esc(v.id)}" data-listing="${esc(v.listing_id)}">Private Vorschau</button>`:''}${waiting?form('<button name="approved">Video freigeben</button><button name="rejected">Video ablehnen</button>'):ready&&v.review_state==='approved'?`<p>Die Videoprüfung ist erledigt. Die Anzeige benötigt zusätzlich ihre eigene Freigabe und ein zugeordnetes gültiges Videorecht. Sandbox-Videos bleiben für Besucher unsichtbar.</p><details><summary>Freigabe entziehen</summary>${form('<button name="rejected">Videofreigabe entziehen</button>')}</details>`:ready&&v.review_state==='rejected'?`<details><summary>Erneut prüfen</summary>${form('<button name="approved">Nach erneuter Prüfung freigeben</button>')}</details>`:''}</div>`;
 };
 return `<section id="private-video-pending"><h4>Zur Videoprüfung (${pending.length})</h4>${pending.map(v=>card(v,true)).join('')||'<p>Keine verarbeiteten Videos warten auf Prüfung.</p>'}</section><details id="private-video-history"><summary>Geprüfte und bisherige Videos (${history.length})</summary>${history.map(v=>card(v,false)).join('')}</details>`;
}

export function createCommerceAdministration(document){
 const root=document.getElementById('commerce-administration');
 const checkoutRequest=crypto.randomUUID();
 let generation=0,previewGeneration=0;
 const stopVideos=()=>root?.querySelectorAll('video').forEach(v=>{v.pause();v.removeAttribute('src');v.load();v.remove();});
 const clear=()=>{generation++;previewGeneration++;stopVideos();root?.replaceChildren();};
 const load=async()=>{
  if(!root)return;
  const epoch=++generation;previewGeneration++;stopVideos();
  root.textContent='Zahlungen und Guthaben werden geprüft …';
  try{
   const data=await api('commerce');if(epoch!==generation)return;
   let videos=null;try{videos=await api('private-video');}catch{/* Optional pending deployment. */}if(epoch!==generation)return;
   let listings=null;try{listings=await secondhandAdministrationRequest('moderation');}catch{/* Existing native moderation endpoint may be unavailable; never report a false empty queue. */}if(epoch!==generation)return;
   let notices=null;try{notices=await api('contract-notices');}catch{/* Distinguish an unavailable extension from zero declarations. */}if(epoch!==generation)return;
   let confirmations=null;try{confirmations=await api('order-confirmations');}catch{/* An undeployed queue must not be reported as zero missing confirmations. */}if(epoch!==generation)return;
   let sandbox=null;try{sandbox=await api('sandbox-state');}catch{/* Available only for a bounded, explicitly configured Founder test. */}if(epoch!==generation)return;
   const totals=summarizeCommerce(data);
   root.querySelectorAll('video').forEach(v=>{v.pause();v.removeAttribute('src');v.load();});
   root.innerHTML=`<h2>Zahlungen, Rechte und Verbrauch</h2><p class="muted">Testkäufe sind markiert und zählen nicht als Einnahmen. Die Summen berücksichtigen alle erfassten Zeiträume; die Detailansicht zeigt die letzten 100 Vorgänge. Dies ist keine Steuerabrechnung.</p>
    <div class="counts"><div class="count"><strong>${totals.activeCount}</strong>Aktive bezahlte Rechte</div><div class="count"><strong>${Number(data.rewards?.coins||0)}</strong>Vergebene GraviCoins</div><div class="count"><strong>${Number(data.costs?.uncertainOperations||0)}</strong>KI-Vorgänge mit unklaren Kosten</div></div>
    <h3>Videoprüfung</h3>${videos?privateVideoModerationMarkup(videos.assets||[]):'<p>Die Videoprüfung ist gerade nicht abrufbar.</p>'}
    ${privateListingModerationMarkup(listings)}
    <h3>Kündigungen und Widerrufe</h3>${notices?((notices.notices||[]).map(n=>`<div class="history"><strong>${esc(n.kind==='withdrawal'?'Widerruf':'Kündigung')} · ${esc(stamp(n.received_at))}</strong><p>${esc(n.claimant_name)} · ${esc(n.claimant_email)} · Vertrag ${esc(n.contract_reference)}</p><p>${esc(n.cancellation_kind)} · Gewünschter Termin: ${esc(n.requested_end||'nächstmöglich')} · ${esc(n.reason||'')}</p><p>Bearbeitung: ${esc(n.status||'offen – sofort prüfen')} · Bestätigtes Vertragsende: ${esc(stamp(n.ends_at))} · Bestätigung an E-Mail-Dienst: ${n.delivered_at?esc(stamp(n.delivered_at)):'ausstehend – sofort prüfen'}</p></div>`).join('')||'<p>Keine eingegangenen Erklärungen.</p>'):'<p>Erklärungsübersicht noch nicht bereitgestellt. Kein Nachweis für null Vorgänge.</p>'}
    <h3>Bestellbestätigungen und Rechnungen</h3>${confirmations?`<p>${Number(confirmations.documents||0)} dauerhaft archivierte Bestätigungen, ${Number(confirmations.acceptedByEmailProvider||0)} an den E-Mail-Dienst übergeben, ${Number(confirmations.pending||0)} noch offen. Eine Anbieterannahme ist kein Posteingangsnachweis.</p>${(confirmations.recent||[]).map(c=>`<div class="history"><strong>${esc(c.product)}${c.test==='true'?' · TEST':''}</strong><p>Archiviert: ${esc(stamp(c.created_at))} · E-Mail-Dienst: ${esc(stamp(c.delivered_at))}${c.last_error?' · Offen: '+esc(c.last_error):''}</p></div>`).join('')}`:'<p>Die neue Bestätigungs-/Rechnungswarteschlange ist noch nicht bereitgestellt. Kein Nachweis für vollständig versandte Bestellunterlagen.</p>'}
    <button id="commerce-live-probe">Live-Konfiguration geschützt prüfen</button><p id="commerce-live-proof" role="status"></p>
    ${confirmations&&confirmations.pending>0?'<button id="order-confirmations-retry">Offene Bestätigungen erneut prüfen</button><p id="order-confirmations-result" role="status"></p>':''}
    ${sandbox?`<section class="history"><h3>Kontogebundener Sandbox-Test</h3><p>Nur für dein bestehendes Admin-Konto, befristet bis ${esc(stamp(sandbox.expiresAt))}. Test von Privat Pro: 4,99 € pro Monat mit Stripe-Testzahlungsmitteln. Es wird kein echtes Geld abgebucht. Die Testfassung gilt ausschließlich für diesen Sandbox-Test.</p><p><a href="${esc(sandbox.agbUrl)}" target="_blank" rel="noopener">AGB-Testfassung lesen</a> · <a href="${esc(sandbox.termsUrl)}" target="_blank" rel="noopener">Nutzungsbedingungen lesen</a></p>${sandbox.accepted?'<p>Testbedingungen serverseitig bestätigt.</p>':'<label><input id="sandbox-terms-consent" type="checkbox">Ich habe die verlinkten Bedingungen für diesen Sandbox-Test gelesen und stimme ihnen zu.</label><button id="sandbox-terms-accept">Testbedingungen bestätigen</button>'}<button id="sandbox-checkout" ${sandbox.accepted?'':'disabled'}>Stripe-Testcheckout öffnen</button><p id="sandbox-result" role="status"></p></section>`:''}
    <h3>Umsätze und Gebühren</h3>${totals.currencies.length?totals.currencies.map(c=>`<div class="history"><strong>${esc(c.currency.toUpperCase())}</strong><p>Bestätigte Bruttobeträge: ${esc(money(c.gross,c.currency))} · Erfasste Steueranteile: ${esc(money(c.tax,c.currency))} · Belegte Gebühren: ${esc(money(c.knownFees,c.currency))}</p><p>${c.unknownFees} Zahlungen ohne abgeglichene Gebühr, ${c.unknownTax||0} ohne belegten Steueranteil; ${c.refundedOrders} betroffene Erstattungs-/Widerrufsbestellungen. Umsatz ist keine Auszahlung.</p>${c.estimatedLow==null?'':`<p>Gebührenszenario: ${esc(money(c.estimatedLow,c.currency))} bis ${esc(money(c.estimatedHigh,c.currency))}. Verfügbar nach diesem Szenario: ${esc(money(c.gross-c.tax-c.estimatedHigh,c.currency))} bis ${esc(money(c.gross-c.tax-c.estimatedLow,c.currency))}, vor noch ungeklärten Steuern, KI- und Betriebskosten.</p>`}</div>`).join(''):'<p>Noch keine produktiven Zahlungsbeträge vorhanden.</p>'}
    <p class="muted">Play-Modellspanne: 15-30 %, abhängig von Produkt, Region, Programm und Installationskohorte; kein zugesagter Gebührensatz. Die Spanne wird vorsichtig auf Bruttobeträge gerechnet und ersetzt weder den Steuer- noch den Gebührenbeleg. Stripe im EWR: Kartengebühr plus bei Abos Billing beziehungsweise bei Einmalkäufen 0,4 % Rechnungserstellung. Zusätzliche Gebührensteuer, zurückbehaltene Gebühren nach Erstattungen und tatsächliche Abrechnung separat abgleichen.</p>
    <h3>Private Videoanzeigen</h3>${videos?`<p>${Number(videos.storage?.assets||0)} vorbereitete Aufnahmen. Tatsächlich in Storage erfasste Quellen: ${Number(videos.storage?.sourceBytes||0)} Bytes; verarbeitete MP4: ${Number(videos.storage?.outputBytes||0)} Bytes. ${Number(videos.storage?.unknownSizeObjects||0)} Objekte ohne Größenbeleg.</p><p>${Number(videos.delivery?.starts||0)} serverseitig beobachtete Abspielstarts; ${Number(videos.delivery?.requests||0)} Video-/Range-Anfragen; ${Number(videos.delivery?.streamedBytes||0)} vom Server in Wiedergabestreams übergebene Bytes. Das sind keine eindeutigen Zuschauer und keine CDN-Abrechnung. Tatsächlich abgerechneter Video-Traffic: noch nicht zugeordnet.</p>
     <p>2-EUR-Modellszenario für 8 MB, 1000 vollständige Abrufe, 90 % Cache, ausgeschöpfte Kontingente: Deckungsbeitrag ${esc(money(calculateVideoContribution().contributionEur*100))} bei einem berechneten Auslieferungsweg; ${esc(money(calculateVideoContribution({deliveryLegs:2}).contributionEur*100))} im Zwei-Wege-Proxy-Stressfall. Annahmen: 0,95 EUR/USD, 19 % Infrastruktursteuer, 2 % Erstattungen, 0,15 EUR Verarbeitung/Moderation. Keine tatsächliche Marge.</p>
     <p>Privat-Pro-Modell: 4,99 EUR monatlich für 3 eigene Videoanzeigen. Bei vollständiger Nutzung, je 8 MB, 1000 Abrufen je Video, 65 % übertragener Dateigröße und 90 % Cache: geschätzter Web-Deckungsbeitrag ${esc(money(privateProExample.contributionEur*100))} je Abo. Eine Kartenzahlung und 0,7 % Billing, Gebührensteuer vorsichtig mit 19 % angesetzt. Gemeinsame Fixkosten und persönliche Steuern sind nicht abgezogen. Keine tatsächliche Marge.</p>
     <p class="finance-warning">Privat-Pro-Stressfall: je 5000 Abrufe und zwei berechnete Auslieferungswege ergeben im selben Modell ${esc(money(privateProStress.contributionEur*100))}. Stark nachgefragte Videos können Verlust verursachen; tatsächliche Größen, Gebühren und Traffic mit einem Plattformbudget abgleichen. Keine künstliche Abrufbegrenzung.</p>
     <p>${videos.videoPro?`Videoeinheiten aus Abos: ${Number(videos.videoPro.allocatedUnits||0)} tatsächlich zugeordnete Einheiten, davon ${Number(videos.videoPro.activeLiveUnits||0)} aktuell gültige Live-Zuordnungen und ${Number(videos.videoPro.testUnits||0)} Testzuordnungen. Keine Schätzung.`:'Verbrauch von Videoeinheiten: Erweiterung noch nicht bereitgestellt; kein Nullverbrauch behauptet.'}</p>
     <p class="finance-warning">Warnung: ${Number(videos.delivery?.streamedBytes||0)>20000000000?'Mehr als 20 GB private Videodaten beobachtet. Projektverbrauch und Belege abgleichen.':'Reale Gebühren, Moderationszeit, Worker-Verbrauch und Trafficrechnung vor Live-Verkauf messen. Es wird keine Abrufbegrenzung gesetzt.'}</p>
     `:'<p>Videoerweiterung noch nicht bereitgestellt. Vorhandene Zahlungsübersicht bleibt nutzbar.</p>'}
    <h3>Aktive Tarife und Zahlungsprobleme</h3>${(data.totals||[]).map(t=>`<div class="history"><strong>${esc(t.product_code)} · ${esc(t.provider)}</strong><p>${Number(t.active)} aktive Rechte, ${Number(t.paymentproblems||0)} ausstehende/gesperrte/abgelaufene Vorgänge.</p></div>`).join('')||'<p>Noch keine produktiven Tarifdaten.</p>'}
    <h3>KI, Speicher und Videoübertragung</h3><p>Berechnete API-Kosten: ${esc(usd(data.costs?.estimatedMicroUsd))} · Belegte tatsächliche API-Kosten: ${esc(usd(data.costs?.actualMicroUsd))}.</p><p>Speicher-/Traffic-/Worker-Rechnungen und Zahlungsgebühren kannst du unten mit Belegreferenz erfassen. API-Schätzungen und Rechnungsbeträge werden nicht ohne belegten Wechselkurs vermischt. Eine vollständige Nettomarge ist erst nach Abgleich aller Belege belastbar.</p>
    <p class="finance-warning">${data.readiness?.ready?'Produktionsdienst und globaler Kostenrahmen geprüft.':'Studio-Verkauf gesperrt: gültigen globalen Kostenrahmen und aktuellen Worker prüfen.'}</p>
    <h3>Werbebuchungen</h3>${(data.advertising?.bookings||[]).map(t=>`<div class="history"><strong>${esc(t.product_code)}</strong><p>${Number(t.bookings)} Buchungen, ${Number(t.active)} laufend · bestätigte Richtpreisbeträge ${esc(money(t.confirmedamountminor,t.currency))} · ${Number(t.awaitingpayment||0)} warten auf Zahlung. Netto-Richtpreise; Rechnungen sind maßgeblich.</p></div>`).join('')||'<p>Keine Buchungssummen erfasst. Der bestehende Werbekatalog und B2B-Rechnungsprozess bleiben maßgeblich.</p>'}
    <h3>Belegte Betriebskosten</h3>${(data.operatingCosts||[]).map(t=>`<p>${esc(t.category)}: ${esc(money(t.amountminor,t.currency))} aus ${Number(t.entries)} Belegen.</p>`).join('')||'<p>Es wurden noch keine Betriebsrechnungen eingetragen.</p>'}
    <details><summary>Kostenbeleg erfassen</summary><form id="commerce-finance-entry" class="gift-review"><p>Nur belegte Kosten erfassen. Korrekturen erfolgen als Gegenbuchung; Einträge werden nicht gelöscht. Gebühren nicht doppelt als Zahlungs- und Betriebsgebühr erfassen.</p>
     <div class="finance-form"><label>Kostenart<select name="category"><option value="storage">Speicher</option><option value="traffic">Videoübertragung</option><option value="worker">Produktionsdienst</option><option value="payment_fee">Zahlungsgebühr</option><option value="tax">Steuer</option><option value="other">Sonstige Kosten</option></select></label>
     <label>Betrag in kleinster Währungseinheit<input name="amountMinor" type="number" step="1" required placeholder="z. B. 2500 für 25,00"></label><label>Währung<select name="currency"><option value="eur">EUR</option><option value="usd">USD</option></select></label><label>Zeitraum ab<input name="startsAt" type="date" required></label><label>Zeitraum bis<input name="endsAt" type="date" required></label><label>Eindeutige Belegreferenz<input name="sourceReference" minlength="4" maxlength="160" required></label><label>Prüfnotiz<input name="note" minlength="8" maxlength="500" required></label></div><button type="submit">Kostenbeleg speichern</button><p role="status"></p></form></details>
    <h3>Abos und Einzelkäufe</h3><div class="finance-scroll"><table><thead><tr><th>Leistung / Empfänger</th><th>Status / Zeitraum</th><th>Zahlungsweg / Betrag</th></tr></thead><tbody>${(data.purchases||[]).map(p=>`<tr><td>${esc(p.product_code)}<br><small>${esc(p.business_id||p.actor_id||'Konto gelöscht')}</small></td><td>${esc(status[p.state]||p.state)}${p.revoked?' · Zeitraum widerrufen':''}<br>${esc(stamp(p.starts_at))} - ${esc(stamp(p.ends_at))}</td><td>${esc(p.provider)}${p.test?' · TEST':''}<br>${p.amount_minor==null?'noch unbezahlt':esc(money(p.amount_minor,p.currency))}</td></tr>`).join('')||'<tr><td colspan="3">Noch keine verifizierten Käufe.</td></tr>'}</tbody></table></div>
    <h3>Studio-Kontingente</h3>${(data.studioPeriods||[]).map(p=>`<div class="history"><strong>${esc(p.business_id)}</strong><p>${Number(p.generations_used)} genutzt + ${Number(p.generations_reserved)} reserviert von ${Number(p.generation_limit)} Produktionen. Bei neuen Studio-Tarifen jeweils höchstens 20 Sekunden.</p><p>Kostenbudget: ${esc(usd(p.budget_micro_usd))} · verbucht ${esc(usd(p.charged_micro_usd))} · reserviert ${esc(usd(p.reserved_micro_usd))}.</p>${Number(p.charged_micro_usd)+Number(p.reserved_micro_usd)>Number(p.budget_micro_usd)*.8?'<p class="finance-warning">Warnung: Mehr als 80 % des Kostenbudgets gebunden.</p>':''}</div>`).join('')||'<p>Noch keine bezahlten Studio-Zeiträume.</p>'}
    <h3>Schenkungen zur Prüfung</h3>${(data.gifts||[]).filter(g=>g.status==='pending').map(g=>`<form class="gift-review" data-listing="${esc(g.listing_id)}"><p>Anzeige ${esc(g.listing_id)} · beide Seiten bestätigt: ${g.giver_confirmed_at&&g.recipient_confirmed_at?'ja':'noch nicht'}</p><label>Prüfnotiz<input name="note" required minlength="8" maxlength="500"></label><button name="approve" value="approve" ${g.giver_confirmed_at&&g.recipient_confirmed_at?'':'disabled'}>Schenkung anerkennen</button><button name="reject" value="reject">Ablehnen</button><p role="status"></p></form>`).join('')||'<p>Keine offenen Schenkungsnachweise.</p>'}
    <p>KI-Bonusbudget: ${esc(usd(data.rewards?.bonusAiBudgetMicroUsd))}. Ein KI-Bonus wird durch GraviCoins nicht automatisch ausgelöst.</p>`;
   root.querySelector('#commerce-live-probe')?.addEventListener('click',async()=>{
    const output=root.querySelector('#commerce-live-proof');output.textContent='Geschützte Konfiguration wird gelesen …';
    try{const p=await api('commerce-preflight?mode=live');if(epoch!==generation)return;output.textContent=p.ok?`Livekonto und Aboverwaltung bestätigt. Webhook-Schlüssel eingerichtet: ${p.webhookSecretConfigured?'ja':'nein'}. Eine echte signierte Zustellung und die Verkaufsfreigabe sind separat nachzuweisen.`:'Liveprüfung offen: '+p.code+(p.stage?' · Prüfstelle '+p.stage:'')+(p.providerStatus?' · Stripe HTTP '+p.providerStatus:'');}
    catch(error){if(epoch===generation)output.textContent=error.message;}
   });
   root.querySelector('#sandbox-terms-accept')?.addEventListener('click',async()=>{
    const out=root.querySelector('#sandbox-result');
    if(!root.querySelector('#sandbox-terms-consent')?.checked){out.textContent='Bitte bestätige die Testbedingungen ausdrücklich.';return;}
    try{const state=await api('sandbox-accept',{method:'POST',body:{version:sandbox.version,accepted:true}});if(epoch!==generation)return;if(!state.accepted)throw Error('Bestätigung noch ausstehend.');await load();}catch(e){if(epoch===generation)out.textContent=e.message;}
   });
   root.querySelector('#order-confirmations-retry')?.addEventListener('click',async e=>{
    const out=root.querySelector('#order-confirmations-result');e.currentTarget.disabled=true;
    try{await api('order-confirmations-retry',{method:'POST',body:{}});if(epoch!==generation)return;out.textContent='Erneute Prüfung gestartet. Bitte aktualisiere die Übersicht nach dem Versand.';}
    catch(error){if(epoch===generation){out.textContent=error.message;e.currentTarget.disabled=false;}}
   });
   root.querySelector('#sandbox-checkout')?.addEventListener('click',async event=>{
    const button=event.currentTarget,out=root.querySelector('#sandbox-result');button.disabled=true;
    try{const result=await api('sandbox-checkout',{method:'POST',body:{requestId:checkoutRequest}});const u=new URL(result.url);if(u.origin!=='https://checkout.stripe.com')throw Error('Ungültiger Testlink.');location.assign(u.href);}catch(e){out.textContent=e.message;button.disabled=false;}
   });
   root.querySelectorAll('[data-video-preview]').forEach(button=>button.addEventListener('click',async()=>{
    const preview=++previewGeneration;button.disabled=true;
    try{const data=await api('private-video-preview',{method:'POST',body:{id:button.dataset.listing,assetId:button.dataset.videoPreview}});if(epoch!==generation||preview!==previewGeneration)return;stopVideos();const video=document.createElement('video');video.controls=true;video.preload='none';video.src=data.url;video.style.maxWidth='100%';button.after(video);await video.play();}
    catch{if(epoch===generation&&preview===previewGeneration)button.textContent='Vorschau nicht verfügbar';}finally{button.disabled=false;}
   }));
   root.querySelectorAll('[data-video-review]').forEach(form=>form.addEventListener('submit',async e=>{
    e.preventDefault();if(form.dataset.submitting==='true')return;const button=e.submitter;if(!button?.name)return;form.dataset.submitting='true';form.querySelectorAll('button').forEach(b=>b.disabled=true);
    try{await api('private-video-review',{method:'POST',body:{id:form.dataset.listing,assetId:form.dataset.videoReview,decision:button.name,note:new FormData(form).get('note')}});if(epoch===generation)await load();}
    catch(error){if(epoch===generation){form.querySelector('[role=status]').textContent=error.message;form.dataset.submitting='false';form.querySelectorAll('button').forEach(b=>b.disabled=false);}}
   }));
   bindPrivateListingModeration(root,{isCurrent:()=>epoch===generation,onReviewed:load});
   const finance=root.querySelector('#commerce-finance-entry');
   finance?.addEventListener('submit',async e=>{
    e.preventDefault();const button=finance.querySelector('button'),output=finance.querySelector('[role=status]');button.disabled=true;
    try{const fields=Object.fromEntries(new FormData(finance));await api('finance-entry',{method:'POST',body:{...fields,amountMinor:Number(fields.amountMinor),requestId:finance.dataset.requestId||(finance.dataset.requestId=crypto.randomUUID())}});await load();}
    catch(error){output.textContent=error.message;button.disabled=false;}
   });
   root.querySelectorAll('.gift-review[data-listing]').forEach(form=>form.addEventListener('submit',async e=>{
    e.preventDefault();const button=e.submitter,output=form.querySelector('[role=status]');button.disabled=true;
    try{await api('gift-review',{method:'POST',body:{listingId:form.dataset.listing,decision:button.value,note:new FormData(form).get('note')}});await load();}
    catch(error){output.textContent=error.message;button.disabled=false;}
   }));
  }catch(error){if(epoch===generation)root.textContent='Zahlungsübersicht: '+error.message;}
 };
 return {load,clear};
}
