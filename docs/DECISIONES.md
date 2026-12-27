# Decisiones de implementación

Registro de ambigüedades resueltas eligiendo la opción más simple y segura (§0.2).

| # | Situación | Decisión |
|---|---|---|
| 1 | Versiones de la pila | Se usaron las versiones estables disponibles: React 19, XState 5, Zustand 5, Vite 8, Vitest 5, TypeScript 6 (en v2 además PixiJS 8; en v3, la pila 3D de la fila 40). |
| 2 | Proyección «isométrica ≈30°» | Proyección **dimétrica frontal** con elevación de 30° (profundidad ×0,5, altura ×0,87). Mantiene la mesada horizontal en pantalla, facilita el desplazamiento entre estaciones y la lectura de meniscos. «Vista a nivel» elimina el paralaje. |
| 3 | Estaciones | Una sola mesada continua (A–E de izquierda a derecha); cambiar de estación mueve la cámara, el estado de los objetos se conserva. |
| 4 | Una sola plantilla | Se mantiene 1 plantilla (inventario §6), ubicada entre B y C; puede moverse si está fría (si está caliente, quemadura). |
| 5 | Volumen del vaso de 50 mL | Graduado hasta 50 mL (útil ≤ 45 mL); capacidad hasta el borde ~80 mL para el rebose. |
| 6 | Tubos sin gradilla al inicio | Los tubos empiezan en una **bandeja**; colocarlos en la gradilla es parte de la técnica (§5.1-1). |
| 7 | Agua de los tubos | Se mide con la probeta (resolución 0,2 mL) llenada con la piseta. |
| 8 | Cristal semilla | Frasco de KNO₃ puro en la estación E (punta de espátula). |
| 9 | Baño | Cristalizador + jarra de agua + cubeta y pala de hielo. Nivel máximo seguro 4,6 cm (más ⇒ entra agua al vaso, D6). |
| 10 | Pinza | Se activa como «modo pinza» de la mano (botón del HUD o clic en la pinza). |
| 11 | Paralaje | Si la vista no está a nivel, la lectura accesible del menisco se desplaza +0,2 mL (una división) y las marcas se ven desplazadas. |
| 12 | Aceleración del tiempo | ×1/×2/×5/×10 (predeterminado ×2). Se suspende automáticamente mientras se vierte o se aprieta la piseta para no perder precisión. No afecta al determinismo (paso fijo). |
| 13 | Bloqueos críticos | Se muestran como banda roja persistente con la explicación y la acción de recuperación (no como diálogo modal), para poder actuar sobre la mesada (p. ej., retirar el vaso de la placa). |
| 14 | Evaporar un filtrado con carbón | Por seguridad (§10 prevalece), si el depósito contiene ≥ 5 mg de carbón y queda casi seco, la placa se corta; se termina de secar fuera de la placa. Con buena filtración (< 5 mg) se ven puntos negros sin bloqueo. |
| 15 | Combustible en la placa | Papel de filtro, papel de pesada y papel absorbente no pueden colocarse sobre la placa encendida o > 60 °C. |
| 16 | Impurezas del reactivo | KNO₃ técnico 98,5 % (configurable) para que las purezas de §9 surjan del balance y no de cifras fijas. |
| 17 | Carbón recuperable | Factor 0,975 sobre el carbón del papel (retención en fibras). |
| 18 | Olor | Solo «Abanicar» da el dato (evento con la percepción). «Acercar a la nariz» genera alerta y no registra dato. El campo de olor de la libreta se habilita al abanicar el tubo con ese rótulo. |
| 19 | «Usar observación actual» | Inserta en «Evidencia» una descripción objetiva del tubo (volumen, aspecto, temperatura cualitativa) con marca de tiempo; nunca la clasificación. |
| 20 | Retroalimentación de la libreta | Práctica: botón «Revisar» marca los campos a revisar. Guiado: además, una pista tras dos revisiones. Evaluación: sin indicaciones hasta la entrega. |
| 21 | Respuestas abiertas | Se puntúan con heurísticas (longitud y términos clave) y se marcan «para revisión docente». |
| 22 | Persistencia | `localStorage`. Al recargar se reanuda en pausa, sin vertidos ni agitación activos. |
| 23 | Física de objetos | Propia (muelle con velocidad máxima, encaje suave, apilado por soportes, búsqueda de hueco libre). Matter.js no fue necesario. Los objetos se levantan por encima de lo que tienen debajo al transportarlos; al inclinar, el pico se mantiene sobre la boca del receptor. |
| 24 | Vuelco | Soltar un recipiente con contenido inclinado > 50° lo vuelca y derrama. |
| 25 | Rotura | Caída fuera de la mesada (90 %), choque fuerte, choque térmico, varilla con agitación muy brusca. El vidrio roto se barre con escobilla; tocarlo con la mano es un bloqueo crítico. |
| 26 | Repuestos | Probeta, vaso, tubo, papel de filtro, embudo, cápsula y varilla se reponen desde el panel «Material» o con «Pedir uno nuevo» al seleccionar el objeto roto (la varilla exige barrer antes los restos). El repuesto aparece en el frente de la estación y queda registrado (`sparesRequested`). Resultados y evaluación usan el **papel** del recipiente (probeta, cápsula, vaso de la mezcla; `practices/practice-02/roles.ts`), no su id, así que el trabajo hecho con un repuesto cuenta igual. Los reactivos consumidos no se reponen (nuevo intento). |
| 27 | Pruebas e2e en Windows | Playwright usa Microsoft Edge instalado (`channel: 'msedge'`) para no descargar navegadores. |
| 28 | Asa de pruebas | `window.__lab` expone el store para que Playwright lea posiciones/estado; las manipulaciones se hacen con ratón/teclado reales. |
| 29 | Escala de la mesada | 7 px/cm con zoom 1; zoom 0,6–6. |
| 31 | Animaciones de acción | Cada acción tiene una animación visual (`engine/effects/animator.ts`): la espátula entra al frasco, se inclina sobre el recipiente y caen los granos; el gotero se aprieta y la gota cae; la pala vierte cubitos; la mano abanica los vapores; el tubo «sube a la cara» al oler directo; la varilla raspa; los objetos se asientan al colocarlos. El comando del dominio se aplica en el instante físico (p. ej., cuando caen los granos); la animación nunca cambia masas. Con «reducir movimiento» las animaciones duran ≤ 0,15 s. |
| 32 | Efectos continuos | Burbujas de nucleación/ebullición, estelas de disolución sobre sólidos solubles, remolinos al agitar, gotas reales del embudo, salpicaduras del chorro, destellos al crecer cristales, vapor y condensación en el vidrio de reloj, etiquetas flotantes con la cantidad («+0,10 g», «+1 gota»). |
| 33 | Fondo | Sala dibujada por código: zócalo de azulejos, canaleta con enchufes y llaves de gas, estante de reactivos, vitrinas con material de vidrio, carteles de EPP/comburente/prohibido comer, reloj, campana de extracción en D–E, lavaojos, fregadero con grifo de cuello de cisne, mesada de resina epoxi moteada y muebles con cajones. |
| 30 | Exportación | JSON (registro, libreta, informe). PDF no incluido (el navegador puede imprimir la revisión). |

> Las filas 2, 11, 23, 29 y 33 describen la versión 2.5D (v2). Quedan reemplazadas por las decisiones de la migración 3D (v3) que siguen.

## Migración a 3D (especificación v3)

| # | Situación | Decisión |
|---|---|---|
| 40 | Pila 3D | Three.js 0.186 + React Three Fiber 9 + drei 10 + Rapier (`@react-three/rapier` 2). PixiJS se **eliminó**. El modo ligero 2.5D es opcional (PUEDE) y no se conservó: duplicaría las vistas y las pruebas. La fachada `Lab3D` (`engine/Lab3D.ts`) cumple el papel de `LabRenderer`: la interfaz React solo conoce esa fachada, y `simulation/` no depende de ninguna implementación. |
| 41 | Regla de arquitectura | ESLint prohíbe en `simulation/` los imports de `three`, `@react-three/*`, `@dimforge/*`, React y del motor o la UI. |
| 42 | Unidades | 1 unidad de escena = 1 cm. Mesada: (x a lo largo, y en profundidad, z hacia arriba) → escena (X = x, Y = z, Z = −y); gravedad −981 cm/s². Todo en `engine/units.ts`. |
| 43 | Vidrio sin `transmission` | En Three.js, los objetos transmisivos solo «ven» objetos opacos: el líquido translúcido dentro del vaso desaparecía. El vidrio es `MeshPhysicalMaterial` transparente con barniz (clearcoat) y reflejos del entorno (`RoomEnvironment`). En Baja, vidrio transparente simple. Media conserva el barniz porque el vidrio ocupa pocos píxeles y su costo medido es despreciable. |
| 44 | Sin postproceso | Alta usa mapeo tonal ACES, MSAA y sombras PCF suaves; no se añadió una cadena de postproceso (bloom/SSAO): no aporta información científica y encarece cada fotograma en GPU integradas, el equipo objetivo de la asignatura. |
| 45 | Líquidos | Volumen = la misma cavidad *lathe* del recipiente, recortada por un **plano de recorte en coordenadas del mundo** (`clippingPlanes`), siempre horizontal aunque el recipiente rote. Con el recipiente vertical se añade la tapa de superficie y el menisco. El nivel sale de `liquidLevel()` (integración por rebanadas del perfil), la misma función que usa el vertido. |
| 46 | Volumen ↔ altura | `practices/practice-02/instruments.ts` define los perfiles (cm) de §3.5; `volumeToHeight`/`heightFromVolume` integran el perfil. Las marcas de graduación se dibujan con esa función: la marca de 10 mL de la probeta encierra exactamente 10,0 mL (prueba unitaria). |
| 47 | Embudo | Origen = vértice del cono; apoya en la mesada sobre la espiga (z = 4 cm). Su capacidad en el dominio (26 mL) es el volumen hasta el **borde del papel** (3,35 cm sobre el vértice), no hasta el borde del vidrio (44 mL): la ciencia (v2) no cambia y la vista dibuja el papel a esa altura. |
| 48 | Física (Rapier) | Los cuerpos son **cinemáticos** (siguen la pose del dominio) mientras están en reposo, en un soporte o sostenidos. Al soltarlos sobre la mesada pasan a **dinámicos temporales**: caen, se apoyan o vuelcan, y al quedarse quietos escriben su pose final (`setPose`, posición + cuaternión) y vuelven a cinemáticos. Golpes > 250 cm/s se envían al dominio (`drop`), que decide la rotura. La física nunca decide masas ni caudales. |
| 49 | Prueba 17.1-10 | En el navegador, con escena, física y un arrastre real, se registra cada comando con su tick; en Node se reproduce sobre el mismo estado inicial **sin escena y sin ninguna pose** (`setPose`). Cantidades por recipiente, temperaturas y libro de balance coinciden exactamente (`src/tests/e2e/lab.spec.ts`). |
| 50 | Apoyo sobre equipos | La búsqueda de hueco libre usa la misma huella rectangular que los colisionadores (`PROP_FOOTPRINT`). Si aun así un objeto queda quieto encima de algo que no es un soporte, se baja a un hueco libre de la mesada: nada queda suspendido. |
| 51 | Cámara | `OrbitControls` (drei) limitado: ángulo polar 0,2–1,52 rad, distancia 10–320 cm, objetivo dentro de la mesada. Vistas por estación con transición suave (instantánea con «reducir movimiento»). «Nivel del ojo» coloca la cámara a la altura del menisco. Doble clic acerca al objeto. Si la escena se recrea (calidad, contexto restaurado), se conserva la vista. |
| 52 | Paralaje real | La lectura accesible del menisco depende de la altura de la cámara respecto del menisco: pendiente > 0,08 ⇒ ±0,2 mL (una división). Con «Nivel del ojo» la lectura es exacta. |
| 53 | Selección | *Raycast* sobre volúmenes invisibles simples (un cilindro por objeto, partes como la perilla o el botón TARA), nunca sobre la malla detallada. Si el puntero toca un objeto, la órbita de cámara no recibe el gesto. |
| 54 | Calidad automática | Se descartan 4 s de calentamiento (compilación de shaders) y se miden 3 s. < 28 fps ⇒ baja un nivel; > 55 fps en Media ⇒ Alta. Nunca se cambia mientras se sostiene un objeto o la física lo está apoyando. Ajuste manual en «Ajustes». |
| 55 | Sala en GPU integradas | La sala ocupa casi toda la pantalla. En Media, paredes/suelo/techo mates usan Lambert y la mesada pierde el barniz; en Baja todo lo no metálico usa Lambert. Reduce ~50 % el tiempo de GPU (ver RENDIMIENTO.md). |
| 56 | Sombra de contacto | En Baja (sin sombras proyectadas) cada objeto lleva un disco difuso bajo su base. |
| 57 | Pérdida de contexto WebGL | Se avisa al estudiante; al restaurarse, el lienzo se recrea por completo a partir del estado del dominio (que nunca se pierde). Probado con `WEBGL_lose_context`. |
| 58 | Carga diferida | La escena (R3F, drei, Rapier con su WASM, ~2,9 MB) se descarga al entrar al laboratorio; la portada pesa ~0,9 MB. |
| 59 | Pruebas e2e con GPU | Playwright lanza Edge con `--enable-gpu --ignore-gpu-blocklist` y un solo *worker*, para medir el rendimiento real y no el rasterizador por software. |
| 61 | Herramientas con imán | Para agilizar el ejercicio, espátula, pala, gotero y piseta actúan **sin soltar el clic**: si la punta queda 0,2 s a menos de 1,5 cm de la boca de un recipiente sobre el que la herramienta puede hacer algo, se acopla con una aproximación suave y hace la acción natural (cargar, depositar, aspirar) y vuelve a seguir al puntero. Gotero y piseta cargados se quedan alineados con la boca (clic derecho / `P` = gota o agua) hasta alejarse 3 cm. Solo atraen los recipientes válidos (espátula vacía → frascos; cargada → tubos/vasos/papel), así que cruzar por encima de otros frascos no hace nada, y la acción no se repite sobre el mismo recipiente hasta salir de él. El dominio recibe los mismos comandos que antes (`scoop`, `tapTool`, `aspirate`, `dispenseDrops`); soltar sobre el recipiente sigue funcionando. |
| 62 | Acople piseta ↔ recipiente | La boquilla de la piseta está a 5,5 cm de su cuerpo, así que apuntarla es incómodo. La piseta se acopla también cuando su **cuerpo** queda a menos de 3 cm del recipiente (por cualquier lado): se desplaza por encima del recipiente y baja al lado con la boquilla sobre la boca. Soltarla cerca la deja en reposo acoplada. En sentido inverso, soltar una probeta o un vaso a menos de 4 cm del punto bajo la boquilla de una piseta en la mesada lo encaja ahí (si el sitio está libre); mientras se arrastra, la piseta se resalta. Pulsar la piseta en reposo sin mover = apretar; arrastrarla = separarla. Mover el recipiente deja la piseta en la mesada (no la arrastra). |
| 63 | Acople para verter | Cada transferencia de la práctica tiene acople y animación. Un recipiente con contenido que se detiene 0,35 s con su cuerpo a menos de 2,5 cm de un receptor válido (tabla `POUR_TARGETS`) se acopla: el pico queda sobre el centro de la boca y la pose se recalcula con la inclinación para que el pico no se mueva (sin atravesar el receptor ni la mesada). Clic derecho / `P` / «Verter (mantener)» inclinan a 40°/s (máx. 125°); al soltar se endereza a 120°/s. Rueda y Q/E ajustan (hacia el receptor = verter). Soltar el clic izquierdo lo endereza y lo apoya al lado. Las zonas de apoyo (placa, baño, gradilla, balanza) tienen prioridad; un recipiente vacío no se acopla. El caudal sigue saliendo de la geometría (nivel frente al pico). |
| 64 | Resto de interacciones | Varilla y sonda entran solas al acercarlas a la boca (la varilla sigue en la mano para agitar; la sonda queda colocada); al sacar la varilla no vuelve a entrar en el mismo vaso hasta alejarla. La espátula sucia se limpia sola sobre el papel absorbente. Soltar un vaso a menos de 6 cm del sitio bajo la espiga del embudo montado lo coloca sobre la placa base con la espiga tocando la pared interna. La placa base del soporte es una plataforma (1,2 cm), no un obstáculo. El papel absorbente se lleva al charco y se frota; el vidrio de reloj, la varilla y la sonda se deslizan a su sitio; lo que se apoya inclinado se endereza mientras baja. |
| 65 | Apretar la piseta | Apretar la piseta (mantenerla pulsada, botón «Apretar», `P`, clic derecho) nunca moja la mesada: si la boquilla no está sobre un recipiente, se acopla sola al recipiente válido más cercano a menos de 8 cm (probeta, vaso, tubo, cápsula o embudo) y entonces echa el agua; si no hay ninguno, no aprieta y lo avisa. |
| 66 | Color del agua | El agua se dibuja azul claro (no casi incolora) con un poco de luz propia y un menisco azul oscuro: dentro de la probeta estrecha, sobre la mesada oscura, el agua transparente no se distinguía y parecía que la probeta no se llenaba. Las suspensiones y disoluciones coloreadas se mezclan a partir de ese tono. |
| 67 | Lavado del residuo | Solo cuenta como lavado (`washMl`) el agua de la piseta que llega al embudo o al vaso de la mezcla después de que la **mezcla** empezó a pasar por el filtro (`mixtureFunnelPourMl` > 0,5 mL). Antes, el agua de humedecer el papel ya iniciaba el contador y empujaba el lavado fuera del rango 1,6–2,8 mL. |
| 68 | Receptor bajo el embudo | El vaso que recibe el goteo del embudo no es destino de vertido (su boca queda bajo el cono): acercar la mezcla por cualquier lado acopla con el embudo, nunca con el vaso del filtrado (que se saltaría el filtro). Al levantar ese vaso de debajo del embudo no se acopla para verter en él hasta alejarlo. |
| 69 | Nombres y descripciones | La varilla se llama «Varilla de vidrio (agitador)» en la lista de material, igual que el repuesto y las pistas. La descripción de una suspensión lleva el color del sólido suspendido («suspensión negra», «suspensión amarilla») en lugar de «oscura» para todo. |
| 70 | Espátula y rótulos | La espátula cargada solo deposita en el tubo cuyo rótulo corresponde a su muestra (`tubeRefusesLoad`, dominio y escena). Un tubo con otro rótulo la rechaza (`WRONG_TUBE`); uno sin rótulo también, si ya hay un tubo rotulado para esa sustancia (`USE_LABELED_TUBE`). Si ningún tubo lleva ese rótulo, se permite (el rótulo faltante lo penaliza la rúbrica). El imán no atrae los tubos rechazados y se avisa al acercar o soltar la espátula. La carga sigue en la espátula. Aplica en todos los modos. El error A1 (mal rotulado) ya solo ocurre al re-rotular un tubo después de añadir la muestra. |
| 71 | Etiquetas de nombre | Cada objeto lleva siempre una etiqueta con su nombre corto (`tag.*` en la traducción; si falta, el nombre completo), no solo al seleccionarlo. Los tubos añaden su rótulo («Tubo 4 · NaCl»); en gradilla y bandeja se escalonan en altura para no taparse; bandeja y gradilla la llevan delante. Se dibujan sobre todo (sin prueba de profundidad) con un alto mínimo de 17 px en pantalla. La del objeto seleccionado tiene borde ámbar. Se ocultan las del material roto, el papel dentro del embudo, la herramienta en reposo sobre una boca y la varilla o sonda metidas en un recipiente. Ajustes → «Mostrar el nombre de cada objeto» (activado por omisión). |
| 72 | Demostración automática | «Ver demostración» (portada) abre un laboratorio del modo Práctica con semilla fija (`DEMO_SEED`) en el que el simulador hace la práctica completa (Partes A y B, 23 pasos). Un director (`app/demo/director.ts`) maneja una «mano virtual» que usa el MISMO controlador que el estudiante: toma objetos con `beginDrag` (camino del teclado), mueve el objetivo del arrastre, deja que actúen los acoples, el imán de herramientas, la piseta y el vertido, y pulsa los mismos botones del panel de acciones (Rotular, Tarar, Agitar, Abanicar, potencia, pinza). No hay atajos en el dominio salvo respaldos con el comando equivalente si un gesto no responde en su tiempo límite (se registra en la consola). El guion está en `app/demo/script.ts` y los textos en `demo.*`. Panel con paso n de N, explicación, nota contextual, pausa (detiene escena, mano y simulación), velocidad ×0,5–×4 y «Saltar paso» (×14). Los tramos repetitivos (6 tubos, pesada) se aceleran solos y las esperas largas (calentar, gotear, evaporar, enfriar, cristalizar) aceleran el tiempo de simulación con aviso. Durante la demostración el usuario solo mueve la cámara; no se guarda ni se evalúa. Al terminar: «Hacerlo yo» en modo Práctica o Guiado (semilla nueva), ver de nuevo o salir. La demostración llena en la libreta solo lo observado (estado, color, olor, solubilidad, evidencia; Cuadro 2.2); la fórmula, la clasificación y las actividades quedan para el estudiante. |
| 73 | Contaminación cruzada | Solo se marca `CROSS_CONTAMINATION` cuando la carga de la espátula se tomó con restos de OTRA sustancia (`Vessel.mixedLoad`, puesto en `scoop` cuando cambia la sustancia sin limpiar). Antes se marcaba cada depósito con más de un componente, así que pesar la mezcla carbón + KNO₃ avisaba de contaminación en cada espátula. |
| 74 | Aviso del tubo equivocado | El aviso de la espátula sobre un tubo con otro rótulo exige detenerse 0,45 s encima: pasar por encima camino al tubo correcto no avisa. |
| 60 | Desplazamiento por borde | Arrastrar un objeto a menos de 40 px del borde desplaza la cámara lateralmente (como en v2). |

