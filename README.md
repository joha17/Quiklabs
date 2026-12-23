# Laboratorio virtual · Práctica 2 — Clasificación de la materia y técnicas de separación

Simulador web **3D** en español para **Química General I** (Three.js + React Three Fiber + Rapier).
El estudiante **manipula** el material (arrastra, inclina para verter, agita, calienta, filtra, evapora, enfría):
no hay botones «Siguiente». Toda la cristalería, los líquidos y la sala se generan por código.

- **Parte A:** propiedades físicas de Zn, grafito, azufre, NaCl, sacarosa y aceite (6 tubos).
- **Parte B:** separación de carbón + KNO₃ (1:5) por disolución, filtración, evaporación y cristalización.

## Requisitos y comandos

Node 20+ (probado con Node 24).

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # salida estática en dist/
npm run preview    # sirve dist/ en http://localhost:4173
npm test           # Vitest: núcleo científico (§17.1), geometría 3D sin DOM + integración (§17.2)
npm run test:e2e   # Playwright (§17.3): interacción 3D, 17.1-10, capturas por estación y calidad, axe-core
npm run lint       # ESLint (regla de arquitectura: simulation/ no importa Three, Rapier ni React)
```

> En Linux/macOS, para las pruebas e2e: `npx playwright install chromium` y quite `channel` en `playwright.config.ts`.
> Las capturas de las pruebas quedan en `e2e-shots/` (`estacion-<A–E>-<HIGH|MEDIUM|LOW>.png`, acciones, sala).
> Requiere un navegador con WebGL 2.

## Modos

| Modo | Descripción |
|---|---|
| Práctica | Retroalimentación de consecuencias y «qué revisar» en la libreta. Balanza para pesar la muestra. |
| Guiado | Pasos de la etapa actual, zonas de encaje visibles, pista tras dos revisiones, vial prepesado de 2,50 g. |
| Evaluación | Sin pistas ni correcciones hasta la entrega (sí alertas de seguridad). |
| Docente (depuración) | Panel con masas, fases, concentraciones, saturación, temperaturas, balance y eventos. |
| Demostración | Botón «Ver demostración» en la portada: el simulador hace la práctica completa, paso a paso y con explicaciones, usando los mismos gestos que el estudiante. Pausa, velocidad y saltar paso; al final, «Hacerlo yo» en modo Práctica o Guiado. No se guarda ni se evalúa. |

## Controles

| Acción | Ratón / táctil | Teclado |
|---|---|---|
| Elegir objeto | clic / toque | `Tab` (enfocar mesada) + flechas |
| Mover | arrastrar (se levanta sobre lo demás) | `Intro` tomar · flechas mover (`Mayús` = 5 cm) · `Intro` soltar · `Esc` cancelar |
| Verter (acople) | acercar el recipiente con contenido a uno receptor (probeta→tubo/vaso/cápsula/embudo, vaso→embudo/probeta, jarra→baño, papel o vial→vaso, cualquiera→residuos) y detenerse: se acopla con el pico sobre la boca. Mantener el clic derecho (o «Verter») lo inclina poco a poco; al soltarlo se endereza. Soltar el clic izquierdo lo deja de pie al lado | mantener `P`; `Q` / `E` ajustan |
| Inclinar a mano | rueda mientras se sostiene · botones ⟲ ⟳ (segundo dedo) | `Q` / `E` |
| Varilla / sonda (imán) | acercarlas a la boca del vaso: entran solas (la varilla sigue en la mano para agitar en círculos) | — |
| Vaso bajo el embudo | soltarlo cerca de la espiga del embudo montado: queda sobre la placa del soporte con la espiga tocando la pared | — |
| Papel absorbente | llevar la espátula sucia encima: se limpia sola · soltar el papel sobre un derrame: lo seca | — |
| Agitar | sacudir de lado a lado lo que se sostiene · varilla dentro + giros | mantener `A` |
| Espátula / pala (imán) | sin soltar el clic, acercar la punta a un frasco: se acopla, se inclina y carga sola; acercarla a un tubo o vaso: deposita. Sigue en la mano. Soltar sobre el papel absorbente la limpia | lo mismo con flechas mientras se sostiene |
| Gotero (imán) | acercarlo al frasco: aspira solo; acercarlo al tubo: se acopla a la boca y cada clic derecho suelta 1 gota. Soltarlo ahí lo deja en reposo (clic = 1 gota) | `P` = 1 gota |
| Piseta (acople automático) | si está en la mesada junto a la probeta (o a un vaso, tubo, cápsula o embudo), mantenerla pulsada o «Apretar» la acopla sola y la llena. Acercar la piseta a la probeta o al vaso, por cualquier lado: se alinea sola con la boquilla sobre la boca; mantener el clic derecho echa agua. Soltarla cerca la deja acoplada en reposo (mantenerla pulsada sin mover = agua; arrastrarla = separarla). También al revés: soltar la probeta o el vaso junto a la piseta lo encaja bajo la boquilla (la piseta se resalta antes de soltar) | mantener `P` |
| Plantilla | arrastrar la perilla hacia arriba/abajo · control deslizante | — |
| Cámara | arrastrar el fondo (orbitar) · botón derecho (desplazar) · rueda (zoom) · doble clic en un objeto (acercar) · un dedo en el fondo (orbitar) · dos dedos (zoom y desplazar) · botones A–E y panel ⟲ ⟳ ▲ ▼ ＋ － ⌂ | `1`–`5` estaciones · `J`/`L` orbitar · `I`/`K` inclinar la vista · `+`/`−` zoom · `0` restablecer |
| Leer la probeta | «👁 Nivel del ojo» alinea la cámara con el menisco (sin paralaje) | — |
| Calidad gráfica | Ajustes → Automática / Alta / Media / Baja | — |

## Arquitectura (§3.3)

```text
src/
├── simulation/   Dominio puro (sin DOM, sin Three/Rapier/React): mezclas, solubilidad, disolución,
│                 térmico, evaporación, cristalización, filtración, seguridad, balance, RNG con semilla.
├── engine/
│   ├── Lab3D.ts      Fachada del renderizador (lo único que la UI conoce del motor).
│   ├── units.ts      Conversión mesada (cm) ↔ escena (1 unidad = 1 cm, Y arriba).
│   ├── quality.ts    Niveles Alta/Media/Baja.
│   ├── scene/        Canvas R3F, sala, luces, cámara orbital (CameraRig), cuerpos Rapier, puente de interacción.
│   ├── renderers/    Cristalería lathe, líquidos recortados, sólidos/cristales instanciados, papel, texturas.
│   ├── physics/      Geometría de vertido (volumen bajo un plano), dimensiones, soportes y encaje.
│   ├── interaction/  Gestos → comandos (arrastre, inclinación, vertido, agitación, herramientas).
│   └── effects/      Animaciones de acción, partículas, chorro, vapor, audio.
├── app/          React: HUD, acciones, libreta, diálogos, revisión, persistencia, i18n, store (Zustand).
│   └── demo/     Demostración automática: director (mano virtual), guion de la práctica y panel.
├── practices/practice-02/
│                 definición (inventario y disposición), instruments.ts (perfiles de cristalería),
│                 sustancias y curvas, parámetros, máquina XState, evidencia, rúbrica, resultados y errores.
├── locales/es/   Textos (i18next).
└── tests/        unit/ · integration/ · e2e/ (interacción, visuales por estación y calidad, rendimiento)
```

- El dominio avanza con **paso fijo de 20 Hz** (`runtime.advance`); Rapier con su propio paso de 60 Hz.
  Ninguno depende de los fotogramas.
- `gesto → comando → dominio → estado + eventos → escena`. La escena solo **lee** el estado y emite hechos
  geométricos (ángulo de inclinación, impacto del chorro, golpe) como comandos; el dominio decide las consecuencias.
- La física y la animación nunca cambian masa ni composición: el balance es idéntico con y sin escena 3D (prueba 17.1-10).
- Determinismo: misma semilla + mismos comandos ⇒ mismo resultado (prueba 17.1-9).

Documentación adicional: [docs/DECISIONES.md](docs/DECISIONES.md), [docs/SUPUESTOS_CIENTIFICOS.md](docs/SUPUESTOS_CIENTIFICOS.md),
[docs/ACCESIBILIDAD.md](docs/ACCESIBILIDAD.md), [docs/RENDIMIENTO.md](docs/RENDIMIENTO.md).

## Configuración científica

- Sustancias, curvas de solubilidad y propiedades: `src/practices/practice-02/substances.ts`.
- Constantes del modelo (térmicas, filtración, cristalización, seguridad): `src/practices/practice-02/params.ts`.
- Recipientes (capacidades, conductancias, áreas): `src/simulation/entities/vessel.ts` (`VESSEL_DEFAULTS`).
- Dimensiones de la cristalería 3D (perfiles de revolución, cm): `src/practices/practice-02/instruments.ts`.
- Resultados de referencia (§9): `src/practices/practice-02/expected-results.ts`.

## Persistencia y privacidad

El intento (mundo, libreta, semilla, registro de acciones, estado del flujo) se guarda en `localStorage`
cada 5 s y al ocultar la pestaña. Al reanudar se restaura **en pausa**. No hay servidor ni cuentas.
El registro y la libreta se pueden exportar en JSON desde la libreta y la pantalla de revisión.

## Página de inicio

La aplicación abre con la **página de inicio de Quiklabs** (`src/app/landing/`). Detrás del contenido hay una escena
**Three.js en dibujo lineal** (`scene/LabBackdrop.ts`) que la cámara recorre con el scroll: un matraz gigante vertiendo,
una **valoración HCl/NaOH con fenolftaleína** cuyo pH se calcula de verdad (`scene/titration.ts`) y avanza con el
scroll o con los botones de la tarjeta, una mesada isométrica y moléculas. Incluye una galería de capturas reales del
simulador (`public/landing/*.webp`), las prácticas con su botón de entrada, capacidades, pasos y una sección para
docentes. Textos en `src/locales/es/landing.json`; fuente Nunito local (`@fontsource-variable/nunito`). Sin WebGL la
página funciona igual, sin la escena; con «reducir movimiento» la escena queda quieta.

**Modo oscuro:** la portada sigue el modo del sistema y tiene un botón sol/luna que lo fija para toda la aplicación
(`src/app/theme.ts`: `data-theme` en `<html>`, recordado en este navegador). En oscuro, la escena 3D se rehace como un
«plano técnico»: papel casi negro verdoso, líneas claras y los mismos acentos.

## Plataforma académica (beta)

El acceso es por **licencia universitaria**: no hay registro; la administración crea las cuentas (o importa el padrón) y
los estudiantes entran mientras estén matriculados. Roles: administración, docente y estudiante, cada uno con su panel.
Backend en el mismo Worker de Cloudflare (Hono + base de datos D1, esquema en `migrations/`, datos ficticios en `worker/seed/seed.sql`). Cuentas de prueba,
módulos, desarrollo y despliegue: [docs/BETA.md](docs/BETA.md).

## Práctica 3 — Mechero de Bunsen y prueba de cationes a la llama

La aplicación abre con un **menú de laboratorios**; desde ahí se entra a la Práctica 2 o a la Práctica 3
(también por enlace directo: `#p2`, `#p3`). La Práctica 3 usa la misma pila (R3F + Rapier, XState, Zustand,
i18next) y la misma estructura (dominio puro → comandos → escena), con modos Práctica, Guiado, Evaluación y Docente.
Detalles, supuestos científicos y accesibilidad: [docs/PRACTICA3.md](docs/PRACTICA3.md).

## Práctica 4 — Reacciones químicas

Neutralización, precipitación (CaCO₃ y Fe(OH)₃), redox Fe/Cu²⁺ y combustión e hidratación del Mg, con editor de
ecuaciones validado por átomos y carga, clasificación de residuos y demostración automática (`#p4`).
Detalles, supuestos científicos y accesibilidad: [docs/PRACTICA4.md](docs/PRACTICA4.md).

## Práctica 5 — Relaciones estequiométricas

Descomposición térmica del KClO₃ con MnO₂: balanza de triple brazo (calibración, pesadas por diferencia, fiel que
oscila), mezcla segura, montaje inclinado, calentamiento gradual hasta masa constante, análisis dimensional y
rendimiento porcentual calculado con las masas medidas; demostración automática (`#p5`).
Detalles, supuestos científicos y accesibilidad: [docs/PRACTICA5.md](docs/PRACTICA5.md).

## Práctica 6 — Calorimetría

Calor específico del hierro y de un metal incógnito con un calorímetro de vaso (agua y metal por diferencia, menisco,
baño en ebullición, traslado, agitación y máximo de temperatura), modelo ideal y corregido, incertidumbre e
identificación con z, y una bomba calorimétrica virtual opcional con enclavamientos; demostración automática (`#p6`).
Detalles, supuestos científicos y accesibilidad: [docs/PRACTICA6.md](docs/PRACTICA6.md).

## Práctica 1 — Instrumentación científica y densidades

Reconocimiento de instrumentos y densidad del agua a dos temperaturas (pipeta aforada, masa por diferencia y
termómetro), de clavos por desplazamiento en una probeta y de un cilindro metálico por geometría con pie de rey, con
propagación de incertidumbres (convención rectangular o directa) y demostración automática (`#p01`).
Detalles, supuestos científicos pendientes de validación y accesibilidad: [docs/PRACTICA01.md](docs/PRACTICA01.md).

## Práctica 7 — Enlaces y propiedades

¿Se deduce cómo está organizada una sustancia por cómo conduce y cómo se mezcla? Comparación de disolventes hasta el
equilibrio (agua y n-heptano), detector de dos puntas sobre metales, grafito y cristales secos, conductímetro calibrado
con blanco, NaCl en dos concentraciones, sacarosa y ácido acético, y dos incógnitas con pruebas independientes;
demostración automática (`#p7`). Detalles, supuestos pendientes de validación y accesibilidad:
[docs/PRACTICA7.md](docs/PRACTICA7.md).

## Práctica 8 — Síntesis orgánica comparativa

Un éster por una de tres rutas fijadas en el intento: acetato de isoamilo y salicilato de metilo por Fischer reversible
con reflujo, embudo de separación, secado y fracciones, o ácido acetilsalicílico por acetilación con ácido fosfórico,
cristalización y filtración al vacío. Limitante con lo realmente dispensado, pureza medida (no supuesta), rendimientos
aparente y corregido, 60 errores con consecuencia causal y demostración automática (`#p8`). Detalles y supuestos
pendientes de revisión científica: [docs/PRACTICA8.md](docs/PRACTICA8.md).

## Práctica 9 — Huellas de los iones

Identificar Sr²⁺, Fe³⁺ y K⁺ en una muestra codificada que cambia con la semilla: atlas de emisión con controles, blanco
e interferencia Na/K; asa, vidrio de reloj (solo representación virtual) y refractario dentro de una campana 3D con
extracción, mampara y luz local; marcha con sulfato y álcali, centrífuga equilibrada y decantación; confirmación del K⁺
con la vista espectral. 50 errores con consecuencia causal y demostración automática (`#p9`). Detalles y supuestos
pendientes de revisión científica: [docs/PRACTICA9.md](docs/PRACTICA9.md).

## Biología B01 — Del preparado a la observación

Primera práctica de Biología General: montaje húmedo de *Elodea* (gota, cubreobjetos inclinado, burbujas y su
corrección), microscopio compuesto con cada mando por separado (pinza, platina X/Y, macro y micro, revólver 4X → 40X,
condensador, diafragma y luz), caja de láminas fijas y estereoscopio con hoja e insecto. Imágenes del ocular ilustradas
(no microfotografías), 68 errores con consecuencia causal y demostración automática (`#b01`). Detalles y parámetros
pendientes de calibración: [docs/BIOLOGIA_B01.md](docs/BIOLOGIA_B01.md).

## Biología B02 — Células bajo la lente

Segunda práctica de Biología General, sobre el mismo equipo óptico de B01: cortes finos de frutos con bisturí sobre la
tabla, raspado de papa con espátula y Lugol (con tiempo de contacto), pulpa de pera con esclereidas, frotis bucal con
hisopo estéril sobre una fuente virtual y *Elodea*; herramientas con restos que contaminan si no se limpian, colorantes
con recetas por muestra y atlas de plastidios con capturas propias. 68 errores (CEL01–CEL68) y demostración automática
(`#b02`). Detalles: [docs/BIOLOGIA_B02.md](docs/BIOLOGIA_B02.md) · guía: [docs/GUIA_BIOLOGIA_B02.md](docs/GUIA_BIOLOGIA_B02.md).

## Biología B03 — Fronteras celulares (membranas y permeabilidad)

Tercera práctica de Biología General, sobre el mismo equipo óptico: membranas remojadas y montadas en cámaras de dos
compartimentos con pinza de sello y prueba de fugas, difusión de un trazador leída a 0/30/60 s (ojo o colorímetro),
diálisis de clara de huevo y NaCl con alícuotas a tubos rotulados, Biuret, AgNO₃, blanco y controles, ósmosis frente a un
jarabe con lecturas de volumen sin paralaje y temperatura, y *Elodea* en agua, NaCl 0,9 % y 5 %. La libreta importa las
lecturas propias del intento. 65 errores (PERM01–PERM65) y demostración automática (`#b03`). Detalles:
[docs/BIOLOGIA_B03.md](docs/BIOLOGIA_B03.md).

## Biología B04 — Detectives moleculares (biomoléculas y enzimas)

Cuarta práctica de Biología General, sobre el mismo equipo óptico: lotes preparados por el estudiante (almidón en plancha
con agitador, extracto de hígado, amilasa), Lugol, Biuret, emulsión y Benedict con blanco y patrón en tubos rotulados
ENSAYO/LOTE, ADN con Feulgen en frotis bucal y cebolla, catalasa medida por el gas recogido con blanco y tres
condiciones, y amilasa leída con Lugol y Benedict en alícuotas separadas. Módulo ADH opcional y cerrado. 86 errores y
demostración automática (`#b04`). Detalles: [docs/BIOLOGIA_B04.md](docs/BIOLOGIA_B04.md).

## Biología B05 — Cinética en acción (catalasa, amilasa y regulación enzimática)

Quinta práctica de Biología General, sobre el mismo equipo óptico: el estudiante prepara almidón, extracto de hígado y
amilasa con balanza, probetas y agitación magnética; mide el O₂ de la catalasa con colector sellado y cronómetro (línea
base, blanco sin tejido, calor y pH), incuba la amilasa a 37 °C con alícuotas a 0/120/300/600 s reveladas con Lugol y
Benedict, observa gránulos de almidón de papa y calcula tasa inicial, PV = nRT y glucosilos con sus propias lecturas.
Módulo ADH opcional (NADH a 340 nm). 101 errores con consecuencia física y demostración automática (`#b05`). Detalles:
[docs/BIOLOGIA_B05.md](docs/BIOLOGIA_B05.md).

## Biología B07 — Microbiología en evidencia (medios, colonias y tinción de Gram)

Práctica estrictamente virtual sobre el microscopio compartido: fichas de medios, placas selladas con visor calibrado, trazado digital, frotis simulado, tinción por fases con controles, lectura prudente y demostración automática (`#b07`). Detalles: [docs/BIOLOGIA_B07.md](docs/BIOLOGIA_B07.md).

## Biología B09 — Arquitectura vegetal (raíces, tallos, hojas y tejidos de sostén)

Plántulas rotulables, corte a mano con grosor y presión, reacción de Wiesner con control sin teñir y láminas fijas comparadas. 72 errores `TV-NN`, 26 escenarios y demostración de 18 pasos. Imágenes ilustrativas y calibración hipotética, rotuladas. Detalle en `docs/BIOLOGIA_B09.md`; requiere la migración `0019_course_labs_b09.sql`.

## Física F101 — Metrología experimental y suma vectorial

Primera práctica de Física: calibrador con cursor y nonio, micrómetro con tambor y trinquete, balanza con tara y probeta por desplazamiento para comparar densidades; mesa de fuerzas con anillo dinámico, poleas, portapesas, dinamómetro y sensor 2D para sumar tres vectores. 40 errores `F101-Exx`, 12 escenarios y demostración automática (`#f101`). Detalle en [docs/F101.md](docs/F101.md); requiere la migración `0021_course_labs_f101.sql`.

## Física F102 — Cinemática rectilínea, aceleración y caída libre

Segunda práctica de Física: carril nivelado con inclinómetro, lanzador de resorte y fotocompuertas para el MRU; polea, masa colgante y registrador de cinta para el MRUA contra a = m g/(M + m); torre con electroimán, fotocelda y almohadilla para medir g, y filtros de papel con un sensor de movimiento para la velocidad límite. 40 errores `F102-Exx`, 12 escenarios y demostración automática (`#f102`). Detalle en [docs/F102.md](docs/F102.md); requiere la migración `0022_course_labs_f102.sql`.

## Física F103 — Proyectiles y trayectorias bidimensionales

Tercera práctica de Física: lanzador de resorte sobre un soporte anclado y nivelado, fotopuerta en la boca para la velocidad de salida, plataforma de impacto para comprobar alcances predichos a cuatro ángulos, a otra altura y con viento, y pantalla de papel carbónico para reconstruir la parábola. 40 errores `F103-Exx`, 12 escenarios y demostración automática (`#f103`). Detalle en [docs/F103.md](docs/F103.md); requiere la migración `0023_course_labs_f103.sql`.

## Física F04 — Leyes de Newton y sistemas acoplados

Cuarta práctica de Física: carril nivelado con el acelerómetro, carro unido por una polea a una masa colgante, sensor de fuerza en el gancho y fotopuertas; ensayos repetidos con la ventana elegida en la gráfica del registrador, barrido de masa colgante contra a = m_h g/(m_c + m_h) y la masa efectiva de la polea, diagramas de cuerpo libre sobre los objetos y tercera ley con dos carros y dinamómetros enfrentados. 40 errores `F04-Exx`, 12 escenarios y demostración automática (`#f04`). Detalle en [docs/F04.md](docs/F04.md); requiere la migración `0024_course_labs_f04.sql`.

## Física F05 — Rozamiento y dinámica de planos inclinados

Quinta práctica de Física: tablero inclinable con revestimientos de madera, papel y goma, bloque con lastres y tirador de husillo con célula de carga; pico estático y meseta cinética elegidos en la gráfica del registrador, barrido de carga, ángulo crítico leído de frente en el goniómetro y bajada a 30° con fotopuertas, contrastando μ entre métodos. 40 errores `F05-Exx`, 12 escenarios y demostración automática (`#f05`). Detalle en [docs/F05.md](docs/F05.md); requiere la migración `0025_course_labs_f05.sql`.

## Física F06 — Trabajo, resortes y conservación de la energía

Sexta práctica de Física: calibración de un resorte con pesas ranuradas y una regla, lanzador de resorte con sensores de fuerza y posición (trabajo como área bajo F–x y potencia P(t)), carro en un riel con subida de altura regulable y fotopuertas, péndulo simple y un tramo de pérdidas con patín y amortiguador para seguir la energía disipada. 40 errores `F06-Exx`, 12 escenarios y demostración automática (`#f06`). Detalle en [docs/F06.md](docs/F06.md); requiere la migración `0026_course_labs_f06.sql`.

## Física F07 — Impulso, colisiones y momento lineal

Séptima práctica de Física: riel de 2 m nivelado con tornillo y burbuja, dos carros con lanzadores de émbolo y paragolpes de resorte, imanes o velcro, fotopuertas con abrazadera, sensor de fuerza a 5000 Hz (impulso como área bajo F–t) y cámara lateral para seguir el centro de masa; choques elásticos, perfectamente inelásticos y la conservación del momento con datos propios. 40 errores `F07-Exx`, 12 escenarios y demostración automática (`#f07`). Detalle en [docs/F07.md](docs/F07.md); requiere la migración `0027_course_labs_f07.sql`.

## Física F08 — Rotación de cuerpos rígidos y momento de inercia

Octava práctica de Física: soporte giratorio con guarda, tambor escalonado y una masa que cae por una polea (torque constante), encoder óptico con el cero en la marca del transportador, sensor de tensión, tacómetro láser y fotopuerta; momentos de inercia de un disco, un aro y una barra con masas corredizas, corrección del roce con el tramo libre, teorema de los ejes paralelos y balance de energía con datos propios. 40 errores `F08-Exx`, 12 escenarios y demostración automática (`#f08`). Detalle en [docs/F08.md](docs/F08.md); requiere la migración `0028_course_labs_f08.sql`.

## Física F09 — Movimiento circular, torque y momento angular

Novena práctica de Física: mesa giratoria con guarda enclavada, motor con consigna y embrague, freno de tres niveles, masa orbitante en una guía con tope y sensor de fuerza, fotopuerta, tambor escalonado con dinamómetro, encoder y dos masas radiales que un cordón central recoge hacia el eje; fuerza centrípeta a cuatro velocidades, momento de inercia por torque con corrección de roce y conservación del momento angular con datos propios. 40 errores `F09-Exx`, 12 escenarios y demostración automática (`#f09`). Detalle en [docs/F09.md](docs/F09.md); requiere la migración `0029_course_labs_f09.sql`.

## Física F10 — Equilibrio de vigas y elasticidad de materiales

Décima práctica de Física: viga de 120 cm sobre dos apoyos regulables con sensores de reacción y topes de seguridad, cuña para el centro de masa, carga con gancho de cierre, dinamómetro en un pórtico, y una prensa de tracción con manivela, celda de carga, mordazas, protector enclavado, comparador digital y registrador; equilibrio de fuerzas y torques, brazo de palanca, módulo de Young y deformación plástica con datos propios. 40 errores `F10-Exx`, 12 escenarios y demostración automática (`#f10`). Detalle en [docs/F10.md](docs/F10.md); se habilita desde el registro de laboratorios, sin migración.

## Física F11 — Hidrostática, densidad y flotación

Undécima práctica de Física: tanque transparente con canilla, salmuera bombeada, desagüe y agitador; sonda hidrostática en una guía trabable con regla, cero, calibración y purga, conectada a un registrador; balanza y probeta para las densidades; vaso de rebose con colector y un bloque de aluminio colgado de un dinamómetro en un soporte con guía de inmersión para comprobar Arquímedes; y un bloque y una botella lastrable para predecir qué flota y cuánto se hunde. 40 errores `F11-Exx`, 12 escenarios y demostración automática (`#f11`). Detalle en [docs/F11.md](docs/F11.md); se habilita desde el registro de laboratorios, sin migración.

## Física F12 — Presión en flujo y continuidad

Duodécima práctica de Física: circuito de agua con depósito, bomba de velocidad variable, caudalímetro, tubo Venturi de 4 cm a 2 cm con tres tomas, tramo de ensayo liso o rugoso con purga, juntas con empaquetadura y válvula rotativa; tres sensores de presión con registrador, vaso volumétrico con cronómetro, calibre y regla; continuidad, Bernoulli, ρ por ajuste, coeficiente de pérdida y golpe de ariete con datos propios. 40 errores `F12-Exx`, 12 escenarios y demostración automática (`#f12`). Detalle en [docs/F12.md](docs/F12.md); se habilita desde el registro de laboratorios, sin migración.

## Física F13 — Movimiento armónico simple: masa-resorte y péndulo

Decimotercera práctica de Física: resorte colgado de un soporte con pestillo, portamasas con discos y aleta de amortiguamiento, detector de movimiento sobre un gato elevador con anillo de protección, placa de referencia y registrador; balanza; péndulo de hilo con transportador, regla y fotopuerta. k estático y dinámico, periodo con crestas de la traza, g con el péndulo y el efecto no lineal a gran ángulo con datos propios. 40 errores `F13-Exx`, 12 escenarios y demostración automática (`#f13`). Detalle en [docs/F13.md](docs/F13.md); se habilita desde el registro de laboratorios, sin migración.

## Física F14 — Energía de oscilaciones, disipación y resonancia

Decimocuarta práctica de Física: carro sobre guía de colchón de aire con resorte horizontal, émbolo viscoso con dial, motor con excéntrica, embrague y cubierta con interbloqueo, topes, cámara de posición con tarjeta de calibración, sensor de fuerza, acelerómetro y registrador. Energía conservada sin émbolo, b desde el decaimiento, regímenes sub, crítico y sobreamortiguado, y curva de resonancia con desfase y potencia media con datos propios. 40 errores `F14-Exx`, 12 escenarios y demostración automática (`#f14`). Detalle en [docs/F14.md](docs/F14.md); se habilita desde el registro de laboratorios, sin migración.

## Física F15 — Ondas mecánicas, rapidez del sonido y pulsaciones

Decimoquinta práctica de Física: cuerda tensa entre un excitador con palanca y vibrador y un tensor con dinamómetro, regla y riel con dos sensores ópticos calibrados con un bloque patrón, balanza con una muestra de la cuerda, generador de funciones, tubo con altavoz de clic, micrófono en una varilla, tapa, manga calefactora y termómetro, dos diapasones (uno con jinete) y registrador de hasta 16 kHz. Rapidez de un pulso y su reflejo, ondas estacionarias, rapidez del sonido según la temperatura y pulsaciones con datos propios. 40 errores `F15-Exx`, 12 escenarios y demostración automática (`#f15`). Detalle en [docs/F15.md](docs/F15.md); se habilita desde el registro de laboratorios, sin migración.

## Física F16 — Calorimetría, equilibrio térmico y conducción

Decimosexta práctica de Física: plancha con baño y termómetro de referencia, baño de hielo, dos sondas con medidor, calorímetro de doble pared con vaso, tapa y agitador, balanza, probeta, bloques de aluminio y cobre con su pinza, dos barras en soportes con traba, fuente de calor, tres termopares, regla y registrador. Capacidad del calorímetro, calor específico por mezclas, balance de energía con pérdidas y retardo de la conducción en dos metales con datos propios. 40 errores `F16-Exx`, 12 escenarios y demostración automática (`#f16`). Detalle en [docs/F16.md](docs/F16.md); se habilita desde el registro de laboratorios, sin migración.

## Física F17 — Cargas, ley de Coulomb y campo eléctrico

Decimoséptima práctica de Física: generador de carga con varilla de carga y de tierra, riel de Coulomb con la esfera A sobre un sensor de fuerza en voladizo (traba, pesa patrón y pantalla a tierra) y la esfera B en un carro con regla, tablero con tres cuentas fuente, carga de prueba en una sonda de campo y electrómetro, y papel conductor con dos electrodos, fuente y multímetro. Ley de Coulomb (ke y el exponente de r), superposición por componentes y equipotenciales con datos propios. 40 errores `F17-Exx`, 12 escenarios y demostración automática (`#f17`). Detalle en [docs/F17.md](docs/F17.md); se habilita desde el registro de laboratorios, sin migración.

## Física F18 — Capacitancia, dieléctricos y circuitos RC

Decimoctava práctica de Física: fuente-generador de continua y onda cuadrada, protoboard con conmutador de carga y descarga, llave de descarga y módulos enchufables (resistores, puente, electrolítico y cerámico), multímetro, osciloscopio de dos canales, capacitor de placas con carro, vernier y lámina dieléctrica, galga, batería y electrómetro con capacitor patrón. Carga y descarga de un RC, constante de tiempo, onda cuadrada y capacitancia de placas paralelas con y sin dieléctrico a V fija y a Q fija, con datos propios. 45 errores `F18-Exx`, 12 escenarios y demostración automática (`#f18`). Detalle en [docs/F18.md](docs/F18.md); se habilita desde el registro de laboratorios, sin migración.


## Física F19 — Corriente, resistencia y ley de Ohm

Decimonovena práctica de Física: protoboard con traba, fuente de 0–12 V con límite de corriente y agujas, resistores de 10, 50 y 100 Ω y una lámpara de 6 V en una bandeja con pinzas de prueba, dos multímetros con selector, REL, calibración y fusible, patrón de 1 V, termopar de pinza, cables y puentes. Continuidad y resistencia de cada componente, curvas I–V de dos resistores con su potencia y temperatura, y la curva no óhmica de la lámpara, con datos propios. 40 errores `F19-Exx`, 12 escenarios y demostración automática (`#f19`). Detalle en [docs/F19.md](docs/F19.md); se habilita desde el registro de laboratorios, sin migración.
## Física F20 — Circuitos de corriente directa: serie, paralelo y mixtos

Vigésima práctica de Física: protoboard de 840 agujeros con pinza, bandeja de resistores, puentes, interruptor y bombillo, hoja del esquema de una red de ocho resistores, fuente con límite de corriente y agujas analógicas, multímetro con REL y fusible y dos sensores de corriente en línea. Mapa de la placa, serie y paralelo con sensores calibrados, red mixta con R_eq, KCL y KVL, y una rama abierta con datos propios. 46 errores `F20-Exx`, 12 escenarios y demostración automática (`#f20`). Detalle en [docs/F20.md](docs/F20.md); se habilita desde el registro de laboratorios, sin migración.

## Física F21 — Cartografía de campos magnéticos

Primera práctica de Física III: brújula, inclinómetro con selector de sitio, imán de barra con su bandeja y armadura, tablero cuadriculado con pórtico y sonda Hall, bloque de acero, teslámetro de dos canales con funda de mu-metal, y una bobina cuadrada que el estudiante enrolla lado por lado con fuente CC/CV, inversor, amperímetro y termómetro en el alambre. Campo terrestre por tres componentes, mapa y eje del imán, superposición con la brújula y B contra I y N en el centro de la bobina, con datos propios. 40 errores `F21-Exx`, 12 escenarios y demostración automática (`#f21`). Detalle en [docs/F21.md](docs/F21.md); se habilita desde el registro de laboratorios, sin migración.

## Física F22 — Fuerza magnética sobre conductores

Vigésima segunda práctica de Física: fuente de corriente con amperímetro y cables de seguridad, balanza con un portaimanes de pares de imanes, soporte con brazo y portaplacas, seis placas con conductores de 1 a 8 cm, regla, teslámetro con sonda Hall, electroimán con goniómetro, varilla y espira sobre un sensor de fuerza y torque. F contra I, L y B en la balanza, B del entrehierro por dos caminos, fuerza sobre la varilla y torque sobre la espira según el ángulo, con datos propios. 40 errores `F22-Exx`, 12 escenarios y demostración automática (`#f22`). Detalle en [docs/F22.md](docs/F22.md); se habilita desde el registro de laboratorios, sin migración.

## Física F23 — Inducción electromagnética: imán en movimiento y bobina

Práctica de Física III (spec F303): carril con codificador, carro con imán de NdFeB, guarda y clip, bobinas de 200 y 400 vueltas en dos asientos (una maciza), registrador con voltímetro diferencial, caja de carga y óhmetro. Ley de Faraday con picos y áreas propios, dependencia con la rapidez, el número de vueltas y la polaridad, y ley de Lenz con el frenado del carro y el balance de energía. 40 errores `F23-Exx`, 12 escenarios y demostración automática (`#f23`). Detalle en [docs/F23.md](docs/F23.md); se habilita desde el registro de laboratorios, sin migración.

## Física F24 — Generador eléctrico: inducción en una espira giratoria

Física III, sesión 4 (spec F304): rotor con bobina de 0,002 m² en cartuchos de 50, 100 y 200 vueltas, imanes con entrehierro angosto o ancho, anillos y escobillas con protección térmica, manivela con engranaje 5:1, freno y torquímetro, cárter con traba, interbloqueo y pasador de bloqueo, caja de carga con prensas, pinza de corriente, voltímetro de verdadero valor eficaz, tacómetro óptico y analizador de v, i, τ y ω. La fem frente a ω, N y B, la caída en bornes con carga, el par de Lenz y el balance de energía con datos propios. 40 errores `F24-Exx`, 12 escenarios y demostración automática (`#f24`). Detalle en [docs/F24.md](docs/F24.md); se habilita desde el registro de laboratorios, sin migración.

## Física F25 — Inductancia: establecimiento y extinción de corriente en RL

Quinta práctica de Física III (especificación F305): fuente de continua con límite de corriente, tablero con conmutador de carga y descarga y zócalos para la sonda de corriente, el resistor en serie, la bobina y el diodo de supresión, resistores de potencia, bobinas de 0,30 H, 0,15 H y de núcleo saturable, multímetro y osciloscopio de dos canales con sonda diferencial y sonda de corriente. Ascenso y extinción de la corriente, τ = L/R_tot con la resistencia del bobinado, inductancia y energía ½LI², y la chispa al abrir el lazo sin ruta de descarga, con datos propios. 40 errores `F25-Exx`, 12 escenarios y demostración automática (`#f25`). Detalle en [docs/F25.md](docs/F25.md); se habilita desde el registro de laboratorios, sin migración.

## Física F26 — Oscilaciones eléctricas en un circuito LC

Vigésima sexta práctica de Física (spec F306): fuente con protección de sobretensión, tablero LC con las palancas S1 (carga a través de 220 Ω) y S2 (lazo capacitor–bobina), barrera de descarga de 100 Ω, zócalos para el capacitor (con presillas), un capacitor auxiliar en paralelo y la bobina (con tornillos), bandeja con dos capacitores bipolares, un electrolítico y tres bobinas, multímetro LCR, osciloscopio con punta, pinza de masa y pinza de corriente con cero y sentido. Frecuencia natural con tres pares L·C, desfase de 90° entre i y v_C, decaimiento de los picos y energía en la bobina a un cuarto de período, con datos propios. El lazo se resuelve con la solución exacta de la matriz 2 × 2. 40 errores `F26-Exx`, 12 escenarios y demostración automática (`#f26`). Detalle en [docs/F26.md](docs/F26.md); se habilita desde el registro de laboratorios, sin migración.

## Física F27 — Circuito RLC serie: resonancia y amortiguamiento

Práctica de Física III (F307): protoboard didáctico con zócalos en serie y en paralelo, módulos enchufables (resistores, bobina de 100 mH, capacitores y un electrolítico), generador de funciones con salida de 50 Ω o baja impedancia, osciloscopio de dos canales con puntas ×1/×10, pinza de masa, disparo y cursores, medidor LCR con compensación en corto, multímetro y llave de descarga. f₀ predicha con el LCR, barrido de V_R y fase, Q del ancho de banda y del timbre tras un escalón, y permutación de L y C con datos propios. 46 errores `F27-Exx`, 12 escenarios y demostración automática (`#f27`). Detalle en [docs/F27.md](docs/F27.md); se habilita desde el registro de laboratorios, sin migración.

## Física F29 — Reflexión, refracción y espejos

Práctica de Física III: fuente de rayos con rendija y filtros, plataforma con disco transportador y traba, espejo plano y bloque semicircular de vidrio que se centran, alinean y atornillan, fotómetro con cabezal en un brazo y lector con dos rangos, y banco óptico con espejos cóncavo y convexo, diafragma, media pantalla y objeto luminoso. Ley de reflexión, índice por Snell y por el ángulo crítico, pérdida por reflexión (Fresnel) y ecuación de espejos con datos propios. 46 errores `F29-Exx`, 12 escenarios y demostración automática (`#f29`). Detalle en [docs/F29.md](docs/F29.md); se habilita desde el registro de laboratorios, sin migración.

## Física F30 — Difracción e interferencia con rendijas

Trigésima práctica de Física: banco óptico con carril graduado, fuente con torreta de diodos láser y lámpara blanca, obturador y tornillos de alineación, portamuestras con una rendija simple de ancho variable y una diapositiva con tres pares de rendijas, pantalla en un carro con traba, tarjeta graduada y platina con fotodiodo, fotómetro con ganancia, cero y barrido, cinta métrica y luces de la sala. Alineación del haz, ancho de una rendija por sus mínimos, separación de dos rendijas por sus franjas, interfranja contra la distancia y contra la longitud de onda con datos propios. 40 errores `F30-Exx`, 12 escenarios y demostración automática (`#f30`). Detalle en [docs/F30.md](docs/F30.md); se habilita desde el registro de laboratorios, sin migración.

## Atlas del cuerpo humano (AFH-01 a AFH-11)

Once sesiones de exploración libre, una por sistema, sin nota ni entrega. Se va del cuerpo entero a la molécula: 107 vistas 3D procedurales y 91 procesos que se pausan, se aceleran y responden a sus parámetros. Se abre desde el segmento «Anatomía» del módulo de laboratorios, en `#atlas`, o sin cuenta en `http://localhost:5173/atlas.html` con `npm run dev`. `npm run build:atlas` genera el sitio estático independiente en `dist-atlas/`. Código en `src/atlas/`, `src/app/atlas/`, `src/engine/atlas/` y `src/simulation/atlas-*/`. Matriz de cobertura y límites en [docs/ATLAS_HUMANO.md](docs/ATLAS_HUMANO.md).

## Biología B10 — Tejidos animales y anatomía comparada

Del tejido al organismo sobre el microscopio y el estereoscopio compartidos: láminas de músculo, epitelio, conectivo y nervioso, invertebrados en lámina, muestras pequeñas, un visor 3D con modelos rotulables, aves, cráneos y huellas con luz rasante. Detalle en [docs/BIOLOGIA_B10.md](docs/BIOLOGIA_B10.md).

## Biología B08 — Energía luminosa y pigmentos (intercambio de gases, BTB y cromatografía)

Par luz/oscuridad con capilar y menisco, serie BTB con tres controles, extracción en campana virtual y Rf desde el origen. 76 errores `FOT-NN`, 28 escenarios y demostración de 14 pasos. Valores sintéticos rotulados. Detalle en `docs/BIOLOGIA_B08.md`; requiere la migración `0018_course_labs_b08.sql`.

## Biología B06 — Atlas celular comparado (procariotas, protistas, plantas y sangre)

Sexta práctica de Biología General, sobre el mismo equipo óptico: fichas fresca/permanente, epidermis de *Tradescantia*
pelada con la pinza, *Paramecium* (con metilcelulosa) y *Euglena* vivos con la movilidad registrada mirando, frotis
bucal teñido, *Elodea*, y *Bacillus* y sangre en láminas permanentes (100X con aceite solo con módulo de inmersión).
Marcas sobre capturas propias y longitudes con la escala del objetivo e incertidumbre. 75 errores y demostración
automática (`#b06`). Detalles: [docs/BIOLOGIA_B06.md](docs/BIOLOGIA_B06.md).

## Práctica 10 — Gases ideales y ley de Boyle

Constante R con el CO₂ de una alícuota de bicarbonato y vinagre recogido sobre agua en una bureta invertida (balanza
analítica, balón aforado, pipeta, presión de vapor y corrección hidrostática con signo, dos réplicas) y ley de Boyle con
jeringa y sensor de presión absoluta (volumen muerto, transitorios térmicos, ajuste potencial y residuos); modos
curricular y realista y demostración automática (`#p10`).
Detalles, supuestos científicos y accesibilidad: [docs/PRACTICA10.md](docs/PRACTICA10.md).
