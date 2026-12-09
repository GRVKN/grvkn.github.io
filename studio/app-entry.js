// Purchase presentation only. Server-side payment and production entitlements
// remain authoritative; this marker never grants or revokes account rights.
export function isAndroidAppEntry(location=globalThis.location,storage) {
  try {
    const active=new URL(location.href).searchParams.get('appPlatform')==='android';
    const store=storage??globalThis.sessionStorage;
    if(active){try{store?.setItem('grvkn-android-consumption-only','1');}catch{}return true;}
    return store?.getItem('grvkn-android-consumption-only')==='1';
  } catch {return false;}
}
export const androidAppEntry=isAndroidAppEntry();
