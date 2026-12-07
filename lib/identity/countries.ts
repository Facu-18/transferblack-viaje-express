export interface Country {
  /** ISO 3166-1 alfa-2: de ahi sale la bandera. */
  iso: string;
  /** Nombre en espanol. */
  name: string;
  /** Codigo de marcado sin `+`. */
  dial: string;
}

// [iso, nombre, codigo de marcado]. Argentina no esta: va siempre primera.
const OTHERS: ReadonlyArray<readonly [string, string, string]> = [
  ['DE', 'Alemania', '49'],
  ['SA', 'Arabia Saudita', '966'],
  ['AU', 'Australia', '61'],
  ['AT', 'Austria', '43'],
  ['BE', 'Bélgica', '32'],
  ['BO', 'Bolivia', '591'],
  ['BR', 'Brasil', '55'],
  ['CA', 'Canadá', '1'],
  ['CL', 'Chile', '56'],
  ['CN', 'China', '86'],
  ['CO', 'Colombia', '57'],
  ['KR', 'Corea del Sur', '82'],
  ['CR', 'Costa Rica', '506'],
  ['CU', 'Cuba', '53'],
  ['DK', 'Dinamarca', '45'],
  ['EC', 'Ecuador', '593'],
  ['EG', 'Egipto', '20'],
  ['SV', 'El Salvador', '503'],
  ['AE', 'Emiratos Árabes Unidos', '971'],
  ['ES', 'España', '34'],
  ['US', 'Estados Unidos', '1'],
  ['FI', 'Finlandia', '358'],
  ['FR', 'Francia', '33'],
  ['GR', 'Grecia', '30'],
  ['GT', 'Guatemala', '502'],
  ['HT', 'Haití', '509'],
  ['HN', 'Honduras', '504'],
  ['HU', 'Hungría', '36'],
  ['IN', 'India', '91'],
  ['ID', 'Indonesia', '62'],
  ['IE', 'Irlanda', '353'],
  ['IL', 'Israel', '972'],
  ['IT', 'Italia', '39'],
  ['JM', 'Jamaica', '1'],
  ['JP', 'Japón', '81'],
  ['MA', 'Marruecos', '212'],
  ['MX', 'México', '52'],
  ['NI', 'Nicaragua', '505'],
  ['NO', 'Noruega', '47'],
  ['NZ', 'Nueva Zelanda', '64'],
  ['NL', 'Países Bajos', '31'],
  ['PA', 'Panamá', '507'],
  ['PY', 'Paraguay', '595'],
  ['PE', 'Perú', '51'],
  ['PL', 'Polonia', '48'],
  ['PT', 'Portugal', '351'],
  ['PR', 'Puerto Rico', '1'],
  ['GB', 'Reino Unido', '44'],
  ['CZ', 'República Checa', '420'],
  ['DO', 'República Dominicana', '1'],
  ['RO', 'Rumania', '40'],
  ['RU', 'Rusia', '7'],
  ['ZA', 'Sudáfrica', '27'],
  ['SE', 'Suecia', '46'],
  ['CH', 'Suiza', '41'],
  ['TH', 'Tailandia', '66'],
  ['TR', 'Turquía', '90'],
  ['UA', 'Ucrania', '380'],
  ['UY', 'Uruguay', '598'],
  ['VE', 'Venezuela', '58'],
];

export const DEFAULT_COUNTRY: Country = { iso: 'AR', name: 'Argentina', dial: '54' };

export const COUNTRIES: readonly Country[] = [
  DEFAULT_COUNTRY,
  ...OTHERS.map(([iso, name, dial]) => ({ iso, name, dial })).sort((a, b) => a.name.localeCompare(b.name, 'es')),
];

/** Bandera emoji a partir del ISO, con los simbolos de indicador regional. */
export function countryFlag(iso: string): string {
  return String.fromCodePoint(...[...iso.toUpperCase()].map((letter) => 0x1f1e6 + letter.charCodeAt(0) - 65));
}

export function findCountry(iso: string): Country | undefined {
  return COUNTRIES.find((country) => country.iso === iso);
}

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/** Busca por nombre (sin tildes ni mayusculas) o por codigo de marcado, con o sin `+`. */
export function filterCountries(query: string): readonly Country[] {
  const needle = fold(query);
  if (!needle) return COUNTRIES;
  const dialNeedle = needle.replace(/^\+/, '');
  const isDial = /^\d+$/.test(dialNeedle);
  return COUNTRIES.filter((country) =>
    isDial ? country.dial.startsWith(dialNeedle) : fold(country.name).includes(needle),
  );
}
