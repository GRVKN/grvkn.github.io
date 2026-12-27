import {escapeHtml as esc, money} from './shared.js';
import {houseAdMarkup} from './house-ad.js';

export const placementPreviews = [
  {code:'app_launch', query:'launch', title:'Beim Öffnen der App', short:'App-Start', description:'Dein Sponsorplatz erscheint zusammen mit der GRVKN-Begrüßung. Besucher können direkt zur App weitergehen.', benefit:'Dein Betrieb wird zusätzlich als Sponsor in der App-Begrüßung gezeigt. Dieser Platz gehört nicht zum normalen Videoupload.'},
  {code:'feed', query:'feed', title:'Zwischen regionalen Videos', short:'Feed', description:'Deine gekennzeichnete Werbekarte folgt auf bis zu sechs normale Beiträge. Sie ergänzt den Feed, ohne Beiträge zu ersetzen.', benefit:'Dein freigegebenes Video erhält eine zusätzliche, als Werbung gekennzeichnete Karte zwischen regulären Beiträgen. Dein normaler Videobeitrag bleibt bestehen.'},
  {code:'category', query:'category', title:'Im passenden Themen-Feed', short:'Themenplatz', description:'Dein Video erscheint im Feed zum ausgewählten Thema, wenn Region und Themenfilter zur Kampagne passen.', benefit:'Dein freigegebenes Video erhält einen zusätzlichen Werbeplatz im ausgewählten Themen-Feed, wenn Region und Themenfilter passen. Dein regulärer Beitrag bleibt bestehen.'},
  {code:'homepage', query:'homepage', title:'Auf der GRVKN-Homepage', short:'Homepage', description:'Dein Banner steht auf der Homepage außerhalb der App. Der Button führt zu deiner hinterlegten Zielseite.', benefit:'Dein Betrieb erhält einen zusätzlichen Bannerplatz auf der Homepage. So ist dein Angebot auch außerhalb des normalen Videofeeds der App vertreten.'},
];

export function productsForPlacement(catalog, code) {
  return (catalog?.products || []).filter(product => product.placements?.includes(code));
}

export function placementGuide() {
  return `<section class="panel placement-guide" aria-labelledby="placement-guide-title"><span class="eyebrow">Erst ansehen, dann entscheiden</span><h2 id="placement-guide-title">Wo könnte deine Werbung stehen?</h2><p>Sieh dir jeden Platz mit Beispielwerbung und den dafür verfügbaren Paketen an. Die Vorschau funktioniert auch ohne Anmeldung.</p><div class="placement-grid">${placementPreviews.map(p=>`<a class="placement-link" href="?preview=${p.query}"><span class="placement-icon" aria-hidden="true">${({app_launch:'↗',feed:'▶',category:'#',homepage:'▤'})[p.code]}</span><strong>${p.short}</strong><span>${esc(p.title)}</span><span class="placement-open">Platz & Pakete ansehen →</span></a>`).join('')}</div></section>`;
}

export function uploadComparison() {
  return `<section class="panel upload-comparison" id="upload-vergleich" aria-labelledby="upload-comparison-title"><span class="eyebrow">Normaler Upload und Werbeplatz</span><h2 id="upload-comparison-title">Dein Beitrag ist dabei. Dein Werbeplatz macht zusätzlich auf dich aufmerksam.</h2><p>Als freigegebener Anbieter kannst du während der Pilotphase kostenlos Videos veröffentlichen. Diese erscheinen als reguläre Beiträge im regionalen Feed.</p><div class="upload-comparison-table"><table aria-label="Normaler Upload und gebuchter Werbeplatz im Vergleich"><thead><tr><th scope="col">Normaler Upload</th><th scope="col">Gebuchter Werbeplatz</th></tr></thead><tbody><tr><td>Regulärer Beitrag, passend zu Region und Interessen.</td><td>Zusätzliche, als Werbung gekennzeichnete Platzierung.</td></tr><tr><td>Präsenz im normalen Videofeed der App.</td><td>Je nach Paket: App-Begrüßung, Feed-Werbekarte, Themenplatz oder Homepage-Banner.</td></tr><tr><td>Veröffentlichung deines freigegebenen Videos.</td><td>Gezielt gewähltes Paket mit festgelegter Laufzeit.</td></tr></tbody></table></div><p>Vorhandenes Material kannst du dafür weiterverwenden. Die Erstellung eines neuen KI-Videos im GRVKN Studio ist eine separate Leistung.</p><p class="muted"><small>Die Plätze können zwischen gebuchten Partnern wechseln. Die tatsächliche Ausspielung hängt von Region, Nutzung und Laufzeit ab. Eine bestimmte Zuschauerzahl oder neue Kunden werden nicht garantiert.</small></p></section>`;
}