## Práctica 4 — Reacciones químicas

| # | Tema | Decisión |
|---|---|---|
| P4-1 | 2.5D → 3D | Se usa la escena 3D de las Prácticas 2 y 3 (R3F + Rapier), sus perfiles de cristalería y su controlador de arrastre. |
| P4-2 | Motor químico | Motor genérico en `simulation/chemistry` (especies explícitas, reacciones balanceadas como grado de avance, equilibrios rápidos, Ksp) en lugar de reglas por experimento: los errores (gotero contaminado, NaOH equivocado, tubo sucio) producen su química sin casos especiales. |
| P4-3 | Mezcla espacial | Cada recipiente tiene dos celdas («bulk» y «pluma»): lo añadido reacciona primero localmente (remolino rosa, precipitado donde cae la gota) y se homogeneiza según la agitación medida en la escena. |
| P4-4 | Fe(OH)₃ | Ksp del hidróxido amorfo (4·10⁻³⁸) y vía desde FeOH²⁺; con 1:1 en volumen el OH⁻ es limitante y queda Fe³⁺ amarillo en el sobrenadante, como pide la especificación. |
| P4-5 | Mechero | Se reutiliza el mundo de la Práctica 3 como sub-mundo (`w.gas`) y sus vistas (`FlameView`, `HoseView`) con una fuente de datos inyectada; los eventos del gas se reenvían con `params.gas`. |
| P4-6 | Ecuaciones | Se validan por átomos y carga con `parseFormula` (no por texto); H₃O⁺ equivale a H⁺ + H₂O; los iones complejos solo se presentan conceptualmente. |
| P4-7 | Evidencia | Las etapas cumplidas quedan fijadas en el mundo (`stage:*`) cuando se observan: desechar los residuos al final no borra la evidencia de los experimentos. |
| P4-8 | Desechos | Un vertido continuo al mismo contenedor es una sola disposición; la categoría depende de todo lo que tenía el recipiente (también el sedimento). El cobre y los sólidos nunca van al desagüe. |
| P4-9 | Gotero contaminado | Al apretar la perilla dentro del frasco el resto de HCl pasa al frasco (`BOTTLE_CONTAMINATED`); con 0,25 mL de HCl 0,10 M solo se forma HCO₃⁻ (menos CaCO₃). El CO₂ aparece solo si el ácido supera al carbonato, como en la realidad. |
| P4-10 | Luz del Mg | La escena limita la exposición de la cámara y oscurece la vista si se mira la cinta sin pantalla (`LOOK_DIRECT`). |
| P4-11 | Demostración | Igual que en la Práctica 2: mano virtual sobre el controlador real; respaldos con el comando equivalente solo si un gesto no responde (se registran en consola). |
| P4-12 | Sala cerrada y cámara | La sala (las tres prácticas) es un recinto cerrado con paredes laterales y frontal (puerta, ventanales, ducha de seguridad, pizarra, batas); `ROOM` en `engine/scene/room.ts`. La cámara no sale del recinto (`confineCamera`), no rodea por detrás de la mesada (azimut ±1,25 rad), no pasa de la vista casi cenital y se aleja como máximo 190 cm (`ORBIT_LIMITS`). Niebla leve hacia el fondo y viñeta suave para centrar la vista en la mesada. La geometría estática de la sala se fusiona por material (`mergeStatic`) para no superar el presupuesto de llamadas de dibujo. |
| P4-13 | Página de inicio | Inspirada en mindrobotics.com: papel crema, tinta casi negra, acentos verde azulado/coral/amarillo, logotipo gigante «QUIK LABS», titulares con palabras en píldoras de color y una escena Three.js en dibujo lineal (relleno plano de dos tonos, casco invertido para la silueta, aristas de 2 px con `LineSegments2`, vidrio con borde de tinta por ángulo de visión) fija detrás del contenido. La cámara interpola entre vistas por sección (`data-cam`); la sección de la valoración es alta y pegajosa, y su avance fija los mL de NaOH. El modelo es el mismo que el de la Práctica 4 (balance de protones con Kw; fenolftaleína entre pH 8,2 y 10), con pruebas propias. La página tiene paleta propia en claro y en oscuro: sigue el modo del sistema y el botón sol/luna lo fija para toda la aplicación (`app/theme.ts`, `data-theme` en `<html>`; si la elección coincide con el sistema se vuelve a seguir al sistema). En oscuro la escena se reconstruye con `DARK_PALETTE` (líneas claras sobre papel casi negro verdoso) conservando los mL de la valoración. Three.js se carga en un fragmento aparte. Las imágenes de la galería son capturas reales del simulador (demostraciones y escenas montadas con comandos del dominio). `LabCards` conserva los botones de entrada, así los enlaces `#p2`/`#p3`/`#p4` y las pruebas no cambian. |
| PL-1 | Plataforma académica (beta) | Backend en el mismo Worker (Hono) con `run_worker_first: ["/api/*"]`; datos en un documento JSON en KV (semilla del repositorio si KV está vacío), elegido por el equipo en lugar de una BD para la beta. Sin registro: altas solo por la administración (licencia). Acceso del estudiante = cuenta activa + licencia vigente + matrícula activa en un curso vigente; prácticas según las fechas que fija el docente. PBKDF2 con 30 000 iteraciones (≈ 4 ms, cabe en el límite de CPU del plan gratuito; las iteraciones quedan en el hash). Sesión en cookie httpOnly firmada; `tokenVersion` revoca sesiones. CSRF: escrituras solo `application/json`. El núcleo (`worker/core`) no depende de Cloudflare: la API se prueba en Node con un KV en memoria. La portada ya no abre laboratorios: las tarjetas llevan al login. |
| PL-2 | D1 en lugar de KV | Los datos pasan de un documento JSON en KV a tablas en Cloudflare D1 (SQLite): claves únicas (correo, carné, matrícula, intento), transacciones por lote (cambio + auditoría), consultas agregadas (calificaciones) y migraciones versionadas. Las reglas (`service.ts`) no cambiaron de comportamiento; solo su acceso a datos (`repo.ts`). Las pruebas de la API usan `node:sqlite` con las mismas migraciones (sin Cloudflare). Se eligió D1 frente a PostgreSQL por mantener un único despliegue en Workers; Postgres vía Hyperdrive queda como siguiente paso si la universidad lo requiere. Los datos de producción se migraron desde KV sin pérdidas. |
| PL-3 | Notas validadas en el servidor | La nota del navegador ya no se usa. El cliente envía el estado final (mundo sin eventos + libreta, gzip), las opciones de creación y la cinta de comandos `[tic, comando]` (todo comando que el runtime aplica, incluidos los movimientos del puntero, y una marca `#resume` cuando se reanuda). El Worker importa el dominio puro (`src/practices/grading.ts`; la regla ESLint del Worker permite `simulation/` y `practices/`, no la interfaz) y: recalcula la evaluación con la rúbrica; reconstruye el mundo inicial y compara semilla, parámetros, escenarios e incógnita; revisa el reloj (`timeS = tick·dt`), la conservación (P4: átomos y carga; P5: elementos) y el modo exigido por el curso. Los problemas se anotan, no rechazan la entrega. La repetición completa (≈ 1,7 s por hora simulada en la P6) no cabe en los 10 ms del plan gratuito: la hace el navegador del docente («Verificar intento») y el resultado se guarda en la entrega. La restauración segura al reanudar pasó de los stores a `practices/practice-0N/resume.ts` para que la app y la repetición hagan exactamente lo mismo. Las banderas de etapa (`stage:*`) dependen del ritmo de la interfaz y se excluyen de la comparación exacta. La cinta se guarda por bloques en IndexedDB; la parte aún no confirmada viaja con el guardado síncrono de `localStorage`, así un cierre de pestaña no la desincroniza. |
| PL-4 | Registro único de laboratorios | La lista de laboratorios (id, área y orden) vive en `src/labs/registry.ts`, código puro que importan el Worker, la calificación y la interfaz; `LabId`, `LAB_IDS`, rutas, catálogo, títulos y el patrón de id de intento salen de ahí. Lo propio de cada laboratorio en la interfaz (pantalla diferida, store, intento guardado) está en `src/app/labModules.tsx`, tipado `Record<LabId, …>` para que TypeScript exija la entrada. `course_labs.lab_id` ya no tiene la lista en un CHECK (migración 0030): la valida el Worker, así sumar un laboratorio no reconstruye la tabla ni exige migrar antes de desplegar. Los textos de `src/locales/es/*.json` se cargan todos con `import.meta.glob`; una prueba impide claves de primer nivel repetidas entre archivos. |

## Práctica 5 — Relaciones estequiométricas

| # | Tema | Decisión |
|---|---|---|
| P5-1 | Balanza de triple brazo | Se modela el fiel como oscilador amortiguado con ruido de Ornstein–Uhlenbeck; la lectura es la suma de las pesas (no un display) y solo vale con el fiel quieto en la marca ≥ 1 s, el cero comprobado y la carga a temperatura ambiente. Así esperar, calibrar y no pesar en caliente tienen consecuencia real en los datos. |
| P5-2 | Mechero | Igual que en la Práctica 4: sub-mundo de la Práctica 3 (`w.gas`) y sus vistas; el calor sobre el tubo sale de la potencia de la llama × fracción captada × contacto geométrico con la muestra. |
| P5-3 | Cinética | Arrhenius con vía catalizada y sin catalizar, saturada (`k/(1+k/kMax)`) para que la descomposición dure minutos y no se dispare; la pérdida de sólido depende de la rapidez de O₂ y del ritmo de calentamiento, por eso la técnica gradual importa. |
| P5-4 | Evaluación con las masas del estudiante | Los cálculos se corrigen contra lo que corresponde a las lecturas válidas del propio intento (`expectedResults`), no contra un valor ideal; la revisión explica las causas (KClO₃ sin descomponer, sólido expulsado, humedad, lecturas en caliente o sin calibrar). |
| P5-5 | Sin física de caída | Los objetos de esta práctica no caen con Rapier: el controlador los apoya en su soporte (platillo, pinza, gradilla) o en la mesada; un tubo sin soporte se acuesta. La sala conserva sus colisionadores. |
| P5-6 | Accesibilidad de la balanza | Lupa con la escala del fiel y las pesas, vista frontal a la altura del fiel y controles de pesas en el panel; la lupa nunca muestra la masa del objeto, solo lo que la balanza indica. |
| P5-7 | Vista de la estación D | La boca del tubo apunta al fondo de la campana; la estación D mira desde un costado para que se vea la inclinación. |
| P5-8 | Plataforma | `p5` se agrega a `LabId`; la migración `0002_course_labs_p5.sql` reconstruye `course_labs` (SQLite no permite cambiar un CHECK) conservando los datos. |

## Práctica 6 — Calorimetría

| # | Tema | Decisión |
|---|---|---|
| P6-1 | 2.5D → 3D | Se usa la escena 3D de las prácticas anteriores; los objetos se apoyan donde el controlador los deja (sin caída física), como en la P5. |
| P6-2 | Balanza compartida | La balanza de triple brazo pasó a `simulation/instruments/triple-beam.ts` (dominio) y `engine/instruments/tripleBeam3d.ts` (vista) para reutilizarla; la P5 conserva su copia para no alterar sus resultados calibrados. |
| P6-3 | Calorímetro por nodos | Metal, dos capas de agua, vaso y ambiente: la agitación es física (cambia la mezcla y el contacto metal–agua), no un adorno; sin agitar el termómetro ve una temperatura distinta de la media. |
| P6-4 | Tubo en el baño | El vidrio que asoma sobre el agua se trata como una aleta débil; sin eso el metal nunca llegaba cerca del baño. Con 10 min de ebullición queda a ≈ 1 °C. |
| P6-5 | Máximo | El registro del máximo se juzga con la pendiente de la lectura (aún subiendo → «pronto») y con su caída desde el pico real (> 0,15 °C → «tarde»). Las pérdidas del vaso se ajustaron para que una lectura tardía pierda ≈ 0,15 °C en 3 min. |
| P6-6 | Metal discreto | Clavos y perdigones son piezas con masa propia que se mueven entre frascos, espátula, tubo y vaso; pueden quedar pegadas o caer fuera. El volumen del metal (densidad, empaquetamiento) decide si queda bajo el nivel del baño. |
| P6-7 | Bomba | Perfiles genéricos (sin marcas), enclavamientos en el dominio y explicación de que la operación real depende del fabricante; el registro de acciones se encadena por hash (§28.2). |
| P6-8 | Plataforma | `p6` en `LabId`; migración `0003_course_labs_p6.sql`. |

## Práctica 10 — Gases ideales y ley de Boyle

| # | Decisión | Detalle |
|---|---|---|
| P10-1 | PixiJS → 3D | Se usa la escena 3D de las prácticas anteriores; los objetos se apoyan donde el controlador los deja. |
| P10-2 | Dos modos | Curricular (tabla de vapor, 13,5, sin disolución: R ≈ −1 %) y realista (Henry, ρ(T), transitorios térmicos y elasticidad: R ≈ −12 %); el modo se muestra siempre en una etiqueta. |
| P10-3 | Bureta | Nivel y volumen se resuelven juntos (la presión depende del nivel y el volumen de la presión); el aforo se hace con la llave dejando entrar aire. |
| P10-4 | Balanza analítica | Módulo nuevo `simulation/instruments/analytical-balance.ts`; «estable» = lectura dentro de ±2 divisiones durante 1,5 s con las puertas cerradas. |
| P10-5 | Émbolo | La mano es un resorte implícito con fuerza máxima: sostener el émbolo es necesario para una lectura estable; soltarlo deja que la presión lo mueva. |
| P10-6 | Réplicas | Una réplica termina al vaciar el reactor; las lecturas se asignan a la réplica por tiempo. Sacar la bureta para rellenarla no cuenta como error. |
| P10-7 | Panel accesible | La bureta se puede llevar al baño e invertir desde el panel, sin arrastrar. |
| P10-8 | Plataforma | `p10` en `LabId`; migración `0005_course_labs_p10.sql`; adaptador `p10` en la calificación del servidor. |

## Práctica 1 — Instrumentación científica y densidades

| # | Decisión | Detalle |
|---|---|---|
| P01-1 | Secuencia propia | Reconocimiento inicial, B→C→D y análisis final; no se reproduce el manual y se atribuye su procedencia. |
| P01-2 | Estadística separada | Media, desviación absoluta media, desviación estándar e incertidumbre son funciones distintas (`metrology/uncertainty.ts`). |
| P01-3 | Material del cilindro | Aluminio didáctico 2,70 g/cm³ por defecto; latón y acero desde la portada del docente (hipótesis declarada). |
| P01-4 | Clavos | Hierro idealizado; el escenario de lote mezclado incluye un clavo de aluminio rotulado como tal. |
| P01-5 | Probeta para ~2,5 mL | Se conserva como limitación pedagógica: la incertidumbre relativa grande se cuantifica en la tabla C. |
| P01-6 | ρ(T) del agua | Polinomio restringido a 0–40 °C (fuera devuelve NaN); su procedencia queda pendiente de validación antes de publicar. |
| P01-7 | Convención metrológica | Rectangular (a/√3) o directa, elegida por el docente y declarada en la libreta; nunca se confunde semiancho con incertidumbre estándar. |
| P01-8 | Un perfil geométrico | `density-world/geometry.ts` gobierna volúmenes, niveles, menisco, graduaciones y la escena. |
| P01-9 | Balanza compartida | Reutiliza el modelo de balanza analítica de la P10 con parámetros de granataria (600 g, 0,01 g). |
| P01-10 | Apoyos y acoples | El controlador decide apoyos y receptor del vertido (la boca más alta en alcance recibe el chorro: la probeta, no la bandeja); derrames y golpes se registran en el dominio. |
| P01-11 | Comparación justa | Los cálculos se califican contra las lecturas del propio estudiante; la técnica se evalúa aparte. |
| P01-12 | Etapas por evidencia | La máquina avanza por banderas de evidencia, con libertad de orden local. |
| P01-13 | Seguridad recuperable | Propipeta contaminada y platillo mojado muestran una banda persistente con la acción para resolverlos; nunca un modal irreversible. |
| P01-14 | Reanudación segura | `sanitizeOnResume01` interrumpe vertidos y pipeteo al restaurar un intento. |
| P01-15 | Temperatura real | La muestra evoluciona térmicamente; la lectura registra la temperatura del instante en que se lee. |
| P01-16 | Respuestas abiertas | Procedimiento, fuentes y preguntas se derivan a revisión docente cuando no hay criterio determinista fiable. |
| P01-17 | Plataforma | `p01` en `LabId`; migración `0006_course_labs_p01.sql`; adaptador `p01` en la calificación del servidor. |

## Práctica 7 — Enlaces y propiedades

| # | Decisión | Detalle |
|---|---|---|
| P7-01 | Identificador | Se consultaron los `LabId` ocupados (`p01`, `p2`–`p6`, `p10`) y se asignó `p7`, libre y coincidente con el documento temático. |
| P7-02 | Selección de sustancias | Núcleo (Cu, grafito, NaCl, sacarosa, etanol, isopropanol, ácido acético, aceite mineral, parafina, agua, heptano) y ampliación (Al, Fe, bronce, KCl, NaHCO₃, CuSO₄·5H₂O, glicerina, acetona, naftaleno); el magnesio y el sulfato de sodio quedaron fuera para no alargar la experiencia. |
| P7-03 | Disolvente apolar | n-Heptano de composición definida en lugar del éter de petróleo; este queda bloqueado sin ficha (S14). |
| P7-04 | Sin reglas absolutas | El resultado de cada mezcla sale del par soluto–disolvente con ficha, no de «lo semejante disuelve a lo semejante». |
| P7-05 | Dos instrumentos | Detector de dos puntas (corriente con fuente limitada) y conductímetro (κ con celda, calibración y temperatura) con modelos distintos; la luz del detector no es una medida de κ. |
| P7-06 | Contrastes obligatorios | Grafito (red covalente que conduce) y ácido acético (molecular, ionización parcial) están en la ruta y en la matriz. |
| P7-07 | Pares sin ficha | Etanol, isopropanol, acetona y ácido acético con heptano, y todo lo del éter de petróleo y del NaOH en agua, quedan sin simular: se avisa en lugar de inventar un resultado. |
| P7-08 | Observación e interpretación | Las observaciones se guardan con fases, sólido remanente, turbidez y tiempo; la interpretación del estudiante se califica aparte (no hay doble penalización). |
| P7-09 | Seguridad | Solo virtual, sin fuego; NaOH bloqueado salvo permiso docente; guantes elegidos según la ficha (látex incompatible con hidrocarburos); frascos de disolvente tapados; equipo eléctrico mojado no enciende. |
| P7-10 | Sensor | Factor de celda real ≠ 1 sin calibrar; la calibración ajusta al valor ELEGIDO en el equipo (un valor que no corresponde al vial sesga todo lo siguiente). Rangos y valores pendientes de la hoja técnica. |
| P7-11 | Lecturas propias | Se evalúa el razonamiento sobre lo que el estudiante podía medir; la verdad del motor solo se muestra en Docente y después de la entrega. |
| P7-12 | Incógnitas | Una iónica soluble y una molecular por semilla (S10 fija NaCl/sacarosa, S07 pone ácido acético); su identidad no aparece en la escena, el DOM ni las descripciones accesibles. |
| P7-13 | Etapas por evidencia | XState con `always` y banderas fijadas (`stage:*`); ninguna exige acertar una hipótesis o una clasificación. |
| P7-14 | Reanudación | `sanitizeOnResume07` detiene vertidos, goteros y agitación, abre el circuito, retira las puntas y deja la sonda sin medición activa; no limpia nada. |
| P7-15 | Perfil común | `bonding-world/geometry.ts` gobierna niveles de las fases, menisco, marcas, profundidad de la sonda y la escena. |
| P7-16 | Indeterminado | «Indeterminado» con limitación justificada recibe crédito parcial; una categoría sin dos pruebas independientes, no. |
| P7-17 | Traslados por compartimento | Lo disuelto viaja disuelto y el sedimento como sólido (corrigió un error en el que una solución vertida volvía a «disolverse» en el vaso). |

## Práctica 8 — Síntesis orgánica comparativa

