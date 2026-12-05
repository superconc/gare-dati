// Invio delle gare al database Supabase (solo ambiente di TEST: funzione dev_lettori_importa).
// Si entra con l'utente `lettore_dev`, che può SOLO eseguire quella funzione. La password arriva dalla variabile
// d'ambiente LETTORE_DEV_PASSWORD (GitHub Secrets, environment «test»): mai scriverla nel codice.
import pg from 'pg';

// Dati pubblici del progetto Supabase «SitoSamuele» (non sono credenziali).
const PROGETTO = 'zmnrxcohaqqlembwrdug';
const HOST = 'aws-1-eu-central-1.pooler.supabase.com';

export async function invia(gare, giro) {
  const password = process.env.LETTORE_DEV_PASSWORD;
  if (!password) throw new Error('Manca LETTORE_DEV_PASSWORD (GitHub Secrets, environment «test»)');
  const client = new pg.Client({
    host: HOST,
    port: 6543,
    database: 'postgres',
    user: `lettore_dev.${PROGETTO}`,
    password,
    ssl: { rejectUnauthorized: false }, // connessione cifrata; il certificato del pooler è firmato dall'autorità di Supabase
    statement_timeout: 120_000,
  });
  await client.connect();
  try {
    const { rows } = await client.query('select public.dev_lettori_importa($1::jsonb, $2::jsonb) as esito', [
      JSON.stringify(gare),
      JSON.stringify(giro),
    ]);
    return rows[0].esito;
  } finally {
    await client.end();
  }
}
