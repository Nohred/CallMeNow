# Spec: App de horarios para pareja a distancia (MX ↔ NL)

Dec 1, 2026 · @Ulises Calderon

## Resumen y objetivo

Una web app privada (PWA), con interfaz en inglés, para dos personas: cada una pinta su semana tipo, la app muestra en la hora de cada quien los huecos donde los dos están libres, y la pareja aparta llamadas con recordatorio. A futuro, los horarios también se podrán ajustar hablando o escribiendo en lenguaje natural.

**Usuarios:** exactamente 2 (tú en México, tu pareja en Países Bajos). No hay registro público.

**Principios:**

- **En inglés:** toda la interfaz, textos y mensajes de error en inglés.
- **Rápida de llenar:** marcar la semana tipo toma menos de 2 minutos; después solo se ajustan excepciones.
- **Siempre en tu hora:** cada quien ve todo en su zona horaria; la conversión nunca se hace a mano.
- **Privada por diseño:** solo ustedes dos pueden ver los datos; se guarda lo mínimo.
- **Barata o gratis:** cabe en planes gratuitos; sin tiendas de apps (se instala desde el navegador).
- **Lista para un asistente:** cada acción vive en una función con entrada tipada, que la interfaz usa hoy y un modelo de lenguaje podrá usar mañana.

## Alcance funcional

La v1 resuelve el problema real (llamarse seguido) con 5 funciones; todo lo demás espera a que la v1 se use al menos 2 semanas.

### MVP (v1) — terminada

| # | Función | Historia de usuario |
| --- | --- | --- |
| 1 | Emparejamiento | Como usuario, entro con mi correo y me uno a la pareja con un código de invitación de un solo uso. |
| 2 | Semana tipo | Como usuario, pinto en una cuadrícula de 7 días × bloques de 1 hora si estoy ocupado o dormido; lo que no pinto cuenta como libre. |
| 3 | Excepciones | Como usuario, marco un día o rango concreto distinto a mi semana tipo (viaje, examen, fiesta). |
| 4 | Vista de traslape | Como usuario, veo los próximos 7–14 días con los huecos en común resaltados, en mi hora y con la hora de mi pareja al lado. |
| 5 | Llamadas fijas | Como usuario, aparto un hueco como llamada (única o semanal), y ambos la recibimos en el calendario del teléfono con alarma. |

### Después (v2+), en orden sugerido

- **Asistente por voz y texto:** dictar "I work Monday to Friday 9 to 6, and this Saturday I'm busy until 3" y que los horarios se acomoden solos, con vista previa y confirmación.
- Notificaciones push propias de la app ("your call starts in 15 min").
- Estado rápido: "free now" / "do not disturb" visible para la otra persona.
- Reloj doble en la pantalla de inicio y cuenta regresiva para la próxima visita.
- Sincronizar con Google Calendar para marcar ocupado automáticamente.
- Dejar una nota en la llamada, para recordar temas pendientes.

### Fuera de alcance

- Videollamadas dentro de la app (se usa WhatsApp, FaceTime, etc.).
- Más de 2 usuarios, app en tiendas, chat.

## Modelo de zonas horarias

La regla central: **cada quien guarda su disponibilidad en su hora local y con su zona IANA; la app calcula fechas reales en UTC y solo al final las muestra en la hora de quien mira.** Nunca se guarda una diferencia fija como "+7 h".

Por qué importa: México (America/Mexico\_City) ya no cambia de horario desde 2022, pero Países Bajos (Europe/Amsterdam) sí. La diferencia es de **7 h** en invierno y de **8 h** entre el último domingo de marzo y el último domingo de octubre (en 2027: 28 de marzo y 31 de octubre).

| Tu hora (MX) | Su hora, invierno (NL) | Su hora, verano (NL) |
| --- | --- | --- |
| 07:00 | 14:00 | 15:00 |
| 13:00 | 20:00 | 21:00 |
| 16:00 | 23:00 | 00:00 (día siguiente) |

### Cómo se calcula el traslape

1. Cada regla de la semana tipo se guarda como `día de la semana + minuto de inicio + minuto de fin + estado`, en la zona de su dueño.
2. Para un rango de fechas (p. ej. los próximos 14 días), se expanden las reglas de cada persona a intervalos concretos en UTC usando su zona; aquí el horario de verano se aplica solo.
3. Se aplican las excepciones por fecha encima de la semana tipo.
4. Se intersectan los intervalos "libre" de ambos; se descartan huecos menores a la duración mínima (p. ej. 30 min).
5. Se muestra cada hueco en la hora del que mira, con la hora del otro como etiqueta secundaria.