| # | Decisión | Detalle |
|---|---|---|
| P8-01 | Identificador | Ocupados `p01`, `p2`–`p7` y `p10`; se asignó `p8` (no se asumió por el título de la guía). Migración `0008_course_labs_p8.sql`. |
| P8-02 | Tres rutas, una práctica | ISO (predeterminada), ASA y MS son configuración de `p8`; la ruta se fija al crear el intento y es parte del estado fijo que verifica el servidor. `compareTwo` = dos intentos independientes. |
| P8-03 | Catalizador de ASA | La guía escribe «ácido sulfúrico (H3PO4)»: se usa ácido FOSFÓRICO (85 % m/m declarado en la ficha); el H₂SO₄ está en la mesada como distractor y se rechaza (ORG25). |
| P8-04 | Pureza ≠ masa | Rendimiento aparente (sin recortar), pureza solo con ensayo del analizador, rendimiento corregido solo con esa pureza; el intervalo de fusión indica impurezas pero no da un porcentaje. |
| P8-05 | Fischer reversible | Modelo cinético con K_eq = k_f/k_r; el agua (inicial, del catalizador o del lote) baja el avance; el catalizador cambia la velocidad, nunca K_eq ni la masa teórica. |
| P8-06 | Constantes curriculares | k_ref, Ea, K_eq, K_D, S_ASA(T), capacidad del desecante y ventanas de destilación son didácticos (`scientificModel: 'curricular-calibrated'`); tiempos elegidos para 70–110 min con aceleración. |
| P8-07 | Conservación por átomos | Las masas molares de la tabla §3.2 (PubChem) se usan tal cual para reproducir §8.1 con 2·10⁻⁵ g; la conservación se audita por elementos C/H/O/Na/P/S (las masas de tabla no suman exactamente las atómicas). |
| P8-08 | Compartimentos de pérdida | Mesada, campana (vapores y CO₂), residuo del analizador, película exterior y herramientas: nada se borra; la limpieza de un derrame lo lleva al residuo sólido. |
| P8-09 | Sin llama | Todas las rutas calientan con placa y baño; el mechero existe para que el intento de encenderlo con inflamables abiertos sea un bloqueo crítico (ORG45). |
| P8-10 | Fases | Hay dos fases solo con un orgánico poco soluble y agua en exceso respecto de la saturación y de los codisolventes; la mezcla de reacción con mucho ácido acético o metanol es homogénea. |
| P8-11 | Embudo | La llave descarga en el recipiente bajo el vástago (o el elegido en el panel); pasar la interfase se detecta solo si había una capa real abajo (> 0,3 mL). El CO₂ del bicarbonato presuriza el embudo tapado: agitar sin ventear bloquea (ORG39). |
| P8-12 | Accidente consumado | Volcar el balón con su contenido (sin aro ni pinza) es el único incidente que anula la seguridad; los bloqueos preventivos se evalúan como conducta. |
| P8-13 | Reanudación | `sanitizeOnResume08` deja nada en la mano, detiene vertidos, goteros, agitación manual y la llave; la placa, el agitador, el vacío y la estufa conservan su estado (apagarlos cambiaría la química). |
| P8-14 | Libreta | Cuadros A/B/C y 10 actividades; las celdas instrumentales llevan `readingId` y `attemptId` (ORG60); las preguntas abiertas quedan para la docente. |
| P8-15 | Demostración | Usa el controlador y los botones de los equipos (lo mismo que el panel accesible); acelera solo las esperas pasivas; un error deliberado no destructivo (paralaje) y su corrección; su cinta se repite por el dominio puro. |
| P8-16 | Fracciones curriculares | El módulo no simula equilibrio líquido–vapor: ventanas gaussianas alrededor de la ebullición; el agua no secada co-destila con el éster (ORG40). |

## Práctica 9 — Huellas de los iones (cationes y emisión a la llama)

| # | Decisión | Detalle |
|---|---|---|
| P9-01 | Identificador | La especificación pide no asumir `p09`: ocupados `p01`, `p2`–`p8` y `p10`; se asignó `p9`. Migración `0009_course_labs_p9.sql`. |
| P9-02 | Color del K⁺ | La guía impresa dice «rosa»; se enseña violeta/lila tenue, visible solo con poca luz local y enmascarable por Na, y se documenta la diferencia (PNN-1). |
| P9-03 | Orden del procedimiento | Predicciones, controles y soportes antes de la separación, conservando la selectividad química: sulfato antes que álcali; álcali sobre la muestra original es E31 (PNN-2). |
| P9-04 | Vidrio de reloj | Solo virtual: aviso permanente, sin combustible ni técnica de ignición; el daño (fisura por tensión térmica, fragmentos) es una consecuencia virtual; el refractario se ofrece para discutir el material (PNN-3). |
| P9-05 | Luz local | `setObservationLight` con alcance `local` oscurece solo el interior de la campana; el alcance `room` se rechaza (E05). HUD, consola, señalización y avisos nunca cambian (PNN-4). |
| P9-06 | Interferencia de Na | Superposición de emisiones en el espectro (no un error aleatorio): el mismo K con más Na se ve amarillo, pero su línea de 766,5 nm sigue en la vista espectral (PNN-5). |
| P9-07 | Constantes por validar | Ksp, velocidades, sedimentación, catálogo de líneas y eficiencias son curriculares `[VALIDAR]`; bloquean la publicación hasta revisión (PNN-6). |
| P9-08 | Reactivos de amonio | (NH₄)₂SO₄ y NH₄OH se modelan con NH₄⁺ para no introducir Na ni K que alteren la llama; la acidez de la muestra (HNO₃) consume álcali antes de precipitar el Fe (E35). |
| P9-09 | Apoyos controlados | Gradilla, rotor, platillo, celda del turbidímetro, llama y soporte sobre el emisor son apoyos con nombre que fija el controlador, como en P7/P8; sin Rapier dinámico (PNN-7). Los recipientes bajos (vidrio, refractario) aceptan la punta con menos profundidad. |
| P9-10 | Centrífuga determinista | Desbalance por masa de los tubos opuestos (≤ 0,3 g), simetría por posición, tapa y rampa; la sedimentación es un modelo del dominio, no una animación (PNN-8). |
| P9-11 | Evaluación por escenario | La composición sale de la semilla y de los escenarios; la identificación se compara con lo inferible por las pruebas del intento y con la verdad del escenario (PNN-9). |
| P9-12 | Percepción accesible | Cada observación tiene etiqueta textual y la vista espectral una tabla de líneas; en Evaluación no se nombra el catión (PNN-10). |
| P9-13 | Color de la llama 3D | La vista mezcla la llama sola (azul) con el color de la MUESTRA según su contraste, igual que la categoría registrada; la llama no lleva contorno cel shading. |
| P9-14 | Ganancia espectral | Las intensidades se escalan por la ganancia (×1/×4/×16) y saturan > 1 (E10); la línea débil del K exige subir la ganancia, como hace la demostración. |
| P9-15 | Demostración | Diez secuencias de §15 con el controlador real; acelera solo esperas pasivas; termina sin errores de técnica; un contrapeso nuevo para la segunda centrifugación (no se quita agua). Su cinta se repite por el dominio puro. |

## Biología B01 — Del preparado a la observación (microscopía y estereoscopía)

| # | Decisión | Detalle |
|---|---|---|
| B01-01 | Identificador | Por decisión del usuario, Biología usa el prefijo `b` (`b01`…`b10`). Se amplió el formato en cliente (`LabId`, rutas), Worker (`LAB_IDS`), cinta y calificación (`seedFromAttemptId` acepta `bNN-`). Migración `0010_course_labs_b01.sql` (PNN-13). |
| B01-02 | Fotografías | Por decisión del usuario se entregan ILUSTRACIONES didácticas procedurales rotuladas como tales (`captureQuality: 'illustrative'`). El manifiesto versionado con hash y regiones anotadas ya está en el dominio; la subida de fotos (almacenamiento de objetos + pantallas admin/docente) queda para otra iteración (PNN-1, PNN-11). |
| B01-03 | Foto única = 2D | Una vista por objetivo; no se fabrica detalle de 40X que el manifiesto no declare observable; el estereoscopio se rotula «vista 2D» salvo el escenario S15 con par L/R (PNN-2, PNN-3). |
| B01-04 | Fresco frente a fijo | Montaje húmedo completo solo para el portaobjetos en blanco; la lámina fija rechaza gota y otro cubreobjetos (E42, E43) y vuelve a su ranura (PNN-4). |
| B01-05 | Instrumentos compartidos | `simulation/instruments/optical` y `simulation/specimens` sirven a las próximas prácticas de Biología; la práctica solo define muestras, errores y rúbrica (PNN-5, PNN-15). |
| B01-06 | Parámetros pendientes | FN (18 mm), distancias de trabajo, pasos de mandos, σ de nitidez, gota y burbujas llevan `source` y estado `pending`/`hypothetical` en `params.ts`; no se presentan como reales (PNN-6). |
| B01-07 | Forma del mundo | Se siguen las convenciones de las prácticas recientes (objetos con apoyo con nombre, evidencia, errores con latch) en lugar del esquema literal de §6.3; el contenido serializable es el mismo (asignación congelada, montajes, instrumentos, líquidos, observaciones). |
| B01-08 | Burbujas | Fracción determinista f(ángulo, velocidad, líquido) y posiciones del RNG serializable; un descenso plano deja además una burbuja sobre el tejido; levantar la cubierta las elimina (PNN-8). |
| B01-09 | Separación y choque | Banda persistente bajo 0,3 mm que impide seguir acercando con el macro; un salto que cruza el contacto o el micro hasta el contacto produce el choque: el accidente anula solo la seguridad (PNN-10). |
| B01-10 | Observación | `observe` abre el ocular; `captureObservation` exige 1,5 s de vista estable y deriva la evidencia del estado (no recibe píxeles). La vista del ocular es solo presentación (PNN-7). |
| B01-11 | E23 y E34 | E23 cuenta giros del micrométrico solo mirando por el ocular y se reinicia al usar el macro; E34 exige perder una estructura visible al alejarse (no basta con que cambie el número de regiones). |
| B01-12 | EPP | Requeridos bata, calzado cerrado, cabello recogido y manos limpias; guantes opcionales (§11.1: no se universalizan para un microscopio limpio). |
| B01-13 | Curso de la semilla | Se agregó «Biología General I» (`c_bg1_01`) con la docente de Química G01 y dos estudiantes, para probar la tarjeta, el panel y la entrega. |
| B01-14 | Demostración | Error deliberado E10 (cubierta rápida y casi plana) y su recuperación (levantar y bajar inclinada y lenta), como pide §16. |

### B01 — revisión de instrumentos y manipulación directa (26-10-2026)

Especificación «B01 — revisión de instrumentos ópticos realistas y manipulación directa». Se implementó la fase 1
(equipos, gestos, errores, escenarios, pruebas y demostración); la biblioteca de fotografías queda para una fase 2.

| ID | Decisión | Detalle |
|---|---|---|
| B01-OPT-01 | Equipos articulados | `engine/optical/models/`: microscopio binocular (proporciones de un LX 400: brazo en «C» con nariz, cabezal negro a 30°, revólver inclinado, platina mecánica con mandos coaxiales X/Y, condensador de Abbe con palanca del iris, macro/micro coaxiales a ambos lados) y estéreo de zoom (proporciones de un Luxeo 6Z: base con platina iluminable, columna, carro con cremallera, zoom a ambos lados, cabezal a 45°). Sin logotipos ni marcas. Cada conjunto rígido se fusiona en una malla por material: 152 llamadas en la estación C (presupuesto 200). |
| B01-OPT-02 | Interacción primaria | Clic sostenido y arrastre sobre la pieza (`parts.ts`, `gestures.ts`): el punto tomado del borde sigue a la rueda (tangente proyectada, vale de frente y de canto; si pasa al lado oculto se vuelve a tomar el de delante); palancas con recorrido; deslizamientos para los oculares y el carro del estéreo. Rótulo y cursor al pasar. El panel queda plegado bajo «Mandos accesibles» y emite los mismos comandos. |
| B01-OPT-03 | Un solo dominio | La tabla `KIN` relaciona el ángulo visible de cada pieza con su magnitud del dominio; la usan el modelo (para dibujar) y el controlador (para enviar). El arrastre se envía una vez por fotograma, cuantizado (cinta reproducible), entre `gesture begin/end`; los errores que dependen del gesto entero (E22, E34, E71, E77, E78) se juzgan desde su inicio. |
| B01-OPT-04 | Cotas pendientes | Ninguna cota se tomó de una ficha: `rigGeometry` y `binocularHead` quedan `pending` en `params.ts`; el paso de los mandos X/Y (12 mm/vuelta) es visual. Las alturas que importan (platina, punta de cada objetivo, lente del estéreo) salen del dominio. |
| B01-OPT-05 | Fotografías (fase 2) | No implementado: carga docente/administración, almacenamiento de objetos, manifiesto con planos focales y renderizado fotográfico del ocular. El ocular sigue con ilustraciones declaradas como tales. S23 queda para esa fase. |
| B01-OPT-06 | 2D no es estéreo | Sin cambios: una foto sola se rotula «vista 2D»; S24 coincide con S16 y no se duplica. |
| B01-OPT-07 | Compatibilidad | Comandos nuevos opcionales (`gesture`, `grip` del revólver, `device` del binocular; sin `device` es el estéreo). Los mundos guardados antes se completan al reanudar (cabezal binocular, gesto en curso) sin mover los mandos. Pruebas `b01-replay-after-upgrade` y `b01-input-parity`. |
| B01-OPT-08 | Pruebas con gestos reales | `b01-mouse.spec.ts` opera los dos equipos con `page.mouse` sobre las piezas (sin panel); `window.__b01` solo lee el estado y la posición en pantalla. |
| B01-OPT-09 | Revólver | Se conservan 3 posiciones a 120° (el dominio y las cintas las usan); ahora gira la vuelta completa (de 4X hacia atrás llega el 40X) y su resorte lo lleva al enclavamiento si se suelta a ≤ 12°. Tomarlo por un objetivo también lo gira, pero es mala técnica (E72). |
| B01-OPT-10 | Pinza | El dominio sigue siendo abierta/cerrada: la palanca soltada más allá de la mitad queda abierta; antes, el resorte la cierra. Un clic simple también la alterna (alternativa rápida). |
| B01-OPT-11 | Errores nuevos sin duplicar | E69–E74, E77–E79 y E83 son hechos nuevos de la manipulación; E75, E76, E80, E81, E82, E84, E85 y E87 ya los cubrían E29/E30, E31, E38, E26, E49/E59, E51, E55 y E61 (`ERROR_ALIASES_B01`). E86 depende de una afirmación de relieve en la libreta que no existe; E88 no puede ocurrir (no hay zonas flotantes). Catálogo: 78 errores. |
| B01-OPT-12 | Binocular del compuesto | Distancia interpupilar y dioptría izquierda en el estado; no cambian aumento ni nitidez. Con la separación lejos de la del usuario, el ocular muestra dos círculos desplazados (solo presentación). |
| B01-OPT-13 | Escenarios S19–S22 | S19 empieza con la cámara de costado; S20 revólver a 60°; S21 portaobjetos torcido bajo la pinza cerrada; S22 estéreo con zoom máximo y la perilla en su tope. La ruta ideal pasa los 22 sin errores. |
| B01-OPT-14 | Revólver de cuatro objetivos (100X) | El compuesto sigue un binocular tipo LABOMED LX 300 (cabezal blanco, tubos negros) con revólver de cuatro posiciones a 90°: 4X rojo, 10X amarillo, 40X azul y 100X de cuerpo negro con aro blanco (1000X, campo FN/100). Los valores del 100X son didácticos (`objective100`, pending): distancia de trabajo 0,55 mm desde el plano del tejido (la separación de enfoque queda sobre `gapWarnMm`), σ 0,005 mm, más luz y diafragma más abierto. A 100X rigen las reglas de gran aumento del 40X (E18, E22, E70); lo que se distingue a 40X se distingue a 100X (los manifiestos no se tocan: su hash está congelado en cada intento). El aceite de inmersión no se modela. Compatibilidad: los intentos nuevos crean el mundo con `turretPositions: 4`; las cintas sin esa opción se repiten con el revólver de tres (120°) y exactamente los parámetros de antes, así la calificación del servidor no marca `FIXED_STATE_CHANGED`. Aplica también a B02 (mismo equipo). |
| B01-OPT-15 | Fotografías reales del ocular (fase 2) | El docente adjunta, por curso y antes de abrir la práctica, una foto por muestra y objetivo (4X/10X/40X/100X) para B01 y B02; la administración sube un juego general para los cursos sin fotos propias. El ocular la dibuja en lugar de la ilustración con el mismo foco, luz, diafragma, platina e inversión (lado menor = campo visual, repetida en espejo al desplazar), solo con el revólver enclavado y el campo sobre la muestra; si falta una, se ve la ilustración. Es solo presentación: la evidencia y la nota siguen saliendo de los manifiestos anotados (hash congelado), así una foto nueva no altera ninguna cinta. Archivos en R2 (`PHOTOS`, bucket `quiklabs-photos`), metadatos en D1 (`lab_photos`, migración 0012). El navegador las reduce a 1600 px JPEG (≤1,5 MB); el servidor valida formato por firma, espacio y permisos (docente del curso, estudiante matriculado con la práctica asignada). El docente las prueba con «Probar en el laboratorio con estas fotos». |

## Biología B02 — Células bajo la lente (estructuras y organelos celulares)

| # | Decisión | Detalle |
|---|---|---|
| B02-01 | Mismo equipo, mismo motor | B02 reutiliza la sala, el microscopio articulado, el estereoscopio, la caja de láminas, el montaje húmedo, la observación y el runtime de B01. El motor se generalizó por inyección (`OpticalHost.stations/createController`, `OpticalRuntime<W>` con `OpticalSim`) sin cambiar el comportamiento de B01. |
| B02-02 | Mundo celular envolvente | `dispatchCell` delega en `dispatchB01` y agrega fuentes de tejido, tabla de corte, restos en herramientas, hisopos, zonas por lámina y libros de colorantes y biomasa. La calificación y la cinta graban solo el comando de primer nivel. |
| B02-03 | Gestos como hechos | Los comandos llevan el gesto (espesor y largo del corte, distancia y presión del raspado, duración del hisopado, recorrido del extendido), nunca el resultado. El controlador usa un gesto estándar y uno brusco (Mayús); el panel accesible expone los valores con deslizadores. |
| B02-04 | La preparación filtra, no agrega | `zoneVisible` solo quita estructuras del activo (corte grueso, desgarro, sobretinción, extendido denso); ningún gesto hace aparecer algo que el manifiesto no declare visible. |
| B02-05 | Tinción por receta | Cada muestra admite ciertos reactivos y puede exigir uno (papa → Lugol; frotis → cualquier colorante admitido). El Lugol revela con contacto ≥ 20 s bajo cubreobjetos; con menos, la imagen sigue «sin teñir» (CEL24), no se inventa un cambio. |
| B02-06 | Errores de interpretación | CEL25, 26, 46–52, 54, 55 y 67 se juzgan en la libreta contra la captura importada (`nb:`). Las respuestas abiertas quedan `ok: null` para el docente. |
| B02-07 | Recursos faltantes | S18 declara un activo faltante: la captura registra `incident:CEL68`, la rúbrica difiere (`null`) los ítems afectados y nunca descuenta. |
| B02-08 | Epitelio virtual | La fuente de epitelio es virtual (sin muestra real); el hisopo usado va a residuos biológicos (CEL60 si va a los comunes). Guantes opcionales, como en B01. |
| B02-09 | Bandeja compartida | En B02 la bandeja de limpieza admite todas las láminas (dos columnas por tres filas y luego apiladas) mediante el hook `sharedSpot/spotPose` del controlador; en B01 sigue un objeto por apoyo. |
| B02-10 | Textos | `practiceB02.json` solo define `b02.*` y `b02fb.*` (los JSON se fusionan por nivel superior); el motor sigue usando `b01.cmd/hint/part/grip` como respaldo. Prueba `b02-locale`. |
| B02-11 | Calendario de la semilla | `b02` abre el 2026-10-27 en «Biología General I» (`c_bg1_01`), una semana después de `b01`. Migración `0011_course_labs_b02.sql`. |
| B02-12 | Demostración | Cuatro preparaciones (Elodea con la corrección de burbujas, papa con Lugol esperando el contacto, tomate, frotis bucal), 8 capturas válidas y un único error deliberado (CEL14). |

## Biología B03 — Fronteras celulares (membranas y permeabilidad)

