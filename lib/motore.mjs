// Motore dei lettori: l'UNICO flusso di importazione, uguale per tutti. Il lettore (lib/lettore.mjs) fornisce solo
// pagine/leggi (e se serve unisci/completa); qui stanno download, errori, controllo del contratto, esito, invio e rapporti.
//
//   1. pagine     il lettore dice cosa leggere
//   2. lettura    il motore scarica ogni pagina (pausa e tentativi in lib/http.mjs) e la passa a lettore.leggi
//   3. unione     lettore.unisci, oppure una gara per codice
//   4. completamento  lettore.completa (facoltativo), che legge altre pagine con ctx.leggiPagine
//   5. contratto  ogni gara è verificata (lib/contratto.mjs): quelle non valide sono scartate e segnalate
//   6. esito      ok = nessun problema · parziale = qualche problema · errore = nessuna pagina letta o nessuna gara valida
//   7. destinazione  database (dev_lettori_importa) oppure file con --solo-lettura; rapporto in rapporti/<nome>-ultimo-giro.json
//
// Ogni problema ha la stessa forma: { fase, messaggio, url?, codice?, quando } (quando = data e ora ISO, al secondo).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { scarica as scaricaHttp } from './http.mjs';
import { verificaGara } from './contratto.mjs';

/** Unione predefinita: una gara per codice, vince la prima letta. */
function unisciPerCodice(gare) {
  const m = new Map();
  for (const g of gare) if (!m.has(g?.codice)) m.set(g?.codice, g);
  return [...m.values()];
}

/** Valori delle opzioni del lettore, con i predefiniti e il controllo dei tipi. */
export function valoriOpzioni(lettore, date = {}) {
  const out = {};
  for (const [k, o] of Object.entries(lettore.opzioni)) {
    const v = date[k];
    if (v === undefined) { out[k] = o.tipo === 'bandiera' ? Boolean(o.predefinito) : o.predefinito; continue; }
    if (o.tipo === 'numero') {
      const n = Number(v);
      if (!Number.isFinite(n)) throw new Error(`--${k}: serve un numero`);
      out[k] = n;
    } else if (o.tipo === 'elenco') out[k] = Array.isArray(v) ? v : String(v).split(',').map((x) => x.trim()).filter(Boolean);
    else if (o.tipo === 'bandiera') out[k] = v === true || v === 'true';
    else out[k] = String(v);
  }
  return out;
}

/**
 * Esegue un lettore e restituisce { gare, giro }, senza scrivere nulla. `scarica` e `oggi` si possono sostituire nei test.
 * `da`: file di un giro precedente (salta la lettura e riparte dal completamento).
 */
