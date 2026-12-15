/**
 * Escenarios docentes (§10) y catálogo de 40 errores simulables (§9). Contrato de cada error: `id`, `group`,
 * `trigger` (comando o predicado de libreta), `effect` (estado o sesgo calculado), `evidenceKey` (`err:Exx` en el
 * mundo o `nb:Exx` en la libreta), `feedbackKey` (`f22fb.Exx`), `recoverable` y `fixture` (prueba de integración).
 */
import { SF22 } from '../../simulation/f22-world/world';

export type F22Scenario = (typeof SF22)[keyof typeof SF22];
export const F22_SCENARIOS: F22Scenario[] = Object.values(SF22);

export interface SimulatedErrorF22 {
  id: string;
  group: 'EXPERIMENTAL' | 'INSTRUMENTATION';
  trigger: string;
  effect: string;
  evidenceKey: string;
  feedbackKey: string;
  recoverable: boolean;
  fixture: string;
  safety?: boolean;
}

const e = (n: number, group: SimulatedErrorF22['group'], src: 'err' | 'nb', trigger: string, effect: string, recoverable = true, safety = false): SimulatedErrorF22 => {
  const id = `E${String(n).padStart(2, '0')}`;
  return { id: `F22-${id}`, group, trigger, effect, evidenceKey: `${src}:${id}`, feedbackKey: `f22fb.${id}`, recoverable, fixture: `f22-flow:${id}`, safety };
};