| Id | Decisión | Detalle |
|---|---|---|
| B03-01 | Mismo motor, tercera capa | `dispatchPerm` delega en `dispatchCell` (B02), que delega en `dispatchB01`. La cinta y la calificación graban solo el comando de primer nivel; el runtime acepta el tipo de comando de B03 (superconjunto). |
| B03-02 | Transporte por modelo, no por guion | Soluto: `P·A_util·ΔC`; agua: `Lp·A_util·(Δπ − ΔP)` con π en kelvin y la columna hidrostática de cada lado. Fugas, roturas, membrana seca o corrida cambian el resultado físicamente; ningún paso «marca» el resultado esperado. |
| B03-03 | Lecturas como registros | Cada lectura guarda instrumento, valor, unidad y momento; la libreta las importa por id. El volumen incluye el paralaje del ángulo real de la cámara (`eyeDeg`); «ojo al menisco» (`eyeTargetOf`) lo anula. |
| B03-04 | Tiempo acelerado como pedido | `requestTimeScale` es un comando del dominio, rechazado mientras se vierte, se pipetea o se lleva una hoja (PERM18), y queda en la cinta. |
| B03-05 | Tubos persistentes | El tubo conserva `gotBiuret`, `gotSilver` y `sampleMl` aunque se vacíe al desecharlo, para que la evidencia de la diálisis sobreviva al cierre del puesto. |
| B03-06 | Guantes obligatorios | `B01Params.ppeRequired` (por práctica) exige guantes en B03 (cobre del Biuret, AgNO₃); B01/B02 conservan su lista. |
| B03-07 | Estado finito | El derrame tiene capacidad 1e9, no `Infinity`: el estado viaja como JSON (`Infinity` → `null`) y la repetición del servidor lo compara exacto. |
| B03-08 | Textos | `practiceB03.json` define `b03.*` y `b03fb.*`; el equipo compartido usa `b02.*` / `b01.*` como respaldo. La prueba `b03-locale` comprueba además cada clave literal del código. |
| B03-09 | Calendario y migración | `b03` abre el 2026-11-03 en «Biología General I». Migración `0013_course_labs_b03.sql` (reconstruye `course_labs` y `lab_photos` con `'b03'` en los `CHECK`). Fotos del docente para *Elodea* en los tres medios. |
| B03-10 | Demostración | Una fuga intencional con la pinza floja (PERM02, único error), corregida y con el sello probado; difusión, diálisis con siete tubos, ósmosis acelerada solo con las manos libres, Elodea en tres medios y cierre. |

## Biología B04 — Detectives moleculares (biomoléculas y enzimas)

| Id | Decisión | Detalle |
|---|---|---|
| B04-01 | Mismo motor, cuarta capa | `dispatchBio` delega en `dispatchCell` (B02 → B01). `BioWorld` extiende `CellWorld`; la cinta graba solo el comando de primer nivel. |
| B04-02 | Color por especies | Lugol, Biuret, Benedict y emulsión se calculan con las especies del tubo (`biochem/model.ts`), nunca con el nombre del lote. Una suspensión agitada de almidón da color uniforme (`homog01 ≥ 0,7`); con grumos, localizado. |
| B04-03 | Cinta como única fuente | Toda mutación del estado (incluida la inclinación al verter) pasa por un comando; la repetición del servidor reconstruye el mundo exacto. |
| B04-04 | Rótulos ENSAYO/LOTE | Los tubos se identifican por rótulo, no por número (C-BIO4-04); los rótulos y controles se conservan al desechar el tubo para la evidencia. |
| B04-05 | Catalasa con controles | Blanco sin enzima, hígado crudo, hervido (con temperatura registrada) y papa; gas a 60 s con colector sellado (C-BIO4-02). |
| B04-06 | Amilasa por alícuotas | Control de almidón sin enzima; Lugol y Benedict en alícuotas separadas del tubo de incubación; las alícuotas no repiten la exigencia de blanco. |
| B04-07 | Feulgen = ADN | Alcance corregido (C-BIO4-01); hidrólisis débil, excesiva, sin hidrólisis y sin teñir con ilustraciones propias; cebolla positiva. |
| B04-08 | ADH cerrado | Opcional y solo simulado: sin metanol manipulable, sin conclusiones de Fehling ni yodoformo como prueba directa (C-BIO4-05/06/07). |
| B04-09 | Calendario y migración | `b04` abre el 2026-11-10 en «Biología General I». Migración `0014_course_labs_b04.sql`. |
| B04-10 | Demostración | Recorrido completo sin errores: P1/P2, doce tubos de ensayo, Feulgen, cuatro de catalasa, cuatro de amilasa, registro y cierre. |

## Biología B05 — Cinética en acción (catalasa, amilasa y regulación enzimática)

| Id | Decisión | Detalle |
|---|---|---|
| BIO5-01 | Blanco sin tejido | El sexto tubo de catalasa que la guía anuncia y no define es el blanco sin tejido + H₂O₂ (`cat-blank`), adición de Quiklabs. |
| BIO5-02 | Nombres por ensayo | Rótulos inequívocos (`cat-base`, `cat-blank`, `cat-heat`, `cat-acid`, `amy`, `amy-ctrl`, `L0–L3`, `B0/B3`…); ninguna tabla hereda el título de otra. |
| BIO5-03/04/07 | Fehling y yodoformo no miden ADH | Solo se discuten como limitaciones (H07, H08, H10); la evidencia de ADH es la cinética de NADH a 340 nm, y solo si el modelo UV está validado. |
| BIO5-05 | Unidades declaradas | NaOH y HCl 1 mol/L con unidad e incertidumbre; el frasco madre cáustico no se vierte (S07): solo gotero. |
| BIO5-06 | pH por especies | La tasa sale del pH efectivo (tampón + gotas + mezcla), no de la etiqueta del tubo; la tira tiene resolución y se interfiere si se reutiliza (T08). |
| BIO5-08 | Controles en la definición | Cada conjunto de control está en `definition.ts` y en las pruebas (blanco, control de almidón, blanco UV). |
| BIO5-09 | Independiente de B04 | B04 se construyó en paralelo con su propia química (`bio-world`, `biochem`). B05 reutiliza B01/B02 por inyección (`dispatchEnz → dispatchCell → dispatchB01`, `EnzController extends CellController`) y NO importa módulos de B04; la unificación queda pendiente. Los anteojos de B04 tampoco se exigen aún. |
| BIO5-10 | Espuma ≠ gas | El O₂ se mide en el colector; la espuma es aspecto secundario y anotarla como gas es C08. |
| BIO5-11 | Parámetros pendientes | Actividades, Km, kcat, umbrales de indicadores y desnaturalización viven en `params.ts` con estado `pending`; solo ε340 está verificado. |
| BIO5-12 | Tasa por ventana declarada | Serie de al menos cuatro lecturas con el cronómetro del mundo; la tasa inicial se calcula en la ventana que el estudiante declara y se contrasta (N01, N02, C13). |
| BIO5-13 | Indicadores no específicos | Lugol y Benedict salen de especies (cadenas largas, reductores); «glucosa pura» (A15) e «hidrólisis completa» por Lugol negativo (A16) son errores de interpretación. |
| BIO5-14 | Metanol restringido | Fuera del módulo ADH, tocar el metanol se rechaza con bloqueo (S02); dentro, solo dosis virtual. |
| BIO5-15 | Competencia, no inhibición total | Metanol como sustrato competidor con Ki; afirmar inhibición total es H06 y un mecanismo con un solo punto, N10. |
| BIO5-16 | ADH no calificable sin UV | Sin curva UV validada (SC26) el módulo no se asigna; con ella, sin blanco UV la lectura queda marcada (H02). |
| BIO5-17 | Instrumentos heredados | Microscopio, montaje y captura de B01/B02 sin cambios; sus pruebas de regresión siguen en verde. |
| BIO5-18 | Balance de O₂ conservativo | Generado = disuelto + colector + venteado + atrapado; fugas, desconexión, tapón y llave cerrada mueven gas entre cuentas, nunca lo crean ni destruyen. Sin redondeos en las cuentas: el servidor compara con tolerancia 1e-9. |
| BIO5-19 | Térmico reversible vs. desnaturalización | La temperatura actúa de forma reversible en la velocidad; la desnaturalización es irreversible (enfriar no recupera, T05/N09). |
| BIO5-20 | Incidencias sin culpa | Recurso faltante o burbuja de la pipeta asignada (SC13) → `incident:B05RES`, nunca `err:*`; el ítem se excluye sin descuento. |
| BIO5-21 | Microscopio compartido | Los códigos de B01/B02 se traducen a MIC01–MIC06 (`CODE_MAP_B05`); los demás no aplican. Revólver de cuatro objetivos. |
| BIO5-22 | Re-inclinar no es otra toma | `startPour` sobre un chorro en curso hacia el mismo destino solo cambia la inclinación: no cuenta otra dosis de peróxido ni otra alícuota del lote. Toda inclinación pasa por comando (cinta exacta). |
| BIO5-23 | Calendario y migración | `b05` abre el 2026-11-17 en «Biología General I», tarjeta 15. Migración `0015_course_labs_b05.sql` (CHECK con `'b04'` y `'b05'`). Fotos del docente: papa sin teñir y con Lugol. |
| BIO5-24 | Demostración | Recorrido sin errores: P1, P3 y P2 (la placa 2 queda para el extracto), línea base, blanco, calor y pH, incubación con alícuotas, papa al microscopio, libreta y cierre. |

## Biología B06 — Atlas celular comparado (procariotas, protistas, plantas y sangre)

| Id | Decisión | Detalle |
|---|---|---|
| B06-01 | Sin punción ni cultivos abiertos | La sangre se estudia en el frotis preparado por el docente y *B. cereus* en lámina permanente; la lanceta y abrir la placa se bloquean (CEL-005/006). |
| B06-02 | Capa sobre B02 | `dispatchDiv → dispatchCell → dispatchB01`, `DivController extends CellController`; el microscopio, el montaje y el frotis bucal no cambian. |
| B06-03 | 100X solo con módulo | Sin `SC-BACT-IMMERSION` el revólver no tiene 100X ni hay aceite (`NO_IMMERSION_MODULE`); los bacilos se distinguen desde 40X. |
| B06-04 | Muestras vivas | Viabilidad y viscosidad por lámina; Lugol, secado, calor o arrastrar el cubreobjetos las inmovilizan. La movilidad se registra mirando, antes del Lugol. |
| B06-05 | Sin velocidad sin video | `estimateSpeed` devuelve `NOT_EVALUABLE` salvo video docente con escala temporal (REF-09). |
| B06-06 | Marcas con veredicto del manifiesto | `markRegion` (u, v de la captura) se contrasta con las regiones anotadas visibles: `valid`, `not-visible`, `wrong`, `outside`, `bubble` o `never` (nucléolo bacteriano, REF-08). |
| B06-07 | Medición en píxeles | `measure` usa coordenadas de la captura (0–1000 px); µm/px sale del campo del objetivo; una escala «supuesta» se rechaza (CEL-055). |
| B06-08 | Sin escala, sin nota | `SC-NO-SCALE` rechaza la medición con `UNCALIBRATED_SCALE` como incidencia; el ítem queda null (REF-07). |
| B06-09 | FN hipotético | FN = 18 mm es el caso de la guía (`hypothetical`); velocidades y viscosidad son parámetros didácticos. |
| B06-10 | Incidencias sin culpa | Recurso ausente, objetivo de foto distinto o escala ausente → `incident:*`, nunca `err:*`; el ítem se difiere. |
| B06-11 | Goteros de cultivo | Cada cultivo tiene su gotero movible; mezclar cultivos en una gota (CEL-020) o rotular otro taxón deja la identidad en duda. |
| B06-12 | Calendario y migración | `b06` abre el 2026-11-24 en «Biología General I», tarjeta 16. Migración `0016_course_labs_b06.sql`. |
| B06-13 | Errores de libreta | CEL-037/043/046/047 y los de interpretación (061–071) son `nb:*`: se detectan contra las capturas, marcas y mediciones propias. |
| B06-14 | Localizar a 4X sin estructuras | Sangre y bacterias no resuelven ninguna región a 4X: enfocar a 4X una lámina permanente ya acredita la localización, para que empezar por ella y pasar a 40X no cuente como CEL-025. |

## Resumen por hitos

- **H0** Vite + TS estricto + ESLint (con regla de arquitectura) + Vitest + Playwright. `npm test` y `npm run build` pasan.
- **H1** Núcleo científico completo; 9 pruebas de §17.1 en verde; `simulation/` no importa Pixi/React (regla ESLint).
- **H2** Escenario 2.5D, arrastre con muelle, rotación/vertido por geometría, encaje, agitación por gestos.
- **H3** Parte A con 6 tubos, máquina de estados del tubo, Cuadro 2.1 y errores A1–A7 (pruebas de integración).
- **H4–H5** Parte B completa; ruta ideal dentro de §9 con 3 semillas; filtro roto, exceso de agua, nucleación, derrames, mezcla seca.
- **H6** Evaluación por evidencia (5 componentes), Cuadro 2.2, actividades, modo docente, persistencia.
- **H7** Accesibilidad (teclado, descripciones, subtítulos, escala, movimiento reducido), sonido sintetizado, axe-core sin errores graves.

### Hitos de la versión 3D (v3)

- **H0–H1** Sin cambios en el núcleo científico; ESLint amplía la regla de arquitectura a Three/R3F/Rapier. 48 pruebas Vitest en verde.
- **H2** Escena R3F: sala, mesada, luces con sombra que sigue a la estación, `RoomEnvironment`, cristalería *lathe* desde `instruments.ts`, volumen↔altura, líquido recortado con plano horizontal del mundo, graduaciones en `CanvasTexture`.
- **H3** Rapier (cinemático/dinámico temporal), arrastre por plano de la mesada con muelle, encaje, vuelco, vertido con chorro e impacto, rotura por golpe; pruebas e2e de gradilla, vertido, objetos sin atravesarse ni suspendidos.
- **H4–H7** Partes A y B, libreta, evaluación y persistencia reutilizados sin cambios científicos; prueba 17.1-10 (balance idéntico con y sin escena).
- **H8** Calidad Alta/Media/Baja con selección automática, presupuestos verificados por estación y calidad, pérdida de contexto, carga diferida, cámara accesible (botones y teclas), documentación (RENDIMIENTO.md).

## B07 · Microbiología en evidencia

- **B07-1. Códigos propios `MIC-NN`.** E01–E64 de la guía chocarían con los catálogos heredados. `params.codeMap` traduce lo que se conserva del microscopio y silencia lo demás; I01 sigue siendo una incidencia sin penalización.
- **B07-2. Portaobjetos propios como láminas `fixed`.** El frotis no es un montaje húmedo: cada portaobjetos muestra el activo que corresponde a lo que le pasó (`smearAsset`), y las rutas de gotero y cubreobjetos quedan fuera.
- **B07-3. Visor 2D para las placas.** Colonias como imagen determinista en un panel, con la misma textura sobre la placa 3D; nunca una malla por colonia.
- **B07-4. La lectura se califica contra el activo.** «Indeterminada», «mixta» y «evidencia insuficiente» reciben crédito cuando la imagen lo justifica (S11, S21); ninguna respuesta exige una especie.
- **B07-5. Índices sin equivalencia real.** Decoloración, secado virtual y trazado son adimensionales o geométricos (PMIC-07); la práctica no contiene recetas, tiempos, temperaturas ni parámetros de esterilización.
- **B07-6. Sin escala no se penaliza.** S20 y las placas confluentes dejan el diámetro en revisión; solo inventar una escala (MIC-17) descuenta.
- **B07-7. Altura libre barrida en la mano (compartido).** `OpticalController` detiene lo que se lleva en el borde de un equipo más alto hasta que sube, y no lo baja mientras siga encima. Antes, un arrastre rápido cruzaba el equipo porque la altura subía más lento que el avance. Vale para todos los laboratorios ópticos.
- **B07-8. Punto libre con búsqueda en anillos (compartido).** `freeBenchSpot` busca el hueco más cercano cuando los equipos están tan juntos que salir de uno cae en otro.

## B08 · Energía luminosa y pigmentos

- **PFO-01. Ecuación del manual corregida.** Se separan balance neto y extendido.
- **PFO-02. 20 min son 1/3 h.** Escribir 0,167 h se detecta como FOT-68.
- **PFO-03. mm/h no es una tasa de O₂.** Pasar a moles exige radio certificado; sin él, S21 deja el ítem en revisión.
- **PFO-04. La bruta es una estimación.** Se calcula con neta y oscuridad, y hay que declarar el supuesto (FOT-74).
- **PFO-05. Polaridad de eluyentes.** Acetona polar, fase hidrocarbonada predominantemente no polar.
- **PFO-06. El BTB no mide fotosíntesis.** Es evidencia indirecta de pH, con control sin planta.
- **PFO-07. Solventes solo digitales.** Enclavamientos de gafas, campana y fuentes de calor, sin fuego animado.
- **PFO-08. Valores sin validar.** Cinética, masas, Rf y viraje son perfil sintético rotulado.
- **PFO-09. Sin fabricar imágenes.** S23 y S24 no evalúan movimiento ni escala que el recurso no tenga.
- **PFO-10. Módulos comunes.** Mesada, choques, microscopio y panel de fotos se reutilizan por inyección.
- **PFO-11. Gas ideal explícito.** `gasProfile` indica si el cálculo es simplificado; el realista exige corregir vapor.
- **PFO-12. Secuencia propia.** Gases → CO₂/BTB → extracción → cromatografía → síntesis.
- **B08-1. Códigos propios `FOT-NN`.** E01–E76 chocarían con los catálogos heredados; `params.codeMap` traduce y solo E68 (EPP) pasa a FOT-60.
- **B08-2. Gafas fuera del EPP requerido.** Sin ellas se puede medir; abrir un solvente se rechaza y queda registrado.
- **B08-3. Lámpara detrás del tubo.** Se coloca a mayor `y` para iluminar de frente sin tapar el montaje en la cámara.
- **B08-4. Calibración al caso 8.3.** kC = 0,05 mmol/L deja saturado el carbono del medio, y la misma cinética permite el viraje del BTB al consumir el CO₂ añadido.

## B09 · Arquitectura vegetal

- **B09-1. Códigos propios `TV-NN`.** `params.codeMap` traduce los heredados (E*, CELnn, CEL-0NN); una entrada vacía indica que ese código no es un error aquí.
- **B09-2. Corte en la mesa de trabajo.** Grosor, presión y plano son hechos del gesto que envía el panel; el dominio decide la sección resultante.
- **B09-3. TV-40 y TV-53 son incidencias.** La guía los lista entre los errores, pero su detección es `asset:*` y su texto dice que no se penaliza: no descuentan.
- **B09-4. Vidrio roto en residuo común.** Se registra TV-67 en la capa de B09, porque el código heredado solo reconocía lo que `div-world` marca como roto.
- **TV-DEC-06. Índices didácticos.** La calidad del corte y los tiempos no salen de la guía ni están calibrados: llevan la marca `hypothetical`.

## B10 · Tejidos animales y anatomía comparada

- **B10-1. Códigos propios `TA-NN`.** 98 errores (la guía repetía siete pares, que se fusionaron), `TA-ASSET-01..06` para incidencias y escenarios `TA-S01..35`. `params.codeMap` traduce los heredados.
- **B10-2. Caja física de 12 ranuras.** El catálogo tiene 18 láminas, pero cada asignación monta solo las que usa; se aparta de la «capacidad base 18» de la guía para no tocar la caja compartida.
- **B10-3. Nombres neutros.** El visor muestra «Modelo N», «Ave N», «Cráneo N» y «Huella N»: el nombre real delataría la respuesta. Los nombres de estudio se bloquean en Evaluación y lo rotulado con ellos queda marcado.
- **B10-4. Aves por función.** Se evalúan pico y pata, nunca la especie; el ave sin rasgo claro no pregunta dieta.
- **B10-5. Módulos no asignados desaparecen.** La rúbrica los quita del total (`gated`); `null` queda solo para respuestas que revisa el docente. Comparar exige al menos dos modelos.
- **B10-6. Discos intercalares.** Son `inferred` en la lámina base; solo el activo docente `muscleCardiacDiscs` los resuelve. Marcarlos en otra lámina deja el error y no acredita.
- **B10-7. Parámetros y dentición.** Los umbrales didácticos llevan `hypothetical` y la dentición queda `pending` de revisión docente.

- **PTA-1.** Microscopía, estereoscopía, zoología comparada, cráneos, dentición y huellas 3D conviven en una sola práctica por módulos.
- **PTA-2. Pendiente en parte.** La guía pide activos reales del docente. Las láminas admiten fotos docentes por `photo-slots`; sin ellas se usan ilustraciones didácticas declaradas como tales. Los modelos 3D son procedurales: **todavía no se pueden subir GLB/GLTF**.
- **PTA-3.** Los modelos se evalúan rotulando regiones; lo que está de espaldas se rechaza y hay que girar el modelo.
- **PTA-4.** Las huellas son un módulo propio, con luz rasante que el estudiante mueve.
- **PTA-5.** Las incidencias del activo no descuentan ni dejan `err:*`.
- **PTA-6.** El montaje fresco es opcional y solo aparece con su escenario (TA-S29).
- **PTA-7.** Los cráneos de caballo y vaca están en el banco base: la vaca lleva rodete dentario sin incisivos superiores, y ambos tienen diastema.
- **PTA-8.** Un grupo nuevo se agrega con una entrada de catálogo y su constructor en `engine/anatomy/`, sin tocar el motor. Una prueba exige que cada región del catálogo tenga geometría.

## F101 · Metrología experimental y suma vectorial

- **F101-1.** Física tiene su propio dominio (`f101-world`) y reutiliza la mesada, la sala, la cámara, la cinta y la calificación comunes. Calibrador y micrómetro viven en `simulation/instruments/` para que las próximas prácticas de Física los reutilicen.
- **F101-2.** La mesa de fuerzas no se resuelve con una fórmula de equilibrio: el anillo se integra con las tensiones reales, la fricción y el perno como restricción unilateral. El registro de equilibrio solo es válido con el anillo quieto, centrado y sin tocar el perno.
- **F101-3.** Los comandos solo informan hechos del gesto: posición pedida del cursor, ángulo girado del tambor, altura desde la que se suelta, ángulo de la vista calculado desde la cámara real. Ningún comando recibe «lectura correcta» ni «completar etapa».
- **F101-4.** Modo científico elegible por el docente: realista (fricción de poleas y anillo, flexión de mordazas) o ideal. La calificación compara siempre con lo que corresponde a las lecturas del propio estudiante, no con el valor verdadero.
- **F101-5.** El visor de lectura dibuja la lectura que produjo el dominio, con su paralaje o su fuerza; no corrige nada ni revela la verdad del motor, que solo aparece en la revisión.

