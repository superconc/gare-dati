// Invio delle gare al database Supabase, nell'ambiente scelto: test (tabelle dev_) o produzione (tabelle prod_).
// Stesso codice per i due ambienti: cambiano solo la funzione chiamata, l'utente del database e il secret della password
// (definizione degli ambienti dell'8/12/2026: test = Cloudflare, produzione = SiteGround; docs/ambienti.md del sito).
// Ogni utente può SOLO eseguire la funzione del suo ambiente: il lettore di test non può scrivere in produzione e
// viceversa. Le password arrivano dalle variabili d'ambiente (GitHub Secrets, un environment per ambiente): mai nel codice.
import pg from 'pg';

// Dati pubblici del progetto Supabase «SitoSamuele» (non sono credenziali).
const PROGETTO = 'zmnrxcohaqqlembwrdug';
const HOST = 'aws-1-eu-central-1.pooler.supabase.com';

/** I due ambienti. `environment` è l'environment GitHub che contiene il secret della password. */
export const AMBIENTI = {
  dev: { nome: 'test', funzione: 'dev_lettori_importa', utente: 'lettore_dev', secret: 'LETTORE_DEV_PASSWORD', environment: 'test' },
  prod: { nome: 'produzione', funzione: 'prod_lettori_importa', utente: 'lettore_prod', secret: 'LETTORE_PROD_PASSWORD', environment: 'produzione' },
};

/** Dati dell'ambiente, oppure eccezione con quelli ammessi. */
export function ambiente(sigla) {
  const a = AMBIENTI[sigla];
  if (!a) throw new Error(`Ambiente «${sigla}» sconosciuto: «dev» (test) oppure «prod» (produzione)`);
  return a;
}

export async function invia(gare, giro, sigla = 'dev') {
  const a = ambiente(sigla);
  const password = process.env[a.secret];
  if (!password) throw new Error(`Manca ${a.secret} (GitHub Secrets, environment «${a.environment}»)`);
  const client = new pg.Client({
    host: HOST,
    port: 6543,
    database: 'postgres',
    user: `${a.utente}.${PROGETTO}`,
    password,
    ssl: { rejectUnauthorized: false }, // connessione cifrata; il certificato del pooler è firmato dall'autorità di Supabase
    statement_timeout: 120_000,
  });
  await client.connect();
  try {
    // il nome della funzione viene dall'elenco fisso qui sopra, mai da un dato esterno
    const { rows } = await client.query(`select public.${a.funzione}($1::jsonb, $2::jsonb) as esito`, [
      JSON.stringify(gare),
      JSON.stringify(giro),
    ]);
    return rows[0].esito;
  } finally {
    await client.end();
  }
}
