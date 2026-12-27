import booksData from './books-data.json'

export interface BibleBook {
  n: number
  name: string
  chapters: number
  verses: number[]
  testament: 'AT' | 'NT'
  aliases: string[]
}

const ALIASES: Record<string, string[]> = {
  'Gênesis': ['Genesis', 'Gn', 'Gen'],
  'Êxodo': ['Exodo', 'Êx', 'Ex', 'Êxo'],
  'Levítico': ['Levitico', 'Lv', 'Lev'],
  'Números': ['Numeros', 'Nm', 'Num'],
  'Deuteronômio': ['Deuteronomio', 'Dt', 'Deut'],
  'Josué': ['Josue', 'Js', 'Jos'],
  'Juízes': ['Juizes', 'Jz', 'Jui'],
  'Rute': ['Rt', 'Rut'],
  '1 Samuel': ['1 Sm', '1Sam', 'ISm', '1 Samuel'],
  '2 Samuel': ['2 Sm', '2Sam', 'IISm', '2 Samuel'],
  '1 Reis': ['1 Rs', '1Reis', 'IRs'],
  '2 Reis': ['2 Rs', '2Reis', 'IIRs'],
  '1 Crônicas': ['1 Cr', '1Cron', '1 Cronicas', '1 Crônicas'],
  '2 Crônicas': ['2 Cr', '2Cron', '2 Cronicas', '2 Crônicas'],
  'Esdras': ['Ed', 'Esd'],
  'Neemias': ['Ne', 'Nee', 'Nm'],
  'Ester': ['Et', 'Est'],
  'Jó': ['Jo', 'Jó'],
  'Salmos': ['Sl', 'Sal', 'Salmo', 'Salmos'],
  'Provérbios': ['Prov', 'Pv', 'Proverbios'],
  'Eclesiastes': ['Ec', 'Ecl'],
  'Cânticos': ['Cântico dos Cânticos', 'Ct', 'Cant', 'Cânticos'],
  'Isaías': ['Isaias', 'Is', 'Isa'],
  'Jeremias': ['Jr', 'Jer'],
  'Lamentações': ['Lamentacoes', 'Lm', 'Lam'],
  'Ezequiel': ['Ez', 'Eze'],
  'Daniel': ['Dn', 'Dan'],
  'Oséias': ['Oseias', 'Os', 'Ose'],
  'Joel': ['Jl', 'Jol'],
  'Amós': ['Amos', 'Am'],
  'Obadias': ['Ob', 'Oba'],
  'Jonas': ['Jn', 'Jon'],
  'Miqueias': ['Mq', 'Miq', 'Miqueas'],
  'Naum': ['Na', 'Nah'],
  'Habacuque': ['Hc', 'Hab'],
  'Sofonias': ['Sf', 'Sof'],
  'Ageu': ['Ag', 'Agu'],
  'Zacarias': ['Zc', 'Zac'],
  'Malaquias': ['Ml', 'Mal'],
  'Mateus': ['Mt', 'Mat'],
  'Marcos': ['Mc', 'Mar'],
  'Lucas': ['Lc', 'Luc'],
  'João': ['Joao', 'Jo', 'Jn', 'João'],
  'Atos dos Apóstolos': ['Atos', 'At', 'Atos dos Apostolos'],
  'Romanos': ['Rm', 'Rom'],
  '1 Coríntios': ['1 Co', '1Cor', '1 Corintios', '1 Coríntios'],
  '2 Coríntios': ['2 Co', '2Cor', '2 Corintios', '2 Coríntios'],
  'Gálatas': ['Galatas', 'Gl', 'Gal'],
  'Efésios': ['Efesios', 'Ef', 'Efe'],
  'Filipenses': ['Fp', 'Fil'],
  'Colossenses': ['Cl', 'Col'],
  '1 Tessalonicenses': ['1 Ts', '1Tes', '1 Tessalonicenses'],
  '2 Tessalonicenses': ['2 Ts', '2Tes', '2 Tessalonicenses'],
  '1 Timóteo': ['1 Tm', '1Tim', '1 Timoteo', '1 Timóteo'],
  '2 Timóteo': ['2 Tm', '2Tim', '2 Timoteo', '2 Timóteo'],
  'Tito': ['Tt', 'Tit'],
  'Filemom': ['Fm', 'Flm'],
  'Hebreus': ['Hb', 'Heb'],
  'Tiago': ['Tg', 'Tia'],
  '1 Pedro': ['1 Pe', '1Ped', '1 Pedro'],
  '2 Pedro': ['2 Pe', '2Ped', '2 Pedro'],
  '1 João': ['1 Jo', '1Jo', '1 Joao', '1 João'],
  '2 João': ['2 Jo', '2Jo', '2 Joao', '2 João'],
  '3 João': ['3 Jo', '3Jo', '3 Joao', '3 João'],
  'Judas': ['Jd', 'Jud'],
  'Apocalipse': ['Ap', 'Apo', 'Apoc'],
}