## F102 · Cinemática rectilínea, aceleración y caída libre

- **F102-1.** Montajes originales que cubren la unidad II (carril con fotocompuertas, polea y cinta; torre con electroimán, fotocelda y sensor de movimiento), redactados como laboratorio nuevo y no como copia del manual acreditado. Fotocompuerta y sensor de movimiento viven en `simulation/instruments/` para reutilizarse.
- **F102-2.** Los parámetros no certificados de §7 (resolución de los temporizadores, retardo del electroimán, ruido del sensor, coeficientes de arrastre y rozamiento) son hipotéticos y están declarados en `params.ts`; no se declara precisión institucional hasta calibrarlos.
- **F102-3.** No hay interpenetración reparada en la vista: el carro se detiene contra el émbolo y el tope por eventos de contacto del dominio, la masa colgante por el suelo, las compuertas no se cruzan en el carril y los cuerpos de la torre aterrizan en la almohadilla o la base. La escena solo dibuja ese estado.
- **F102-4.** Modo ideal (sin rozamiento, polea sin inercia, sin arrastre en la esfera, imán sin retardo) y modo realista con esas pérdidas declaradas. La libreta se corrige siempre con las lecturas del propio estudiante: sus masas, posiciones, alturas y cintas.
- **F102-5.** Sensores, sala, cámara y motor visual son comunes. La versión de configuración de cada lectura (`configVersion`) queda en la lectura: un cambio de montaje durante una corrida se marca y no altera lecturas ya registradas.

## F103 · Proyectiles y trayectorias bidimensionales

- **F103-1.** Montaje original para la unidad de movimiento en dos dimensiones (lanzador de resorte en soporte regulable, fotopuerta de esfera, plataforma de impacto, pantalla de papel carbónico, barrera y ventilador sobre una pista en el suelo). Fotopuerta de esfera y plataforma viven en `simulation/instruments/` para reutilizarse.
- **F103-2.** Los parámetros no certificados de §7 (constante y rendimiento del resorte, sesgo del transportador, coeficiente de arrastre, viento del ventilador, latencia y escala de la plataforma) son hipotéticos y están declarados en `params.ts`.
- **F103-3.** El vuelo no se dibuja con la parábola: se integra con arrastre y viento y los contactos se resuelven dentro del subpaso (CCD). La plataforma registra el primer contacto sobre la placa y la pantalla deja su marca donde la esfera la cruza; la escena solo dibuja ese estado.
- **F103-4.** Modo ideal (sin aire, resorte sin pérdidas) y modo realista. La libreta se corrige siempre con las lecturas del propio estudiante: su v₀ medida, su altura de boca, su ángulo leído y la posición de su plataforma en la cinta.
- **F103-5.** La ruta ideal es una sola (`practice-f103/route.ts`) y la usan las pruebas de integración, la repetición determinista y, paso a paso, la demostración automática, que además lee con la cámara bien puesta: si la ruta cambia, las tres se enteran.

## F04 · Leyes de Newton y sistemas acoplados

- **F04-1.** Montaje original para la unidad de dinámica sobre la mesada de 560 cm: carril de 160 cm en el tramo izquierdo con la polea fuera del borde (el portapesas cuelga hasta el suelo, 88 cm más abajo), pista corta de la pareja a la derecha y balanza, registrador y estante detrás del carril. El identificador es `f04` (no `f104`): así lo pidió el usuario. El sensor de fuerza vive en `simulation/instruments/force-sensor.ts` para reutilizarse.
- **F04-2.** Los parámetros no certificados de §7 (inercia y roce del rodamiento de la polea, roce del carril, del cable y de la abrazadera, constante del freno, pendiente y corrimiento de los sensores sin calibrar, ruido, rigidez de los parachoques) son hipotéticos y están declarados en `params.ts`.
- **F04-3.** El cordel no es una restricción fija: con holgura, carro y portapesas se mueven por separado y se unen con un choque inelástico al tensarse; la energía que se pierde va a lo disipado. El roce y el freno se integran con el teorema de la energía para que el balance cierre en todo el ensayo, también con choques y aterrizajes.
- **F04-4.** El registrador guarda la señal completa y el estudiante elige la ventana de lectura en la gráfica: la ventana no se corrige sola. Si incluye el aterrizaje, el freno o el choque, la lectura sale marcada y el error se atribuye a la técnica, no al instrumento.
- **F04-5.** Los diagramas de cuerpo libre se arman sobre los cuerpos de la escena con fuerza, sentido y el cuerpo que la ejerce; el dominio decide la coherencia al bloquear. La ruta ideal (`practice-f04/route.ts`) es una sola y la usan las pruebas, la repetición y la demostración.

## F05 · Rozamiento y dinámica de planos inclinados

- **F05-1.** Montaje original sobre la mesada: tablero de 100 cm con la bisagra a la izquierda y el tirador en una ménsula del extremo alto, balanza, termómetro, estantes y registrador a la derecha. El identificador es `f05`, como en F04. La célula de carga reutiliza `instruments/force-sensor.ts` y el ajuste lineal sale de los modelos de F04.
- **F05-2.** Coeficientes de rozamiento, tiempo de adherencia (τ = 2 s), factor de desgaste, resorte del cable y parámetros de los instrumentos son hipotéticos y están declarados en `params.ts`.
- **F05-3.** El ángulo crítico solo se registra si el bloque arranca mientras se gira el elevador con el bloque en reposo («armado»): un arranque por un golpe o por la deriva del tablero no es un ángulo crítico. Así la lectura del goniómetro queda ligada a la técnica.
- **F05-4.** Una superficie rayada conserva su desgaste aunque se cambie de tira; inspeccionarla registra el daño y deja de marcar las lecturas. La base del tablero tiene una inclinación pequeña (±0,1° a ±0,4°) en modo realista para que el ángulo se lea en el goniómetro y no en la escala del soporte.
- **F05-5.** El registrador guarda el tirón completo y el estudiante elige dos ventanas: la del pico (hasta pasado el arranque) y la de la meseta (con la oscilación extinguida). La ruta ideal (`practice-f05/route.ts`) usa una meseta adaptativa y es la misma para las pruebas, la repetición y la demostración.

## F06 · Trabajo, resortes y conservación de la energía

- **F06-1.** Montaje original sobre la mesada de 340 cm: soporte del resorte, estante y balanza a la izquierda; riel de 180 cm con el lanzador en el centro, delante, con el registrador detrás; péndulo en el fondo derecho, fuera del recorrido del carro. El identificador es `f06`, como en F04 y F05 (la especificación lo llama F106). Las fotopuertas y el sensor de fuerza reutilizan los instrumentos comunes.
- **F06-2.** Rigidez, fin del tramo lineal y rigidización, factor del repuesto, daño e histéresis, masa del émbolo, rodadura, freno, amortiguamientos del soporte y del aire, retardo sin sincronía y parámetros de los instrumentos son hipotéticos y están declarados en `params.ts`.
- **F06-3.** La coordenada del carro es horizontal (s) con la inercia efectiva m (1 + z′²) del perfil; el perfil de la subida es cosenoidal para que la pendiente sea continua. El integrador es trapezoidal con términos viscosos implícitos y una proyección de energía; cada golpe, retención del freno, corrimiento de la columna o salto del resorte se asienta como diferencia de energía, así el residuo del balance queda en ~1e-7 J.
- **F06-4.** El trabajo externo de la mano (comprimir, empujar al soltar, cargar el carro) se calcula en `dispatchF06` como el cambio de E_mecánica + E_disipada que produce el comando, sin que cada comando lo declare.
- **F06-5.** El escenario S10 (sensor sin cero) lo aplica el mundo con un corrimiento de 0,8 N y el S12 (canales desacoplados) multiplica el retardo por 2,5 en la lectura del disparo; los demás escenarios son parámetros de `index.ts`. La ruta ideal (`practice-f06/route.ts`) es la misma para las pruebas, la repetición y la demostración.

## F07 · Impulso, colisiones y momento lineal

- **F07-1.** Montaje original sobre la mesada de 340 cm: el riel de 200 cm con sus dos lanzadores, el nivel, las fotopuertas y la regla de posición ocupa el frente; la cámara lateral mira desde el fondo; balanza, estante, calibre y estuche de paragolpes quedan a la derecha y el registrador a la izquierda. El identificador es `f07`, como en F04–F06 (la especificación lo llama F107). Las fotopuertas y el sensor de fuerza reutilizan los instrumentos comunes.
- **F07-2.** Masas de los carros, rapidez del lanzador en la muesca de referencia, rigideces y restituciones, alcance de los imanes, restitución del velcro sin fijar, rodadura, rueda frenada, roce lateral, inclinación de la mesada y parámetros de los instrumentos son hipotéticos y están declarados en `params.ts`.
- **F07-3.** El contacto es Kelvin–Voigt con amortiguamiento elegido para la restitución del paragolpes y fuerza nunca negativa; mientras los carros pueden tocarse el subpaso se divide en 40 micropasos de velocidad Verlet, lo que da Σp conservado a 1e-5 y velocidades finales a 1e-4 de la solución cerrada sin necesidad de un paso global más fino.
- **F07-4.** El impulso y el trabajo externos de la mano (empujar, detener, cargar, separar) se calculan en `dispatchF07` como el cambio de Σp y de E_mecánica + E_disipada que produce el comando; los del roce, los topes y la gravedad se acumulan en el paso. El registro de cada ensayo guarda el impulso externo durante el contacto para que las pruebas distingan un choque aislado de uno con freno, roce o riel inclinado.
- **F07-5.** Los escenarios son parámetros de `index.ts` salvo S07 (mesada inclinada 1,2°), S09 (carros desalineados ±8 mm), S10 (bandera girada 7°) y S12 (roce lateral del carro B), que siembra el mundo. En S06 la ruta lanza los dos carros en los choques elásticos y deja quieto al blanco para el velcro, así la pareja pegada conserva rapidez para pasar la fotopuerta. La ruta ideal (`practice-f07/route.ts`) es la misma para las pruebas, la repetición y la demostración.

## F08 · Rotación de cuerpos rígidos y momento de inercia

- **F08-1.** Montaje original sobre la mesada de 340 cm: el soporte giratorio con su guarda ocupa el centro (eje en x = 130 cm); la polea está en el canto y la masa cae bajo la mesada junto a una columna con el tope y la fotopuerta; el tacómetro queda a la derecha del soporte, la bandeja de sólidos, el estante, la balanza y el calibre más a la derecha y el registrador a la izquierda. El identificador es `f08`, como en F04–F07 (la especificación lo llama F108).
- **F08-2.** I₀ del eje, masas y radios de los sólidos, holgura del aro, roce de los rodamientos y por desbalance, coeficiente de las masas corredizas, desalineación de la polea, corrimiento de la base y parámetros de los instrumentos son hipotéticos y están declarados en `params.ts`. El roce por desbalance (k = 0,0002) se eligió para que el disco desplazado discrepe de Steiner en unos pocos por ciento, visible pero no dominante.
- **F08-3.** En cada subpaso de 5 ms la aceleración angular es constante y el cruce por cero del roce de Coulomb se resuelve exactamente; la disipación (roce y la componente de la tensión que no hace trabajo en la cuerda inclinada) se acumula explícitamente, de modo que el balance de energía cierra a precisión de máquina y las pruebas pueden exigir residuos de 1e-9 J.
- **F08-4.** El encoder entrega el ajuste cuadrático del ángulo indicado (con su cero, escala y sentido) en dos tramos: con la cuerda tensa (α = 2c) y libre después del tope (α_c). El estudiante calcula I = T r / (α + |α_c|) con T = m (g − α r); el modo curricular quita ruido, roce y desbalance para que ½ M R² se recupere sin corrección.
- **F08-5.** S06 (roce aumentado) y S07 (eje casi sin roce) son parámetros de `index.ts`; el resto siembra el estado inicial del mundo: S01–S05 dejan montado el disco, el aro o la barra (S04 con las masas a 10 cm, S05 a radios distintos y sueltas), S10 un encoder con escala 1,2 y sentido invertido, S11 el disco en el agujero de 5 cm y S12 el tope y la fotopuerta demasiado altos. La ruta usa la pesa de 20 g en S08, la de 100 g en S09 y la de 50 g en el resto; frena y espera el rotor quieto antes de cada desmontaje y de cada lectura de radio. La ruta ideal (`practice-f08/route.ts`) es la misma para las pruebas, la repetición y la demostración.

## F09 · Movimiento circular, torque y momento angular

- **F09-1.** La plataforma de la especificación es de Ø 60 cm, así que la guía radial útil llega a 27 cm (tope) y no a los 0,50 m de su tabla de parámetros; el radio de la ruta es 20 cm (12 y 26 cm en S03 y S04). El caso de 0,50 m queda como oráculo de prueba unitaria. El identificador es `f09`, como en F04–F08 (la especificación lo llama F109).
- **F09-2.** I₀ de la mesa, roce del eje, desbalance, inclinación por defecto (0,6 a 1,2° en modo realista), holgura del cordón, ceros del sensor de fuerza, del dinamómetro y de la balanza, y la respuesta del motor son hipotéticos y están declarados en `params.ts`; ninguno se presenta como medición real.
- **F09-3.** El motor sigue la consigna con un control proporcional limitado en torque; un salto de consigna mayor que el límite (rampa de 25 rpm en la ruta) sobreesfuerza el sensor de fuerza y corre su cero, para que la rampa sea parte de la técnica.
- **F09-4.** El modo curricular quita ruido, roce del eje y desbalance: F = m ω² r, I = τ/α y L₁ = L₂ se recuperan sin corrección. En el modo realista el estudiante suma |α_c| del tramo libre para obtener I.
- **F09-5.** S07 (eje casi sin roce) es un parámetro de `index.ts`; el resto siembra el estado inicial del mundo o cambia la ruta (velocidades, radio). S10 (torque tangencial) es el caso de referencia: no altera el mundo y se describe así en la pantalla de inicio.

## F10 · Equilibrio de vigas y elasticidad de materiales

- **F10-1.** El identificador es `f10` (la especificación lo llama F110), como en F04–F09. Montaje original sobre la mesada de 340 cm: el riel con la viga a la izquierda, el pórtico, el estante y el registrador en el centro, la prensa a la derecha.
- **F10-2.** La probeta es de Ø 5,05 mm y 300 mm de zona calibrada para que la fluencia del acero (≈ 5 kN) quede dentro de una prensa de mesada de 10 kN y el alargamiento elástico (≈ 0,3 mm) se lea con un comparador de 0,001 mm. El caso de la especificación (300 N sobre 1 cm² y 0,5 m) queda como oráculo de prueba unitaria.
- **F10-3.** Masas, centro de masa corrido 1,5 cm, ceros, ruido, excentricidad (0,09 mm), precarga, inclinación de la mesada (1,5°) y propiedades de los materiales son hipotéticos y están declarados en `params.ts`; ninguno se presenta como medición real. El modo curricular quita ruido, excentricidad, inclinación y el corrimiento del centro de masa.
- **F10-4.** El vuelco se integra con una actualización de la velocidad angular que conserva la energía exactamente (ω sale de la energía cinética ganada), para que el balance cierre a precisión de máquina. En la escena el recorrido del travesaño se dibuja exagerado ×2.
- **F10-5.** S01, S02, S06, S07, S08 y S12 son parámetros de `index.ts`; S03, S04 y S11 cambian la ruta o el estado inicial (apoyos, cargas, excentricidad), S09 deja el comparador sin calibrar y S10 un filo flojo. La ruta ideal (`practice-f10/route.ts`) es la misma para las pruebas, la repetición y la demostración. La disponibilidad del laboratorio sale del registro (`src/labs/registry.ts`), sin migración de base de datos.

## F11 · Hidrostática, densidad y flotación

- **F11-1.** El identificador es `f11` (la especificación lo llama F201), como en F04–F10. Montaje original sobre la mesada de 340 cm: el tanque con su guía y la sonda a la izquierda, el estante de objetos y el registrador en el centro, la balanza, la probeta y el vaso de rebose con el soporte y el dinamómetro a la derecha.
- **F11-2.** El tanque es de 60 × 35 × 45 cm para que 40 cm de profundidad den ≈ 3,9 kPa (dentro del rango de 20 kPa de la sonda y fuera del de 2 kPa) y el bloque de aluminio de 500 cm³ pese 13,2 N, dentro del dinamómetro de 20 N. Los casos de la especificación (3924 Pa a 0,40 m, 4,905 N para 5 × 10⁻⁴ m³) quedan como oráculos de prueba unitaria.
- **F11-3.** Densidades, ceros, escala de calibración, ruido, burbujas, oleaje, estratificación y caudales son hipotéticos y están declarados en `params.ts`. El modo curricular usa agua de 1000 kg/m³ y quita ruido, burbujas y el error de escala; los ceros se mantienen porque ponerlos es parte de la técnica.
- **F11-4.** No hay simulación de fluido: el nivel sale del volumen integrado más lo que desplazan los cuerpos, la presión es hidrostática con el perfil de densidad del momento y el oleaje es una onda que decae. Los cuerpos flotan sin inclinarse. Así la conservación del volumen entre recipientes cierra a precisión de máquina.
- **F11-5.** S02, S03, S04 y S07 son parámetros de `index.ts`; S05, S06, S08, S10, S11 y S12 cambian el estado inicial de la sonda o del tanque, y S04 y S09 cambian la ruta (`routeFloatsF11`, `routeImmersionsF11`). Las cotas de la ruta tienen milímetros no redondos para que redondear h al centímetro (E35) se note. La ruta ideal (`practice-f11/route.ts`) es la misma para las pruebas, la repetición y la demostración.

## F12 · Presión en flujo y continuidad

- **F12-1.** El identificador es `f12` (la especificación lo llama F202), como en F04–F11. Montaje original sobre la mesada de 340 cm: depósito y bomba a la izquierda, caudalímetro, Venturi, tramo intercambiable y válvula en línea a 18 cm sobre la mesada, panel de sensores y registrador detrás, retorno con desviador, vaso, cronómetro y accesorios a la derecha.
- **F12-2.** La bomba (H₀ = 30 kPa) y la válvula en la posición 2 (K = 25) dejan la garganta con presión positiva en todo el rango de la ruta y el caudal por debajo de 1 L/s, dentro de los sensores de 25 kPa y del caudalímetro de 2 L/s. El retorno descarga 12 cm por encima del eje para que el tramo quede lleno: las tomas 1 y 2 ven ≈ 1,2 kPa estáticos con la bomba detenida, y por eso el cero se fija abierto a la atmósfera y no con la toma conectada.
- **F12-3.** Coeficientes de pérdida, curva de la bomba, celeridad de onda, ceros, escala de calibración, ruido, pulsación y sesgo del caudalímetro son hipotéticos y están declarados en `params.ts`. El modo curricular usa agua de 1000 kg/m³, quita las pérdidas del tramo de ensayo, el ruido, el error de escala y el sesgo del caudalímetro; los ceros se mantienen porque ponerlos es parte de la técnica.
- **F12-4.** El registrador promedia 1 s cuando muestrea a 20 Hz o más; por debajo lee la señal instantánea con la pulsación de la bomba. La tolerancia de estabilidad suma la amplitud de la pulsación, así S11 se puede medir bien a 20 Hz y mal a 5 Hz (E24).
- **F12-5.** S01, S02, S03, S05, S07, S08 y S11 son parámetros de `index.ts`; S03, S04, S06, S09, S10 y S12 cambian el estado inicial (tramo rugoso montado, válvula, sensor, Venturi invertido, cota de la toma 3, junta J1 gastada). La ruta ideal (`practice-f12/route.ts`) es la misma para las pruebas, la repetición y la demostración; inicia la serie nueva antes de cambiar al tramo rugoso para no caer en E10/E32.
- **F12-6.** El oráculo de la especificación, Δp = 4774,65 Pa para Q = 1 L/s, no cierra con sus propias velocidades (½·1000·(3,1831² − 0,7958²) = 4749,4 Pa; la diferencia es un error de suma). La prueba unitaria usa 4749,4 Pa ± 10 Pa y comprueba que 4774,65 queda fuera de tolerancia.

## F13 · Movimiento armónico simple: masa-resorte y péndulo

