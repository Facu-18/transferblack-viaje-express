# Transfer Black — Web exprés

Web liviana que abre el QR de Transfer Black: el pasajero pide un viaje desde el navegador, sin
descargar la app. Next.js 16 (App Router) + Tailwind 4. Consume el backend `Facu-18/Transfer-Black`
(contrato en `/docs` del backend desplegado).

## Entorno

Copiá `.env.example` a `.env.local` y completá:

| Variable | Qué es |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | Origen del backend, sin `/api/v1` ni barra final. |
| `NEXT_PUBLIC_GOOGLE_MAPS_KEY` | Key de navegador de Google Maps JS, restringida por dominio. Solo dibuja el mapa. |

Opcionales: `NEXT_PUBLIC_TERMS_URL` y `NEXT_PUBLIC_PRIVACY_URL` (por defecto, las páginas legales del
panel, igual que la app).

El backend tiene que aceptar el origen de la web: se configura con `EXPRESS_WEB_URL` en el backend.

## Comandos

```bash
npm run dev          # http://localhost:3000
npm run dev:https    # HTTPS con certificado propio: la geolocalización exige contexto seguro
npm run typecheck
npm run lint
npm test             # vitest: cliente HTTP, sesión y geolocalización
npm run build
```

## Paso 1: punto de retiro (`/`, la URL del QR)

- Si el permiso de ubicación ya está dado, ubica directo. Si no, primero explica para qué se usa.
- La dirección sale de `GET /express/places/reverse` (público). Fuera de la provincia responde
  `OUT_OF_COVERAGE`: "Todavía no llegamos a tu zona".
- El pin queda fijo en el centro y se mueve el mapa debajo. La búsqueda manual usa
  `/express/places/autocomplete` y `/express/places/details/:placeId`, con un `session_token` por
  búsqueda. Las tres rutas comparten 20 pedidos por minuto por IP, por eso la búsqueda espera 400 ms
  y arranca desde 3 letras.
- Más de 100 m de error de GPS: aviso para confirmar el pin.
- El punto elegido queda en `sessionStorage` (`tb-express:pickup`) para el paso siguiente.

## Paso 2: identificación (`/identificacion`)

- Sin punto de retiro guardado vuelve al paso 1; con la sesión ya abierta sigue al paso 3.
- Nombre y apellido (dos palabras, hasta 80 caracteres) y celular con `+54 9` fijo, normalizado
  igual que en la app (`351 555 0192` → `+5493515550192`).
- `POST /express/otp/send` manda el código; el reenvío espera 60 s
  (`PHONE_OTP_RESEND_COOLDOWN_SECONDS`). El backend genera **6 dígitos** y hoy los manda por SMS: el
  texto toma el canal de la respuesta (`channel`).
- **Código por mail** (mientras no haya SMS): la web consulta `GET /express/otp/channel`. Con
  `email` pide también el mail y el código llega ahí; la cuenta queda identificada por el mail
  verificado y el celular es solo de contacto (el chofer lo ve sin el sello de verificado). Si la
  consulta falla se asume SMS, y un `EMAIL_REQUIRED` del backend hace aparecer el campo. Se cambia
  con `EXPRESS_OTP_CHANNEL` en el backend, sin tocar la web.
- Casillas con autoavance, pegado y `autocomplete="one-time-code"` en la primera.
- El checkbox de Términos, Aviso de Privacidad y ubicación es obligatorio; manda
  `accepted_terms` y `accepted_location` en `POST /express/otp/verify`, que abre la sesión exprés.

## Sesión exprés

`lib/session/express-session.ts`: el access token vive solo en memoria y el refresh en
`localStorage`, así la sesión sobrevive a una recarga. La renovación (`POST /auth/refresh`) es una
sola a la vez, también entre pestañas (Web Locks), porque el refresh rota en cada uso.

## A tener en cuenta

- El backend está en Render Free: la primera consulta puede tardar ~1 minuto (timeout de 60 s).
- `Retry-After` no se puede leer por CORS: el tiempo de espera sale de `details.retry_after_seconds`.
