const MAX_NAME_LENGTH = 80;

/**
 * Nombre y apellido del pasajero expres. El backend pide al menos dos palabras
 * (la primera es el nombre, el resto el apellido) y hasta 80 caracteres.
 * Devuelve el mensaje de error, o `null` si es valido.
 */
export function validateFullName(value: string): string | null {
  const name = value.trim().replace(/\s+/g, ' ');
  if (name.split(' ').length < 2 || name.length < 2) {
    return 'Ingresá tu nombre y apellido.';
  }
  if (name.length > MAX_NAME_LENGTH) {
    return `El nombre no puede superar los ${MAX_NAME_LENGTH} caracteres.`;
  }
  return null;
}

export function cleanFullName(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}