- **F13-1.** El identificador es `f13` (la especificación lo llama F203), como en F04–F12. Montaje original sobre la mesada de 340 cm: soporte del resorte con el detector sobre un gato debajo y la placa de referencia al lado a la izquierda, registrador, soporte de masas y balanza al centro, soporte del péndulo con transportador, regla y fotopuerta a la derecha.
- **F13-2.** Las piezas 3D se ajustan a las cajas de colisión del dominio (`solidsF13`) en vez de modelarse por separado, y las zonas de clic son las mismas cajas. Así una sola prueba de contactos garantiza que nada se atraviesa ni en el dominio ni en la escena, y los gestos de arrastre empujan con `solidPush` contra esas mismas cajas.
- **F13-3.** El modo realista incluye la masa propia del resorte (12 g, m_ef = m + m_s/3), que alarga el periodo con 100 g a ≈ 0,320 s, fuera de los ±0,003 s del oráculo. La prueba del oráculo usa el modo curricular (resorte sin masa); la diferencia es justamente lo que la libreta pide notar al comparar k estático con k dinámico.
- **F13-4.** Con k = 40 N/m y 100–200 g la masa queda ≈ 0,70 m sobre el detector plegado: fuera del rango de 0,6 m (satura) y dentro del de 1,2 m. Elegir el rango es parte de la técnica (S08 sube el gato hasta casi la distancia mínima de 0,15 m).
- **F13-5.** La velocidad de suelta sale de los últimos 120 ms del puntero, así soltar quieto da 0 y un soltar con impulso se registra como tal; salirse del círculo del hilo al apartar el balín agrega desvío lateral (péndulo cónico) en vez de ignorarse.
- **F13-6.** Los escenarios se aplican al crear el mundo (`createF13World`): S01, S02, S03 y S12 cambian parámetros (sin pérdidas, masa propia de 30 g, amortiguamiento, escala 1,06), y S04–S11 cambian el estado inicial (masas colgadas, péndulo en marcha a 5° o 60°, gato alto, discos descentrados, hilo desalineado, soporte corrido). La ruta ideal (`practice-f13/route.ts`) es la misma para las pruebas, la repetición y la demostración.

## F14 · Energía de oscilaciones, disipación y resonancia

- **F14-1.** El identificador es `f14` (la especificación lo llama F204), como en F04–F13. Montaje original sobre la mesada: base pesada con guía de colchón de aire, carro, resorte horizontal con el anclaje sobre la excéntrica del motor y el sensor de fuerza, émbolo viscoso al otro lado, topes, cubierta con interbloqueo, cámara de posición detrás de la guía con su tarjeta de calibración y registrador a la derecha.
- **F14-2.** Las piezas 3D se ajustan a las cajas de colisión del dominio (`solidsF14`), como en F13: la prueba de contactos cubre el dominio y la escena.
- **F14-3.** La cresta de la suelta no cuenta como cresta 1: el registro empieza con el carro sostenido en la cresta, y contarla mezclaba medio periodo de mano con la oscilación libre (periodo de 10 ciclos 2 % corto).
- **F14-4.** La respuesta estacionaria se lee con un ajuste de mínimos cuadrados x ≈ m + C cos φ + S sin φ contra la fase del motor (no con un detector de fase simple, que daba transitorios falsos con pocos ciclos). La bandera `TRANSIENT` compara la amplitud de los dos últimos ciclos (3 %).
- **F14-5.** Para cambiar la frecuencia se desembraga primero: girar la perilla con el engranaje embragado es el error E16. La ruta espera 6 s más la rampa del embrague antes de registrar, para que el transitorio con b ≈ 0,4 kg/s (τ = 2m/b = 1 s) se apague.
- **F14-6.** El dial del émbolo llega a 6 kg/s: la especificación proponía 0–2 kg/s, que con k = 20 N/m y m = 0,20 kg no alcanza el crítico (b_c = 4 kg/s) y dejaría la etapa de regímenes sin el caso crítico ni el sobreamortiguado. Los diales de la ruta son 1 (sub), 4 (crítico) y 6 kg/s (sobre).

## F15 · Ondas mecánicas, rapidez del sonido y pulsaciones

- **F15-1.** El identificador es `f15` (la especificación lo llama F205), como en F04–F14. Montaje original sobre la mesada: la cuerda adelante con la regla y el riel de los sensores, generador, registrador, balanza y carrete detrás, y a la derecha el tubo con su altavoz y los diapasones delante.
- **F15-2.** Las piezas 3D se ajustan a las cajas de colisión del dominio (`solidsF15`), como en F13 y F14; la cuerda tiene una caja por segmento, así la prueba de contactos también vigila que no atraviese los cabezales.
- **F15-3.** El bloque patrón tiene dos asientos (12 y 188 cm de la cuerda): los carros no se cruzan en el riel, y con un solo asiento el sensor 2 no podía calibrarse.
- **F15-4.** El punteo admite hasta 30 mm para que la cuerda pueda golpear un cabezal (E39); con el gesto, la cuerda se separa un cuarto de lo que se mueve la mano, para que los punteos pequeños no queden por debajo del umbral de arrastre.
- **F15-5.** El registrador ofrece 800 Hz para que el aliasing de los diapasones (E12) sea un error alcanzable; la ruta usa 4 kHz.
- **F15-6.** En el modo curricular la cuerda conserva un amortiguamiento mínimo (γ = 1,2 s⁻¹) para que los modos lleguen al estacionario en los 6 s de espera de la ruta; sin pérdidas el transitorio no se apaga.
- **F15-7.** El calefactor trabaja entre 10 y 40 °C; la ruta calienta 8 °C sobre la sala y espera 6 constantes de tiempo antes de la segunda fila.
- **F15-8.** El tubo va en y = 46 cm: más atrás, la manga calefactora atravesaba el lateral de la campana de la sala. El generador y el registrador son altos (26 y 28 cm) para que sus pantallas y botones se vean por encima del riel de los sensores. La manga es opaca, como una real: el micrófono se ve fuera de ella.

## F16 · Calorimetría, equilibrio térmico y conducción

- **F16-1.** El identificador es `f16` (la especificación lo llama F206), como en F04–F15. Montaje original sobre la mesada, de izquierda a derecha: plancha con baño y termómetro, hielo, pinza y soporte de sondas; estante de bloques, calorímetro con medidor, balanza, probeta, jarra y descarte; las dos barras con la fuente en su riel, la regla y el registrador.
- **F16-2.** El calor se modela con intercambios por pares entre cuerpos de temperatura uniforme (bloque, dos zonas de agua, vaso, baño, aire) y un libro de energía exacto; las barras, con 30 nodos por diferencias finitas. Las conductancias y el contacto de la fuente (3 W/K) son hipotéticos, elegidos para que los retardos en las barras de 30 cm queden en decenas de segundos y la ruta entre en la duración del menú.
- **F16-3.** El EPP son los mismos cuatro elementos de las demás prácticas (bata, gafas, calzado, cabello). La pinza es la protección contra el metal caliente: tomar con la mano un bloque a más de 45 °C es una quemadura con bloqueo de seguridad (E04).
- **F16-4.** «Calorímetro ideal» (S01) es adiabático: sin fugas por la camisa, la tapa ni el traslado. El vaso conserva su masa y su C_cal, para que la ruta y la libreta sean las mismas que en el modo realista.
- **F16-5.** Cambiar el cero, la pendiente o el rango de una sonda solo cuenta como cambio a mitad de ensayo (E32) cuando la mezcla ya tiene una lectura en el calorímetro; calibrar en el baño antes de mezclar no lo dispara. Pedir el mismo rango que ya tiene no es un cambio.
- **F16-6.** Con el ratón, la pinza baja el bloque hasta el agua o el apoyo (1 cm). Soltarlo desde arriba, que salpica (E39), es una acción explícita del panel; si dependiera de la altura a la que el ratón lleva la pieza, todo traslado salpicaría.
- **F16-7.** Los termopares se ponen en cero entre sí con la barra a la temperatura de la sala; el corrimiento de S11 (1,5 °C en T2) solo se ve si se omite ese cero.
- **F16-8.** La dilatación térmica está en los modelos pero no se mide en el banco: la especificación no la pide como medición y la ruta ya ocupa 75–110 min.
- **F16-9.** El retardo de un termopar es el tiempo desde el acople de la fuente hasta que sube 5 K sobre su valor inicial; si el registro empieza después del acople no hay origen (`NO_ORIGIN`) y la lectura no vale.

## F17 · Cargas, ley de Coulomb y campo eléctrico

- **F17-1.** El identificador es `f17` (la especificación lo llama F207), como en F04–F15. Montaje original sobre la mesada, de izquierda a derecha: generador con las dos varillas, riel de Coulomb con el sensor de fuerza, la regla, la pantalla y el calibre, tablero de superposición con la sonda y el electrómetro detrás, y la tabla del papel conductor con la fuente y el multímetro.
- **F17-2.** Las esferas miden Ø 2 cm, así que el contacto ocurre a 2 cm entre centros y el riel admite de 2 a 42 cm. En el modo realista la fuerza lleva la corrección de inducción de primer orden entre esferas conductoras (≈ 0,5 % a 10 cm) y el generador entrega con un sesgo de hasta ±1,5 %; con eso ke medido queda dentro del 2 % del valor aceptado en la semilla 117 (9,16·10⁹ ± 0,13·10⁹ N·m²/C²). El modo curricular usa cargas puntuales exactas y reproduce los oráculos (< 0,5 %).
- **F17-3.** El sensor de fuerza es un voladizo de segundo orden de 3 Hz muestreado a 1, 5 o 20 Hz, y cada lectura es la media de 1 s: así leer con el carro en movimiento (E17), antes de que se calme (E30) o con muestreo bajo (E24) son errores alcanzables con causa física. La ruta espera 5 s tras cada movimiento.
- **F17-4.** La especificación no fija el rango del sensor: hay dos (0,5 y 5 mN). La ruta elige el menor que cubre la serie con margen; con cargas iguales de 20 nC (S02) pasa al de 5 mN.
- **F17-5.** La pantalla a tierra no se modela como un blindaje perfecto sino por su imagen: con la pantalla puesta, A siente solo la atracción de su imagen, que es lo que el estudiante mediría (E25).
- **F17-6.** El papel conductor se resuelve con SOR (malla de 0,5 cm) y bordes aislados en lugar de usar la fórmula de cargas puntuales: así el mapa del papel difiere del campo en el espacio libre, que es justo lo que pregunta E14, y S11 (conductividad no uniforme) corre las equipotenciales de verdad.
- **F17-7.** La carga de prueba induce un dipolo en cada fuente; con la carga del protocolo (2 nC) la corrección es menor que la resolución de la sonda, y con más de 10 nC o comparable a las fuentes la lectura queda marcada como perturbadora (E12).
- **F17-8.** E21 agrupa todo cero de referencia omitido: la sonda de campo y el voltímetro sin cero y leer la fuerza con la pesa patrón colgada. El cero del sensor de fuerza sin hacer o hecho con carga es E11.
- **F17-9.** E20 (mapa con fronteras distintas), E32 (serie con cargas o configuración distintas) y E33 (fila con lecturas de otro ensayo) se detectan en la libreta por la versión de la configuración que guarda cada lectura, no por el gesto.
- **F17-10.** El riel arranca a 20 cm; S07 lo deja a 5 cm (cerca, bandera informativa `NEAR_FIELD`) y S08 a 40 cm (señal pequeña). La fuga de carga (τ = 2 h) es despreciable en una sesión, pero existe para que el libro de carga cierre con lo que se pierde.

## F18 · Capacitancia, dieléctricos y circuitos RC

- **F18-1.** El identificador es `f18` (la especificación lo llama F208), como en F04–F15. Montaje original sobre la mesada: la fuente-generador y el osciloscopio al fondo a la izquierda con el protoboard delante, el multímetro al centro, y a la derecha el capacitor de placas sobre su riel, la batería y el electrómetro. Sin migración: el laboratorio entra por el registro.
- **F18-2.** Los resistores y capacitores son módulos enchufables en tres zócalos (serie, capacitor y paralelo) en lugar de un protoboard de agujeros libres: así cada gesto tiene un significado eléctrico inequívoco y los errores de montaje de la especificación (resistor en paralelo, puente en serie, electrolítico al revés) siguen siendo posibles.
- **F18-3.** El circuito se resuelve exacto por tramos (solución afín del Thévenin que ve el capacitor) y no con un integrador: con τ de 100 µs y un paso de 50 ms, un integrador explícito sería inestable. El paso se parte en los flancos de la cuadrada y en cada muestra del osciloscopio.
- **F18-4.** La fuente tiene 50 Ω internos y límite de 20 mA. En la onda cuadrada sobre 1 kΩ y 100 nF la τ verdadera es 105 µs (no 100 µs): la libreta y la rúbrica comparan con la τ que corresponde a las lecturas del estudiante, y el contraste puede discutir la resistencia interna.
- **F18-5.** La cuadrada de la fuente va de −A a +A (Vpp = 2A); la ruta usa A = 2 V. El error F18-E45 es tomar A como Vpp.
- **F18-6.** El osciloscopio registra 25 muestras por división (251 por ventana), con conversor de 10 bits sobre ±4 divisiones y sin pretrigger: t = 0 es el disparo. Por eso la ventana debe cubrir 3τ (E41) y dar al menos 10 muestras por τ (E24).
- **F18-7.** F18-E42 (cruce medido fuera del capacitor) se marca solo en los cruces del canal que no está en N2; los cursores en el CH1 son válidos porque sirven para ver la fuente.
- **F18-8.** El cero del vernier se hace cerrando el carro sobre la galga de 4,00 mm: el tornillo tiene embrague contra la galga, así que apretarla no cuenta como tope (E13 solo sin galga).
- **F18-9.** En modo realista las placas suman el campo de borde (fórmula de Kirchhoff) y 0,5 pF parásitos: la C medida con aire sale unos 8 % mayor que ε₀A/d y εr sale algo menor que 2,5. Es un sesgo sistemático que el contraste debe explicar; en modo curricular desaparece.
- **F18-10.** El electrómetro se calibra con un capacitor patrón de 100 pF cargado por la batería y se pone en cero con las placas descargadas; sin calibrar, las cargas salen multiplicadas por 1,04 (E27).
- **F18-11.** El multímetro mide 9 cm de alto (no 5) para que su pantalla frontal y el selector superior se vean desde la estación del multímetro.
- **F18-12.** La lámina se desliza desde el frente con un arrastre; su posición es continua (0 a 100 %) para que el error de lámina a medio insertar (E12) sea un gesto real.

## F19 · Corriente, resistencia y ley de Ohm

- **F19-1.** El identificador es `f19` (la especificación lo llama F209), como en F04–F15. Montaje original sobre la mesada: la fuente a la izquierda, la bandeja de componentes delante, la protoboard al centro, el termopar a su derecha y detrás los dos multímetros y el patrón de 1 V.
- **F19-2.** El circuito se resuelve por análisis nodal modificado con todas las resistencias reales (contactos, cables, puntas, derivaciones, voltímetro) y gmin = 1 nS: una punta al aire lee OL y una red flotante no da NaN. La fuente pasa sola de tensión constante a corriente constante al llegar a su límite: el amperímetro en paralelo se ve como CC y fusible fundido, no como un mensaje.
- **F19-3.** Protoboard de 24 columnas con paso de 1,5 cm (unas seis veces el real de 2,54 mm) para que los agujeros se puedan apuntar con el ratón; los componentes tienen las patas a cuatro columnas (6 cm) y la ruta los inserta en c8–c12.
- **F19-4.** Lámpara: R₂₀ = 3,1716 Ω para que a 6 V dé 0,15 A (40 Ω) con el filamento a 2600 °C y α = 0,0045 1/K; la radiación se calibra con ese punto. La capacidad térmica del filamento es 1·10⁻⁴ J/K: con 4·10⁻⁴ las lecturas a 1,5 y 2 V seguían en transitorio tras 3 s de espera.
- **F19-5.** «Componente caliente» al tacto es por encima de 70 °C (no 60): el resistor de 100 Ω realista a 5 V llega a unos 58 °C y tiene que poder cambiarse; el cierre exige todo por debajo de 45 °C.
- **F19-6.** La segunda curva va de 1,5 a 3,5 V (no desde 1 V): con el amperímetro no ideal del escenario S07, 1 V deja menos de 0,8 V sobre el resistor de 50 Ω y la lectura en 20 V sería «rango grueso» (E08). El escenario S07 multiplica las derivaciones por 5 (con ×20 la lámpara no salía del rango grueso).
- **F19-7.** La ruta espera 90 s a 5 V antes de leer el termopar: con el escenario S08 (R_th ×2, τ ≈ 20 s) 40 s dejaban la lectura sin estabilizar.
- **F19-8.** El modo curricular deja los resistores en su valor rotulado y sin α, los multímetros sin error de escala ni cero y sin ruido; las resistencias de las puntas, la derivación y los cables siguen (por eso el voltímetro lee unos mV menos que la fuente, que es el error E07).
- **F19-9.** Encender la lámpara fría directamente a 6 V con el amperímetro en mA funde su fusible: el filamento frío (≈ 3 Ω) deja pasar la corriente de arranque hasta el límite de 0,5 A, por encima de los 0,4 A del fusible. No es un error del catálogo sino física del montaje; la ruta sube la lámpara desde 1,5 V. El filamento se dibuja con un halo cuyo brillo sigue su temperatura.

## F20 · Circuitos de corriente directa: serie, paralelo y mixtos

- **F20-1.** El identificador es `f20` (la especificación lo llama F210), como en F04–F15. Montaje original sobre la mesada: la protoboard en el centro con su pinza, la bandeja de componentes y la hoja del esquema a la izquierda, y detrás la fuente, el multímetro y los dos sensores de corriente.
- **F20-2.** La disposición de cada circuito en la placa es propia (la especificación no la fija): serie con j1 P5→a5, Ra b5→b9, Rb c9→c13 y los sensores en d13→a17 y c17→c21; paralelo con el sensor 1 en la entrada y el sensor 2 en una rama y luego en la otra; red mixta según `MIXED_LAYOUT_F20` con el sensor 1 en la entrada (P12→a12) y el sensor 2 en la rama R7–R8 (i28→e28). La misma disposición usan la ruta ideal, la repetición, la demostración y el escenario S03.
- **F20-3.** Los parámetros de los instrumentos (rangos, resoluciones, derivadores, fusible, corriente de prueba del óhmetro, desvío y escala de los sensores) y de los resistores (tolerancia, coeficiente térmico, resistencia térmica) son propuestas de simulación declaradas `hypothetical` o `pending` en `params.ts`.
- **F20-4.** Los contactos son por agujero: cada pieza ocupa agujeros con nombre («c12», «P1») y sus cajas de colisión salen del mismo perfil que dibuja la escena; colocar una pieza que atraviesa a otra (también un puente en un agujero tapado por un cuerpo) se rechaza con `COLLISION`. Los puentes arquean más alto cuanto más largos, para pasar sobre los cortos que cruzan.
- **F20-5.** Modo curricular: resistores nominales, contactos y puentes casi ideales, voltímetro de 1 GΩ, amperímetro sin carga, sensores sin desvío ni ruido; modo realista: todo lo anterior con sus valores declarados.
- **F20-6.** Los cables de los instrumentos (puntas del multímetro, bornes de la fuente y puntas de los sensores, de 50 cm) son flexibles y no entran en la prueba de contactos; los puentes y los componentes sí.
- **F20-7.** El voltímetro es el multímetro en V (no hay un voltímetro aparte); el amperímetro de referencia para calibrar los sensores es el multímetro en A, en serie con ellos al final de la cadena de la serie.
- **F20-8.** Errores con interpretación propia: E24 (muestra vieja) se dispara al leer un sensor a 2 Hz con una configuración distinta de la de su última muestra; E25, al apoyar una punta en un agujero tapado por el cuerpo de otra pieza; E26, al conectar un sensor contra su flecha; E28, al empujar patas con la placa sin la pinza; E29, al leer una aguja de la fuente desde más de 5° de costado.
- **F20-9.** La falla de la parte E se hace retirando R8 con la fuente apagada, no levantando una pata: una pata apoyada sin empujar es el error E14 y la ruta no debe cometerlo. Las lecturas tomadas así quedan marcadas como red `open78`, y usarlas como datos de la red completa es E44.
- **F20-10.** Resolución de los sensores de 0,01 mA (la especificación no la fija): con 0,1 mA la corriente de la rama R7–R8 (≈ 1 mA) no alcanzaba para verificar la KCL.
- **F20-11.** El sensor «en paralelo» (E03) exige que sus dos puntas caigan en los bornes de la fuente o en las patas de una carga, además de llevar la fuente al límite: un sensor en serie con el bombillo frío de S12 también puede llevarla al límite sin ser un error.
- **F20-12.** La demostración ejecuta primero la ruta ideal en una copia del mundo y la repite deteniendo el mundo real en el instante de cada comando: así sigue la ruta exacta (las mismas esperas en tiempo del mundo) y los ids de las lecturas coinciden con los de la libreta.

## F21 · Cartografía de campos magnéticos (Física III, sesión 01)

