// Motore dei lettori: l'UNICO flusso di importazione, uguale per tutti. Il lettore (lib/lettore.mjs) fornisce solo
// pagine/leggi (e se serve unisci/completa); qui stanno download, errori, controllo del contratto, esito, invio e rapporti.
//
//   1. pagine     il lettore dice cosa leggere
//   2. lettura    il motore scarica ogni pagina (pausa e tentativi in lib/http.mjs) e la passa a lettore.leggi
//   3. unione     lettore.unisci, oppure una gara per codice
//   4. completamento  lettore.completa (facoltativo), che legge altre pagine con ctx.leggiPagine
//   5. contratto  ogni gara è verificata (lib/contratto.mjs): quelle non valide sono scartate e segnalate
//   6. esito      ok = nessun problema · parziale = qualche problema · errore = nessuna pagina letta o nessuna gara valida
//   7. destinazione  le gare lette finiscono sempre in rapporti/<nome>-gare.json (la «lettura», escluso dal repository),
//                 poi nel database dell'ambiente scelto: test (dev_lettori_importa) o produzione (prod_lettori_importa),
//                 vedi lib/database.mjs. Con --solo-lettura nessun invio. Rapporto in rapporti/<ambiente>/<nome>-ultimo-giro.json.
//   8. stato      facoltativo: ctx.stato è un oggetto del lettore che sopravvive tra un giro e l'altro (es. le schede FIDAL già
//                 lette). Descrive ciò che il database di quell'ambiente ha già ricevuto (le gare saltate si inviano senza i
//                 dati della scheda: il database tiene quelli importati prima), quindi ce n'è UNO PER AMBIENTE:
//                 rapporti/<ambiente>/<nome>-stato.json. Il motore lo salva SOLO dopo un invio riuscito (mai con
//                 --solo-lettura). Solo dati tecnici: codici e date.
//   9. riuso      --riusa-lettura: invece di leggere le fonti, l'ambiente invia le gare dell'ultima lettura, se ha meno di
//                 24 ore ed è partita dal suo stesso stato oppure da zero (nessun dato saltato). Altrimenti legge da solo.
//                 --condividi <ambiente>: la lettura servirà anche all'altro ambiente; se i due stati sono diversi si legge
//                 senza stato (tutte le schede), così la lettura vale per entrambi e gli stati tornano uguali.
//                 Risultato: le fonti si leggono una volta sola per test e produzione.
//
// Ogni problema ha la stessa forma: { fase, messaggio, url?, codice?, quando } (quando = data e ora ISO, al secondo).
import { createHash } from 'node:crypto';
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
export async function eseguiLettore(lettore, { opzioni = {}, oggi = new Date(), scarica = scaricaHttp, log = () => {}, da, senzaCompletamento = false, stato = {} } = {}) {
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
    /** Stato del lettore tra un giro e l'altro (vedi punto 8): il lettore lo legge e lo modifica, il motore lo salva. */
    stato,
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
  return { gare: valide, giro, stato };
}

const ILLEGGIBILE = Symbol('stato illeggibile');
const AMBIENTI = ['dev', 'prod'];
const controllaAmbiente = (a) => { if (!AMBIENTI.includes(a)) throw new Error(`Ambiente «${a}» sconosciuto: «dev» oppure «prod»`); };

/** File dello stato di un lettore in un ambiente. */
export const fileStato = (nome, ambiente) => `rapporti/${ambiente}/${nome}-stato.json`;

