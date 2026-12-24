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

## Estilo: igual que la app

Misma paleta (`@theme` en `app/globals.css`, copia de `colors.js`) y mismas fuentes, servidas desde
`app/fonts` (OFL): **DM Sans** para el texto y **Syne** para los títulos (`font-display`). Las utilidades
de `globals.css` replican los componentes de la app con los mismos degradados (`VisualGradient`):

| Utilidad | En la app |
| --- | --- |
| `surface-card` | `GlassSurface` (tarjetas) |
| `surface-sheet` | `GlassSurface tone="sheet"` (hojas sobre el mapa) |
| `surface-benefit` | `GlassSurface tone="benefit"` (destacado dorado) |
| `electrum` | `VIPButton` (píldora dorada; `Button` primario) |
| `field-input` / `field-label` | `VIPTextInput` (borde dorado con foco, rojo con `aria-invalid`) |

## Paso 2: identificación (`/identificacion`)

- Sin punto de retiro guardado vuelve al paso 1; con la sesión ya abierta sigue al paso 3.
- Nombre y apellido (dos palabras, hasta 80 caracteres) y celular con `+54 9` fijo, normalizado
  igual que en la app (`351 555 0192` → `+5493515550192`).
- `POST /express/otp/send` manda el código; el reenvío espera 60 s
  (`PHONE_OTP_RESEND_COOLDOWN_SECONDS`). El backend genera **6 dígitos** y hoy los manda por SMS: el
  texto toma el canal de la respuesta (`channel`).
- **Solo SMS:** la web ya no tiene el modo mail. El backend tiene que estar con
  `EXPRESS_OTP_CHANNEL=sms` (su valor por defecto); con `email` respondería `EMAIL_REQUIRED` y la web
  mostraría un error general.
- **Errores al pedir el código:** el backend frena antes de mandar el SMS si el celular es de un chofer o
  de administración (`PHONE_BELONGS_TO_NON_PASSENGER`) o de una cuenta inactiva (`ACCOUNT_NOT_ACTIVE`), y
  la web lo explica junto al celular. Twilio sin entregar (`OTP_DELIVERY_FAILED`), servidor caído (5xx),
  servidor dormido (timeout) y sin conexión tienen cada uno su mensaje; ya no hay "Algo salió mal" para eso.
- Casillas con autoavance, pegado y `autocomplete="one-time-code"` en la primera.
- El checkbox de Términos, Aviso de Privacidad y ubicación es obligatorio; manda
  `accepted_terms` y `accepted_location` en `POST /express/otp/verify`, que abre la sesión exprés.

## Paso 3: destino, tarifa y confirmación (`/destino`)

- Sin punto de retiro vuelve al paso 1; sin sesión, al paso 2.
- Destino (y cambio de partida) con `/places/autocomplete` + `/places/details` **con la sesión
  exprés** (60 por minuto por usuario) y un `session_token` por búsqueda.
- `POST /rides/quote` crea el borrador y trae `route.polyline` (se dibuja) y una tarifa por tipo de
  servicio; la elección se recuerda por `service_type.code`. Cambiar partida o destino recotiza, y
  también se recotiza solo antes de que venza (`expires_at`). Mientras recotiza no se puede confirmar.
  Una dirección del GPS sin `place_id` viaja como `coords:lat,lng`, igual que la app.
- Peaje: cada tarifa trae el de su ruta (`pricing.tolls_amount`, `tolls_status`) y muestra "Ya sumado al total · Peajes: $X". El
  total ya lo incluye: nunca se suma. Con `tolls_status: 'unknown'` se avisa, arriba del botón de confirmar, que puede
  haber un peaje fuera del precio (`lib/rides/tolls.ts`).
- Hoja del resumen: se baja tocando o arrastrando la manija (y se vuelve a abrir igual) para ver el mapa entero;
  bajada muestra destino, paradas y tarifa en una fila, y "Confirmar viaje" queda siempre a mano. Abierta ocupa
  hasta el 70 % de la pantalla y su contenido hace scroll. Las preferencias van plegadas en una fila con lo
  elegido; al abrirlas, pastillas chicas en dos columnas (una fila que se deslizaba ensanchaba la hoja en
  mobile: un `fieldset` no se achica por debajo de su contenido).
- Paradas: hasta 2 (`MAX_STOPS`, el mismo tope que el backend), entre partida y destino, en `stops` de
  `POST /rides/quote` (sin paradas no se manda el campo). Con paradas, paradas y destino se reordenan
  arrastrando la manija (`ReorderableRows`, con el dedo o el mouse; también con las flechas del teclado), como en
  la app: la partida queda fija y el último punto pasa a ser el destino. El orden se aplica al soltar, así se
  recotiza una sola vez. Se agregan, cambian y quitan desde el paso 3;
  cambiar una recotiza. Se guardan en `tb-express:stops` (`sessionStorage`), como el destino, y se
  muestran numeradas en el mapa, en "Buscando tu chofer", en el seguimiento y en el comprobante.
