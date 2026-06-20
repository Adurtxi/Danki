# Plan de desarrollo - Anki Web (React + TS + Bun + json-server)

Este documento define el plan de trabajo para construir una web estilo Anki, y sera la guia que seguiremos para ejecutar el desarrollo fase a fase.

## 1) Objetivo del producto

Construir una aplicacion web para estudio de traducciones (palabras y frases) que permita:

- Importar Excel con columnas idioma 1 / idioma 2.
- Gestionar tarjetas por categoria y etiquetas.
- Marcar estado de aprendizaje (`new`, `learning`, `review`, `mastered`).
- Ejecutar sesiones de repaso con logica de repeticion espaciada.
- Filtrar por categoria/estado/tipo y buscar texto.
- Visualizar estadisticas de progreso y rendimiento.

## 2) Stack tecnico obligatorio

- Frontend: React + TypeScript.
- Runtime/tooling: Bun.
- Routing: React Router.
- UI: MUI Material.
- Data fetching/cache: React Query.
- Estado global UI/sesion: Zustand.
- Validacion: Zod.
- Formularios: React Hook Form.
- Graficos: Recharts.
- Backend: json-server (sin Next.js).

## 3) Principios de implementacion

- Entregas incrementales por fase (sin saltar pasos).
- Cada fase cierra con criterios de aceptacion verificables.
- Mantener logica de dominio aislada (scheduler, import parser, stats).
- Evitar deuda tecnica temprana: tipos, validaciones y estructura clara desde el inicio.

## 4) Estructura de proyecto objetivo

```
anki/
  README.md
  package.json
  bun.lockb
  tsconfig.json
  vite.config.ts
  db.json
  public/
  src/
    app/
      providers/
      router/
    shared/
      api/
      lib/
      ui/
      types/
    features/
      dashboard/
      study/
      cards/
      categories/
      import/
      stats/
      settings/
    store/
```

## 5) Modelo de datos (json-server)

Recursos principales en `db.json`:

- `categories`
  - `id`, `name`, `color`, `description`, `createdAt`
- `cards`
  - `id`, `type` (`word|phrase`), `lang1Text`, `lang2Text`, `categoryId`, `tags[]`, `status`, `notes`, `source`, `createdAt`, `updatedAt`
- `schedules`
  - `id`, `cardId`, `dueAt`, `intervalDays`, `easeFactor`, `repetition`, `lapses`, `lastReviewedAt`
- `reviews`
  - `id`, `cardId`, `result` (`again|hard|good|easy`), `responseTimeMs`, `reviewedAt`
- `imports`
  - `id`, `fileName`, `importedAt`, `totalRows`, `validRows`, `errorRows`
- `settings`
  - `id`, `dailyNewLimit`, `dailyReviewLimit`, `studyOrder`, `defaultDirection`

## 6) Plan por fases

### Fase 0 - Setup del proyecto

Objetivo:
Dejar base tecnica lista para desarrollar features.

Tareas:

- Inicializar proyecto React + TS con Bun.
- Instalar y configurar: React Router, MUI, React Query, Zustand, Zod, RHF, Recharts.
- Configurar `json-server` y crear `db.json` semilla.
- Definir estructura de carpetas y aliases de imports.
- Configurar lint/format basico y scripts de ejecucion.

Criterios de aceptacion:

- `bun run dev` inicia frontend sin errores.
- `bun run api` levanta json-server en puerto acordado.
- Frontend puede consultar endpoint de prueba del backend.

---

### Fase 1 - Dominio base (Categorias + Tarjetas)

Objetivo:
Tener CRUD funcional de categorias y tarjetas.

Tareas:

- CRUD de categorias.
- CRUD de tarjetas (palabra/frase).
- Listado de tarjetas con tabla o grid.
- Integrar formularios con RHF + Zod.
- Integrar React Query para lectura/escritura.

Criterios de aceptacion:

- Se crean, editan y eliminan categorias.
- Se crean, editan y eliminan tarjetas con validacion.
- Listado refleja cambios en tiempo real tras mutaciones.

---

### Fase 2 - Filtros, buscador y estados

Objetivo:
Permitir navegar gran volumen de tarjetas eficientemente.

