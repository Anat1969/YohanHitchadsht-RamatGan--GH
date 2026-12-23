// שמירה בענן, בלי התחברות. העותק במכשיר מוצג מיד, והענן מתעדכן ברקע.
// המפתח כאן הוא המפתח הציבורי של המאגר: הוא מיועד לדפדפן, והכתיבה מוגנת בפונקציה שבמסד.
const URL_ = 'https://ktqmwpbzcnzkhjskqisy.supabase.co';
const KEY = 'sb_publishable_IkreG7naPa1h-d4kGp1gpA_sLU4tg5q';
const H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };

export async function pull() {
  const r = await fetch(`${URL_}/rest/v1/massa_state?id=eq.main&select=data,updated_at`, { headers: H });
  if (!r.ok) throw new Error('pull ' + r.status);
  const rows = await r.json();
  return rows[0] ? rows[0].data : null;
}

let timer = null, pending = null, busy = false;
export function push(data, onStatus) {
  pending = data; clearTimeout(timer);
  onStatus('saving');
  timer = setTimeout(async function send() {
    if (busy) { timer = setTimeout(send, 800); return; }
    busy = true; const body = pending; pending = null;
    try {
      const r = await fetch(`${URL_}/rest/v1/rpc/massa_save`, { method: 'POST', headers: H, body: JSON.stringify({ p_data: body }) });
      if (!r.ok) throw new Error('push ' + r.status);
      onStatus('saved');
    } catch (e) { onStatus('offline'); }
    busy = false;
    if (pending) timer = setTimeout(send, 900);
  }, 1200);
}