export const BIBLE_BOOKS: BibleBook[] = booksData.map((b) => ({
  n: b.n,
  name: b.name,
  chapters: b.chapters,
  verses: b.verses,
  testament: b.n <= 39 ? 'AT' : 'NT',
  aliases: ALIASES[b.name] ?? [b.name],
}))

export function normalizeText(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

export function findBook(name: string): BibleBook | undefined {
  const norm = normalizeText(name)
  return BIBLE_BOOKS.find((book) =>
    normalizeText(book.name) === norm || book.aliases.some((alias) => normalizeText(alias) === norm),
  )
}

export interface ParsedReference {
  book: BibleBook
  chapter: number
  verseStart: number
  verseEnd?: number
  raw: string
  display: string
}

/** Reconhece referências como "João 3.16", "Romanos 8.28–30", "1 Coríntios 13.1–13", "Sl 42.1-11". */
export function parseReference(input: string): ParsedReference | null {
  if (!input) return null
  const cleaned = input.trim().replace(/[–—]/g, '-').replace(/[:;]/g, '.')
  // Ordena por maior comprimento para evitar que "1 João" seja confundido com "João".
  const candidates = BIBLE_BOOKS.flatMap((book) => [book.name, ...book.aliases])
    .sort((a, b) => b.length - a.length)
  const normCleaned = normalizeText(cleaned)
  for (const candidate of candidates) {
    const normCandidate = normalizeText(candidate)
    if (!normCleaned.startsWith(`${normCandidate} `)) continue
    const rest = cleaned.slice(candidate.length).trim()
    const match = /^(\d+)\s*(?:[.,]\s*(\d+)(?:\s*-\s*(\d+))?)?$/.exec(rest)
    if (!match) continue
    const book = findBook(candidate)
    if (!book) continue
    const chapter = Number(match[1])
    const verseStart = Number(match[2] ?? 1)
    const verseEnd = match[3] ? Number(match[3]) : undefined
    if (chapter < 1 || chapter > book.chapters) return null
    const maxVerses = book.verses[chapter - 1] ?? 1
    if (verseStart < 1 || verseStart > maxVerses || (verseEnd && (verseEnd < verseStart || verseEnd > maxVerses))) return null
    const display = `${book.name} ${chapter}${match[2] ? `.${verseStart}${verseEnd ? `-${verseEnd}` : ''}` : ''}`
    return { book, chapter, verseStart, verseEnd, raw: input.trim(), display }
  }
  return null
}

/** Localiza referências embutidas em um texto (ex.: "Conforme Rm 8.28, ..."). */
export function findReferencesInText(text: string): ParsedReference[] {
  // Lookahead permite candidatos sobrepostos ("Conforme João 3.16" → "João 3.16").
  const pattern = /(?=((?:[123]\s+)?[A-Za-zÀ-ÿ]+(?:\s+[A-Za-zÀ-ÿ]+){0,3}\s+\d+(?:[.:]\d+(?:\s*[-–—]\s*\d+)?)?))/g
  const found: ParsedReference[] = []
  const seen = new Set<string>()
  for (const match of text.matchAll(pattern)) {
    const parsed = parseReference(match[1] ?? '')
    if (parsed && !seen.has(parsed.display)) {
      seen.add(parsed.display)
      found.push(parsed)
    }
  }
  return found
}

export interface BibleCacheData {
  translation: string
  year: number
  license: string
  books: Array<{ n: number; name: string; chapters: string[][] }>
}

let cachedBible: BibleCacheData | null = null

export async function loadBibleText(): Promise<BibleCacheData> {
  if (cachedBible) return cachedBible
  const response = await fetch('/bible/almeida-1693.json')
  if (!response.ok) throw new Error('Não foi possível carregar o texto bíblico.')
  cachedBible = (await response.json()) as BibleCacheData
  return cachedBible
}

export async function getReferenceText(reference: string): Promise<{ display: string; text: string; translation: string } | null> {
  const parsed = parseReference(reference)
  if (!parsed) return null
  const bible = await loadBibleText()
  const book = bible.books.find((b) => b.n === parsed.book.n)
  if (!book) return null
  const chapter = book.chapters[parsed.chapter - 1] ?? []
  const end = parsed.verseEnd ?? parsed.verseStart
  const verses: string[] = []
  for (let v = parsed.verseStart; v <= end; v++) {
    const text = chapter[v - 1]
    if (text) verses.push(`${v} ${text}`)
  }
  return {
    display: `${parsed.display} · ${bible.translation}`,
    text: verses.join('\n'),
    translation: bible.translation,
  }
}
