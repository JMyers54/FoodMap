# FoodMap

## Rutas y búsqueda (Fase 2)

- `walk` y `bike` usan las instancias OSRM de FOSSGIS (`routed-foot` / `routed-bike`); `car` usa
  el demo público. Se pueden apuntar a servidores propios con `OSRM_BASE_URL`, `OSRM_WALK_URL`,
  `OSRM_BIKE_URL` y `OSRM_CAR_URL` en `.env.local`.
- La búsqueda por nombre (`search.places`) busca **primero en la BD propia** y después complementa
  con Nominatim desde el servidor (máximo 1 req/s, caché de 5 minutos); la interfaz espera 400 ms
  de pausa antes de consultar. El alcance está acotado a **solo Caicedonia** (la BD solo tiene ese
  municipio; Nominatim usa `viewbox=-75.872,4.381,-75.781,4.290`, `bounded=1` y
  `countrycodes=co`) y la lista de restaurantes usa un radio fijo de 300 m.

## Sincronización de restaurantes (F1-05)

Overpass se consulta **solo desde el servidor**. La sincronización de Caicedonia se ejecuta:

- **Manual:** `npm run sync:overpass` (usa `DATABASE_URL` de `.env.local`).
- **Programada:** Vercel Cron, una vez al día (`0 3 * * *` UTC → `/api/cron/sync-overpass`). Los
  cron están disponibles en **todos los planes**; en Hobby se limitan a una ejecución diaria y
  Vercel puede dispararlos en cualquier minuto de la hora 03 (precisión ±59 min).
  El endpoint exige `Authorization: Bearer $CRON_SECRET`; Vercel envía ese header automáticamente
  cuando `CRON_SECRET` existe como variable de **Production** en el proyecto (no basta con
  `.env.local`). Cada deployment captura su copia del secreto: si se cambia, hay que redeployar.
  Vercel no reintenta una invocación fallida; revisa los logs en *Schedules → Cron Jobs*.
  El handler declara `maxDuration = 300` (el máximo de Hobby): una pasada real tardó ~69 s,
  así que el límite anterior de 60 s habría devuelto 504.

Ambas rutas comparten un *lock advisory* para no solapar pasadas. El `upsert` es por `osm_id`,
así que repetir no duplica restaurantes; los que desaparecen de OSM se ignoran, no se borran.

