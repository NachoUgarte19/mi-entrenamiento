# Mi entrenamiento

App personal para iPhone y PC. Next.js + TypeScript, Tailwind, componentes basados en shadcn/Radix, Dexie y Supabase. Conserva las tres rutinas proporcionadas y sus indicaciones. El descanso de 90 segundos es un valor inicial editable donde no se indicó uno.

## Ejecutar

Requiere Node.js 20.9 o superior.

```sh
npm install
npm run dev
```

Para probar instalación y uso sin conexión:

```sh
npm run build
npm start
```

Abrir http://localhost:3000. `out/` contiene la aplicación estática. El service worker solo se registra en producción. En iPhone, se necesita un dominio HTTPS para instalarla y usar el almacenamiento sin conexión; la IP local por HTTP no equivale a esa prueba.

## Guardado y alcance

- Sin configuración, funciona en modo dispositivo. Los datos viven en IndexedDB de este navegador; no se sincronizan a otro equipo. Exportar un respaldo JSON desde Cuenta y respaldo.
- Rutinas y ejercicios editables, calendario, sesiones libres, registro de series con kilos/tiempo/repeticiones, RIR/RPE opcionales, temporizador, historial y conteos básicos.
- La sesión guarda una copia de la rutina y ejercicios. Editar la biblioteca no cambia los entrenamientos anteriores.
- Las sesiones en curso se recuperan al abrir. Cada edición se escribe inmediatamente en una transacción local. Se informa si el guardado falla.
- La biblioteca diferencia cargas totales, por mancuerna, lastre añadido y asistencia. Para calistenia sin lastre, indicar 0 en lastre. No se estima peso corporal ni tonelaje.
- Circuitos: los ejercicios comparten etiqueta y se puede alternar con el selector; no hay avance automático por rondas.
- Importación del Excel anual, medidas corporales y gráficos avanzados quedan para la siguiente etapa acordada.

## Activar Supabase

1. Crear un proyecto en Supabase. Ejecutar `supabase/schema.sql` en SQL Editor.
2. Copiar `.env.example` a `.env.local`. Completar `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` con la URL y clave pública del proyecto. Nunca usar la clave service_role.
3. En Authentication, crear el usuario personal con correo confirmado y una contraseña propia. Desactivar nuevos registros públicos. La app solo inicia sesión en cuentas existentes.
4. En Authentication → URL Configuration, configurar la URL de la app y las URLs de redirección permitidas (incluyendo localhost para desarrollo).
5. Reiniciar o reconstruir la app. En Cuenta y respaldo, ingresar correo y contraseña. El acceso sucede dentro de la app instalada: no requiere códigos, redirecciones, SMTP ni modificar plantillas de correo. La contraseña no se guarda por la app; Supabase persiste la sesión en ese navegador o app instalada.
6. Para llevar datos del modo dispositivo a la cuenta, usar “Importar datos guardados sin cuenta”. La pantalla confirma cuántos registros se van a agregar o reemplazar.

Las tablas tienen RLS: cada cuenta solo accede a sus filas. No hace falta un backend con claves privilegiadas. El esquema usa registros JSON validados en la aplicación para conservar versiones y snapshots; el servidor también verifica identidad, tipo y revisión.

### Sincronización

La app usa una cola persistente en IndexedDB. Envía por registro con una revisión esperada y un identificador de mutación. Un reintento de una operación ya confirmada es idempotente. Una edición mientras se envía una versión anterior sigue pendiente. Los borrados son tombstones para no resucitar registros en otro dispositivo.

Si dos dispositivos editaron el mismo registro, ambas versiones se mantienen localmente hasta que se elija una en Cuenta y respaldo. No se fusionan series automáticamente. Sincroniza al guardar, recuperar conexión, volver al primer plano y cada 30 segundos mientras está abierta. No depende de ejecución en segundo plano de iOS. No ofrece edición simultánea de la misma sesión entre pestañas; usar una sola pestaña de registro a la vez.

## Publicar en Vercel

Importar este repositorio en Vercel, elegir Next.js, ejecutar `npm run build` y publicar la salida estática `out`. Configurar las dos variables públicas de Supabase antes de compilar. Se incluye `vercel.json` con salida estática y encabezados del service worker. Después agregar el dominio HTTPS en las redirecciones de Supabase. Requiere una cuenta/proyecto Vercel; no se crea ni despliega automáticamente desde este repositorio.

## Verificación

```sh
npm run typecheck
npm test
npm run build
npm start
```

Las pruebas de navegador usan Playwright con Edge instalado: `node tests/browser.cjs`. Ejecutar contra la aplicación de producción en localhost:3000. Los datos de prueba se guardan solo en contextos aislados del navegador.