function placementBenefit(selected,allowBooking) {
  return `<aside class="placement-benefit" aria-labelledby="placement-benefit-title"><span class="eyebrow">Zusätzlich zum normalen Upload</span><h3 id="placement-benefit-title">Was du mit diesem Platz zusätzlich buchst</h3><p>${esc(selected.benefit)}</p><p class="muted"><small>Der normale Upload ist für freigegebene Anbieter während der Pilotphase kostenlos. Mit dem Werbepaket buchst du diesen zusätzlichen Platz für eine festgelegte Laufzeit. Die Erstellung eines neuen KI-Videos im GRVKN Studio ist eine separate Leistung.</small></p>${allowBooking?'<a href="./#upload-vergleich">Upload und Werbeplatz im Vergleich →</a>':''}</aside>`;
}

function creative(allowBooking) {
  return `<div class="sample-ad house-ad">${houseAdMarkup({preview:true,allowBooking})}</div>`;
}

function stage(code,allowBooking) {
  if (code === 'app_launch') return `<div class="placement-stage launch-stage"><p class="preview-greeting">Schön, dass du da bist.<br>Entdecke deine Region.</p><img class="preview-logo" src="/grvkn-mark.svg" alt=""><div class="preview-wordmark">GRVKN</div>${creative(allowBooking)}<span class="sample-next">Weiter zur App</span></div>`;
  if (code === 'homepage') return `<div class="placement-stage homepage-stage"><div class="sample-site-header">GRVKN <span>Deine Region.</span></div><h3>Entdecke, was um die Ecke steckt.</h3><div class="sample-page-block" aria-hidden="true"></div>${creative(allowBooking)}<p class="muted">Homepage · außerhalb der App</p></div>`;
  const category = code === 'category';
  return `<div class="placement-stage feed-stage"><div class="sample-feed-header">GRVKN <span>${category?'Thema: Gastronomie':'Für dich · deine Region'}</span></div><div class="sample-feed-context">${category?'Nach passenden Beiträgen in diesem Thema':'Nach bis zu sechs regionalen Beiträgen'}<span aria-hidden="true">↓</span></div>${creative(allowBooking)}<div class="sample-nav" aria-hidden="true">Für dich · Entdecken · Gemerkt · Profil</div></div>`;
}

export function placementPreview(catalog, query = 'launch', {allowBooking=true}={}) {
  const selected = placementPreviews.find(p=>p.query===query) || placementPreviews[0];
  const products = productsForPlacement(catalog, selected.code);
  return `<div class="intro"><span class="eyebrow">Werbeplatz-Vorschau</span><h1>Hier könnte deine Werbung stehen.</h1><p>Wähle einen Platz und sieh dir an, mit welchem Paket du dort vertreten sein kannst.</p></div><nav class="placement-tabs" aria-label="Werbeplatz auswählen">${placementPreviews.map(p=>`<a class="button ${p===selected?'':'secondary'}" href="?preview=${p.query}${allowBooking?'':'&appPlatform=android'}"${p===selected?' aria-current="page"':''}>${p.short}</a>`).join('')}</nav><section class="preview-layout" aria-labelledby="preview-title"><figure class="placement-figure">${stage(selected.code,allowBooking)}<figcaption>Schematische Beispielansicht · keine laufende Kampagne</figcaption></figure><div class="preview-details"><span class="eyebrow">${selected===placementPreviews[3]?'Website':'In der App'}</span><h2 id="preview-title">${esc(selected.title)}</h2><p>${esc(selected.description)}</p>${placementBenefit(selected,allowBooking)}<h3>Mit diesen Paketen möglich</h3><div class="preview-products">${products.length?products.map(p=>`<article class="card"><h3>${esc(p.name)}</h3><p><strong>${money(p.amountMinor)}</strong> / ${Number(p.days)} Kalendertage</p><p class="muted">Enthalten: ${p.placements.map(code=>esc(catalog.placements?.find(x=>x.code===code)?.name||code)).join(' · ')}</p>${allowBooking?`<a class="button secondary" href="?product=${encodeURIComponent(p.code)}#anfrage">Dieses Paket unverbindlich anfragen</a>`:'<p>Buchungen sind in der Android-App noch nicht verfügbar.</p>'}</article>`).join(''):'<p class="notice">Für diesen Platz ist aktuell kein Paket verfügbar.</p>'}</div><p class="muted"><small>Richtpreise aus dem aktuellen Werbekatalog. Verfügbarkeit und verbindliches Angebot nach Prüfung. Gemäß § 19 UStG wird keine Umsatzsteuer ausgewiesen. Region, Nutzung, Laufzeit und Partnerrotation bestimmen die tatsächliche Ausspielung. Es wird keine Reichweite garantiert.</small></p><p class="notice">Du siehst Beispielwerbung. Hier wird keine Anzeige ausgespielt und keine Einblendung oder Klick für eine Kampagne gezählt.</p>${allowBooking?'<a href="./">Alle Pakete und Werbeanfragen →</a>':''}</div></section>`;
}