### Casos borde que la app debe probar

- Bloques que cruzan la medianoche (dormir de 23:00 a 07:00).
- Un hueco que es lunes para ti y martes para tu pareja.
- Los dos fines de semana de cambio de horario en NL, incluida la hora que "no existe" o se repite.
- Que uno viaje y cambie de zona: la zona es un ajuste editable del perfil.

**Librería:** Luxon o date-fns-tz para convertir zonas (o la API Temporal con polyfill). Nada de sumar horas a mano.

## Stack técnico y hosting

Recomendación: **Next.js + TypeScript en Vercel, con Supabase para base de datos y login.** Para 2 usuarios cuesta $0 al mes, y Claude Code conoce muy bien este stack.

&#91;embedded content: arquitectura · 2 teléfonos, Vercel, Supabase, calendario\]

El navegador nunca habla directo con datos ajenos: cada consulta a Supabase pasa por las reglas RLS, y los recordatorios los da el calendario del propio teléfono.

| Capa | Elección | Por qué | Ojo con |
| --- | --- | --- | --- |
| Frontend | Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui | Componentes listos y accesibles; fácil de hacer responsive para celular | Mantenerlo simple: casi todo puede ser del lado del cliente |
| Instalable | PWA (manifest + service worker) | Se agrega a la pantalla de inicio en iPhone y Android sin tiendas | En iPhone, las notificaciones push solo funcionan con la PWA instalada |
| Base de datos + login | [Supabase](https://supabase.com/pricing) Free: Postgres, Auth, Row Level Security | Seguridad a nivel de fila integrada; 500 MB sobra | [Pausa el proyecto tras 1 semana sin actividad](https://supabase.com/docs/guides/platform/free-project-pausing) → se evita con el ping diario |
| Hosting | [Vercel Hobby](https://vercel.com/docs/cron-jobs/usage-and-pricing) | Deploy automático en cada push a GitHub; HTTPS incluido; subdominio .vercel.app gratis | Cron solo 1 vez al día y con margen de una hora: sirve para el ping, no para recordatorios exactos |
| Recordatorios v1 | Evento de calendario (.ics) con alarma, por llamada | El teléfono avisa puntual; cero infraestructura extra | Si cambian una llamada hay que reenviar el evento (o usar una URL de suscripción) |
| Recordatorios v2 | Web Push + Supabase Cron (pg\_cron) + Edge Function | Aviso propio de la app minutos antes | Verificar límites del plan gratuito antes de construir |
| Zonas horarias | Luxon o date-fns-tz | Maneja horario de verano por zona IANA | Pruebas automáticas para los casos borde |

**Alternativa considerada:** Neon (Postgres que se "duerme" y despierta solo) + Auth.js. Evita la pausa de Supabase pero suma piezas y no trae seguridad por fila integrada; no vale la pena para 2 usuarios.

## Modelo de datos

Seis tablas en Postgres; todas las filas cuelgan de una `couple` para que la seguridad por fila sea una sola regla: "solo miembros de esta pareja".

| Tabla | Campos principales | Notas |
| --- | --- | --- |
| `profiles` | `id` (= usuario de Auth), `display_name`, `timezone` (IANA, p. ej. `Europe/Amsterdam`), `couple_id` | La zona se edita si alguien viaja |
| `couples` | `id`, `created_at`, `name` | Máximo 2 miembros, forzado en base de datos |
| `invites` | `code` (aleatorio, 128 bits), `couple_id`, `expires_at`, `used_at` | Un solo uso; expira en 24 h |
| `availability_rules` | `id`, `user_id`, `weekday` (0–6), `start_min`, `end_min` (0–1440), `status` (`busy` / `sleep` / `free`) | Hora local del dueño; sin fechas |
| `availability_overrides` | `id`, `user_id`, `date` (local), `start_min`, `end_min`, `status`, `note` | Excepciones por fecha concreta |
| `calls` | `id`, `couple_id`, `starts_at` (timestamptz, UTC), `duration_min`, `recurrence` (`none` / `weekly`), `created_by`, `status` | Las llamadas sí se guardan en UTC: son un momento real |

Dos tipos de tiempo a propósito: la **disponibilidad** es hora local que se repite ("lunes 9:00 en mi zona"), y una **llamada** es un instante fijo en UTC.

## Seguridad y privacidad

El riesgo principal no es un hacker sofisticado sino un error de configuración que deje los horarios visibles; por eso la defensa vive en la base de datos (RLS) y no solo en el frontend.

### Reglas obligatorias

- [ ] **Row Level Security activado en todas las tablas**, sin excepción. Política: un usuario lee y escribe solo filas de su propia `couple_id`; solo edita sus propias reglas de disponibilidad.
- [ ] **Registro cerrado:** desactivar el signup público en Supabase Auth o restringirlo a una lista de 2 correos. Unirse a la pareja solo con código de invitación de un solo uso.
- [ ] **Login sin contraseña:** enlace mágico por correo o Google. Nada de contraseñas propias que guardar.
- [ ] **Secretos fuera del código:** la `service_role` key de Supabase nunca llega al navegador ni al repo; solo variables de entorno en Vercel. Archivo `.env.local` en `.gitignore`.
- [ ] **Límite de 2 miembros** por pareja forzado con un trigger o constraint en Postgres.
- [ ] **Validación de entradas** con Zod en cliente y servidor (minutos 0–1440, zona IANA válida, notas con longitud máxima).
- [ ] **Cabeceras de seguridad** en Next.js: Content-Security-Policy, `X-Frame-Options`, `Referrer-Policy`.
- [ ] **Pruebas de RLS:** un test que intente leer datos de otra pareja con un tercer usuario y falle.
- [ ] **Repositorio público** (decidido): nunca secretos ni correos reales en el código (seed.sql solo con correos de prueba), secret scanning y push protection activados en GitHub, y autenticación en dos pasos en GitHub, Vercel y Supabase.

### Privacidad

- Se guarda solo nombre visible, correo, zona horaria y bloques de horario. Sin ubicación ni contactos.
- La URL de suscripción al calendario (.ics) lleva un token largo y revocable, porque cualquiera con el enlace ve las llamadas.
- Botón de "borrar mi cuenta y datos".

## Configuración de Claude Code

Estos plugins del marketplace oficial `claude-plugins-official` cubren diseño, documentación actualizada, pruebas en navegador, seguridad e integración con Supabase y Vercel. Se instalan con `/plugin install <nombre>@claude-plugins-official`.

| Plugin | Para qué lo usamos | Prioridad |
| --- | --- | --- |
| [frontend-design](https://claude.com/marketplace/plugins/frontend-design) | Que la cuadrícula y la vista de huecos tengan un diseño propio, no genérico | Esencial |
| [security-guidance](https://code.claude.com/docs/en/security-guidance) | Claude revisa sus propios cambios buscando vulnerabilidades (XSS, inyección) y los corrige en la misma sesión | Esencial |
| context7 | Documentación actualizada por versión de Next.js, Supabase y Luxon, para no usar APIs viejas | Esencial |
| playwright | Claude abre la app en un navegador, la prueba y ve cómo se ve en celular | Esencial |
| feature-dev | Flujo guiado para construir cada función: explorar, diseñar, implementar, revisar | Recomendado |
| code-review | Revisión con agentes especializados antes de fusionar cambios | Recomendado |
| supabase, vercel | Conectores para crear tablas, revisar políticas RLS y ver deploys desde Claude Code | Opcional |

Instalar con `--scope project` los plugins de seguridad y revisión, para que queden en `.claude/settings.json` del repo. Si algún día usas Claude Code en la web, los plugins instalados solo en tu usuario no se cargan allá.

### CLAUDE.md del proyecto (raíz del repo)

```markdown
# Couple Schedules
Private app for 2 users (Mexico and the Netherlands). Full spec in SPEC.md.

## Stack
Next.js App Router + strict TypeScript + Tailwind + shadcn/ui, Supabase (Postgres, Auth, RLS), Vercel. Dates with Luxon. Validation with Zod. Tests: Vitest + Playwright.

## Rules
- All UI text in English.
- Availability = local wall-clock time + owner's IANA zone. Calls = timestamptz in UTC. Never add hour offsets by hand.
- All business logic lives in src/domain/ as pure functions with Zod input/output schemas (.describe() on every field). UI and server actions only call domain functions. These will later become LLM tools.
- Every write function supports dryRun and returns a structured result + a human-readable summary.
- Every table has RLS and a test for it. The service_role key never reaches the client.
- Mobile first: verify at 390 px width with Playwright.
- DST edge cases for Europe/Amsterdam are mandatory tests.

## Commands
pnpm dev | pnpm test | pnpm lint | pnpm e2e | supabase db reset
```

### Flujo de trabajo sugerido

1. Exportar este documento como Markdown y guardarlo como `SPEC.md` en el repo.
2. Empezar cada fase en **modo plan** (Shift+Tab): Claude propone el plan, tú lo apruebas.
3. Una función por sesión; al terminar, pruebas + revisión + commit.
4. Pedirle a Claude que verifique en el navegador con Playwright antes de dar algo por terminado.

## Preparada para el asistente de voz

Lo que describes es un modelo con **herramientas (function calling)**, no un RAG: el modelo no necesita buscar documentos, sino llamar funciones como `setWeeklyAvailability`. Para que eso sea fácil después, desde hoy toda la lógica vive en una capa de dominio que la interfaz usa igual que lo hará el modelo.

Flujo futuro: audio → voz a texto → modelo con herramientas → vista previa de cambios → el usuario confirma → se aplican.

### Reglas para la capa de dominio (desde la fase 1)

- **Una carpeta `src/domain/`** con funciones puras de TypeScript, sin React ni código de interfaz. La UI, las Server Actions y el futuro asistente llaman a las mismas funciones.
- **Cada función tiene esquema Zod de entrada y salida**, con nombres claros y `.describe()` en cada campo. Zod los convierte a JSON Schema, que es el formato que piden los modelos para definir herramientas.
- **Entradas en el idioma de las personas:** días de la semana, horas locales ("09:00") y zona IANA, no timestamps en UTC. Así el modelo traduce "Monday 9 to 6" sin hacer cuentas.
- **Operaciones de alto nivel y atómicas:** `setWeeklyAvailability`, `addAvailabilityOverride`, `clearAvailability`, `findCommonFreeSlots`, `scheduleCall`, `rescheduleCall`, `cancelCall`, `listUpcomingCalls`.
- **Modo vista previa (`dryRun`):** cada función que escribe puede devolver el cambio propuesto sin guardarlo. La UI lo usa para "preview"; el asistente, para pedir confirmación.
- **Resultados estructurados + resumen legible** (`summary: "Set Mon–Fri 09:00–18:00 as busy"`), útil para la UI y para que el modelo responda.
- **Siempre como el usuario autenticado:** las funciones reciben la sesión del usuario, así que RLS aplica igual al asistente. El modelo nunca usa la `service_role` key.
- **Registro de cambios:** tabla `change_log` (`user_id`, `action`, `input`, `source`: `ui` o `assistant`, `created_at`) para poder deshacer lo que haga el asistente.

## Plan de construcción y decisiones pendientes

Cinco fases cortas; la app es usable al terminar la fase 3, y conviene que la usen dos semanas antes de la fase 5.

1. **Base:** repo privado, Next.js + Tailwind + shadcn/ui, proyecto Supabase, capa de dominio con esquemas Zod, deploy en Vercel, CLAUDE.md.
2. **Cuentas y pareja:** login, perfil con zona horaria, invitación de un solo uso, RLS con sus pruebas.
3. **Semana tipo + traslape:** cuadrícula para pintar, cálculo de huecos con pruebas de horario de verano, vista de 14 días en la hora de cada quien.
4. **Llamadas:** apartar un hueco, repetir semanal, evento .ics con alarma y URL de suscripción. Ping diario para que Supabase no se pause.
5. **Mejoras:** excepciones por fecha, PWA instalable; después push.
6. **Asistente (futuro):** voz a texto, modelo con herramientas sobre la capa de dominio, vista previa y confirmación.

### Estado

**v1 terminada (diciembre 2026):** las 5 funciones del MVP están construidas (emparejamiento, semana tipo, excepciones, vista de traslape, llamadas con .ics y suscripción) más la PWA instalable. Detalles y desviaciones en CLAUDE.md ("Decisions & deviations (v1)"). Siguiente paso: usarla dos semanas antes de la v2.

### Decisiones pendientes

- [x] Bloques de **60 minutos** en la cuadrícula (la capa de dominio sigue en minutos).
- [x] Login decidido: código de 6 dígitos por correo, enviado con Resend como SMTP de Supabase.
- [x] Dominio decidido: la app en callmenow.nohred.com (servida por Vercel) y los correos desde no-reply@mail.nohred.com (Resend), con DNS en Cloudflare.
- [x] Llamadas semanales: se mueven o cancelan como serie completa; saltar una semana queda para v2.
- [ ] ¿Qué otras funciones tenías en mente? Se acomodan en la lista de v2.

Ya decidido: interfaz en inglés; sin metas de llamadas.

## Fuentes

- [Supabase: precios y límites del plan Free](https://supabase.com/pricing)
- [Supabase: pausa de proyectos gratuitos](https://supabase.com/docs/guides/platform/free-project-pausing)
- [Vercel: uso y precios de cron jobs](https://vercel.com/docs/cron-jobs/usage-and-pricing)
- [Claude Code: plugin security-guidance](https://code.claude.com/docs/en/security-guidance)
- [Plugin frontend-design](https://claude.com/marketplace/plugins/frontend-design)
