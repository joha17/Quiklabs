/**
 * Escenarios docentes (§10) y catálogo de 40 errores simulables (§9). Contrato de cada error: `id`, `group`,
 * `trigger` (comando o predicado de libreta), `effect` (estado o sesgo calculado), `evidenceKey` (`err:Exx` en el
 * mundo o `nb:Exx` en la libreta), `feedbackKey` (`f28fb.Exx`), `recoverable` y `fixture` (prueba de integración).
 * Los errores E41–E48 del spec son alias de estos o quedan fuera del alcance del módulo (DECISIONES F28-2).
 */
import { SF28 } from '../../simulation/f28-world/world';

export type F28Scenario = (typeof SF28)[keyof typeof SF28];
export const F28_SCENARIOS: F28Scenario[] = Object.values(SF28);

export interface SimulatedErrorF28 {
  id: string;
  group: 'INSTRUMENTATION' | 'EXPERIMENTAL';
  trigger: string;
  effect: string;
  evidenceKey: string;
  feedbackKey: string;
  recoverable: boolean;
  fixture: string;
  safety?: boolean;
}

const e = (n: number, group: SimulatedErrorF28['group'], src: 'err' | 'nb', trigger: string, effect: string, recoverable = true, safety = false): SimulatedErrorF28 => {
  const id = `E${String(n).padStart(2, '0')}`;
  return { id: `F28-${id}`, group, trigger, effect, evidenceKey: `${src}:${id}`, feedbackKey: `f28fb.${id}`, recoverable, fixture: `f28-flow:${id}`, safety };
};