Tareas:

- Filtros por categoria, tipo y estado.
- Buscador por texto en idioma 1 / idioma 2.
- Estado global de filtros en Zustand.
- Persistencia opcional de filtros en localStorage.

Criterios de aceptacion:

- Se puede filtrar por cualquier combinacion de criterios.
- Busqueda responde correctamente y mantiene UX fluida.

---

### Fase 3 - Importador Excel (palabras y frases)

Objetivo:
Cargar datos en lote desde Excel con validacion y preview.

Tareas:

- Subida de archivo `.xlsx`.
- Parseo de hojas `words` y `phrases`.
- Validacion fila por fila con Zod.
- Vista previa de filas validas y errores.
- Importacion final a `categories` + `cards` evitando duplicados.
- Registro de evento en `imports`.

Criterios de aceptacion:

- Archivo valido se importa completo.
- Archivo con errores muestra detalle por fila sin romper flujo.
- No se crean duplicados exactos (`type + lang1 + lang2 + category`).

#### Formato de Excel para importacion

Usa un archivo `.xlsx` o `.xls` con una o ambas hojas:

- `words`
- `phrases`

Cada fila de estas hojas representa una tarjeta.

Columnas obligatorias por fila:

- `category` (tambien acepta `categoria`)
- `lang1` (tambien acepta `idioma1`, `word1`, `texto1`, `source`)
- `lang2` (tambien acepta `idioma2`, `word2`, `texto2`, `target`)

Columnas opcionales:

- `lang3` (tambien acepta `idioma3`, `word3`, `texto3`)
- `subcategories` (tambien acepta `subcategory`, `subcategoria`, `subcategorias`)
- `tags` (tambien acepta `etiquetas`)
- `notes` (tambien acepta `nota`, `notas`)
- `hint` (tambien acepta `ayuda`, `descripcioncorta`, `shortdescription`)
- `explanation` (tambien acepta `explicacion`, `descripcionlarga`, `longdescription`)
- `variants` (tambien acepta `variantes`)

Separadores soportados:

- `subcategories`: coma (`,`) o punto y coma (`;`)
- `variants`: coma (`,`) o punto y coma (`;`)
- `tags`: coma (`,`)

Ejemplo de cabeceras recomendadas:

```text
category | subcategories | lang1 | lang2 | lang3 | tags | notes | hint | explanation | variants
```

Ejemplo de fila:

```text
Verbos | pasado; irregular | hablar | to speak | sprechen | basico,frecuente | verbo comun | accion de comunicarse | usado en presente y pasado | hablo; hablando
```

Notas de comportamiento:

- Si la categoria no existe, se crea automaticamente.
- Si `lang3` no viene, se guarda vacio.
- Si una hoja no existe, simplemente se ignora.

---

### Fase 4 - Motor de repaso (logica tipo Anki)

Objetivo:
Implementar sesiones de estudio con repeticion espaciada.

Tareas:

- Pantalla de estudio (`/study`) con flip de tarjeta.
- Respuestas: `again`, `hard`, `good`, `easy`.
- Implementar scheduler (SM-2 simplificado) en modulo aislado.
- Actualizar `schedules`, `reviews` y estado de tarjeta.
- Cola diaria: primero `due`, luego nuevas hasta limite.

Criterios de aceptacion:

- Tras cada respuesta cambia correctamente el proximo `dueAt`.
- Se guarda historial de reviews.
- La sesion diaria respeta limites configurados.

---

### Fase 5 - Dashboard y estadisticas

Objetivo:
Mostrar progreso y rendimiento de aprendizaje.

Tareas:

- KPIs: pendientes hoy, revisadas hoy, nuevas hoy.
- Graficos con Recharts:
  - Revisiones por dia.
  - Distribucion por estado.
  - Progreso por categoria.
  - Tasa de acierto (`good+easy` / total).
- Filtros temporales (7/30 dias).

Criterios de aceptacion:

- Dashboard muestra datos consistentes con reviews reales.
- Graficos responden a filtros de tiempo.

---

### Fase 6 - Ajustes, UX y endurecimiento

Objetivo:
Mejorar usabilidad, estabilidad y calidad final.

