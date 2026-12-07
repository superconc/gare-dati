// Registro dei lettori: ogni file lettori/<nome>.mjs (non quelli che iniziano con «_», non le sottocartelle) deve
// esportare come default un lettore con lo stesso nome. Niente elenchi da aggiornare a mano.
import { readdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { eLettore } from './lettore.mjs';

const CARTELLA = fileURLToPath(new URL('../lettori/', import.meta.url));

export async function caricaLettori() {
  const file = (await readdir(CARTELLA, { withFileTypes: true }))
    .filter((f) => f.isFile() && f.name.endsWith('.mjs') && !f.name.startsWith('_'))
    .map((f) => f.name)
    .sort();
  const lettori = new Map();
  const sigle = new Set();
  for (const f of file) {
    const { default: l } = await import(pathToFileURL(CARTELLA + f));
    const atteso = f.replace(/\.mjs$/, '');
    if (!eLettore(l)) throw new Error(`lettori/${f}: l'export default deve essere definisciLettore({...})`);
    if (l.nome !== atteso) throw new Error(`lettori/${f}: il nome del lettore deve essere «${atteso}»`);
    if (sigle.has(l.fonte)) throw new Error(`lettori/${f}: sigla «${l.fonte}» già usata da un altro lettore`);
    sigle.add(l.fonte);
    lettori.set(l.nome, l);
  }
  return lettori;
}