- Pago: efectivo (`cash`, elegido por defecto) o Mercado Pago (`account_money`); un viaje exprés no acepta otros.
- Preferencias del viaje (`TripPreferencesPicker`, lógica en `lib/rides/trip-preferences.ts`): pastillas
  tipo tab con ícono que se prenden y apagan de un toque: Aire acondicionado y Viajo con mascota se
  combinan; Me gusta charlar y Viaje en silencio se excluyen (elegir una cambia la otra y tocar la elegida
  la desmarca). Las elegidas viajan en `preferences` del confirm; sin
  ninguna, el confirm no manda el campo y queda igual que antes.
- **Sin "Chofer mujer":** es solo para pasajeras con género Femenino y la cuenta exprés no tiene género
  cargado, así que el backend la rechaza (422 `FEMALE_DRIVER_PREFERENCE_NOT_ALLOWED`). Por lo mismo, el
  backend solo ofrece el viaje exprés a choferes sin preferencia de género del pasajero.
- `POST /rides/:id/confirm` con `Idempotency-Key`: una por intento (borrador + tarifa + pago +
  preferencias). Reintentar el mismo intento tras un corte reusa la clave; recotizar o cambiar el pago o
  las preferencias genera otra.
- Errores: `OUT_OF_COVERAGE`, `RATE_LIMIT_EXCEEDED` (cuenta regresiva), `FARE_QUOTE_EXPIRED`
  (recotiza), `PAYMENT_REJECTED`, Mercado Pago no disponible, `ACCOUNT_SUSPENDED` (también al pedir el
  código por SMS).

## Viaje confirmado (`/viaje/{tripId}`)

- Es la vuelta de Mercado Pago (el backend arma `${EXPRESS_WEB_URL}/viaje/{tripId}`) y el destino
  del pago en efectivo.
- `GET /rides/{tripId}` es la verdad: se consulta cada 4 s en `draft` (esperando que el webhook
  acredite), cada 8 s buscando chofer, y al volver a la pestaña. Si Mercado Pago vuelve con
  `status=rejected`/`failure`, se ofrece cancelar el pedido y volver a pedir. **No** se reabre el
  mismo checkout: el backend trata un segundo intento aprobado sobre la misma preferencia como
  duplicado y lo devuelve, y el viaje no arranca.

### Sin cobros dobles

- Una `Idempotency-Key` por intento, recordada por intento mientras dure el borrador.
- Un solo envío a la vez (doble toque = un POST).
- Al confirmar se guarda el viaje en curso (`tb-express:active-trip`, en `localStorage` para que lo
  vean otras pestañas y un nuevo escaneo del QR): mientras siga vivo (incluido
  un borrador con el pago pendiente), `/destino` vuelve a ese viaje en lugar de cotizar otro. Sin
  esto, tocar "atrás" desde Mercado Pago dejaba dos viajes pagables.
- Si la respuesta de confirmar se pierde (timeout) o llega `INVALID_TRIP_TRANSITION` /
  `PAYMENT_ALREADY_EXISTS`, se consulta el viaje: si ya quedó confirmado se va a él. Si tampoco se
  puede consultar (resultado incierto), se congela la cotización —no se recotiza ni se cambian
  partida o destino— y se guarda como viaje en curso hasta saberlo.
- Lo que la web no puede cubrir sola (dos pestañas abiertas antes de confirmar, otro dispositivo)
  necesita una regla en el backend: un solo viaje vivo por pasajero.
- "Buscando tu chofer" (`SearchingDriver`): radar animado, tiempo buscando (recordado por pestaña en
  `tb-express:searching-since:{tripId}`), barra de avance hasta el corte del backend
  (`TRIP_SEARCH_TIMEOUT_MINUTES`, 10 min) y un mensaje que cambia según el tiempo; antes era un punto quieto y
  parecía trabada. Respeta `prefers-reduced-motion`. Con cancelar (`reason_code: passenger_cancelled`); sin chofer
  (`no_driver_found`) ofrece volver a pedir. El seguimiento en vivo (socket, mapa del chofer) es
  del ticket siguiente.

## Paso 4: seguimiento en vivo (`/viaje/{tripId}` con chofer)

- **Tiempo real:** Socket.IO con el token exprés en `auth.token`. `ride:join` (sala `ride:<tripId>`)
  se manda en cada `connect` porque las salas se pierden al reconectar. `trip:status_changed` y
  `ride:joined` releen `GET /rides/:id` (REST es la verdad); `driver:location` mueve el auto.
  Con token vencido (`INVALID_TOKEN`) se renueva y reconecta. Respaldo REST cada 15 s conectado y
  8 s sin conexión, y al volver a la pestaña.