/** Stato di un lettore in un ambiente, salvato dal giro precedente ({} se non c'è). Un file illeggibile vale come stato vuoto. */
export async function leggiStato(nome, ambiente = 'dev') {
  try {
    const v = JSON.parse(await readFile(fileStato(nome, ambiente), 'utf8'));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch (e) {
    if (e.code === 'ENOENT') return {};
    return { [ILLEGGIBILE]: e.message };
  }
}

/** Due livelli a capo, il resto su una riga, chiavi del secondo livello in ordine: differenze leggibili nel repository. */
export function formattaStato(stato) {
  const righe = Object.entries(stato).map(([k, v]) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`;
    const voci = Object.keys(v).sort().map((c) => `    ${JSON.stringify(c)}: ${JSON.stringify(v[c])}`);
    return `  ${JSON.stringify(k)}: {${voci.length ? `\n${voci.join(',\n')}\n  ` : ''}}`;
  });
  return `{${righe.length ? `\n${righe.join(',\n')}\n` : ''}}\n`;
}

export async function salvaStato(nome, ambiente, stato) {
  await mkdir(`rapporti/${ambiente}`, { recursive: true });
  await writeFile(fileStato(nome, ambiente), formattaStato(stato));
}

/** Impronta di uno stato, indipendente dall'ordine delle chiavi (uno stato illeggibile vale come vuoto). */
export function improntaStato(stato) {
  const ordina = (v) => (Array.isArray(v) ? v.map(ordina)
    : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordina(v[k])])) : v);
  return createHash('md5').update(JSON.stringify(ordina(stato[ILLEGGIBILE] ? {} : stato))).digest('hex');
}
const STATO_VUOTO = improntaStato({});

/** File con le gare dell'ultima lettura di un lettore (escluso dal repository). */
export const fileLettura = (nome) => `rapporti/${nome}-gare.json`;

/** Una lettura più vecchia di così non si riusa: meglio rileggere le fonti che inviare dati vecchi. */
export const ORE_RIUSO = 24;

/**
 * Lettura salvata, se si può riusare nell'ambiente con questo stato: meno di ORE_RIUSO ore, stesso lettore, partita dallo
 * stesso stato oppure da zero. Altrimenti eccezione con il motivo.
 */
export async function leggiLettura(nome, statoAmbiente, { adesso = new Date() } = {}) {
  let dati;
  try {
    dati = JSON.parse(await readFile(fileLettura(nome), 'utf8'));
  } catch (e) {
    throw new Error(`${fileLettura(nome)}: ${e.code === 'ENOENT' ? 'file assente' : e.message}`);
  }
  const { gare, giro, stato_prima, stato_dopo = {} } = dati ?? {};
  if (!Array.isArray(gare) || !giro || giro.lettore !== nome) throw new Error(`${fileLettura(nome)} non è una lettura di «${nome}»`);
  const ore = (adesso - new Date(giro.iniziato_il)) / 3_600_000;
  if (!(ore <= ORE_RIUSO)) throw new Error(`lettura del ${giro.iniziato_il}, più vecchia di ${ORE_RIUSO} ore`);
  if (stato_prima !== STATO_VUOTO && stato_prima !== improntaStato(statoAmbiente)) {
    throw new Error('lettura partita da uno stato diverso: le gare saltate non avrebbero i dati della scheda');
  }
  return { gare, giro, statoDopo: stato_dopo };
}

/**
 * Giro completo di un lettore in un ambiente (dev = test, prod = produzione): legge le fonti, oppure riusa l'ultima
 * lettura se si può (riusa), poi invia al database dell'ambiente e scrive il rapporto.
 * condividi: ambienti che riuseranno questa lettura (se i loro stati sono diversi si legge senza stato).
 * Non lancia eccezioni sugli errori del giro: restituisce sempre il riepilogo.
 */
export async function giroCompleto(lettore, { soloLettura = false, ambiente = 'dev', riusa = false, condividi = [], log = console.log, invia, ...altro } = {}) {
  controllaAmbiente(ambiente);
  for (const a of condividi) { controllaAmbiente(a); if (a === ambiente) throw new Error(`--condividi: serve l'altro ambiente, non «${a}»`); }
  await mkdir('rapporti', { recursive: true });
  const avvisi = [];
  const avvisa = (fase, messaggio) => { avvisi.push({ fase, messaggio, quando: new Date().toISOString() }); log(messaggio); };

  const letto = await leggiStato(lettore.nome, ambiente);
  const illeggibile = letto[ILLEGGIBILE] ?? null;
  const prima = illeggibile ? {} : letto;
  if (illeggibile) avvisa('stato', `${fileStato(lettore.nome, ambiente)} illeggibile (${illeggibile}): si riparte da zero`);

  let gare = [];
  let giro;
  let statoDopo = {};
  let riusata = false;
  if (riusa) {
    try {
      ({ gare, giro, statoDopo } = await leggiLettura(lettore.nome, prima));
      riusata = true;
      log(`Lettura riusata: ${gare.length} gare lette il ${giro.iniziato_il}`);
    } catch (e) {
      avvisa('lettura', `Lettura da riusare non adatta (${e.message}): lettura propria`);
    }
  }
  if (!riusata) {
    let base = prima;
    for (const a of condividi) {
      if (improntaStato(await leggiStato(lettore.nome, a)) !== improntaStato(prima)) {
        if (Object.keys(prima).length) avvisa('stato', `Stato diverso tra «${ambiente}» e «${a}»: lettura completa (senza stato), così vale per entrambi`);
        base = {};
      }
    }
    const statoLettura = structuredClone(base);
    const stato_prima = improntaStato(statoLettura);
    ({ gare, giro, stato: statoDopo } = await eseguiLettore(lettore, { log, ...altro, stato: statoLettura }));
    await writeFile(fileLettura(lettore.nome), JSON.stringify({ gare, giro, stato_prima, stato_dopo: statoDopo }, null, 2));
  }

  // il rapporto della lettura non si tocca: avvisi ed errori di questo ambiente vanno in una copia
  const riepilogo = {
    ...giro, ambiente, lettura_riusata: riusata, finito_il: null, gare_inviate: 0,
    rapporto: { ...giro.rapporto, errori: [...giro.rapporto.errori], avvisi: [...giro.rapporto.avvisi, ...avvisi] },
  };
  let inviato = false;
  if (soloLettura) {
    log(`Solo lettura: ${gare.length} gare in ${fileLettura(lettore.nome)}`);
  } else if (giro.esito === 'errore') {
    log('Esito «errore»: niente da inviare');
  } else {
    try {
      const fn = invia ?? (await import('./database.mjs')).invia;
      riepilogo.database = await fn(gare, giro, ambiente);
      riepilogo.gare_inviate = gare.length;
      inviato = true;
      log(`Database (${ambiente}): ${JSON.stringify(riepilogo.database)}`);
    } catch (e) {
      riepilogo.esito = 'errore';
      riepilogo.rapporto.errori.push({ fase: 'database', messaggio: e.message, quando: new Date().toISOString() });
      log(`Database (${ambiente}): ${e.message}`);
    }
  }
  // lo stato dell'ambiente si salva solo quando il suo database ha davvero ricevuto le gare (mai con --solo-lettura)
  if (inviato && (Object.keys(statoDopo).length || Object.keys(prima).length || illeggibile)) {
    try {
      await salvaStato(lettore.nome, ambiente, statoDopo);
    } catch (e) {
      riepilogo.rapporto.errori.push({ fase: 'stato', messaggio: e.message, quando: new Date().toISOString() });
    }
  }
  riepilogo.finito_il = new Date().toISOString();
  // Breve rapporto nel repository, uno per ambiente (mai con --solo-lettura: il giro di prova sta nella lettura).
  // Serve anche a tenere attive le esecuzioni programmate (GitHub le sospende dopo 60 giorni senza commit).
  if (!soloLettura) {
    const breve = { ...riepilogo, rapporto: { ...riepilogo.rapporto, errori: riepilogo.rapporto.errori.slice(0, 50), errori_totali: riepilogo.rapporto.errori.length } };
    await mkdir(`rapporti/${ambiente}`, { recursive: true });
    await writeFile(`rapporti/${ambiente}/${lettore.nome}-ultimo-giro.json`, JSON.stringify(breve, null, 2) + '\n');
  }
  return riepilogo;
}
