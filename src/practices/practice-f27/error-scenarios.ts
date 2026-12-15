/**
 * Escenarios docentes (§10) y catálogo de 46 errores simulables (§9: E01–E40 más E41–E46). Contrato de cada error:
 * `id`, `group`, `trigger` (gesto o predicado de libreta), `effect` (estado o sesgo calculado), `evidenceKey`
 * (`err:Exx` en el mundo o `nb:Exx` en la libreta), `feedbackKey` (`f27fb.Exx`), `recoverable` y `fixture` (prueba).
 */
import { SF27 } from '../../simulation/f27-world/world';

export type F27Scenario = (typeof SF27)[keyof typeof SF27];
export const F27_SCENARIOS: F27Scenario[] = Object.values(SF27);

export interface SimulatedErrorF27 {
  id: string;
  group: 'EXPERIMENTAL' | 'INSTRUMENTATION' | 'SAFETY' | 'NOTEBOOK';
  trigger: string;
  effect: string;
  evidenceKey: string;
  feedbackKey: string;
  recoverable: boolean;
  fixture: string;
  safety?: boolean;
}

const e = (n: number, group: SimulatedErrorF27['group'], src: 'err' | 'nb', trigger: string, effect: string, recoverable = true, safety = false): SimulatedErrorF27 => {
  const id = `E${String(n).padStart(2, '0')}`;
  return { id: `F27-${id}`, group, trigger, effect, evidenceKey: `${src}:${id}`, feedbackKey: `f27fb.${id}`, recoverable, fixture: `f27-flow:${id}`, safety };
};

