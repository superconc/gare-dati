// Richieste educate: nome riconoscibile, una pagina ogni qualche secondo, pochi tentativi in caso di errore.

export const USER_AGENT = 'gare-dati/0.1 (calendario gare di samuelecomparetti.it; https://github.com/superconc/gare-dati)';
const PAUSA_MS = Number(process.env.PAUSA_MS ?? 3000);
let ultima = 0;

const dormi = (ms) => new Promise((r) => setTimeout(r, ms));

/** Scarica una pagina come testo, rispettando la pausa tra una richiesta e l'altra. */
export async function scarica(url, { tentativi = 3 } = {}) {
  for (let t = 1; ; t++) {
    const attesa = ultima + PAUSA_MS - Date.now();
    if (attesa > 0) await dormi(attesa);
    ultima = Date.now();
    try {
      const r = await fetch(url, { headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'it' }, signal: AbortSignal.timeout(60_000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) {
      if (t >= tentativi) throw new Error(`${url}: ${e.message}`);
      await dormi(PAUSA_MS * 2 * t);
    }
  }
}