export const SIMULATED_ERRORS_F28: SimulatedErrorF28[] = [
  // 20 errores de instrumentación, registro o montaje (E01–E20 del spec)
  e(1, 'INSTRUMENTATION', 'err', 'leer el detector o el luxómetro apagado', 'no hay lectura: la etapa no se acredita'),
  e(2, 'INSTRUMENTATION', 'err', 'leer con el cable del detector o del cabezal desconectado', 'no hay señal: la lectura queda inválida'),
  e(3, 'INSTRUMENTATION', 'err', 'leer sin cero de oscuridad o hacer el cero con luz entrando', 'cada lectura arrastra la oscuridad o resta luz verdadera'),
  e(4, 'INSTRUMENTATION', 'err', 'leer con el cabezal del luxómetro inclinado o mirando al revés', 'el sensor coseno mide E·cos α (o solo el ambiente)'),
  e(5, 'INSTRUMENTATION', 'err', 'leer el luxómetro fuera de rango', 'la pantalla marca «1 . . .»: lectura inválida'),
  e(6, 'INSTRUMENTATION', 'err', 'leer mientras el brazo, el sensor o la lámpara todavía se ajustan', 'valor transitorio tomado como estable'),
  e(7, 'INSTRUMENTATION', 'nb', 'escribir en la libreta un rango distinto del que tenía el luxómetro', 'la metadata de la lectura no coincide con el instrumento'),
  e(8, 'INSTRUMENTATION', 'nb', 'registrar la iluminancia sin unidad', 'el dato no se puede interpretar'),
  e(9, 'INSTRUMENTATION', 'nb', 'convertir mal un prefijo (nm ↔ µm, cm ↔ m)', 'resultado en escala incorrecta'),
  e(10, 'INSTRUMENTATION', 'nb', 'menos de tres repeticiones de la línea de calibración', 'la repetibilidad del ángulo no queda sustentada'),
  e(11, 'INSTRUMENTATION', 'nb', 'mezclar lecturas de montajes distintos en una misma fila o serie', 'datos incompatibles con el ensayo'),
  e(12, 'INSTRUMENTATION', 'nb', 'usar la misma lectura en dos filas', 'una repetición inventada'),
  e(13, 'INSTRUMENTATION', 'err', 'soltar un elemento fuera de su asiento', 'cae a la mesada: queda sin soporte'),
  e(14, 'INSTRUMENTATION', 'err', 'girar la mesa de la red con la traba puesta', 'la traba no cede: la mesa no se mueve'),
  e(15, 'INSTRUMENTATION', 'err', 'llevar una pieza a través de la mesada', 'el movimiento se detiene en el contacto'),
  e(16, 'INSTRUMENTATION', 'err', 'poner una pieza en un asiento ocupado', 'el asiento no acepta dos piezas'),
  e(17, 'INSTRUMENTATION', 'err', 'dejar caer un polarizador o el filtro desde más de 15 cm', 'el elemento se raya: deja pasar luz cruzada o pierde transmisión'),
  e(18, 'INSTRUMENTATION', 'err', 'tomar una lámpara encendida con la mano', 'quemadura posible: el movimiento se rechaza', true, true),
  e(19, 'INSTRUMENTATION', 'err', 'cerrar el puesto con fuentes encendidas o el obturador abierto', 'queda energía en el puesto: el cierre se rechaza', true, true),
  e(20, 'INSTRUMENTATION', 'nb', 'dato bruto escrito a mano en lugar de importarlo de una lectura', 'sin procedencia: dato no observado'),
  // 20 errores experimentales específicos (E21–E40 del spec)
  e(21, 'EXPERIMENTAL', 'nb', 'tratar la irradiancia solar como si bajara con 1/r² en el laboratorio', 'el cociente entre dos puntos del aula sale enorme en lugar de ≈ 1'),
  e(22, 'EXPERIMENTAL', 'nb', 'escribir lux como si fueran W/m²', 'se confunde una magnitud fotométrica con una radiométrica'),
  e(23, 'EXPERIMENTAL', 'err', 'mirar directamente la salida del simulador solar o la lámpara de Hg', 'el interbloqueo ocular corta el ensayo', true, true),
  e(24, 'EXPERIMENTAL', 'err', 'medir con la rendija abierta de más (> 250 µm)', 'las líneas se ensanchan y se confunden'),
  e(25, 'EXPERIMENTAL', 'err', 'medir con la red girada respecto del haz', 'los ángulos de +m y −m dejan de ser simétricos'),
  e(26, 'EXPERIMENTAL', 'nb', 'tomar una línea de segundo orden como si fuera de primero', 'la longitud de onda sale el doble'),
  e(27, 'EXPERIMENTAL', 'err', 'leer el ángulo donde no hay banda ni línea', 'el detector no ve luz: no hay qué medir'),
  e(28, 'EXPERIMENTAL', 'nb', 'ajustar la ley 1/r² con puntos de campo cercano del panel', 'la pendiente log–log sale mucho menor que 2'),
  e(29, 'EXPERIMENTAL', 'err', 'medir la ley de la distancia con las luces de la sala encendidas', 'el fondo domina las lecturas lejanas'),
  e(30, 'EXPERIMENTAL', 'nb', 'no restar el fondo medido con la lámpara apagada', 'la pendiente log–log sale menor que 2'),
  e(31, 'EXPERIMENTAL', 'err', 'leer con el detector saturado', 'la línea se recorta en 4095 cuentas y su máximo se pierde'),
  e(32, 'EXPERIMENTAL', 'nb', 'cambiar la tensión de la lámpara entre filas de la tabla de distancias', 'la fuente no es la misma en toda la serie'),
  e(33, 'EXPERIMENTAL', 'nb', 'usar grados como radianes en sen θ o cos²θ', 'λ o el cociente de Malus no tienen sentido'),
  e(34, 'EXPERIMENTAL', 'err', 'llevar el carro del sensor contra el soporte de un polarizador', 'el carro choca y se detiene'),
  e(35, 'EXPERIMENTAL', 'nb', 'decir que lo que mide el sensor es la radiancia de la fuente', 'se confunde la irradiancia en el sensor con una propiedad de la fuente'),
  e(36, 'EXPERIMENTAL', 'nb', 'medir la distancia desde la carcasa en lugar del filamento', 'todas las r quedan cortas en 4 cm y la pendiente sale distinta de 2'),
  e(37, 'EXPERIMENTAL', 'nb', 'usar una lectura con un filtro o polarizador puesto en la tabla de distancias', 'la serie mezcla transmitancias'),
  e(38, 'EXPERIMENTAL', 'err', 'medir el espectro con el perfil sin etiqueta (X)', 'el espectro no tiene procedencia declarada'),
  e(39, 'EXPERIMENTAL', 'err', 'forzar el brazo del detector contra su tope', 'el brazo no pasa de 60°: la lectura no corresponde'),
  e(40, 'EXPERIMENTAL', 'err', 'medir ángulos sin poner a cero el codificador en el orden 0', 'todos los ángulos quedan corridos por el cero de fábrica'),
];

/** Clave corta (E01…E40), que también es la clave de retroalimentación `f28fb.Exx`. */
export const errKeyF28 = (x: SimulatedErrorF28) => x.evidenceKey.replace(/^(err|nb):/, '');
