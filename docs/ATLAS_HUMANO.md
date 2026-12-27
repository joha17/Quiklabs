# Atlas del cuerpo humano · AFH-01 a AFH-11

Once sesiones de exploración libre, una por sistema, que van del cuerpo entero a la molécula. No tiene nota, libreta, etapas, EPP ni entrega. Son 107 vistas 3D (el cuerpo y los órganos con modelos anatómicos reales; las células y moléculas, generadas por código), 91 procesos en marcha y 69 fichas de moléculas.

## Cómo abrirlo

| Quiero | Cómo |
|---|---|
| Explorar en local, sin cuenta ni API | `npm install && npm run dev` y abrir `http://localhost:5173/atlas.html` |
| Entregar el atlas solo, como sitio estático | `npm run build:atlas` → `dist-atlas/index.html` (se sirve con cualquier servidor estático) |
| Usarlo dentro de Quiklabs | Panel → módulo de laboratorios → segmento «Anatomía», con una tarjeta por sesión, o `#atlas` y `#afh01` … `#afh11` |

En Quiklabs hace falta haber iniciado sesión; no hace falta que el grupo tenga nada asignado. En `npm run dev` la portada `#atlas` se abre sin sesión. No hay migración de base de datos.

## Qué se puede hacer

- **Moverse entre escalas.** Tocar una pieza y entrar, usar el árbol o la ruta superior. «Volver» devuelve la cámara, la selección y el proceso.
- **Mirar por dentro.** Aislar, ocultar, volver transparente, cortar (sagital, coronal, transversal o libre), separar las piezas o moverlas una por una. Una pieza se detiene al tocar a su vecina.
- **Poner procesos en marcha.** Reproducir, pausar, cambiar la velocidad, saltar al siguiente evento y reiniciar. Los procesos con final se detienen; los ciclos ilustrativos lo dicen.
- **Cambiar parámetros.** Con deslizador o escribiendo el valor, con unidad e intervalo. Lo que exige reiniciar lo avisa y no mueve la cámara.
- **Comparar.** Guardar dos estados (A y B) y ver la resta de sus lecturas. Marcar lugares para volver.
- **Demostración.** Recorre la sesión con las mismas acciones que usa la persona y se detiene al tocar la pantalla.

## Arquitectura

| Capa | Dónde | Regla |
|---|---|---|
| Dominio | `src/simulation/atlas-world/`, `src/simulation/atlas-models/`, `src/simulation/core/units.ts` | Estado JSON puro. No importa React, DOM, three ni textos. `createWorld`, `dispatch`, `stepWorld`, `observe`, `validate` |
| Catálogo | `src/atlas/` | Sesiones, procesos, parámetros con unidad e intervalo, vistas, moléculas y fuentes |
| Motor 3D | `src/engine/atlas/` | `Stage` (cámara, etiquetas, corte), `Atlas3D` (piezas y selección), `procedural/` (geometría y materiales), `models/` (modelos reales) |
| Interfaz | `src/app/atlas/` | Tienda, máquina de estados XState, paneles, guardado |
| Textos | `src/locales/es/atlas.json` | Todo lo visible |

El recorrido de una acción es gesto → tienda → comando → dominio → estado → dibujo y ficha. El dominio avanza en pasos fijos de 0,05 s de pantalla, sin importar los fotogramas por segundo. Un proceso queda en pausa al salir de su vista.

**Registro.** `ATLAS` en `src/labs/registry.ts` está separado de `LABS`. Así los libros de notas, las asignaciones y la repetición en el servidor no lo ven, y no hizo falta simular una entrega.

**Agregar un proceso.** 1) modelo en `atlas-models/` con `define`; 2) vista en `procedural/scenes/` y su ficha en `structures.ts`; 3) entrada en `PROCESSES` y `MENU`; 4) textos. `atlas-registry.test.ts` falla si falta algo.

## Modelos anatómicos