Tareas:

- Atajos de teclado en estudio (1-4 respuestas, espacio para flip).
- Manejo de errores y estados de carga vacios.
- Mejoras responsive (movil/tablet/desktop).
- Tests unitarios de scheduler y parser de import.
- Revisión de accesibilidad basica.

Criterios de aceptacion:

- Flujos principales operan sin bloqueos ni errores evidentes.
- Tests de modulos criticos pasan.

## 7) Orden de ejecucion operativo

Secuencia obligatoria:

1. Fase 0
2. Fase 1
3. Fase 2
4. Fase 3
5. Fase 4
6. Fase 5
7. Fase 6

Regla de avance:
No se comienza una fase nueva sin cerrar criterios de aceptacion de la anterior.

## 8) Definicion de terminado (MVP)

El MVP se considera terminado cuando:

- Se puede importar Excel de palabras y frases.
- Se pueden categorizar y gestionar tarjetas.
- Existe sesion de estudio con scheduling funcional.
- Hay buscador y filtros por categoria/estado.
- Hay estadisticas principales disponibles.
- App corre en local con Bun + json-server sin Next.js.

## 9) Comandos del proyecto

- `bun run dev` -> frontend
- `bun run api` -> json-server
- `bun run dev:all` -> frontend + api en paralelo
- `bun run build` -> build produccion

## 10) Como vamos a trabajar desde ahora

En cada siguiente iteracion ejecutaremos:

1. Objetivo de fase.
2. Implementacion de tareas.
3. Verificacion contra criterios de aceptacion.
4. Resumen de cambios y siguiente fase propuesta.

---

## 11) Estado actual

Fase 0 iniciada e implementada a nivel de codigo:

- Base React + TS + Vite creada.
- Dependencias y scripts definidos en `package.json`.
- `json-server` configurado con `db.json` semilla.
- Router, providers (MUI + React Query), store Zustand y endpoint de prueba conectados.
- Alias `@/*` y estructura de carpetas principal listos.

Pendiente para cerrar validacion final en entorno:

1. Ejecutar `bun install`.
2. Ejecutar `bun run api`.
3. Ejecutar `bun run dev`.
4. Confirmar carga de `/dashboard` y lectura de settings desde API.

Fase 1 implementada a nivel de codigo:

- CRUD de categorias con formulario (RHF + Zod), tabla y acciones editar/eliminar.
- CRUD de tarjetas con formulario (RHF + Zod), tabla y acciones editar/eliminar.
- Integracion completa con React Query para queries/mutations e invalidacion de cache.
- Rutas de navegacion listas: dashboard, categories y cards.

Pendiente para cierre de validacion en entorno:

1. Ejecutar frontend + api.
2. Probar crear/editar/eliminar categorias.
3. Probar crear/editar/eliminar tarjetas.

Fase 2 implementada a nivel de codigo:

- Filtros en tarjetas por categoria, tipo y estado.
- Buscador por texto (idioma 1, idioma 2 y etiquetas).
- Estado global de filtros en Zustand con persistencia local.
- Feedback de resultados y accion de limpiar filtros.

Pendiente para cierre de validacion en entorno:

1. Probar combinaciones de filtros en `/cards`.
2. Confirmar persistencia de filtros tras recargar.

Fase 3 implementada a nivel de codigo:

- Nueva pagina de importacion Excel en `/import`.
- Parseo de hojas `words` y `phrases` con columnas `category`, `lang1`, `lang2`, `tags`, `notes`.
- Validacion por fila con Zod y tabla de preview + tabla de errores.
- Importacion de filas validas con:
  - creacion automatica de categorias faltantes,
  - creacion de tarjetas con `source=import`,
  - deduplicacion por `type + category + lang1 + lang2`.
- Registro de cada importacion en recurso `imports`.

Pendiente para cierre de validacion en entorno:

1. Probar carga de archivo `.xlsx` con hojas `words` y `phrases`.
2. Confirmar preview de filas validas/errores.
3. Ejecutar importacion y verificar alta en `cards`, `categories` e `imports`.

Fase 4 implementada a nivel de codigo:

