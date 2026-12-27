// Describe the purchased period's immutable snapshot, not today's catalog.
export function purchasedBenefits(row={}) {
 const b=row.benefits||{};
 const count=key=>Number.isSafeInteger(Number(b[key]))&&Number(b[key])>0?Number(b[key]):null;
 if(count('ownVideoListings'))return row.product==='grvkn_private_video_30d'
  ?'Ein eigenes bewegtes Video zur gebuchten Anzeige, 30 Tage ohne automatische Verlängerung. Fotoanzeigen und Anschauen bleiben kostenlos. KI-Produktion ist separat.'
  :`Bis zu ${count('ownVideoListings')} eigene Videoanzeigen je bezahltem Monat. Jedes zugeordnete Video läuft 30 Tage; ungenutzte Einheiten werden nicht übertragen. Veröffentlichung nach Moderation. Fotoanzeigen und Anschauen bleiben kostenlos. KI-Produktion ist separat.`;
 if(count('studioSeconds'))return `Bis zu ${count('generations')} KI-Produktionen mit jeweils höchstens ${count('maxJobSeconds')} Sekunden, insgesamt höchstens ${count('studioSeconds')} Sekunden im bezahlten Zeitraum.`;
 if(count('businessSubmissions'))return `Bis zu ${count('businessSubmissions')} eigene Betriebsvideos je bezahltem Quartal zur Moderation einreichen.`;
 if(count('activeListings'))return `Für diesen Kauf vereinbart: bis zu ${count('activeListings')} aktive Fotoanzeigen. Dieser ältere Leistungsstand enthält keine eigenen Videoeinheiten. Foto-Grundanzeigen bleiben kostenlos.`;
 return 'Der vereinbarte Leistungsumfang steht in deiner Bestellbestätigung.';
}
