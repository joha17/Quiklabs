/**
 * Escenarios docentes (§10) y catálogo de 40 errores simulables (§9). Contrato de cada error: `id`, `group`,
 * `trigger` (comando o predicado de libreta), `effect` (estado o sesgo calculado), `evidenceKey` (`err:Exx` en el
 * mundo o `nb:Exx` en la libreta), `feedbackKey` (`f24fb.Exx`), `recoverable` y `fixture` (prueba de integración).
 * E01–E20 son los errores comunes de instrumentación y montaje; E21–E40, los específicos del generador.
 */
import { SF24 } from '../../simulation/f24-world/world';

export type F24Scenario = (typeof SF24)[keyof typeof SF24];
export const F24_SCENARIOS: F24Scenario[] = Object.values(SF24);

export interface SimulatedErrorF24 {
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

const e = (n: number, group: SimulatedErrorF24['group'], src: 'err' | 'nb', trigger: string, effect: string, recoverable = true, safety = false): SimulatedErrorF24 => {
  const id = `E${String(n).padStart(2, '0')}`;
  return { id: `F24-${id}`, group, trigger, effect, evidenceKey: `${src}:${id}`, feedbackKey: `f24fb.${id}`, recoverable, fixture: `f24-flow:${id}`, safety };
};

export const SIMULATED_ERRORS_F24: SimulatedErrorF24[] = [
  // 20 errores de instrumentación, registro y montaje
  e(1, 'INSTRUMENTATION', 'err', 'leer el voltímetro o el tacómetro apagados, o capturar con el analizador apagado', 'no hay lectura: la etapa no se acredita'),
  e(2, 'INSTRUMENTATION', 'err', 'leer sin las puntas en la bornera o sin la pinza de corriente cerrada', 'la tensión o la corriente no llegan al instrumento'),
  e(3, 'INSTRUMENTATION', 'err', 'leer el par sin poner el torquímetro en cero (o ponerlo con el eje girando)', 'cada par y la potencia de entrada llevan el corrimiento del cero'),
  e(4, 'INSTRUMENTATION', 'err', 'pinza de corriente orientada al revés', 'la corriente sale invertida y la potencia de salida negativa'),
  e(5, 'INSTRUMENTATION', 'err', 'rango del voltímetro o del canal v menor que la señal', 'la lectura desborda o la onda queda recortada'),
  e(6, 'INSTRUMENTATION', 'err', 'leer la fem mientras cambia la rapidez de la manivela', 'el valor transitorio se toma como estacionario'),
  e(7, 'INSTRUMENTATION', 'err', 'cambiar rango, carga, pinza o configuración durante una lectura o captura', 'el registro mezcla dos condiciones'),
  e(8, 'INSTRUMENTATION', 'nb', 'escribir ω sin declarar su unidad', 'el dato no se puede interpretar'),
  e(9, 'INSTRUMENTATION', 'nb', 'convertir rpm → rad/s olvidando el 60 o el 2π', 'ω queda escalada por 60 o por 2π'),
  e(10, 'INSTRUMENTATION', 'nb', 'menos de tres rapideces distintas válidas para la recta V_pico–ω', 'la proporcionalidad no queda sustentada'),
  e(11, 'INSTRUMENTATION', 'nb', 'mezclar en una fila lecturas de montajes distintos (rotor, entrehierro o carga)', 'datos incompatibles con un único ensayo'),
  e(12, 'INSTRUMENTATION', 'nb', 'reutilizar una misma lectura en dos filas distintas', 'una lectura previa se presenta como una medición nueva'),
  e(13, 'INSTRUMENTATION', 'err', 'soltar un cartucho del rotor sin apoyarlo en el soporte', 'el golpe pone espiras en cortocircuito: N efectivo baja un 6 %'),
  e(14, 'INSTRUMENTATION', 'err', 'forzar una pieza fija (placa, cárter, imanes, instrumentos)', 'el gesto se rechaza: la pieza no se mueve'),
  e(15, 'INSTRUMENTATION', 'err', 'llevar una pieza a través de la mesada', 'el contacto detiene el movimiento'),
  e(16, 'INSTRUMENTATION', 'err', 'encajar un cartucho en un asiento ocupado del soporte', 'dos piezas no ocupan el mismo lugar: se rechaza'),
  e(17, 'INSTRUMENTATION', 'err', 'golpear un cartucho contra la mesada', 'el bobinado se daña igual que con una caída'),
  e(18, 'INSTRUMENTATION', 'err', 'abrir el cárter o tocar la bornera con el generador girando', 'zona energizada: interbloqueo, freno a fondo y bloqueo del puesto', true, true),
  e(19, 'INSTRUMENTATION', 'err', 'cerrar el puesto con el rotor girando o la mano en la manivela', 'queda energía cinética: el cierre se rechaza', true, true),
  e(20, 'INSTRUMENTATION', 'nb', 'escribir un resultado (k, pendiente, eficiencia) sin las lecturas que lo sustentan', 'nota sin evidencia: no se acredita'),
  // 20 errores específicos del generador
  e(21, 'EXPERIMENTAL', 'err', 'girar la manivela con el pasador de bloqueo puesto', 'el pasador traba el disco: la manivela no gira'),
  e(22, 'EXPERIMENTAL', 'err', 'medir corriente o potencia de salida con el circuito de salida abierto', 'no circula corriente: P_salida = 0'),
  e(23, 'EXPERIMENTAL', 'err', 'girar con la carga de 1 Ω (casi cortocircuito)', 'corriente y par altos: calientan las escobillas'),
  e(24, 'EXPERIMENTAL', 'err', 'girar la manivela al revés', 'la fem invierte su fase y el rotor gira contra el índice'),
  e(25, 'EXPERIMENTAL', 'err', 'girar con las escobillas levantadas', 'no hay contacto con los anillos: tensión nula en bornes'),
  e(26, 'EXPERIMENTAL', 'err', 'cambiar el rotor sin declarar su inercia en el analizador', 'el término ½Jω² no corresponde: la potencia de entrada se rechaza'),
  e(27, 'EXPERIMENTAL', 'err', 'montar los imanes con la polaridad invertida', 'la fem sale invertida respecto del índice del rotor'),
  e(28, 'EXPERIMENTAL', 'err', 'leer la fem con el rotor detenido', 'sin variación de flujo no hay fem: la captura no sirve'),
  e(29, 'EXPERIMENTAL', 'nb', 'tomar V_rms como si fuera V_pico (cociente ≈ 1)', 'la amplitud queda subestimada en √2'),
  e(30, 'EXPERIMENTAL', 'nb', 'escribir las rpm como si fueran rad/s', 'ω queda multiplicada por 60/2π ≈ 9,55'),
  e(31, 'EXPERIMENTAL', 'err', 'girar la manivela con el cárter abierto o sin trabar', 'la leva del interbloqueo frena el engranaje: no gira'),
  e(32, 'EXPERIMENTAL', 'err', 'girar rápido con la carga sin sus prensas', 'la vibración abre el contacto: la corriente se corta a ratos'),
  e(33, 'EXPERIMENTAL', 'nb', 'informar una eficiencia mayor que 1 (P_salida > P_entrada)', 'viola la conservación de la energía'),
  e(34, 'EXPERIMENTAL', 'nb', 'ignorar el rozamiento en el balance (P_entrada = P_salida + P_cobre)', 'la eficiencia sale sobreestimada'),
  e(35, 'EXPERIMENTAL', 'err', 'exceder la corriente de las escobillas', 'la protección térmica abre el circuito'),
  e(36, 'EXPERIMENTAL', 'err', 'ordenar girar sin la mano en la manivela', 'el comando no tiene efecto'),
  e(37, 'EXPERIMENTAL', 'err', 'medir par o potencia antes de que la rapidez se estabilice (aceleración o desaceleración)', 'el término de inercia se mezcla con la potencia'),
  e(38, 'EXPERIMENTAL', 'nb', 'contar mal los polos o la relación del engranaje (ω ×2, ×½ o ÷5)', 'la fem predicha no corresponde a la rapidez del rotor'),
  e(39, 'EXPERIMENTAL', 'nb', 'tomar la tensión a circuito abierto como tensión en bornes con carga', 'se ignora la caída en la resistencia interna'),
  e(40, 'EXPERIMENTAL', 'err', 'poner el pasador de bloqueo con el rotor girando', 'el pasador golpea el disco: se rechaza', true, true),
];

/** Clave corta (E01…E40), que también es la clave de retroalimentación `f24fb.Exx`. */
export const errKeyF24 = (x: SimulatedErrorF24) => x.evidenceKey.replace(/^(err|nb):/, '');
