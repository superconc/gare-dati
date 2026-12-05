// Funzioni sui testi: pulizia dell'HTML, nomi leggibili, indirizzi delle pagine (slug).

const ENTITA = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', agrave: 'à', egrave: 'è', eacute: 'é', igrave: 'ì', ograve: 'ò', ugrave: 'ù', Agrave: 'À', Egrave: 'È', Eacute: 'É', deg: '°', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—' };

/** Toglie i tag HTML, decodifica le entità e compatta gli spazi. */
export function testo(html) {
  return String(html ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
      if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
      return ENTITA[e] ?? m;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

const ROMANI = /^(?=[IVXLCDM]+$)M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;
// Parole che sembrano numeri romani ma sono parole (o sigle di provincia).
const NON_ROMANI = new Set(['DI', 'MI', 'CI', 'LI', 'DC', 'MC', 'CD', 'DIC', 'MIL', 'CIVIL', 'MIX', 'LIVI', 'DIVI', 'MILL', 'C', 'D', 'L', 'M']);
const romano = (p) => ROMANI.test(p) && !NON_ROMANI.has(p);
const PICCOLE = new Set(['di', 'del', 'dello', 'della', 'dei', 'degli', 'delle', 'da', 'dal', 'dalla', 'e', 'ed', 'a', 'al', 'alla', 'ai', 'in', 'nel', 'nella', 'su', 'sul', 'per', 'con', 'tra', 'fra', 'la', 'le', 'il', 'lo', 'gli', 'i', 'of', 'the', 'du', 'de']);
const SIGLE = new Set(['ASD', 'SSD', 'GP', 'G.P.', 'FIDAL', 'UISP', 'CSI', 'CUS', 'AVIS', 'AIDO', 'ANA', 'CAI', 'ITRA', 'UTMB', 'VK', 'KV', 'TDS', 'A.M.', 'M/F', 'ESO/RAG/CAD']);

/** «XIX MEMORIAL MARIO MOSCA - CROSS DI GUSSAGO» → «XIX Memorial Mario Mosca - Cross di Gussago». Lascia com'è un nome già misto. */
export function nomeLeggibile(nome, { sempre = false } = {}) {
  const t = testo(nome);
  const lettere = t.replace(/[^\p{L}]/gu, '');
  const maiuscole = lettere.replace(/[^\p{Lu}]/gu, '');
  // già scritto con maiuscole e minuscole: si lascia com'è (salvo `sempre`, per i nomi dei comuni)
  if (!lettere || (!sempre && maiuscole.length / lettere.length < 0.7)) return t;
  let primo = true;
  return (sempre ? t.toUpperCase() : t)
    .split(' ')
    .map((p) => {
      const minuscola = p.toLowerCase();
      if (sempre && !primo && PICCOLE.has(minuscola)) return minuscola;
      let out;
      if (!primo && PICCOLE.has(minuscola)) out = minuscola;
      else if (SIGLE.has(p.toUpperCase())) out = p.toUpperCase();
      else if (romano(p) || /\d/.test(p)) out = p;
      else out = minuscola.replace(/(^|[-'’/(“"])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
      if (/^[-–—:]$/.test(p)) primo = true; // dopo un trattino si riparte con la maiuscola
      else if (/\p{L}|\d/u.test(p)) primo = false;
      return out;
    })
    .join(' ');
}

/**
 * Indirizzo stabile negli anni: senza numeri di edizione (romani, «45°», «3^»), anni ed «edizione».
 * «XIX MEMORIAL MARIO MOSCA - XXII CROSS DI GUSSAGO 2026» → «memorial-mario-mosca-cross-di-gussago».
 */
export function slug(nome) {
  const parole = testo(nome)
    .split(/\s+/)
    .filter((p) => !romano(p.toUpperCase().replace(/[^A-Z]/g, '')) || !/^[IVXLCDM]+[^A-Za-z]*$/i.test(p))
    .filter((p) => !/^\d+\s*[°^ªº]$/.test(p) && !/^(19|20)\d\d$/.test(p) && !/^edizione$/i.test(p) && !/^ed\.$/i.test(p));
  return parole
    .join(' ')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
}
