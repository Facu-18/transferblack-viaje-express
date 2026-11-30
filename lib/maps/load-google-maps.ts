import { googleMapsKey } from '@/lib/config';

/**
 * Carga Google Maps JS una sola vez. El script lo sirve Google aparte, asi que
 * no suma al bundle de la web. Solo se usa el mapa: direcciones y busqueda van
 * por el backend.
 */

const READY_CALLBACK = '__tbGoogleMapsReady';

type MapsWindow = Window & Record<string, unknown>;

let loading: Promise<google.maps.MapsLibrary> | null = null;

export function loadGoogleMaps(): Promise<google.maps.MapsLibrary> {
  loading ??= new Promise<void>((resolve, reject) => {
    const key = googleMapsKey();
    if (!key) {
      reject(new Error('Falta NEXT_PUBLIC_GOOGLE_MAPS_KEY'));
      return;
    }

    const win = window as unknown as MapsWindow;
    win[READY_CALLBACK] = () => resolve();
    // Google llama a esta funcion si la key es invalida o no autoriza el dominio.
    win.gm_authFailure = () => reject(new Error('Google Maps rechazo la key'));

    const params = new URLSearchParams({
      key,
      v: 'weekly',
      language: 'es',
      region: 'AR',
      loading: 'async',
      callback: READY_CALLBACK,
    });
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?${params.toString()}`;
    script.async = true;
    script.onerror = () => reject(new Error('No se pudo cargar Google Maps'));
    document.head.appendChild(script);
  })
    .then(() => google.maps.importLibrary('maps') as Promise<google.maps.MapsLibrary>)
    .catch((error: unknown) => {
      // Permite reintentar (por ejemplo, tras recuperar la conexion).
      loading = null;
      throw error;
    });

  return loading;
}
