/** Como lo guarda el backend: sin espacios alrededor y en minusculas. */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

// Chequeo de forma, no de existencia: el codigo que llega al mail es la prueba real.
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Mensaje de error, o `null` si el mail tiene forma valida. */
export function validateEmail(value: string): string | null {
  return EMAIL_SHAPE.test(normalizeEmail(value)) ? null : 'Ingresá un mail válido, ej. lucia@mail.com.';
}