| Colección | Qué aporta | Licencia |
|---|---|---|
| [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html), © The Database Center for Life Science | Piel, huesos, músculos, vasos, encéfalo y vísceras (`isa_BP3D_4.0_obj_99.zip`) | CC BY 4.0 |
| [Human Reference Atlas](https://hubmapconsortium.github.io/ccf/pages/ccf-3d-reference-library.html), HuBMAP | Corazón y riñón en corte, órganos femeninos (`VH_F_United.glb`) | CC BY 4.0 |

Los originales no están en el repositorio. Para volver a generar los paquetes `src/engine/atlas/models/*.bin` hacen falta los dos archivos, ya descomprimidos:

```bash
node --max-old-space-size=8000 scripts/atlas-models/build.mjs <carpeta de los .obj> <VH_F_United.glb> [paquete…]
```

Quien reutilice estos modelos debe conservar la cita, que aparece en la ayuda del atlas. Los cambios hechos están en DECISIONES, AFH-20, AFH-21 y AFH-23.

## Tipos de representación

Cada vista declara cómo está hecha, y se lee en la esquina del visor.

| Etiqueta | Vistas | Qué significa |
|---|---|---|
| Modelo 3D con dimensiones calibradas | 3 | Las proporciones salen de medidas publicadas |
| Modelo 3D anatómico simplificado | 21 | Forma y posición reconocibles; detalle reducido |
| Esquema 3D con proporciones aproximadas | 65 | El tamaño total es correcto; algunas partes se agrandan para verse |
| Esquema conceptual, sin una escala única | 18 | Junta objetos de tamaños muy distintos; no muestra barra de escala |

## Capturas

Están en [docs/atlas/](atlas/), a 1440×900 y calidad automática: portada, los once cuerpos, una o más vistas celulares o moleculares por sistema y el esquema 2D. Entre ellas, [ojo](atlas/05-ojo.webp), [oído](atlas/05-oido.webp), [micción](atlas/10-miccion.webp), [herida](atlas/01-herida.webp), [fractura](atlas/02-fractura.webp), [transcripción](atlas/11-transcripcion.webp), [traducción](atlas/09-traduccion.webp) y [ATP sintasa](atlas/03-atp-sintasa.webp).

## Matriz de cobertura

**Vista:** nombre de la vista y módulo de `src/engine/atlas/procedural/scenes/` que la genera. **Modelo:** identificador y archivo de `src/simulation/atlas-models/`.

**Pruebas:** **M** determinismo, fases, extremos de cada parámetro y reanudación desde JSON (`atlas-models.test.ts`). **R** vista, piezas, textos, fuentes y presupuesto gráfico (`atlas-registry.test.ts`). **G** guardar y retomar (`atlas-save.test.ts`). **N** se abre desde el menú y avanza en el navegador (`atlas.spec.ts`). **C** cifras comprobadas contra valores conocidos (`atlas-science.test.ts`).

**Estado:** «Completo» quiere decir que abre, corre, responde a sus controles y pasa las pruebas indicadas. «Completo (recorrido)» es una visita guiada por estructuras: su único control es el tiempo por parada. No hay procesos parciales ni bloqueados. Un proceso aparece en todas las sesiones que lo comparten.

### AFH-01 · Sistema tegumentario

| Proceso | Vista (módulo del generador) | Modelo | Controles | Pruebas | Estado |
|---|---|---|---|---|---|
| Homeostasis | `thermoBody` (body) | `thermo` (endocrine) | Temperatura ambiente, Actividad física | M R G N | Completo |
| Tejidos básicos | `tissues` (skin) | `tour` (tissue) | Tiempo por parada | M R G N | Completo (recorrido) |
| Capas de la piel | `skinBlock` (skin) | `tour` (tissue) | Tiempo por parada | M R G N | Completo (recorrido) |
| Renovación de la epidermis | `epidermisColumn` (skin) | `epidermis` (tissue) | Ritmo de renovación, Radiación ultravioleta | M R G N | Completo |
| Reparación de heridas | `wound` (skin) | `wound` (tissue) | Profundidad de la herida, Riego del tejido, Nutrientes | M R G N | Completo |
| Formación del cabello | `hairFollicle` (skin) | `hair` (tissue) | Duración de anágena, Ritmo de la matriz | M R G N | Completo |
| Formación de las uñas | `nailUnit` (skin) | `nail` (tissue) | Ritmo de la matriz ungueal; Cortar la uña | M R G N C | Completo |
| Termorregulación | `skinBlock` (skin) | `thermo` (endocrine) | Temperatura ambiente, Actividad física | M R G N C | Completo |
| Síntesis de queratina y colágeno | `collagen` (skin) | `tour` (tissue) | Tiempo por parada | M R G N | Completo (recorrido) |
| Coagulación | `clot` (heart) | `coagulation` (circulation) | Plaquetas, Factores de coagulación, Tamaño de la lesión | M R G N C | Completo |
| Sensibilidad somática | `touchSkin` (senses) | `somatic` (neuro) | Presión, Temperatura, Zona del cuerpo, Separación de dos puntos | M R G N | Completo |
| Inflamación | `inflammation` (immune) | `inflammation` (tissue) | Tamaño de la lesión, Leucocitos disponibles | M R G N | Completo |
| Duplicación del ADN | `replication` (gene) | `replication` (genetics) | Nucleótidos, Actividad de la helicasa, Ligasa activa | M R G N | Completo |
| Transcripción | `transcription` (gene) | `transcription` (genetics) | Hebra molde, Nucleótidos | M R G N C | Completo |
| Traducción | `translation` (gene) | `translation` (genetics) | ARNt cargados | M R G N C | Completo |
| Mitosis | `division` (repro) | `division` (cell) | Error de separación | M R G N C | Completo |
| Reparación de un tejido | `wound` (skin) | `wound` (tissue) | Riego del tejido, Nutrientes, Profundidad de la herida | M R G N | Completo |

### AFH-02 · Sistema esquelético

| Proceso | Vista (módulo del generador) | Modelo | Controles | Pruebas | Estado |
|---|---|---|---|---|---|
| Lenguaje anatómico | `planes` (body) | `tour` (tissue) | Tiempo por parada | M R G N | Completo (recorrido) |
| Planos y cavidades | `cavities` (body) | `tour` (tissue) | Tiempo por parada | M R G N | Completo (recorrido) |
| Síntesis de queratina y colágeno | `collagen` (skin) | `tour` (tissue) | Tiempo por parada | M R G N | Completo (recorrido) |
| Esqueleto | `bodySkeletal` (body) | `tour` (tissue) | Tiempo por parada | M R G N | Completo (recorrido) |
| Articulaciones | `jointTypes` (bone) | `joint` (tissue) | Tipo de articulación, Velocidad del movimiento, Amplitud | M R G N | Completo |
| Remodelación ósea | `boneRemodel` (bone) | `remodel` (tissue) | Formación de hueso, Resorción de hueso | M R G N | Completo |
| Reparación de fracturas | `fracture` (bone) | `fracture` (tissue) | Estabilidad, Riego del tejido | M R G N | Completo |
| Regulación del calcio | `calciumLoop` (endocrine) | `calcium` (endocrine) | Calcio en la dieta, Función paratiroidea | M R G N C | Completo |

### AFH-03 · Sistema muscular

| Proceso | Vista (módulo del generador) | Modelo | Controles | Pruebas | Estado |
|---|---|---|---|---|---|
| Unión neuromuscular | `nmj` (neuro) | `synapse` (neuro) | Frecuencia de impulsos, Liberación, Limpieza | M R G N | Completo |
| Contracción de la fibra | `muscleFiber` (bone) | `sarcomere` (tissue) | Frecuencia de estímulo, Carga, Liberación de Ca²⁺, Suministro de ATP | M R G N C | Completo |
| Sarcómero | `sarcomere` (bone) | `sarcomere` (tissue) | Frecuencia de estímulo, Carga, Liberación de Ca²⁺, Suministro de ATP | M R G N | Completo |
| ATP y fatiga | `crossBridge` (bone) | `sarcomere` (tissue) | Frecuencia de estímulo, Carga, Suministro de ATP, Liberación de Ca²⁺ | M R G N | Completo |
| Puentes cruzados | `crossBridge` (bone) | `sarcomere` (tissue) | Frecuencia de estímulo, Carga, Suministro de ATP, Liberación de Ca²⁺ | M R G N C | Completo |
| Glucólisis | `glycolysis` (energy) | `glycolysis` (cell) | Moléculas de glucosa, Carga energética, Regeneración de NAD⁺ | M R G N C | Completo |
| Destino del piruvato | `pyruvate` (energy) | `pyruvate` (cell) | Oxígeno | M R G N C | Completo |
| Ciclo de Krebs | `krebs` (energy) | `krebs` (cell) | Moléculas de acetil-CoA, Oxígeno | M R G N C | Completo |
| Cadena respiratoria | `respChain` (energy) | `etc` (cell) | Aporte de NADH, Aporte de FADH₂, Oxígeno, Fuga de protones, ADP disponible | M R G N C | Completo |
| ATP sintasa | `atpSynthase` (energy) | `etc` (cell) | ADP disponible, Fuga de protones, Oxígeno, Aporte de NADH | M R G N C | Completo |
| Proteínas trabajando | `proteins` (gene) | `protein` (cell) | Proteína, Ligando o sustrato, Suministro de ATP | M R G N C | Completo |
| Ejercicio | `exerciseBody` (body) | `exercise` (circulation) | Intensidad del ejercicio, Entrega de O₂, Combustible disponible | M R G N | Completo |

### AFH-04 · Sistema cardiovascular

| Proceso | Vista (módulo del generador) | Modelo | Controles | Pruebas | Estado |
|---|---|---|---|---|---|
| Ciclo cardiaco | `heart` (heart) | `heart` (circulation) | Frecuencia cardiaca, Fuerza de contracción, Radio de los vasos, Volumen de sangre, Cámara lenta | M R G N C | Completo |
| Conducción eléctrica | `heart` (heart) | `heart` (circulation) | Frecuencia cardiaca, Cámara lenta | M R G N | Completo |
| Circulación doble | `circuit` (heart) | `heart` (circulation) | Frecuencia cardiaca, Fuerza de contracción, Radio de los vasos, Volumen de sangre, Cámara lenta | M R G N C | Completo |
| Sangre y su formación | `bloodFlow` (heart) | `blood` (circulation) | Hematocrito, Radio de los vasos | M R G N | Completo |
| Transporte de O₂ y CO₂ | `bloodGas` (resp) | `o2chain` (circulation) | Frecuencia respiratoria, Volumen corriente, Flujo de sangre, Demanda del tejido | M R G N | Completo |
| Coagulación | `clot` (heart) | `coagulation` (circulation) | Plaquetas, Factores de coagulación, Tamaño de la lesión | M R G N C | Completo |
| Respiración interna | `tissueCapillary` (resp) | `o2chain` (circulation) | Flujo de sangre, Demanda del tejido, Frecuencia respiratoria, Volumen corriente | M R G N | Completo |
| Del aire al ATP | `lungs` (resp) → `alveolus` (resp) → `bloodGas` (resp) → `circuit` (heart) → `tissueCapillary` (resp) → `respChain` (energy) → `atpSynthase` (energy) | `journey` (journey) | Frecuencia respiratoria, Volumen corriente, Flujo de sangre, Grosor de la barrera, Demanda del tejido | M R G N | Completo |
| Reparación de un tejido | `wound` (skin) | `wound` (tissue) | Riego del tejido, Nutrientes, Profundidad de la herida | M R G N | Completo |
| Ejercicio | `exerciseBody` (body) | `exercise` (circulation) | Intensidad del ejercicio, Entrega de O₂, Combustible disponible | M R G N | Completo |

### AFH-05 · Sistema nervioso y sentidos

| Proceso | Vista (módulo del generador) | Modelo | Controles | Pruebas | Estado |
|---|---|---|---|---|---|
| Neurona | `neuron` (neuro) | `axon` (neuro) | Mielina, Estímulo; Estimular | M R G N C | Completo |
| Potencial de acción | `axonMembrane` (neuro) | `axon` (neuro) | Estímulo, Mielina; Estimular | M R G N C | Completo |
| Sinapsis | `synapse` (neuro) | `synapse` (neuro) | Frecuencia de impulsos, Liberación, Limpieza, Tipo de sinapsis | M R G N | Completo |
| Reflejo rotuliano | `reflexArc` (neuro) | `reflex` (neuro) | Fuerza del golpe, Velocidad de conducción; Estimular | M R G N | Completo |
| Regulación autónoma | `autonomicMap` (neuro) | `autonomic` (neuro) | Actividad simpática, Actividad parasimpática | M R G N | Completo |
| Visión | `eye` (senses) | `eye` (neuro) | Distancia del objeto, Cantidad de luz, Capacidad de acomodación, Enfoque automático, Ajuste del cristalino | M R G N | Completo |
| Conos y bastones | `retinaLayers` (senses) | `eye` (neuro) | Cantidad de luz | M R G N | Completo |
| Audición | `ear` (senses) | `ear` (neuro) | Frecuencia del tono, Intensidad del sonido | M R G N | Completo |
| Células ciliadas | `cortiOrgan` (senses) | `ear` (neuro) | Frecuencia del tono, Intensidad del sonido | M R G N | Completo |
| Equilibrio | `vestibular` (senses) | `vestibular` (neuro) | Velocidad de giro, Aceleración lineal, Inclinación, Retorno de la cúpula | M R G N | Completo |
| Gusto | `tasteBud` (senses) | `chemosense` (neuro) | Cualidad del gusto, Concentración | M R G N | Completo |
| Olfato | `olfactory` (senses) | `chemosense` (neuro) | Olor A, Olor B | M R G N | Completo |
| Sensibilidad somática | `touchSkin` (senses) | `somatic` (neuro) | Presión, Temperatura, Zona del cuerpo, Separación de dos puntos | M R G N | Completo |
| Transporte en la membrana | `membrane` (gene) | `membrane` (cell) | Suministro de ATP, Apertura del canal, Transportadores GLUT, Glucosa externa | M R G N | Completo |
| Proteínas trabajando | `proteins` (gene) | `protein` (cell) | Proteína, Ligando o sustrato, Suministro de ATP | M R G N C | Completo |

### AFH-06 · Sistema endocrino

| Proceso | Vista (módulo del generador) | Modelo | Controles | Pruebas | Estado |
|---|---|---|---|---|---|
| Homeostasis | `thermoBody` (body) | `thermo` (endocrine) | Temperatura ambiente, Actividad física | M R G N | Completo |
| Regulación del calcio | `calciumLoop` (endocrine) | `calcium` (endocrine) | Calcio en la dieta, Función paratiroidea | M R G N C | Completo |
| Glándulas endocrinas | `bodyEndocrine` (body) | `tour` (tissue) | Tiempo por parada | M R G N | Completo (recorrido) |
| Señalización hormonal | `hormoneSignal` (endocrine) | `hormone` (endocrine) | Clase de hormona, Secreción, Receptores funcionales | M R G N | Completo |
| Glucemia | `glucoseLoop` (endocrine) | `glucose` (endocrine) | Carga de glucosa, Función de las células β, Sensibilidad a la insulina; Dar una comida | M R G N C | Completo |
| Eje tiroideo | `thyroidLoop` (endocrine) | `axis` (endocrine) | Estímulo del hipotálamo, Función de la glándula, Retroalimentación | M R G N | Completo |
| Respuesta al estrés | `stressLoop` (endocrine) | `axis` (endocrine) | Intensidad del estímulo, Función de la glándula, Retroalimentación | M R G N | Completo |
| Equilibrio de agua y sodio | `waterLoop` (endocrine) | `water` (endocrine) | Agua ingerida, Pérdida por sudor, Sal ingerida, Respuesta a la ADH; Beber agua | M R G N C | Completo |
| Páncreas | `pancreasAcinus` (digest) | `pancreas` (tissue) | Acidez del quimo, Grasa del quimo, Glucosa en sangre | M R G N | Completo |
| Regulación hormonal | `ovaryCycle` (repro) | `ovarian` (cell) | Duración del ciclo | M R G N | Completo |

### AFH-07 · Sistema linfático e inmunitario

| Proceso | Vista (módulo del generador) | Modelo | Controles | Pruebas | Estado |
|---|---|---|---|---|---|
| Reparación de heridas | `wound` (skin) | `wound` (tissue) | Profundidad de la herida, Riego del tejido, Nutrientes | M R G N | Completo |
| Drenaje linfático | `lymphCapillary` (immune) | `lymph` (tissue) | Presión capilar, Función linfática, Movimiento corporal | M R G N | Completo |
| Ganglio linfático | `lymphNode` (immune) | `tour` (tissue) | Tiempo por parada | M R G N | Completo (recorrido) |
| Inflamación | `inflammation` (immune) | `inflammation` (tissue) | Tamaño de la lesión, Leucocitos disponibles | M R G N | Completo |
| Fagocitosis | `phagocyte` (immune) | `phagocytosis` (tissue) | Opsoninas, Función de los lisosomas | M R G N | Completo |
| Respuesta adaptativa | `immuneResponse` (immune) | `immune` (tissue) | Respuesta innata, Respuesta adaptativa; Nueva exposición | M R G N | Completo |
| Reparación de un tejido | `wound` (skin) | `wound` (tissue) | Riego del tejido, Nutrientes, Profundidad de la herida | M R G N | Completo |

### AFH-08 · Sistema respiratorio

| Proceso | Vista (módulo del generador) | Modelo | Controles | Pruebas | Estado |
|---|---|---|---|---|---|
| Difusión y ósmosis | `diffusion` (skin) | `diffusion` (cell) | Soluto permeable a la izquierda, Soluto que no cruza, Coeficiente de difusión, Área de la membrana, Grosor de la membrana, Permeabilidad al agua | M R G N C | Completo |
| Transporte de O₂ y CO₂ | `bloodGas` (resp) | `o2chain` (circulation) | Frecuencia respiratoria, Volumen corriente, Flujo de sangre, Demanda del tejido | M R G N | Completo |
| Proceso respiratorio completo | `oxygenPath` (resp) | `o2chain` (circulation) | Frecuencia respiratoria, Volumen corriente, Flujo de sangre, Grosor de la barrera, Demanda del tejido | M R G N | Completo |
| Ventilación | `lungs` (resp) | `ventilation` (circulation) | Frecuencia respiratoria, Esfuerzo inspiratorio, Distensibilidad, Resistencia de la vía aérea | M R G N C | Completo |
| Intercambio alveolar | `alveolus` (resp) | `o2chain` (circulation) | Frecuencia respiratoria, Volumen corriente, Flujo de sangre, Grosor de la barrera | M R G N C | Completo |
| Respiración interna | `tissueCapillary` (resp) | `o2chain` (circulation) | Flujo de sangre, Demanda del tejido, Frecuencia respiratoria, Volumen corriente | M R G N | Completo |
| Glucólisis | `glycolysis` (energy) | `glycolysis` (cell) | Moléculas de glucosa, Carga energética, Regeneración de NAD⁺ | M R G N C | Completo |
| Destino del piruvato | `pyruvate` (energy) | `pyruvate` (cell) | Oxígeno | M R G N C | Completo |
| Ciclo de Krebs | `krebs` (energy) | `krebs` (cell) | Moléculas de acetil-CoA, Oxígeno | M R G N C | Completo |
| Cadena respiratoria | `respChain` (energy) | `etc` (cell) | Aporte de NADH, Aporte de FADH₂, Oxígeno, Fuga de protones, ADP disponible | M R G N C | Completo |
| ATP sintasa | `atpSynthase` (energy) | `etc` (cell) | ADP disponible, Fuga de protones, Oxígeno, Aporte de NADH | M R G N C | Completo |
| Del aire al ATP | `lungs` (resp) → `alveolus` (resp) → `bloodGas` (resp) → `circuit` (heart) → `tissueCapillary` (resp) → `respChain` (energy) → `atpSynthase` (energy) | `journey` (journey) | Frecuencia respiratoria, Volumen corriente, Flujo de sangre, Grosor de la barrera, Demanda del tejido | M R G N | Completo |
| Ejercicio | `exerciseBody` (body) | `exercise` (circulation) | Intensidad del ejercicio, Entrega de O₂, Combustible disponible | M R G N | Completo |

### AFH-09 · Sistema digestivo

| Proceso | Vista (módulo del generador) | Modelo | Controles | Pruebas | Estado |
|---|---|---|---|---|---|
| Glucemia | `glucoseLoop` (endocrine) | `glucose` (endocrine) | Carga de glucosa, Función de las células β, Sensibilidad a la insulina; Dar una comida | M R G N C | Completo |
| Digestión | `giTract` (digest) | `digestion` (tissue) | pH del estómago, Jugo pancreático, Flujo de bilis, Superficie de absorción | M R G N | Completo |
| Enzimas | `enzymeLab` (digest) | `enzyme` (tissue) | Enzima, Sustrato inicial, pH, Temperatura, Inhibidor competitivo; Añadir sustrato | M R G N | Completo |
| Absorción | `enterocyte` (digest) | `absorption` (tissue) | Superficie de absorción, Gradiente de Na⁺ | M R G N | Completo |
| Vellosidades | `villus` (digest) | `tour` (tissue) | Tiempo por parada | M R G N | Completo (recorrido) |
| Hígado | `liverLobule` (digest) | `liver` (tissue) | Glucosa de la vena porta, Carga de aminoácidos, Flujo de bilis | M R G N | Completo |
| Páncreas | `pancreasAcinus` (digest) | `pancreas` (tissue) | Acidez del quimo, Grasa del quimo, Glucosa en sangre | M R G N | Completo |
| Transcripción | `transcription` (gene) | `transcription` (genetics) | Hebra molde, Nucleótidos | M R G N C | Completo |
| Procesamiento del ARN | `splicing` (gene) | `splicing` (genetics) | Omitir el exón 2 | M R G N | Completo |
| Traducción | `translation` (gene) | `translation` (genetics) | ARNt cargados | M R G N C | Completo |
| Aminoácidos | `aminoacids` (gene) | `aminoacid` (genetics) |  | M R G N | Completo |
| Plegamiento y destino | `folding` (gene) | `folding` (genetics) | Chaperonas, Temperatura | M R G N | Completo |
| Del alimento a la proteína | `giTract` (digest) → `enzymeLab` (digest) → `enterocyte` (digest) → `transcription` (gene) → `translation` (gene) → `folding` (gene) | `journey` (journey) | Superficie de absorción, pH del estómago, Jugo pancreático, ARNt cargados | M R G N | Completo |

### AFH-10 · Sistema urinario

| Proceso | Vista (módulo del generador) | Modelo | Controles | Pruebas | Estado |
|---|---|---|---|---|---|
| Difusión y ósmosis | `diffusion` (skin) | `diffusion` (cell) | Soluto permeable a la izquierda, Soluto que no cruza, Coeficiente de difusión, Área de la membrana, Grosor de la membrana, Permeabilidad al agua | M R G N C | Completo |
| Equilibrio de agua y sodio | `waterLoop` (endocrine) | `water` (endocrine) | Agua ingerida, Pérdida por sudor, Sal ingerida, Respuesta a la ADH; Beber agua | M R G N C | Completo |
| Nefrona | `nephron` (urinary) | `nephron` (tissue) | Presión glomerular, Nivel de ADH, Nivel de aldosterona, Glucosa en plasma | M R G N | Completo |
| Filtración glomerular | `glomerulus` (urinary) | `nephron` (tissue) | Presión glomerular, Glucosa en plasma | M R G N | Completo |
| Reabsorción | `tubuleCell` (urinary) | `nephron` (tissue) | Glucosa en plasma, Presión glomerular, Nivel de aldosterona | M R G N C | Completo |
| Secreción tubular | `tubuleSecretion` (urinary) | `nephron` (tissue) | Actividad de secreción, Presión glomerular | M R G N | Completo |
| Concentración urinaria | `concentration` (urinary) | `nephron` (tissue) | Nivel de ADH, Nivel de aldosterona, Presión glomerular | M R G N C | Completo |
| Micción | `bladder` (urinary) | `bladder` (tissue) | Entrada de orina, Capacidad de la vejiga, Control voluntario, Anatomía | M R G N | Completo |
| Transporte en la membrana | `membrane` (gene) | `membrane` (cell) | Suministro de ATP, Apertura del canal, Transportadores GLUT, Glucosa externa | M R G N | Completo |
| Proteínas trabajando | `proteins` (gene) | `protein` (cell) | Proteína, Ligando o sustrato, Suministro de ATP | M R G N C | Completo |

### AFH-11 · Sistema reproductor

| Proceso | Vista (módulo del generador) | Modelo | Controles | Pruebas | Estado |
|---|---|---|---|---|---|
| Anatomía reproductora | `reproOrgans` (repro) | `tour` (tissue) | Anatomía, Tiempo por parada | M R G N | Completo (recorrido) |
| Gametogénesis | `gametogenesis` (repro) | `gametogenesis` (cell) | Línea germinal, Nivel de FSH, Nivel de LH | M R G N C | Completo |
| Meiosis | `division` (repro) | `division` (cell) | Entrecruzamiento, Error de separación | M R G N C | Completo |
| Regulación hormonal | `ovaryCycle` (repro) | `ovarian` (cell) | Duración del ciclo | M R G N | Completo |
| Fecundación | `fertilization` (repro) | `fertilization` (cell) | Movilidad | M R G N | Completo |
| Duplicación del ADN | `replication` (gene) | `replication` (genetics) | Nucleótidos, Actividad de la helicasa, Ligasa activa | M R G N | Completo |
| Mitosis | `division` (repro) | `division` (cell) | Error de separación | M R G N C | Completo |


## Límites conocidos

- Los modelos son didácticos. Donde no hay calibración, la lectura dice «× referencia», «índice» o «tiempo didáctico». No sirven para diagnosticar.
- El cuerpo femenino es una adaptación del masculino: cambia de proporciones (hombros, cintura, pelvis, miembros, estatura), de piel, de pelo y de órganos reproductores, pero no parte del escaneo de una mujer. La forma fina de cada hueso, incluida la pelvis, sigue siendo la del modelo masculino, y las glándulas mamarias no se representan como pieza.
- Ninguna persona especialista en anatomía o fisiología ha revisado todavía los textos ni las proporciones.
- El desplazamiento de piezas usa volúmenes simples (elipsoides, cápsulas y cajas), no la malla exacta: el contacto es aproximado.
- El esquema 2D muestra las mismas piezas como siluetas, con los mismos procesos y controles, pero sin volumen ni textura.
- Las medidas de rendimiento son de un solo equipo de escritorio. Falta medir en equipos modestos y en teléfonos reales.
