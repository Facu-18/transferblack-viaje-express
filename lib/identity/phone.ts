import { COUNTRIES, DEFAULT_COUNTRY, type Country } from '@/lib/identity/countries';

/** Prefijo fijo del campo de celular: el pasajero escribe solo el numero local. */
export const ARGENTINE_MOBILE_PREFIX = '+54 9';

/**
 * Celular argentino escrito como numero local (codigo de area + numero), al
 * E.164 que espera el backend: `+549` + 10 digitos. Misma regla que la app del
 * pasajero (`src/presentation/utils/phone.ts`).
 *
 * Se descartan espacios, guiones y parentesis; si viene pegado con `+54 9` o
 * `54` se saca (ningun codigo de area empieza con 54); despues se saca el `0`
 * de larga distancia y el `15` de celular. Tiene que quedar exactamente 10
 * digitos.
 */
export function normalizeArgentineMobile(rawLocalNumber: string): string | null {
  const compact = rawLocalNumber.replace(/[\s()-]/g, '');
  let digits = compact.replace(/^\+/, '');

  // Con `+` y otro codigo de pais (lo arma `composePhoneInput`): internacional,
  // 8 a 15 digitos sin empezar en 0.
  if (compact.startsWith('+') && !digits.startsWith('54')) {
    return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
  }

  if (digits.startsWith('549')) {
    digits = digits.slice(3);
  } else if (digits.startsWith('54')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.startsWith('15')) {
    digits = digits.slice(2);
  }

  return /^\d{10}$/.test(digits) ? `+549${digits}` : null;
}

const MIN_NATIONAL_DIGITS = 4;
const MAX_NATIONAL_DIGITS = 14;
const MIN_TOTAL_DIGITS = 8;
const MAX_TOTAL_DIGITS = 15;

function isValidInternational(dial: string, national: string): boolean {
  const total = dial.length + national.length;
  return (
    national.length >= MIN_NATIONAL_DIGITS &&
    national.length <= MAX_NATIONAL_DIGITS &&
    total >= MIN_TOTAL_DIGITS &&
    total <= MAX_TOTAL_DIGITS
  );
}

/** Solo digitos, sin el `0` de larga distancia con el que se escribe en muchos paises. */
function nationalDigits(raw: string): string {
  return raw.replace(/\D/g, '').replace(/^0+/, '');
}

/**
 * Celular del pais elegido a E.164. Argentina conserva su regla de siempre; el
 * resto: 4 a 14 digitos de numero y 8 a 15 en total (como el backend).
 */
export function normalizeInternationalPhone(country: Country, rawNationalNumber: string): string | null {
  if (country.iso === DEFAULT_COUNTRY.iso) {
    return normalizeArgentineMobile(rawNationalNumber);
  }
  const national = nationalDigits(rawNationalNumber);
  return isValidInternational(country.dial, national) ? `+${country.dial}${national}` : null;
}

/**
 * Lo que guarda el estado del formulario: Argentina el numero local escrito; los
 * demas paises, `+<codigo><numero>` ya sin el 0 inicial, listo para
 * `normalizeArgentineMobile`.
 */
export function composePhoneInput(country: Country, rawNationalNumber: string): string {
  if (country.iso === DEFAULT_COUNTRY.iso) return rawNationalNumber;
  const national = nationalDigits(rawNationalNumber);
  return national ? `+${country.dial}${national}` : '';
}

/** "+5493515550192" -> "+54 9 351 555 0192"; otro pais: "+57 300 123 4567". */
export function formatPhoneE164(phoneE164: string): string {
  if (phoneE164.startsWith('+549')) {
    const local = phoneE164.slice(4);
    return `${ARGENTINE_MOBILE_PREFIX} ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
  }
  const digits = phoneE164.replace(/^\+/, '');
  const dial = COUNTRIES.map((country) => country.dial)
    .filter((candidate) => digits.startsWith(candidate))
    .sort((a, b) => b.length - a.length)[0];
  if (!dial) return phoneE164;
  const national = digits.slice(dial.length);
  const groups = national.match(/^(\d{1,3})(\d{1,3})?(\d+)?$/);
  const parts = groups ? groups.slice(1).filter(Boolean) : [national];
  return `+${dial} ${parts.join(' ')}`;
}