Pendiente de validación con servicios reales: creación/invitación de cuenta, RLS y sincronización en dos dispositivos con un proyecto Supabase configurado. También debe verificarse instalación y recuperación de red en un iPhone físico.


## Acceso por invitación

En producción se exige una sesión antes de montar las pantallas de entrenamiento. Cada cuenta tiene su espacio de IndexedDB y las políticas RLS restringen los registros a auth.uid(). Las rutinas iniciales son plantillas independientes, nunca incluyen sesiones de otra cuenta.

Configuración administrativa necesaria (no se modifica desde el navegador):
1. Authentication > Sign In / Providers: desactivar Allow new users to sign up y Allow anonymous sign-ins.
2. Authentication > URL Configuration: Site URL https://mi-entrenamiento-wine.vercel.app y permitir esa misma URL como redirect.
3. Authentication > Users > Invite user: enviar invitación únicamente a la persona elegida. Al abrir el enlace elegirá su contraseña; luego podrá iniciar sesión en el acceso directo del iPhone con correo y contraseña.
4. Los correos a personas externas requieren SMTP propio. Sin SMTP se puede crear manualmente el usuario confirmado desde Users con contraseña temporal compartida en privado; la persona debe cambiarla en Cuenta y respaldo > Cambiar contraseña. Nunca incorporar contraseñas o claves administrativas al repositorio.

La pantalla cerrada no sustituye la configuración de registros en Supabase. Las cuentas que ya existían conservan acceso. No se borran los datos locales previos; su importación continúa siendo una acción manual desde Cuenta y respaldo.

Fuentes: https://supabase.com/docs/guides/auth/general-configuration y https://supabase.com/docs/guides/auth/auth-smtp

## Cardio

Registro manual por cuenta de correr, cinta, caminatas, bicicleta, bici fija, elíptica, remo, natación y otro. Duración obligatoria; distancia en km, RPE y notas opcionales. Ritmo para correr/cinta/caminata y velocidad para bicicleta. El resumen semanal va desde el lunes hasta hoy y respeta el filtro de actividad. Los registros realizados aparecen en el calendario; no incluye GPS ni planificación de cardio.

Para proyectos existentes ejecutar `supabase/cardio-migration.sql` antes de publicar. Mantiene las políticas RLS. Los respaldos incluyen los nuevos registros; los respaldos anteriores siguen siendo compatibles. Actualizar todos los dispositivos antes de usar cardio.

Validación: `npm test`; `TEST_URL=http://localhost:3002 node tests/cardio-browser.cjs` (variable de entorno según shell). La prueba de navegador usa Supabase simulado y no escribe en cuentas reales.

## Detalles de entrenamiento y progreso

- Última sesión compatible por ejercicio: resultados, carga y RIR/RPE. Precarga confirmada de las series pendientes, sin completar automáticamente ni reemplazar las ya realizadas.
- Descanso automático al marcar una serie, desactivable durante la sesión; segundos ajustables (0 desactiva la pausa). Usa hora de finalización para no acumular retrasos del temporizador. No promete alertas del sistema con la app cerrada.
- Progreso: resumen mensual seleccionable (días únicos, fuerza, cardio, minutos y km), gráfico de mejor serie por sesión con tabla accesible y récords de repeticiones/carga. La asistencia considera mejor un valor menor. No mezcla unidades o tipos de carga diferentes.
- Mejores tiempos de cardio por actividad y distancia exacta; no equivale a comparar recorridos o condiciones.
- Cambiar fecha en el calendario ya permite reprogramar planes, preservando sesiones realizadas.
- Nuevas cuentas vacías eligen empezar de cero o copiar plantillas. Cuentas ya inicializadas conservan sus datos. La elección vacía se recuerda por cuenta en el dispositivo; si aún no hay registros sincronizados, otro dispositivo vuelve a ofrecer la elección.

Pruebas adicionales: `node tests/progress-browser.cjs` con TEST_URL configurado; acceso y nube simulados, sin escribir datos reales. `npm test` cubre selección de historial, precarga, métricas y plantillas.

## Carga de entrenamientos realizados

En Calendario, elegir hoy o una fecha anterior y tocar “Cargar entrenamiento realizado”. Permite un entrenamiento Libre, una Clase o una rutina existente, agregar ejercicios de la biblioteca o crearlos, ajustar las series realizadas y cargar repeticiones/tiempo, carga y RIR/RPE opcionales. Se guarda como completado en esa fecha y aparece en historial y progreso, incluso si hay otra sesión en curso. Los planes pendientes de fechas pasadas también ofrecen “Cargar lo realizado”. Cancelar no crea una sesión; los ejercicios nuevos se conservan en la biblioteca. Usa el guardado local y la sincronización existentes, sin migración de base de datos.