export const SIMULATED_ERRORS_F22: SimulatedErrorF22[] = [
  // 20 errores experimentales específicos
  e(1, 'EXPERIMENTAL', 'err', 'medir con la placa sin trabar en el portaplacas', 'la fuerza corre la placa y el conductor sale de la región uniforme'),
  e(2, 'EXPERIMENTAL', 'err', 'dejar la placa rozando un polo (soporte desalineado)', 'la placa apoya en el portaimanes y suma una masa espuria'),
  e(3, 'EXPERIMENTAL', 'err', 'medir con el conductor fuera de la región uniforme del entrehierro', 'el campo efectivo es menor y F cae'),
  e(4, 'EXPERIMENTAL', 'err', 'leer la balanza sin tarar o con la tara de otros imanes', 'Δm incluye el corrimiento o el peso de los imanes'),
  e(5, 'EXPERIMENTAL', 'err', 'tarar con corriente circulando', 'la fuerza queda dentro del cero y Δm sale nula o desplazada'),
  e(6, 'EXPERIMENTAL', 'err', 'leer la balanza o el sensor antes de que se estabilicen', 'valor transitorio tomado como estacionario'),
  e(7, 'EXPERIMENTAL', 'err', 'medir con un conector flojo', 'la corriente salta y la fuerza no corresponde a la lectura del amperímetro'),
  e(8, 'EXPERIMENTAL', 'err', 'pedir más corriente de la que la fuente entrega (modo CV)', 'la corriente real es menor que la consigna'),
  e(9, 'EXPERIMENTAL', 'err', 'llevar el cable negro al borne − de la fuente (cortocircuito)', 'la protección dispara y el puesto se bloquea', true, true),
  e(10, 'EXPERIMENTAL', 'err', 'pasar por la espira más que su corriente nominal', 'la espira se calienta y su resistencia sube'),
  e(11, 'EXPERIMENTAL', 'err', 'destrabar la espira con corriente y campo', 'la espira gira bruscamente hacia el campo'),
  e(12, 'EXPERIMENTAL', 'err', 'leer fuerza o torque con el goniómetro destrabado', 'la pieza no está sujeta: el ángulo y la lectura cambian'),
  e(13, 'EXPERIMENTAL', 'err', 'girar el goniómetro sin destrabarlo', 'el giro se rechaza y se fuerza el eje'),
  e(14, 'EXPERIMENTAL', 'err', 'bajar el brazo contra el portaimanes o un polo', 'la placa choca: el brazo queda en su mínimo'),
  e(15, 'EXPERIMENTAL', 'err', 'meter la sonda Hall con la placa en el entrehierro (o bajar la placa sobre la sonda)', 'el entrehierro está ocupado: la maniobra se rechaza'),
  e(16, 'EXPERIMENTAL', 'err', 'cambiar placa o imanes con la placa dentro del entrehierro', 'la placa se engancha en los polos: la maniobra se rechaza'),
  e(17, 'EXPERIMENTAL', 'nb', 'usar como L el ancho total de la placa o un largo mayor que los polos', 'F/L sale con el largo equivocado'),
  e(18, 'EXPERIMENTAL', 'nb', 'usar cos θ en lugar de sen θ (o la normal en lugar del plano)', 'la predicción angular se invierte: máxima donde es nula'),
  e(19, 'EXPERIMENTAL', 'nb', 'creer que la dirección de la fuerza no depende del sentido de la corriente', 'se ignora el producto vectorial'),
  e(20, 'EXPERIMENTAL', 'nb', 'tomar la fuerza sobre el conductor con el signo de la reacción sobre los imanes', 'la tercera ley de Newton queda mal aplicada'),
  // 20 errores de instrumentación, registro o montaje
  e(21, 'INSTRUMENTATION', 'err', 'leer el teslámetro o el sensor sin conector', 'no hay señal: la etapa no se acredita'),
  e(22, 'INSTRUMENTATION', 'err', 'encender la salida con el circuito abierto y medir', 'no circula corriente: la fuerza es nula'),
  e(23, 'INSTRUMENTATION', 'err', 'leer el teslámetro o el sensor sin ponerlos en cero', 'cada lectura incorpora el corrimiento de cero'),
  e(24, 'INSTRUMENTATION', 'err', 'medir con la sonda Hall dada vuelta', 'el campo sale con el signo cambiado'),
  e(25, 'INSTRUMENTATION', 'err', 'medir fuera del rango del instrumento', 'la lectura queda recortada'),
  e(26, 'INSTRUMENTATION', 'err', 'cambiar el rango del amperímetro con corriente', 'el derivador se abre un instante bajo carga'),
  e(27, 'INSTRUMENTATION', 'err', 'poner en cero la sonda dentro del campo o el sensor con corriente', 'el cero se come la magnitud que se quería medir'),
  e(28, 'INSTRUMENTATION', 'nb', 'escribir Δm como si fuera la fuerza (sin multiplicar por g)', 'F queda en gramos o kilogramos, no en newtons'),
  e(29, 'INSTRUMENTATION', 'err', 'leer la regla de costado', 'error de paralaje en el largo'),
  e(30, 'INSTRUMENTATION', 'nb', 'conversión g → kg, cm → m o mN → N errónea', 'resultado en escala incorrecta'),
  e(31, 'INSTRUMENTATION', 'nb', 'dato bruto escrito a mano en lugar de importarlo de una lectura', 'sin procedencia: dato no observado'),
  e(32, 'INSTRUMENTATION', 'nb', 'lecturas de montajes distintos en la misma fila', 'datos incompatibles con el ensayo'),
  e(33, 'INSTRUMENTATION', 'nb', 'la misma lectura usada en dos filas', 'repetición aparente: no es un ensayo nuevo'),
  e(34, 'INSTRUMENTATION', 'nb', 'menos de tres filas válidas en una serie', 'tendencia y pendiente no sustentadas'),
  e(35, 'INSTRUMENTATION', 'nb', 'u escrita menor que la tipo B de los instrumentos', 'intervalo subestimado'),
  e(36, 'INSTRUMENTATION', 'nb', 'quitar el signo de la fila con la corriente invertida', 'la inversión de la fuerza queda oculta'),
  e(37, 'INSTRUMENTATION', 'err', 'manipular cables, placas o piezas con la salida encendida', 'riesgo eléctrico: la maniobra se rechaza', true, true),
  e(38, 'INSTRUMENTATION', 'err', 'cerrar el puesto con la fuente o el electroimán encendidos', 'queda energía en el circuito: el cierre se rechaza', true, true),
  e(39, 'INSTRUMENTATION', 'err', 'leer durante el transitorio de la corriente o del campo', 'la magnitud todavía cambia'),
  e(40, 'INSTRUMENTATION', 'nb', 'filas de F contra B sin un B medido con la sonda', 'el campo de la fila no es observado'),
];

/** Clave corta (E01…E40), que también es la clave de retroalimentación `f22fb.Exx`. */
export const errKeyF22 = (x: SimulatedErrorF22) => x.evidenceKey.replace(/^(err|nb):/, '');