- **F21-1.** El identificador es `f21` (la especificación lo llama F301 y propone `f301`), siguiendo la numeración corrida de Física I–II (F04–F20). Montaje original sobre la mesada, de izquierda a derecha: brújula y bandeja del imán, tablero con pórtico y sonda 1, teslámetro, inclinómetro, marco de la bobina con la sonda 2 en su riel, carrete, termómetro, amperímetro, inversor y fuente; el acero, lejos a la derecha.
- **F21-2.** Los 40 errores tienen numeración propia E01…E40 (20 experimentales y 20 de instrumentación, como en F11–F20); cada uno lleva al lado el código de la especificación (`spec`) que cubre. Varios códigos de la especificación se reparten entre errores del mundo y de la libreta.
- **F21-3.** El imán guardado en la bandeja lleva su armadura y no produce campo exterior; así el campo terrestre y la bobina se miden sin restar el imán, y guardarlo es parte del cierre seguro.
- **F21-4.** El cero absoluto de una sonda se hace con la funda de mu-metal puesta (blindaje 0,2 %); sin funda el cero es relativo y se lleva el campo del lugar (E24 si el imán está cerca, E14 si la bobina está energizada). La funda puesta al medir es E28.
- **F21-5.** El momento del imán es 0,8 A·m² (alnico de 4 cm): da ≈ 160 µT a 10 cm y ≈ 20 µT a 20 cm en el eje, dentro del rango de 200 µT para el mapa; S08 lo lleva a 2 A·m².
- **F21-6.** La ruta mira la pantalla: si una lectura satura (`CLIPPED`), pasa al rango siguiente y hace su cero con la funda (`fitRange`). En S03 (un solo rango de 100 µT) las corrientes de la bobina se reducen a la mitad y el punto axial cercano se aleja de a 1 cm hasta que entre en escala.
- **F21-7.** En S07 el acero empieza junto al borde izquierdo del tablero (no encima, donde atravesaba la cuadrícula); la ruta lo aleja antes de medir.
- **F21-8.** El inversor pasa siempre por el centro (+ → 0 → − → 0 → +) y moverlo con corriente se rechaza (arco, E18), igual que soltar un cable.
- **F21-9.** Apoyar o retirar la brújula deja la aguja oscilando (60 °/s), así leerla enseguida es E03 sin forzar el gesto.
- **F21-10.** La demostración planifica la ruta sobre una copia del mundo y la reproduce deteniendo el mundo real en el instante de cada comando (`runtime.stopAt`), como F20: los ids y los tiempos coinciden con la ruta de las pruebas.
- **F21-11.** Al cerrar, el teslámetro puede quedar encendido (no guarda energía); se exige la fuente apagada, el imán en la bandeja, la brújula en su lugar y el alambre a menos de 15 °C sobre la sala.
- **F21-12.** La fórmula del eje de la espira cuadrada (`squareCoilAxial`) tenía el factor 4 en lugar de 2; la prueba de ciencia lo detectó comparando z = 0 con el centro.

## F22 · Fuerza magnética sobre conductores

- **F22-1.** El identificador es `f22` (la especificación lo llama F302). Montaje original: fuente y amperímetro a la izquierda, balanza con el imán y el soporte en el centro, teslámetro y termómetro a su derecha, y el electroimán con el goniómetro, su control y el sensor al fondo a la derecha.
- **F22-2.** La balanza muestra la reacción sobre los imanes: Δm = +F/g con la convención de signos del montaje (la especificación escribe −F/g para la fuerza sobre el conductor). La libreta pide F con el signo de la fuerza sobre el conductor, y la rúbrica reconoce el signo cambiado como E20 y la fila invertida sin signo como E36.
- **F22-3.** B del entrehierro: 0,0425 T por par con saturación de 1,5 % por par adicional (cinco pares ≈ 0,200 T, el valor de la especificación), ±3 % por semilla en el modo realista.
- **F22-4.** Se agregaron placas de 6 y 8 cm, más largas que los polos de 5 cm: con ellas el largo efectivo deja de crecer (bordes de 0,3 cm), y usarlas en F contra L es E17.
- **F22-5.** El roce con un polo depende de la alineación del soporte (holgura de 0,42 cm a cada lado; a 0,6 cm la placa apoya). S07 deja el soporte corrido 0,5 cm.
- **F22-6.** El cable negro al borne − de la fuente es un cortocircuito real: la protección corta a los 0,3 s y bloquea el puesto hasta quitar el cable y reconocer (E09).
- **F22-7.** La espira tiene 2,4 Ω: con más de ≈ 2,4 A la fuente pasa a CV (E08). Su corriente nominal es 1,5 A (E10); avisa a 60 °C, bloquea a 90 °C y el cierre exige menos de 35 °C.
- **F22-8.** Teslámetro con rangos de 0,2 y 2 T; la ruta mide el entrehierro de la balanza en 2 T (0,2 T se satura justo en el valor nominal) y el electroimán en 2 T.
- **F22-9.** El electroimán llega a 0,30 T con τ = 0,5 s; la ruta mide la varilla a 0,30 T y 2 A y la espira a 0,20 T y 0,5 A, como la especificación.
- **F22-10.** La espira destrabada con corriente y campo gira hacia el equilibrio con su inercia y amortiguamiento (E11). La ruta apaga la salida antes de destrabar cada vez.
- **F22-11.** La polaridad de la fuente solo se cambia con la salida apagada; el rango del amperímetro sí se puede cambiar con corriente, pero es E26.
- **F22-12.** La evidencia de las etapas se fija después de cada comando (en la app, la repetición y las pruebas), porque al cerrar se quitan los cables y el montaje listo ya no se ve en el estado final.
- **F22-13.** Escenarios: S03 reduce los rangos de la sonda (0,1 T) y del sensor (0,1 N); S04 estrecha la región uniforme a ±0,5 cm; S05 triplica los tiempos de estabilización; S08 debilita los imanes un 8 %; S10 deja el cable azul flojo y reduce a la mitad las pérdidas térmicas; S11 empieza con la placa montada y la salida encendida a 1,2 A; S12 da a la sonda una escala de 1,05.

## F23 · Inducción electromagnética: imán en movimiento y bobina

- **F23-1.** La especificación la llama F303; el id de la plataforma es `f23` (Física III ocupa f21–f30), como F201 → f11 y F205 → f15.
- **F23-2.** El imán se modela como una cadena de 16 dipolos a lo largo de sus 5 cm y el flujo se integra sobre el devanado grueso (forma cerrada en el eje, Gauss–Legendre en el radio). Un dipolo único exagera el campo cerca de la bobina (el imán mide casi lo mismo que ella); la cadena converge al cilindro uniformemente magnetizado.
- **F23-3.** Parámetros no dados por la especificación (hipotéticos en `params.ts`): imán Ø 2,5 × 5 cm de NdFeB (m = 24,4 A·m², 184 g), bobinas de r 3,8–5,8 cm y 6 cm de largo con A = 200 vueltas (0,25 Ω, 2,8 mH) y B = 400 vueltas (0,99 Ω, 11,3 mH; R y L crecen como N²).
- **F23-4.** La bobina C (400 vueltas, maciza) no tiene paso: solo se monta en el asiento del extremo y sirve para el error de forzar el imán contra ella (E31) y para el de montarla alrededor del carril (E16).
- **F23-5.** La guarda del imán es un interbloqueo: sin ella no se puede levantar el imán (E18). Con la guarda puesta sobre el carro, el flujo baja al 4 % (E34, `KEEPER_ON`).
- **F23-6.** La prueba de Lenz usa la bobina B con 1 Ω y una pasada libre: la mano lleva el carro hasta 140 cm a 1 m/s, lo suelta y se miden las rapideces en las marcas a ±20 cm de la bobina. La bobina B (más vueltas) frena más que la A, así la pérdida de energía cinética se mide con holgura frente a la del roce.
- **F23-7.** El área de un lóbulo se toma entre los cruces por cero de la señal, así es el cambio total de Λ (con un umbral de 3 % salía un 5 % baja). El aviso de muestreo (E39, `LOW_RATE`) cuenta solo el núcleo del lóbulo (muestras por encima del 10 % del pico) y pide al menos 12.
- **F23-8.** Al soltar el carro casi quieto (< 1 cm/s), la mano lo deja en reposo; la energía cinética restante la absorbe la mano en el libro. Sin roce (modo curricular, S09) el residuo de la mano lo dejaba rodando para siempre y el voltímetro no se podía poner en cero.
- **F23-9.** S03 «rango reducido» deja solo ±0,2 y ±2 V y arranca en ±0,2 V: el estudiante debe cambiar de rango. Con ±0,2 y ±1 V la bobina B y la doble rapidez (≈ 1,1 V) no se podían medir sin recortar.
- **F23-10.** Durante el bloqueo por imán despedido se permite arrastrar el carro (para detenerlo) además de las acciones de recuperación: sin eso no se podía volver a poner el imán con el carro rodando.
- **F23-11.** La demostración graba la ruta ideal sobre una copia del mundo y la reproduce en el mundo real despachando cada comando en su tick exacto (`runtime.preStep`); el mundo se congela mientras la cámara cambia de estación. Así la demostración da exactamente las mismas lecturas que las pruebas, con cualquier velocidad o fps.
- **F23-12.** La rúbrica acredita la comparación de rapidez por el pico (k = ε/v) y las de bobina y polaridad por el área (Λ), que no depende de la rapidez de la mano.

## F24 · Generador eléctrico: inducción en una espira giratoria

- **F24-1.** El identificador es `f24` (la especificación lo llama F304, Física III sesión 4), como en F04–F20. Montaje original sobre la mesada: manivela, freno y torquímetro a la izquierda; cárter con el rotor, los imanes, los anillos y el tacómetro en el centro; bornera, pinza, caja de carga, voltímetro y analizador a la derecha; soporte de cartuchos en el extremo izquierdo.
- **F24-2.** Las piezas 3D se ajustan a las cajas de colisión del dominio (`solidsF24`), como en F13–F15: la prueba de contactos cubre también la escena.
- **F24-3.** La carga es una caja de resistores (1–47 Ω) con interruptor y prensas. La spec mencionaba una lámpara; con una carga no lineal la tensión en bornes predicha dejaba de ser un divisor simple, así que la caja muestra solo un indicador.
- **F24-4.** Se desprecia la inductancia de la bobina (L/R ≪ periodo a ≤ 15 Hz): la corriente queda en fase con la fem y el par medio es k²ω/(2R).
- **F24-5.** La manivela tiene interbloqueo con el cárter: con el cárter abierto o sin trabar no gira (E31). Abrirlo o tocar la bornera con el rotor girando es E18 y bloquea el puesto con el freno a fondo hasta que el rotor se detiene.
- **F24-6.** Engranaje ideal 5:1 y torquímetro en el eje del rotor: P_entrada = ⟨τ·ω⟩ en el eje, sin pérdidas del engranaje. El analizador descuenta ΔU/Δt con la inercia del rotor declarado; con otro rotor declarado, P_entrada se rechaza (E26).
- **F24-7.** La captura se dispara en el índice del rotor (θ = 0) para que las capturas sean comparables; con el rotor quieto empieza enseguida, alineada con el primer subpaso.
- **F24-8.** La protección térmica de las escobillas integra (i² − 0,35²)·dt: una carga de 1 Ω a la rapidez máxima con el rotor de 200 vueltas la dispara (E35); la ruta usa 10 Ω.
- **F24-9.** Una caída (> 3 cm) o un golpe (> 150 cm/s) de un cartucho pone espiras en cortocircuito: pierde el 6 % de sus vueltas efectivas (E13, E17), hasta un 30 %.
- **F24-10.** El tacómetro sin certificado (S12) lee 3 % alto. Sus lecturas no se invalidan (la bandera `UNCALIBRATED` no las descarta); la fila de rapidez acepta rpm dentro del 5 % de la frecuencia del analizador, que es la referencia.
- **F24-11.** E38 y E39 son errores de la libreta (polos o engranaje mal contados; tensión a circuito abierto usada como tensión con carga): el mundo no puede verlos.
- **F24-12.** S11 empieza como un intento reanudado y saneado (rotor quieto, mano fuera de la manivela, escobillas arriba, cárter abierto); la ruta vuelve a montarlo. Las rapideces de la ruta son 0,5, 1,0 y 1,5 rev/s de manivela (2,5, 5 y 7,5 Hz en el rotor); la comparación se hace a 1,0 rev/s.
- **F24-13.** La evidencia de las etapas que dependen del estado (inspección con el rotor bloqueado, montaje listo) se fija mientras ocurre, como en el resto de las prácticas: la aplicación la fija cada segundo y la repetición cada pocos pasos, así que las pruebas fijan la evidencia en cada paso de la ruta.

## F25 · Inductancia: establecimiento y extinción de corriente en RL

- **F25-1.** El identificador es `f25` (la especificación lo llama F305 y propone `f305`), siguiendo la numeración de los laboratorios de Física (Física III empieza en f21). Montaje original: la especificación no trae instrumental ni manual, así que el banco se diseñó desde el programa (fuente, tablero de módulos, multímetro y osciloscopio como en F18–F20).
- **F25-2.** El circuito se resuelve exacto por tramos (dual del RC de F18): la corriente de la bobina es el estado, la red se resuelve por nodos y v_L es afín en i. Los tramos duran como máximo 2 ms mientras hay corriente y se parten en cada muestra, en la corriente de saturación y cuando el diodo deja de conducir; así la ruta no depende del paso de 0,05 s (la prueba de refinamiento compara 0,01 s y 0,05 s).
- **F25-3.** Los oráculos de §8 se reproducen con la «bobina ideal» de la prueba (R_L incluida en R_tot = 6 Ω). La práctica usa por defecto 10 V con 5 Ω y la bobina de 0,30 H / 1 Ω: con el sensor de 0,1 Ω, R_tot ≈ 6,1 Ω, τ ≈ 49 ms e I∞ ≈ 1,64 A, dentro del rango de la sonda (±2,5 A) y lejos del límite de 3 A de la fuente.
- **F25-4.** Abrir el lazo con corriente sin ruta de descarga se modela como chispa: si la tensión necesaria pasara de 300 V con más de 10 mA, toda la energía de la bobina se va al arco, la corriente queda en cero y el puesto se bloquea hasta reconocerlo. Es la consecuencia física del error E22 y anula la seguridad en la evaluación.
- **F25-5.** El conmutador de descarga es de solape (cierra N1–GND antes de abrir la fuente) y la corriente sigue por el diodo de supresión: la extinción se registra con disparo en bajada sobre v_L. El disparo es en +1 V para la subida y en −1 V para la bajada, porque con 10 Ω la tensión de la bobina en régimen (≈ 0,9 V) no llega a +1 V y un umbral positivo nunca dispararía la extinción.
- **F25-6.** La sonda de corriente es un módulo del tablero (0,1 Ω en serie, ±2,5 A) con su cable al CH2: su cero se hace sin corriente (con corriente queda corrido: E03) y su ganancia solo necesita calibrarse en el escenario S12, contra el amperímetro en serie con la corriente estable.
- **F25-7.** La fuente pasa a corriente constante a 3 A (Norton con 50 Ω en paralelo). La causa del límite decide el error: puente en el zócalo del resistor (E21), resistor demasiado chico para la tensión (E29) o diodo al revés (E32).
- **F25-8.** El núcleo saturable tiene L = 0,30 H hasta 0,8 A y 0,05 H por encima; su energía se lleva como ∫i dλ, así el libro de energía cierra también saturado. El error E38 aparece al leer un registro en el que la corriente pasó la saturación.
- **F25-9.** El interbloqueo (E31) apaga la fuente si se cambia un módulo o se intercalan o sacan las puntas en serie con la fuente aplicada; la acción no se hace. Sacar la bobina con corriente y la fuente apagada sí se puede, y hace chispa (E33).
- **F25-10.** Un registro solo vale como ascenso si empieza con la corriente por debajo de 50 mA (E39); la ruta pasa a descarga y espera entre ensayos. La libreta pide tres ascensos del mismo montaje, régimen y dos extinciones (5 y 10 Ω); el modelo y la energía se escriben con unidad elegida (E08, E09 y E36 detectan unidades y prefijos).
- **F25-11.** Las cámaras de las estaciones se apuntaron desde las coordenadas de `geometry.ts` (no se copiaron de F18) y se revisaron con capturas.
- **F25-12.** La duración del menú es la de la especificación (60–100 min).

## F26 · Oscilaciones eléctricas en un circuito LC

- **F26-1.** El identificador es `f26` (la especificación lo llama F306), como en F04–F25. El montaje es original sobre la mesada:
  - atrás, la fuente y el osciloscopio, con los ganchos de la punta, de la masa y de la pinza;
  - adelante, el tablero LC con las palancas, la barrera y los zócalos;
  - a la derecha, la bandeja de módulos y el multímetro LCR con sus puntas.
- **F26-2.** S1 (carga) y S2 (lazo) son dos palancas independientes, no un conmutador de tres posiciones. Así, cerrar S2 con S1 cerrado y la fuente encendida (E23) es un gesto real que el estudiante puede cometer.
- **F26-3.** Con Δt = 0,05 s (más que un ciclo), el lazo se resuelve exacto con la exponencial de una matriz 2 × 2. Las muestras del osciloscopio se evalúan sobre esa misma solución cerrada, nunca con Euler ni interpolando el paso.
- **F26-4.** La carga pasa por 220 Ω en el tablero, con τ = 22 ms para 100 µF. Medio segundo con S1 cerrado deja el capacitor a la tensión de la fuente sin depender del límite de corriente.
- **F26-5.** La corriente se mide con una pinza de 1 V/A en el CH2, con flecha de sentido, botón de cero (12 mV de offset sin hacerlo) y retardo opcional. Eso hace alcanzables E04, E32 y el escenario S05 sin un resistor shunt que cambie el lazo.
- **F26-6.** El período de la especificación (19,883 ms) no corresponde a L = 0,10 H y C = 100 µF. El correcto es 2π√(LC) = 19,869 ms, y es el que usan los oráculos.
- **F26-7.** El tablero tiene un zócalo auxiliar en paralelo con el principal. Allí el estudiante puede dejar un capacitor de más (E30), y el escenario S07 empieza con 47 µF puesto en él.
- **F26-8.** El electrolítico de 100 µF está en la bandeja para que E21 sea real:
  - enchufado al revés, el enclavamiento corta la fuente (`REVERSED_CAP`);
  - en el lazo LC recibe tensión inversa y se daña (`CAP_DAMAGED`), lo que cuenta como accidente.
- **F26-9.** Soltar una pieza en el aire es un gesto explícito: la tecla X o el comando `dropPart` con la altura actual. Se considera caída a partir de 3 cm (E13) y golpe con daño a partir de 25 cm (E17). Soltar el ratón fuera de un zócalo no decide un error de técnica: la pieza vuelve a la bandeja.
- **F26-10.** Una punta en un borne sin conexión (AUX vacío) capta 0,4 V de red a 60 Hz (E37). Sin esa señal, el disparo en bajada no llega, y el registro solo se obtiene en disparo libre.
- **F26-11.** El multímetro LCR inyecta su señal de prueba por 1 kΩ. Si se deja en Ω, C o L sobre el capacitor con el lazo activo, carga el nodo (E27). Sobre la bobina con S2 cerrado mide valores aparentes del circuito (bandera `IN_CIRCUIT`).
- **F26-12.** La energía se audita con un libro propio: Σ ½Cv² + ½Li² − U₀ − W_fuente + Q_calor = 0. El calor se integra por Gauss–Legendre en cada paso, y abrir S2 con corriente vuelca ½Li² en la protección.
- **F26-13.** En S03 el CH1 llega solo a 1 V/div, así que la ruta carga a 3 V (`routeScaleF26`): la mayor escala disponible y una tensión que quepa en ±4 divisiones con margen.
- **F26-14.** La estación E es una vista de análisis (cursor, período, picos y plano de fase v–i) en lugar de un objeto. El balance de energía se hace con dos cursores (v_C e i) a un cuarto de período del primer pico, en el mismo registro.
- **F26-15.** La incertidumbre de la R efectiva se estima en un 8 % (decremento sobre cuatro picos con 10 bits y la tolerancia de L). La rúbrica acepta ±10 % respecto de lo que dan las propias lecturas del estudiante.
- **F26-16.** El umbral de la sobretensión inductiva (E29) es 5 mA. Con un paso de 50 ms y un decaimiento de unos 60 ms, un umbral de 20 mA hacía que abrir S2 en plena oscilación casi nunca se detectara.
  - La ruta espera 1 s antes de abrir S2.
  - Si la corriente sigue (LC ideal, S09), la ruta mantiene la barrera hasta que se extingue.

## F27 · Circuito RLC serie: resonancia y amortiguamiento