Validación: `npm test` y `node tests/recorded-session-browser.cjs` con TEST_URL configurado (Supabase simulado).

## Movilidad y compresiones · 15 min

Plantilla basada en la rutina aportada: 5 min de movilidad articular (muñecas, hombros/CARs, cintura/columna, cadera 90/90 y tobillos knee-to-wall), 7 min de compresiones de L (pike 3 × 8–12, L-sit tuck/una pierna 3 × 10–15 s, straddle 2 × 8–12) y 3 min de flexibilidad (pike, straddle y extensión de hombros, 60 s cada uno). Descanso indicado: 20–30 s; temporizador inicial de 30 s editable. Incluye 11 ejercicios sin carga, 16 series y etiqueta Full body. Las cuentas existentes la agregan desde Rutinas → Agregar rutina de movilidad. Las cuentas que eligen plantillas al empezar la reciben junto con las rutinas previas; elegir empezar de cero sigue dejando la biblioteca vacía. La incorporación es por cuenta, no duplica ni reemplaza registros activos y usa la sincronización habitual.

## Buscar ejercicios y registrar progresiones

En Rutinas, sesiones, carga por calendario y Progreso, escribir el nombre o grupo muscular muestra hasta seis sugerencias y permite filtrar sin recorrer listas largas. La búsqueda ignora mayúsculas y acentos; Enter elige una sugerencia, las flechas recorren resultados y Escape cierra la búsqueda sin cerrar el formulario. Crear un ejercicio desde la búsqueda conserva el nombre escrito y lo agrega al formulario actual.

En cada ejercicio de una sesión, “Variante / progresión de hoy” permite anotar tuck, una pierna, banda, etc. Luego se cargan reps/tiempo y carga; en sesiones en curso se marca cada serie realizada con ✓. En Progreso se busca el ejercicio y se elige la variante para consultar gráficos, récords y la última sesión frente a la anterior. Los valores anteriores y las precargas usan la misma variante, unidad y tipo de carga. Los registros anteriores se conservan como “Sin variante registrada”; los respaldos y la sincronización incluyen el campo opcional sin migración de base de datos. La variante se registra por ejercicio dentro de cada sesión.

Validación: `npm test`, `npm run build`, `node tests/ui-search-browser.cjs` y las pruebas de calendario, progreso y movilidad con TEST_URL configurado. Las pruebas de navegador usan cuentas simuladas; no escriben en cuentas reales.

## Biblioteca de calistenia y reportes del historial

Rutinas → Ejercicios → Completar biblioteca de calistenia incorpora únicamente los ejercicios faltantes. Incluye 53 incorporaciones y los básicos de calistenia existentes: empuje, tirón, core, piernas, anillas y skills (muscle-up, handstand, HSPU, front/back lever, planche, bandera, L/V-sit y otros). Los sinónimos en español e inglés se buscan por nombre y alias. La importación compara IDs y nombres/sinónimos normalizados, respeta las personalizaciones y las eliminaciones previas, es idempotente por cuenta y funciona sin conexión. Las cuentas nuevas que eligen plantillas reciben las incorporaciones; empezar vacío sigue respetándose. Las variantes de un skill se anotan en el campo de progresión, sin crear una entrada por cada tuck/straddle/full.

Progreso → Exportar historial (también desde Cuenta y respaldo) descarga un reporte de análisis JSON o una tabla CSV, con rango de fechas inclusivo según la fecha del entrenamiento. De forma predeterminada exporta sesiones finalizadas y cardio; opcionalmente incluye sesiones en curso. Conserva las copias históricas de ejercicios, variantes, todas las series y sus estados, kilos y tipo de carga, RIR/RPE y notas. Los resúmenes cuentan series realizadas excluyendo ejercicios omitidos. No infiere duración de fuerza a partir de sesiones cargadas retroactivamente. CSV: UTF-8 con BOM, coma como separador, punto decimal, una fila por serie y otra por actividad de cardio; los textos se escapan. JSON: formato mi-entrenamiento-history, versión 1, con metadatos, unidades, resumen, sesiones y cardio. No contiene credenciales ni metadatos de sincronización y no reemplaza el respaldo JSON restaurable, que sigue disponible.

Para compartir con un chat, descargar JSON para analizar y adjuntar el archivo. No se envía automáticamente a servicios de análisis. Verificación: npm test, npm run build y TEST_URL configurado al ejecutar node tests/library-export-browser.cjs.

Referencias para nomenclatura y distinción entre skills estáticos y dinámicos: https://howtocalisthenics.com/en/exercises/ y https://calisthenicsassociation.org/lessons/skill-acquisition-programming. Las notas de biblioteca describen el registro; no agregan una prescripción de series ni una rutina de entrenamiento.