- **Estados:** asignado y en camino, llegó, en viaje y finalizado. El **PIN de abordaje** se ve hasta
  que empieza el viaje dentro del panel (`BoardingPinCard`, mismo diseño que la app; antes flotaba sobre el
  mapa y lo tapaba), y **Cancelar** se ofrece solo antes de que arranque (el backend lo permitiría
  en curso con cobro parcial; desde la web no).
- **Ruta y tiempo:** `GET /rides/:id/driver-route` (a la partida y, ya en viaje, al destino) se pide
  al cambiar de tramo, al llegar la primera ubicación y cada 30 s. La ruta por calle (`polyline` o
  `geometry`) se dibuja recortada desde el auto, y el tiempo y la distancia son la parte que falta de
  esa ruta, como en la app. Sin ruta, estimación en línea recta.
- **Auto fluido:** entre ubicaciones (llegan cada ~3 s) el auto se desliza durante 3 s y gira hacia
  donde va (`useAnimatedPosition`, igual que `useAnimatedCoordinate` de la app). Un salto de más de
  1 km (GPS o reconexión) se mueve sin animar.
- **Chofer y auto** (`DriverVehicleRow`, mismo diseño que la app: Figma `Trip/Driver & Vehicle` ·
  Compacto): una fila plana sobre el panel con la foto del vehículo asignado (`vehicle.imageUrl`,
  `image_url` por compatibilidad; solo URLs http(s), `lib/rides/vehicle-image.ts`) y el avatar del chofer
  encima, y al lado patente, modelo · color, nombre y ★ promedio. Sin foto, o si no descarga, queda solo
  el avatar.
- **Chat:** `/trips/:tripId/messages` (respuestas sin sobre `{ data }`) + `chat.join` (sala
  `ride_<tripId>`, con ack). Sin ack o sin socket, polling cada 5 s.
- **SOS / Soporte VIP:** confirmación previa y `POST /rides/:id/sos` con un `clientEventId` (reintentar
  no duplica) y la ubicación solo si el permiso ya estaba dado. Muestra las líneas de WhatsApp de
  soporte (`NEXT_PUBLIC_SUPPORT_WHATSAPP`, números internacionales separados por coma; por defecto
  las dos líneas de atención de la app) y el 911. El backend no expone un contacto propio.
- **Cancelar:** `cancellation-preview` (penalidad y `refund_mode`) antes de `POST /rides/:id/cancel`.
- **Pestaña cerrada:** el viaje en curso queda en `localStorage`; abrir de nuevo el QR (`/`) o el
  paso 3 lleva a ese viaje (`ActiveTripGate`).

## Paso 5: llegada a destino (`/viaje/{tripId}` con el viaje `completed`)

- **Calificación:** 1 a 5 estrellas con comentario opcional (`POST /rides/:id/ratings`). No se pide
  si el detalle ya trae `rating`; un `RATING_ALREADY_EXISTS` se da por hecho.
- **Recibo:** total (`final_fare`, o la estimada) y forma de pago; "Ver" abre el desglose
  (`fare_breakdown`, con el peaje si lo hay), servicio, origen, destino, chofer, vehículo y fecha, con "Comprobante no válido
  como factura".
- **Reclamos y sugerencias:** si el backend tiene `COMPLAINTS_URL` (`complaints_url` del detalle) abre
  ese formulario; si no, se cargan acá y van por `POST /rides/:id/feedback` (hasta 5 por viaje).
- **Creá tu clave (opcional):** `POST /express/convert`. El mail se precarga de `GET /users/me`; si ya
  está verificado (cuenta creada con el código por mail) no se puede cambiar. Misma regla de clave
  que el registro de la app. Después, "Descargar la App" según el sistema operativo:
  `NEXT_PUBLIC_PLAY_STORE_URL` (por defecto `com.transferblack.passenger`) y
  `NEXT_PUBLIC_APP_STORE_URL` (sin valor, en iPhone no se ofrece el link).

## Medios de pago

Efectivo (elegido por defecto), Mercado Pago y **Tarjeta**, en ese orden. Tarjeta va por el mismo checkout de Mercado Pago
(`account_money`; el backend acepta crédito, débito y prepaga ahí): comparte la `Idempotency-Key`
con Mercado Pago, así que alternar entre los dos nunca crea dos pagos.

## Sesión exprés

`lib/session/express-session.ts`: el access token vive solo en memoria y el refresh en
`localStorage`, así la sesión sobrevive a una recarga. La renovación (`POST /auth/refresh`) es una
sola a la vez, también entre pestañas (Web Locks), porque el refresh rota en cada uso.

## A tener en cuenta

- El backend está en Render Free: la primera consulta puede tardar ~1 minuto (timeout de 60 s).
- `Retry-After` no se puede leer por CORS: el tiempo de espera sale de `details.retry_after_seconds`.