export const SIMULATED_ERRORS_F27: SimulatedErrorF27[] = [
  e(1, 'INSTRUMENTATION', 'err', 'registrar o medir con el generador apagado', 'no hay señal: el registro no tiene datos del circuito excitado'),
  e(2, 'INSTRUMENTATION', 'err', 'medir con una punta colgada o sin la pinza de masa', 'el canal no ve el nodo (o ve el zumbido de 50 Hz de la red)'),
  e(3, 'INSTRUMENTATION', 'err', 'leer el LCR sin la compensación de puntas en corto', 'R y L salen con el offset de las puntas'),
  e(4, 'INSTRUMENTATION', 'err', 'medir la fase con el CH2 invertido', 'la fase sale corrida 180°'),
  e(5, 'INSTRUMENTATION', 'err', 'dejar un canal en una escala de V/div demasiado chica', 'la señal se recorta y el Vpp sale bajo'),
  e(6, 'INSTRUMENTATION', 'err', 'cambiar la señal, las escalas o el montaje durante un registro, o leer antes de que el instrumento se estabilice', 'el registro mezcla dos condiciones'),
  e(7, 'INSTRUMENTATION', 'err', 'dejar la llave ×10 de la punta sin declararla en el osciloscopio', 'las tensiones de ese canal salen diez veces menores'),
  e(8, 'NOTEBOOK', 'nb', 'escribir f₀ predicha sin unidad', 'la libreta no permite saber si es Hz o rad/s'),
  e(9, 'NOTEBOOK', 'nb', 'usar L en mH o C en nF como si fueran H y F', 'f₀ predicha sale √1000 ≈ 32 veces fuera'),
  e(10, 'NOTEBOOK', 'nb', 'una sola medición en resonancia en lugar de tres', 'no hay incertidumbre tipo A de V_R en f₀'),
  e(11, 'NOTEBOOK', 'nb', 'filas del barrido con lecturas de registros distintos', 'Vpp y fase no corresponden a la misma frecuencia'),
  e(12, 'NOTEBOOK', 'nb', 'repetir la misma lectura en dos filas', 'una frecuencia aparece medida dos veces sin un ensayo nuevo'),
  e(13, 'EXPERIMENTAL', 'err', 'soltar un módulo en el aire', 'cae y golpea la mesada'),
  e(14, 'EXPERIMENTAL', 'err', 'arrastrar un equipo fijo (generador, osciloscopio, LCR)', 'el gesto queda limitado: el equipo no se mueve'),
  e(15, 'EXPERIMENTAL', 'err', 'empujar una pieza a través de la mesada', 'el contacto detiene el movimiento en la superficie'),
  e(16, 'EXPERIMENTAL', 'err', 'enchufar un módulo en un zócalo ocupado', 'el encaje se rechaza'),
  e(17, 'EXPERIMENTAL', 'err', 'lanzar un módulo a más de 1,5 m/s', 'golpe: la bobina pierde inductancia (núcleo fisurado)', false, true),
  e(18, 'SAFETY', 'err', 'tocar terminales energizados (cambiar módulos o el cable con el generador encendido)', 'el interbloqueo lo impide', true, true),
  e(19, 'SAFETY', 'err', 'cerrar el puesto con el generador encendido, un capacitor cargado o la llave apretada', 'queda energía en el puesto: el cierre se rechaza', true, true),
  e(20, 'NOTEBOOK', 'nb', 'escribir T_d o α del transitorio sin cursores importados', 'el resultado no tiene evidencia del ensayo'),
  e(21, 'EXPERIMENTAL', 'err', 'enchufar un resistor en el zócalo p (en paralelo con el generador)', 'la tensión de entrada cae y la curva no es la de un RLC serie'),
  e(22, 'EXPERIMENTAL', 'err', 'medir sin capacitor en el lazo (zócalo vacío o puente)', 'circuito abierto (I = 0) o sin resonancia'),
  e(23, 'EXPERIMENTAL', 'err', 'medir sin bobina en el lazo', 'no hay respuesta inductiva: la fase no cruza cero'),
  e(24, 'SAFETY', 'err', 'pinza de masa en la fila del generador o amperímetro en paralelo', 'cortocircuito: la salida queda puenteada', true, true),
  e(25, 'EXPERIMENTAL', 'err', 'medir antes de que se apague el transitorio tras cambiar la frecuencia', 'lectura no estacionaria'),
  e(26, 'NOTEBOOK', 'nb', 'escribir ω₀ = 1/√(LC) como si fuera f₀ en Hz', 'f₀ predicha sale 2π veces mayor'),
  e(27, 'NOTEBOOK', 'nb', 'calcular Q con solo el resistor, sin la bobina ni el generador', 'Q teórico sobreestimado'),
  e(28, 'EXPERIMENTAL', 'err', 'disipar en un resistor más que su potencia nominal', 'el resistor se calienta, su R cambia y puede quemarse', true, true),
  e(29, 'NOTEBOOK', 'nb', 'anotar la frecuencia de la pantalla de otra configuración', 'la fila no corresponde a la frecuencia medida'),
  e(30, 'INSTRUMENTATION', 'err', 'medir la fase sin la referencia del CH1', 'la fase no se puede medir'),
  e(31, 'INSTRUMENTATION', 'err', 'intercalar el multímetro en serie en modo voltímetro', 'sus 10 MΩ abren el lazo: I casi nula'),
  e(32, 'NOTEBOOK', 'nb', 'tomar el valor pico como eficaz', 'I_rms sale √2 veces mayor'),
  e(33, 'SAFETY', 'err', 'sacar un capacitor cargado o llevarlo cargado al LCR', 'el interbloqueo lo impide hasta descargarlo', true, true),
  e(34, 'SAFETY', 'err', 'cambiar el capacitor con el generador encendido', 'bloqueo de seguridad', true, true),
  e(35, 'EXPERIMENTAL', 'err', 'barrer con una resistencia de lazo muy alta (2,2 kΩ)', 'Q < 0,5: el pico de resonancia no se distingue'),
  e(36, 'EXPERIMENTAL', 'err', 'llevar la corriente pico por encima de la de saturación de la bobina', 'L cae y f₀ sube; la onda se distorsiona'),
  e(37, 'NOTEBOOK', 'nb', 'barrido sin la fase en la mitad de las filas', 'la respuesta queda incompleta'),
  e(38, 'EXPERIMENTAL', 'err', 'poner una punta y la pinza (o el cable) en el mismo borne', 'los conectores chocan: la acción se bloquea'),
  e(39, 'NOTEBOOK', 'nb', 'tomar la potencia aparente V·I como potencia real fuera de resonancia', 'P sale mayor: falta cos φ'),
  e(40, 'SAFETY', 'err', 'pausar la simulación con el generador encendido', 'el tiempo se congela con la fuente activa (sin energía añadida)'),
  e(41, 'EXPERIMENTAL', 'err', 'clavar el cable del generador en una fila equivocada', 'parte del lazo queda fuera: no es la curva esperada'),
  e(42, 'INSTRUMENTATION', 'err', 'poner la pinza de masa en un nodo intermedio', 'esa fila queda a tierra y puentea lo que está debajo'),
  e(43, 'NOTEBOOK', 'nb', 'usar Vpp como si fuera Vrms', 'I_rms sale 2√2 veces mayor'),
  e(44, 'SAFETY', 'err', 'enchufar el electrolítico polarizado en el circuito de alterna', 'montaje bloqueado por seguridad', true, true),
  e(45, 'INSTRUMENTATION', 'err', 'medir con una base de tiempo que no muestrea la señal (Nyquist)', 'traza con alias: la medición se rechaza'),
  e(46, 'NOTEBOOK', 'nb', 'cambiar la amplitud del generador a mitad del barrido', 'las filas no son comparables'),
];

/** Clave corta (E01…E46), que también es la clave de retroalimentación `f27fb.Exx`. */
export const errKeyF27 = (x: SimulatedErrorF27) => x.evidenceKey.replace(/^(err|nb):/, '');