- Nueva pagina de estudio en `/study` con flujo de tarjeta (pregunta -> mostrar respuesta).
- Respuestas `again`, `hard`, `good`, `easy` con persistencia en `reviews`.
- Motor de scheduling SM-2 simplificado en modulo aislado.
- Actualizacion de `schedules` (upsert), estado de tarjeta y tiempo de respuesta.
- Construccion de cola diaria con limites de `settings`:
  - due cards hasta `dailyReviewLimit`,
  - nuevas hasta `dailyNewLimit`,
  - orden `dueFirst` o `mixed`.

Pendiente para cierre de validacion en entorno:

1. Probar sesion real en `/study`.
2. Confirmar escritura en `reviews` y `schedules` tras responder.
3. Validar que `dailyNewLimit` y `dailyReviewLimit` se respetan.

Fase 5 implementada a nivel de codigo:

- Dashboard renovado con KPIs diarios y grafico de revisiones (7 dias).
- Nueva pagina `/stats` con filtro temporal 7/30 dias.
- Graficos en Recharts:
  - revisiones por dia,
  - distribucion por estado,
  - progreso por categoria.
- KPI de accuracy calculado sobre ventana temporal seleccionada.
- Capa de datos de estadisticas y modulo de agregacion reutilizable.

Pendiente para cierre de validacion en entorno:

1. Verificar `/dashboard` y `/stats` con datos reales.
2. Confirmar valores de KPIs frente a `db.json`.
3. Probar alternancia 7/30 dias en estadisticas.

Fase 6 implementada a nivel de codigo:

- Atajos de teclado en estudio:
  - espacio para mostrar respuesta,
  - 1/2/3/4 para again/hard/good/easy.
- Mejoras de UX en estudio con feedback de error de guardado.
- Parser de importacion refactorizado para pruebas unitarias.
- Tests unitarios agregados:
  - scheduler,
  - parser de importacion Excel.
- Script de test agregado en `package.json` (`bun run test`).

Pendiente para cierre de validacion en entorno:

1. Ejecutar `bun run test` y confirmar tests en verde.
2. Probar atajos de teclado en `/study`.
3. Validar experiencia responsive en movil/tablet.

Estado del roadmap:

- Fases 0 a 6: implementadas a nivel de codigo.

## 12) Checklist final de demo (QA manual)

Objetivo:
Validar rapidamente que el MVP funciona de punta a punta antes de enseñar la demo.

Arranque local:

1. `bun install`
2. `bun run api`
3. `bun run dev`
4. (Opcional) `bun run test`
5. (Opcional) `bun run build`

Checklist funcional:

1. Navegacion
  - Abrir `/dashboard`, `/study`, `/categories`, `/cards`, `/import`, `/stats`.
  - Confirmar que no hay pantallas en blanco ni errores visibles.

2. CRUD categorias
  - Crear categoria nueva.
  - Editar nombre/color.
  - Eliminar categoria.

3. CRUD tarjetas
  - Crear palabra y frase.
  - Editar estado/tags/notas.
  - Eliminar tarjeta.

4. Filtros y buscador
  - Buscar por idioma 1/2.
  - Filtrar por categoria/tipo/estado.
  - Recargar pagina y confirmar persistencia de filtros.

5. Importacion Excel
  - Cargar archivo con hojas `words` y `phrases`.
  - Ver preview de filas validas.
  - Ver tabla de errores cuando aplique.
  - Importar y verificar nuevos registros en `cards`, `categories`, `imports`.

6. Estudio y scheduler
  - Entrar a `/study` y mostrar respuesta.
  - Responder con botones y atajos (espacio, 1, 2, 3, 4).
  - Verificar inserciones en `reviews` y actualizaciones en `schedules`.

7. Estadisticas
  - Revisar KPIs en dashboard.
  - Abrir `/stats` y alternar 7/30 dias.
  - Confirmar coherencia de graficos contra `db.json`.

Checklist UX:

1. Probar en anchos aproximados 390px, 768px y 1280px.
2. Confirmar que tablas y botones siguen siendo usables.
3. Confirmar estados vacios y mensajes de error visibles.

Resultado esperado de cierre:

- Si todo el checklist pasa, el MVP queda listo para demo.