- **F27-1.** El identificador es `f27` (la especificación lo llama F307): las sesiones de Física III siguen la numeración F21–F30. Montaje original: protoboard didáctico al frente con módulos enchufables a escala, generador y osciloscopio detrás, y a la derecha la bandeja de módulos, el medidor LCR y el multímetro.
- **F27-2.** El tablero tiene zócalos fijos (`in`, `s1`, `s2`, `s3` en serie y `p` en paralelo con la entrada) en lugar de agujeros libres: el lazo es siempre una serie bien definida y los errores de montaje (fila equivocada, resistor en paralelo, capacitor o bobina faltante, voltímetro en serie) siguen siendo alcanzables.
- **F27-3.** El lazo se resuelve en forma cerrada por tramos (subamortiguado, crítico y sobreamortiguado, con fuente senoidal o constante) en lugar de integrarse: con f₀ ≈ 1,6 kHz y Δt = 0,05 s cualquier integrador exigiría miles de subpasos. Las integrales de q, i², s·i y s² también son exactas, así el libro de energía cierra al redondeo.
- **F27-4.** La salida de 50 Ω del generador forma parte del lazo y del Q teórico (R + R_L + 50 Ω). Con solo el resistor, Q sale casi el doble: es el error E27.
- **F27-5.** Las puntas y la pinza están referidas a tierra, como en un osciloscopio real: V_R se mide con R en el último zócalo (`s3`, contra GND). La pinza en la fila de la ficha cortocircuita la salida (E24) y en un nodo intermedio lo pone a tierra (E42).
- **F27-6.** El barrido usa 100 Ω y 4 Vpp con la salida de 50 Ω (I_pico ≈ 11 mA, lejos de la saturación de 60 mA y de la potencia nominal); el transitorio, una cuadrada de 50 Hz (10 ms por semiperíodo ≫ 1/α ≈ 1 ms) con 0,2 ms/div.
- **F27-7.** El resistor en el zócalo `p` (en paralelo con el generador) se calienta con su parte del calor de la rama paralela, proporcional a su conductancia, sin cambiar el libro de energía. Así E28 es alcanzable con 10 Ω en `p`, baja impedancia y 10 Vpp (≈ 1,25 W sobre 0,125 W).
- **F27-8.** E06 cubre dos casos con la misma consecuencia (mezcla de condiciones): cambiar la señal, las escalas o el montaje durante un registro, y leer el LCR o el multímetro antes de que se estabilicen.
- **F27-9.** E45 (base de tiempo que no muestrea la señal) rechaza la medición en lugar de dar un valor con alias: el osciloscopio digital no puede saber cuál es la frecuencia verdadera.
- **F27-10.** Escenarios: S03 limita el generador a 5 Vpp y las escalas a ≥ 0,2 V/div; S05 alarga a 3 s la estabilización de LCR y multímetro; S07 hereda un montaje R-L-C con el cable en S; S11 deja el capacitor de 100 nF cargado a 3 V fuera del tablero (la preparación arma un lazo con la llave para descargarlo); S12 escala el LCR un 3 %.
- **F27-11.** La demostración reproduce la ruta ideal en el mismo orden que `route.ts` (preparación, LCR, montaje, barrido, transitorio, permutación, libreta y cierre).
- **F27-12.** El cable de masa del generador baja a la mesada, corre por detrás del tablero y sube al borne de GND (la tira es un solo conductor), y el de las puntas del multímetro corre por el canto frontal: tendidos rectos cruzaban el tablero y tapaban los botones del LCR.

## F28 · Espectro solar e intensidad luminosa

- **F28-1.** El identificador es `f28` (la especificación lo llama F308), como en F04–F27. Montaje original sobre la mesada: a la izquierda el espectrómetro (lámpara de Hg, rendija, colimador, mesa de la red y brazo) con el lector delante, en el centro el simulador solar con su fibra, y a la derecha el riel fotométrico con la fuente, el luxómetro, la bandeja de ópticas y el interruptor de las luces.
- **F28-2.** El módulo UV de la especificación (UVA, UVB, índice UV y sombra) queda fuera de esta versión: no hay sensor UV en el banco. Sus fallos E41–E48 se cubren con los del catálogo cuando tienen sentido en este banco (E41 → E36 carcasa; E42 → E04 cabezal inclinado; E43 → E30 fondo; E44 → E05 fuera de rango; E46 → E22 lux por W/m²; E47 → E20 dato no observado) y E45 y E48 (sombra UV, UVI) quedan fuera del alcance.
- **F28-3.** Eficiencias de la red por orden 0,1 / 0,3 / 0,1 / 0,03 (órdenes 0, 1, 2, 3): con 0,3 en el orden 0 la lámpara de Hg saturaba el detector al centrar el cero con ganancia 1.
- **F28-4.** El espectro del Sol es sintético (`QL-SOL-SINT v1.0`: cuerpo negro de 5772 K con 13 líneas de Fraunhofer y telúricas y transmisión atmosférica para AM0 y AM1.5) y lleva estado «hipotético» en la etiqueta del simulador y en el visor. El perfil X no tiene etiqueta y medir con él es E38.
- **F28-5.** La ruta mide el panel a 18 y 40 cm, no a 10: con el escenario de rango reducido (S03, hasta 200 lx) el panel a 10 cm pasaba de rango (E05). A 18 cm sigue en campo cercano (r < 3a = 22,5 cm), que es lo que muestra.
- **F28-6.** La ruta centra el brazo buscando el máximo (o el mínimo, en las líneas solares) de las cuentas que muestra el lector en pasos de 0,005°, como haría el estudiante mirando la pantalla; no usa el ángulo verdadero.
- **F28-7.** El interbloqueo ocular (E23) se dispara con el botón «Mirar la salida» del simulador abierto; durante el bloqueo solo se puede cerrar, apagar e inspeccionar, y reconocer exige el obturador cerrado.
- **F28-8.** Soltar con el ratón deja la pieza en su asiento o en la bandeja; las caídas (E13) y los rayones (E17, desde más de 15 cm) solo los produce el comando `dropItem`, como en F16: la altura de un gesto del ratón no decide un error de técnica.
- **F28-9.** Los pesos de la rúbrica son los de la especificación §13; los criterios de cada componente se agrupan como montaje (ceros, codificador, rendija y red, perfil, asientos), operación (encendido, estabilidad, detector, cabezal, sala a oscuras, movimientos) y resultados (d, líneas, distancias, pendiente, potencia y K, panel, Malus y filtros, Sol).
- **F28-10.** La preparación apaga la fuente del riel antes de nada: en el escenario de intento interrumpido (S11) arranca encendida y el fondo se medía con la lámpara prendida.

## F29 · Reflexión, refracción y espejos

- **F29-1.** El identificador es `f29` (la especificación lo llama F309), como en F04–F15. Montaje original sobre la mesada: la fuente de rayos, la plataforma con el disco, el lector del fotómetro y los estuches a la izquierda; el banco óptico de los espejos esféricos a la derecha.
- **F29-2.** No hay prisma: la especificación pide reflexión, Snell, ángulo crítico y espejos, y el bloque semicircular cubre la refracción y la reflexión total. La lente queda como distractor (E29).
- **F29-3.** La pantalla es una media pantalla bajo el eje: deja pasar la luz del objeto hacia el espejo y recibe la imagen invertida. Los carros no se cruzan en el riel (espejo < pantalla < objeto), así que el oráculo d_o = 2f no se puede colocar con la pantalla (la pantalla ocuparía el lugar del objeto); la ruta usa d_o = 40, 50 y 60 cm y la prueba de ciencia usa d_o = 40 cm (d_i = 24 cm).
- **F29-4.** El espejo plano es opaco por detrás: con el fotómetro del lado del respaldo no llega luz (E23), y girar el disco hasta que el haz pegue en el respaldo es E45.
- **F29-5.** E28 (usar un color distinto para el crítico y para Snell) se detecta en la libreta: la lectura del crítico guarda el filtro con que se hizo y se compara con el de las filas de refracción.
- **F29-6.** El ángulo crítico se lee con el bloque al revés (cara curva hacia la fuente), desde la incidencia en el disco donde se apaga el refractado. Leerlo con la cara plana hacia la fuente es E43.
- **F29-7.** E13 (pieza de vidrio que cae) solo se dispara al soltar desde más de 10 cm; con el ratón, soltar devuelve la pieza a su lugar apoyada (como en F16, la altura del gesto no decide errores técnicos). El panel ofrece «soltar en el aire» para el error.
- **F29-8.** El diafragma empieza grande (salvo en S09): leer la imagen así es E27; la ruta lo cierra antes de medir.
- **F29-9.** Con el convexo no se lee posición de imagen: la pantalla no muestra imagen real (E26 si se intenta) y la libreta pide d_i calculada, negativa (E34 si es positiva).
- **F29-10.** El giro del elemento por arrastre se manda una sola vez al soltar; mandarlo en cada cuadro repetía la deriva y E44.
- **F29-11.** Levantar la fuente encendida (E33) activa el interbloqueo `EYE_HAZARD`: la fuente se apaga y la práctica se bloquea hasta apoyarla y reconocer.
- **F29-12.** El disco y su base se comparan como círculos en la prueba de contactos: con cajas cuadradas, el cabezal del fotómetro «tocaba» las esquinas del disco en las diagonales.
- **F29-13.** Un fotómetro entre la fuente y el disco corta el haz: no hay rayo que leer en el disco (`DETECTOR_IN_BEAM`, E37).

## F30 · Difracción e interferencia con rendijas

- **F30-1.** El identificador es `f30` (la especificación lo llama F310), como en F04–F15. Montaje original sobre la mesada: carril óptico de 3 m al frente con la fuente a la izquierda, el portamuestras a 62 cm (cero del carril en el plano de las rendijas) y el carro de la pantalla; detrás y a la derecha, el fotómetro, el estuche de módulos y el interruptor de las luces; la cinta delante del carril.
- **F30-2.** Las piezas 3D se ajustan a las cajas de colisión del dominio (`solidsF30`), como en F13–F15. La torreta, los tornillos y el tambor del micrómetro quedan al frente (lado del operador): detrás del portamuestras no se veían.
- **F30-3.** El patrón se calcula con la integral de difracción completa y no con la fórmula de sinc² de libro: con θ exacto y el factor cos^{3/2}θ, ∫|U|²dy conserva la potencia que atraviesa las rendijas (prueba de Parseval). Con N_F ≥ 0,25 se cambia a Fresnel; en la ruta N_F ≈ 0,008 (Fraunhofer).
- **F30-4.** La alineación es real: el haz sale corrido (hasta 0,8 mm) y girado (hasta 0,6 mrad) en el modo realista; el centro del patrón queda en inclinación·D y la iluminación de cada rendija depende del desplazamiento. Dos lecturas del punto (50 y 250 cm) separan las dos correcciones; la tarjeta resuelve 0,5 mm, así que después de alinear queda un corrimiento de unas décimas de milímetro (por eso y se mide como semidistancia entre ±m).
- **F30-5.** Los mínimos se ubican por el punto medio de los cruces de un nivel (10 % entre el fondo y el menor de los máximos vecinos) y no por una parábola: cerca de un cero de sinc² el perfil es casi plano y una parábola arrastraba el ruido del fondo (±1 mm). El sesgo residual es de +0,3 a +0,8 % en a.
- **F30-6.** Los máximos ±3 de la doble rendija quedan ~1 % hacia adentro porque la envolvente de una rendija los inclina: d sale ~1 % alta. Se acepta y se declara en el análisis (la tolerancia de la rúbrica es la de la incertidumbre propagada más 2 %).
- **F30-7.** S04 (diapositiva en tolerancia) corre el índice 0,45 mm: el haz de 1,2 mm de diámetro todavía ilumina el par (ventana de 1,5 mm), con menos señal y algo de asimetría. Con 1 mm o más el par queda fuera.
- **F30-8.** El modo lento toma un punto cada 25 pasos (1,25 s) para que el barrido no sea más rápido que el sensor lento de S05 (τ = 0,4 s, criterio 3τ). La ficha del fotómetro declara su constante de tiempo y la ruta espera 5τ antes de cada lectura de ganancia; una lectura tomada antes de que la salida llegue al 1 % de su valor queda marcada `LAG` (E06).
- **F30-9.** La altura de la mano nunca decide un error: soltar un módulo con el ratón lo inserta si cae sobre la ranura o lo devuelve al estuche. La caída (E13) solo ocurre con el comando `dropModule` (panel o pruebas).
- **F30-10.** El carro no pasa de 20 cm del plano de las rendijas (tope del portamuestras, E30) ni de 300 cm; la rapidez del arrastre se mide desde que se aprieta el botón, así el umbral de 6 px del clic no cuenta como un tirón (E17).
- **F30-11.** Los máximos de la doble rendija se leen en ±3 (no ±1) para que el error de posición pese menos; los mínimos de la simple en ±1 y ±2 con 0,10 mm y ±1 con 0,05 mm (con 0,05 mm el segundo mínimo cae a 52 mm, fuera de la platina).
- **F30-12.** La prueba de repetición de F30 se declara antes del bloque del agente al azar en `replay.test.ts`: la cinta de partida del agente sale de esa prueba, y declarada después el agente no tenía nada que mezclar.
- **F30-13.** Apagar las luces oscurece la sala en la escena: las luces, los reflejos del entorno, el fondo y la niebla bajan al 18 %. Se deja una penumbra y no oscuridad total para que el puesto se pueda seguir manejando; la tarjeta y la pantalla del fotómetro usan materiales sin iluminación y se ven igual. Los botones del fotómetro llevan rótulos impresos (ENC, GAN −, GAN +, CERO, PASO, RANGO, LENTO, BARRER) en la franja entre los botones y la pantalla.

## Atlas del cuerpo humano (AFH-01 a AFH-11)

- **AFH-1. Registro aparte.** Situación: la plataforma supone nota, libreta y entrega en cada laboratorio. Elección: `ATLAS` es un registro separado con `graded: false`. Consecuencia: no aparece en notas, asignaciones ni repetición en el servidor, y no hay adaptador de calificación falso ni migración D1.
- **AFH-2. Segmento «Anatomía».** Las once sesiones aparecen en el módulo de laboratorios junto a Química, Biología y Física, con las mismas tarjetas y el mismo filtro. Se ven siempre, aunque el curso no tenga prácticas abiertas, porque no se asignan.
- **AFH-3. Acceso.** En producción lo abre cualquier persona con sesión iniciada, sin asignación previa. En `npm run dev` se abre sin cuenta. Para usarlo fuera de Quiklabs está `atlas.html` y `npm run build:atlas`, que escribe en `dist-atlas/` y no toca `dist/`.
- **AFH-4. Sin versiones nuevas de bibliotecas.** Usa las del repositorio. No usa Rapier: el contacto entre piezas es un barrido entre volúmenes simples, suficiente para un desmontaje guiado. La prueba `lab-physics-contract` exige límites de mesada a todo motor nuevo; el atlas no tiene mesada, así que queda exceptuado allí de forma explícita y se comprueba su propio contacto.
- **AFH-5. Geometría por código en células y moléculas.** Tejidos, células y moléculas salen de campos de distancia mallados al abrir la vista, y las partículas, de mallas instanciadas. No hay imágenes de textura ni posprocesado. El cuerpo y los órganos usan modelos reales desde AFH-20. Los módulos de escenas se descargan al necesitarlos.
- **AFH-6. Los mismos volúmenes sirven para tocar, chocar y dibujar en 2D.** El esquema sin WebGL 2 proyecta los volúmenes de selección, así que muestra las mismas piezas y procesos.
- **AFH-7. Escala por vista.** Cada vista tiene su tamaño real en metros y su barra. Las que mezclan tamaños muy distintos se declaran conceptuales y no muestran barra.
- **AFH-8. Tiempo por proceso.** Cada proceso declara cuánto tiempo biológico pasa por segundo de pantalla. Los que no tienen una duración defendible dicen «tiempo didáctico, sin escala física».
- **AFH-9. Un proceso puede vivir en varias sesiones.** Abrir uno que pertenece a otro sistema cambia de sesión y avisa. «Volver» regresa a la anterior.
- **AFH-10. Guardado local.** El estado de un proceso pesa menos de 12 kB, por lo que basta `localStorage`. Un modelo incompatible reinicia solo ese proceso; un guardado ilegible se descarta con aviso. Siempre se retoma en pausa.
- **AFH-11. «Siguiente evento» puede no encontrar ninguno.** En un estado estable, como la termorregulación en reposo, lo dice y propone cambiar un parámetro, en vez de avanzar en silencio.
- **AFH-12. Movimiento reducido.** El dibujo cambia por fases y las mantiene 1,6 s; la cámara no vuela. El cálculo es el mismo.
- **AFH-13. Calidad automática que solo baja.** Si el dibujo no llega a 28 fps durante un proceso, baja un nivel. No vuelve a subir, para que la imagen no oscile.
- **AFH-14. Etiquetas que siguen a su pieza.** Cuando una pieza se aleja de su sitio inicial, la etiqueta y la zona de toque pasan a lo que se ve más cerca.
- **AFH-15. Dos modelos corporales.** Femenino y masculino cambian silueta, pelo y órganos reproductores. El maniquí es neutro y no representa genitales externos.
- **AFH-16. Gráficas apiladas.** Dos magnitudes con unidades distintas van en paneles separados, nunca con dos ejes en la misma gráfica.
- **AFH-17. Aspecto realista en lugar de caricatura.** Situación: la primera versión usaba tintas planas y contorno negro, y se pidió un aspecto más real. Elección: `tissue.ts` sustituye a `toon.ts` con material físico (rugosidad, barniz húmedo, luz bajo la superficie), reflejos de un estudio generado en código, sombra y tono fílmico. Poros, manchas, vasos y fibras se calculan en el sombreador a partir de la posición. Consecuencia: no se descarga ninguna imagen, y quitar los contornos liberó triángulos para mallas más finas. Los colores que distinguen regiones (lóbulos, moléculas) se conservan como tinte apagado: son un código didáctico, no el color real del tejido.
- **AFH-18. Bordes y miembros.** Los cortes se mallan siguiendo la arista y las paredes finas llevan canto redondeado, para que no salgan dentados. Las cápsulas encadenadas se evalúan como un solo miembro con radio continuo, sin bultos en las uniones.
- **AFH-19. Maniquí neutro.** El cuerpo con piel no muestra genitales externos: el script que prepara los modelos alisa esa zona.
- **AFH-20. Modelos anatómicos reales.** Situación: con formas hechas por código, el cuerpo y los órganos seguían pareciendo un dibujo. Elección: BodyParts3D (cuerpo masculino completo) y Human Reference Atlas (corazón y riñón en corte, órganos femeninos), ambos con licencia CC BY 4.0. `scripts/atlas-models/` los reduce, los agrupa según las piezas del atlas y los guarda en ocho paquetes que suman 6,1 MB. Cada vista descarga solo los que usa. Consecuencia: hay que citar las dos colecciones, y se hace en la ayuda del atlas. Lo que esas colecciones no traen (nervios periféricos, vasos linfáticos, ramas finas del pulmón) se sigue generando por código y se deforma para encajar en el cuerpo real.
- **AFH-21. Qué se retocó de los modelos.** La diáfisis del fémur se acortó para ver los dos extremos; las pirámides del riñón se acercaron al plano de corte; los músculos de la cara, el recto abdominal y el dorsal ancho no estaban en la colección y se construyeron entre la piel y el hueso.
- **AFH-22. Si un paquete no llega.** La vista se dibuja con la forma generada por código que tenía antes, sin aviso de error, y se vuelve a intentar al abrir otra vista.
- **AFH-23. Cuerpo femenino.** Situación: al elegir el modelo femenino, la silueta y el esqueleto seguían siendo los masculinos. BodyParts3D solo trae un cuerpo masculino completo, y la piel femenina del Human Reference Atlas está en otra postura y sin esqueleto completo. Elección: una deformación única (`models/female.ts`) lleva piel, huesos, músculos, vasos y órganos a proporciones femeninas aproximadas, y `scripts/atlas-models/female.mjs` prepara una piel propia, con menos relieve muscular y busto de maniquí sin detalle. Consecuencia: todo sigue encajando y solo se descargan 0,3 MB más, pero es una adaptación, no el escaneo de una mujer.
- **AFH-24. Mallas que no se dibujaban al cambiar de vista.** three.js anota las mallas que dan sombra con el número del fotograma siguiente; si la vista se cerraba y la nueva reutilizaba la malla, la daba por subida y la dejaba vacía. Pasaba con la silueta después de ver la piel. `AtlasScene.tsx` adelanta ese contador antes de cada dibujo.

## Agente al azar en todas las prácticas

`replay.test.ts` parte de la cinta real de cada práctica, la desordena y altera, y exige que la sesión no reviente, no deje NaN, no levante sospechas falsas y se repita idéntica. Una cinta con basura debe terminar en un resultado, nunca en un cuelgue. `FUZZ_SESSIONS` sube el número de sesiones. Lo que encontró:

- **La repetición reanuda desde JSON.** Es lo que hace la reanudación real; sin eso, el orden de las claves y el redondeo cambiaban, y un intento honesto de P6 no llegaba al mismo estado.
- **P10: bureta fuera de escala.** Guardaba `trueMl: NaN`, que no sobrevive al JSON de la entrega. Ahora guarda 0 y `invalid` indica que no hay lectura.
- **B03 y B04: holgura de conservación de 1e-3.** Redondean a 1e-6 y acumulan más que el 1e-9 común, así que un estudiante honesto podía quedar marcado `NOT_CONSERVED`.
- **P5 y calorimetría: `setRider`.** Rechazan un brazo inexistente; antes creaban una propiedad que el JSON perdía.
- **Lecturas sin valor (P7, P8, P9).** Una lectura inválida guarda `NaN`, que en la entrega llega como `null`. La repetición ahora compara y evalúa después de pasar por JSON, como la entrega.
- **B05: polvo perdido.** La espátula se vaciaba antes de comprobar que el bote estuviera en la balanza, y el 99 % desaparecía si no lo estaba.
- **P10: pipeta.** Aspirar con líquido dentro borraba lo que ya llevaba.
- **Cintas con `__proto__` (B08 y potencialmente otras).** Una cinta manipulada podía escribir en `Object.prototype` del navegador del docente al repetirla. `replayTape` ahora las rechaza con `BAD_TAPE` antes de ejecutar nada.