export async function eseguiLettore(lettore, { opzioni = {}, oggi = new Date(), scarica = scaricaHttp, log = () => {}, da, senzaCompletamento = false } = {}) {
  const iniziato_il = new Date().toISOString();
  const problemi = [];
  const avvisi = [];
  const statistiche = {};
  const fasi = {};
  const nota = (elenco) => (fase, messaggio, extra = {}) => elenco.push({ fase, messaggio: String(messaggio), ...extra, quando: new Date().toISOString() });
  const segnala = nota(problemi);
  const avvisa = nota(avvisi);

  const ctx = {
    lettore: lettore.nome,
    oggi,
    opzioni: valoriOpzioni(lettore, opzioni),
    log,
    segnala,
    avvisa,
    /** Contatori liberi del lettore, finiscono nel rapporto: conta('righe'), conta('scartate', 'PISTA'). */
    conta(nome, chiave = null, n = 1) {
      if (chiave === null) statistiche[nome] = (statistiche[nome] ?? 0) + n;
      else (statistiche[nome] ??= {})[chiave] = (statistiche[nome][chiave] ?? 0) + n;
    },
    /** Legge un elenco di pagine col motore: download, errori e conteggi sempre uguali. Restituisce i risultati di `usa`. */
    async leggiPagine(pagine, usa, { fase = 'completamento', ogni = 50 } = {}) {
      const f = (fasi[fase] ??= { pagine: 0, lette: 0, facoltative_mancanti: 0 });
      const risultati = [];
      for (const [i, voce] of pagine.entries()) {
        const p = typeof voce === 'string' ? { url: voce } : voce;
        f.pagine++;
        let html;
        try {
          html = await scarica(p.url);
        } catch (e) {
          if (p.facoltativa) { f.facoltative_mancanti++; avvisa(fase, `pagina facoltativa non disponibile: ${e.message}`, { url: p.url }); }
          else segnala(fase, e.message, { url: p.url });
          continue;
        }
        try {
          risultati.push(await usa(html, p));
          f.lette++;
        } catch (e) {
          segnala(fase, `lettura: ${e.message}`, { url: p.url });
        }
        if ((i + 1) % ogni === 0) log(`${fase}: ${i + 1}/${pagine.length} pagine`);
      }
      return risultati;
    },
  };

  let gare = [];
  try {
    if (da) {
      gare = JSON.parse(await readFile(da, 'utf8')).gare;
      fasi.lettura = { pagine: 0, lette: 0, da_file: da };
    } else {
      let pagine = [];
      try { pagine = await lettore.pagine(ctx); } catch (e) { segnala('pagine', e.message); }
      const lette = await ctx.leggiPagine(pagine, (html, p) => lettore.leggi(html, p, ctx), { fase: 'lettura', ogni: 20 });
      gare = lette.flat().filter(Boolean);
    }
    log(`Lettura: ${fasi.lettura?.lette ?? 0}/${fasi.lettura?.pagine ?? 0} pagine, ${gare.length} gare`);

    gare = lettore.unisci ? await lettore.unisci(gare, ctx) : unisciPerCodice(gare);

    if (lettore.completa && !senzaCompletamento) {
      gare = (await lettore.completa(gare, ctx)) ?? gare;
      const c = fasi.completamento;
      if (c) log(`Completamento: ${c.lette}/${c.pagine} pagine`);
    }
  } catch (e) {
    // un errore imprevisto del lettore non deve fermare gli altri: diventa un problema del giro
    segnala('lettore', e.stack?.split('\n').slice(0, 3).join(' | ') ?? e.message);
  }

  const valide = [];
  const codici = new Set();
  for (const g of gare) {
    const p = verificaGara(g, { fonte: lettore.fonte });
    if (!p.length && codici.has(g.codice)) p.push('codice ripetuto');
    if (p.length) segnala('contratto', p.join('; '), { codice: g?.codice ?? null });
    else { valide.push(g); codici.add(g.codice); }
  }

  const lettura = fasi.lettura ?? { pagine: 0, lette: 0 };
  if (!da && lettura.lette === 0) segnala('esito', 'nessuna pagina letta');
  if (valide.length === 0) segnala('esito', 'nessuna gara valida');
  const esito = (!da && lettura.lette === 0) || valide.length === 0 ? 'errore' : problemi.length ? 'parziale' : 'ok';

  const pagine = Object.values(fasi).reduce((s, f) => s + f.pagine, 0);
  const pagine_lette = Object.values(fasi).reduce((s, f) => s + f.lette, 0);
  const rapporto = {
    pagine, pagine_lette, fasi,
    gare_lette: gare.length, gare_valide: valide.length,
    errori: problemi, avvisi, statistiche,
  };
  const giro = { lettore: lettore.nome, fonte: lettore.fonte, fonte_nome: lettore.fonteNome, iniziato_il, esito, pagine_lette, rapporto };
  return { gare: valide, giro };
}

/**
 * Giro completo di un lettore: esegue, poi invia al database (o salva il file con soloLettura) e scrive il rapporto.
 * Non lancia mai eccezioni: restituisce sempre il riepilogo, con l'esito.
 */
export async function giroCompleto(lettore, { soloLettura = false, log = console.log, invia, ...altro } = {}) {
  const { gare, giro } = await eseguiLettore(lettore, { log, ...altro });
  const riepilogo = { ...giro, finito_il: null, gare_inviate: 0 };
  await mkdir('rapporti', { recursive: true });
  if (soloLettura) {
    await writeFile(`rapporti/${lettore.nome}-gare.json`, JSON.stringify({ gare, giro }, null, 2));
    log(`Solo lettura: ${gare.length} gare in rapporti/${lettore.nome}-gare.json`);
  } else if (giro.esito === 'errore') {
    log('Esito «errore»: niente da inviare');
  } else {
    try {
      const fn = invia ?? (await import('./database.mjs')).invia;
      riepilogo.database = await fn(gare, giro);
      riepilogo.gare_inviate = gare.length;
      log(`Database: ${JSON.stringify(riepilogo.database)}`);
    } catch (e) {
      riepilogo.esito = 'errore';
      riepilogo.rapporto.errori.push({ fase: 'database', messaggio: e.message, quando: new Date().toISOString() });
      log(`Database: ${e.message}`);
    }
  }
  riepilogo.finito_il = new Date().toISOString();
  // Breve rapporto nel repository: tiene attive le esecuzioni programmate (GitHub le sospende dopo 60 giorni senza commit).
  const breve = { ...riepilogo, rapporto: { ...riepilogo.rapporto, errori: riepilogo.rapporto.errori.slice(0, 50), errori_totali: riepilogo.rapporto.errori.length } };
  await writeFile(`rapporti/${lettore.nome}-ultimo-giro.json`, JSON.stringify(breve, null, 2) + '\n');
  return riepilogo;
}
