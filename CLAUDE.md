# gare-dati – istruzioni per Claude Code

Lettori automatici del calendario gare di samuelecomparetti.it. Repository **pubblico**: niente dati personali,
niente credenziali, niente note interne nei file.

- Progetto e decisioni: repository `superconc/SitoSamuele`, file `docs/calendario-gare.md` (leggerlo prima di lavorare qui) e `CLAUDE.md`.
- **Solo test**: i lettori scrivono solo nelle tabelle `dev_` tramite la funzione `public.dev_lettori_importa`
  (schema in `supabase/sql/003_lettori_dev.sql` del repository del sito). Niente `prod_` finché non si decide diversamente.
- Utente del database `lettore_dev`: può solo eseguire quella funzione. Password solo nei GitHub Secrets
  (environment `test`, `LETTORE_DEV_PASSWORD`).
- Ramo `main`: è il ramo predefinito e quello da cui partono le esecuzioni programmate.
- Buone maniere verso le fonti: `lib/http.mjs` (nome riconoscibile, pausa di 3 secondi, pochi tentativi). Non abbassare la pausa.
- **Un solo flusso** (dal 7/12/2026): ogni lettore è `export default definisciLettore({...})` in `lettori/<nome>.mjs`
  e fornisce solo `pagine` e `leggi` (più `unisci`/`completa` se servono). Download, errori, controllo del contratto
  (`lib/contratto.mjs`), esito, invio e rapporti stanno solo in `lib/motore.mjs`: non duplicarli nei lettori, non
  chiamare `scarica` dai lettori (usare `ctx.leggiPagine`). Nuova fonte = copiare `lettori/_modello.mjs` + test in
  `test/<nome>.test.mjs`; il registro la trova da solo e `giro.mjs tutti` la esegue. Moduli di aiuto in `lettori/parti/`.
- Lettori: `fidal`, `fisky` e `wedosport` (dal 7/12/2026). Per i nuovi lettori seguire le specifiche nel repository del sito,
  `docs/calendario-gare/specifiche-lettori.md` (procedura per fonte, nomi, contratto, famiglie, ondate, estensioni del motore). Ogni fonte con lettore ha la sua scheda tecnica in
  `dev_fonti` del sito (colonne sigla, parser, metodo, pagine…, script 007): aggiornarla quando cambia il lettore.
- Ogni lettore ha i suoi test in `test/` (estratti ridotti delle pagine, non pagine intere).
- Stato tra un giro e l'altro (dal 7/12/2026): `ctx.stato`, caricato e salvato SOLO dal motore in
  `rapporti/<nome>-stato.json`, e salvato solo dopo un invio riuscito al database. Solo codici e date, niente dati
  delle gare: è un repository pubblico. Lo usa `fidal` per non rileggere ogni settimana tutte le schede (regola in
  `lettori/parti/fidal-schede.mjs`, «Quali schede leggere»).
- Paese (dal 7/12/2026): campo `nazione` del contratto, sigla a due lettere (`IT` se manca, `ZZ` = estero senza paese);
  all'estero provincia e regione vuote. Nomi dei paesi in `lib/territorio.mjs` (`PAESI`, `siglaPaese`, `codicePaese`):
  stesso elenco di `src/lib/catalogo.ts` del sito, da tenere allineati.
- Dalle sessioni cloud di Claude il database non è raggiungibile con l'utente `lettore_dev` (il proxy non fa passare
  le connessioni PostgreSQL): per le prove usare `--solo-lettura` e caricare il file con la Management API, come
  descritto nel `CLAUDE.md` del sito.
