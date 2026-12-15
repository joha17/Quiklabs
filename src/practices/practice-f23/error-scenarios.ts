/**
 * Escenarios docentes (§10) y catálogo de 40 errores simulables (§9). Contrato de cada error: `id`, `group`,
 * `trigger` (comando o predicado de libreta), `effect` (estado o sesgo calculado), `evidenceKey` (`err:Exx` en el
 * mundo o `nb:Exx` en la libreta), `feedbackKey` (`f23fb.Exx`), `recoverable` y `fixture` (prueba de integración).
 */
import { SF23 } from '../../simulation/f23-world/world';

export type F23Scenario = (typeof SF23)[keyof typeof SF23];
export const F23_SCENARIOS: F23Scenario[] = Object.values(SF23);

export interface SimulatedErrorF23 {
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

const e = (n: number, group: SimulatedErrorF23['group'], src: 'err' | 'nb', trigger: string, effect: string, recoverable = true, safety = false): SimulatedErrorF23 => {
  const id = `E${String(n).padStart(2, '0')}`;
  return { id: `F23-${id}`, group, trigger, effect, evidenceKey: `${src}:${id}`, feedbackKey: `f23fb.${id}`, recoverable, fixture: `f23-flow:${id}`, safety };
};

export const SIMULATED_ERRORS_F23: SimulatedErrorF23[] = [
  // E01–E20: errores generales de instrumentación, registro, montaje y seguridad (§9)
  e(1, 'INSTRUMENTATION', 'err', 'grabar o poner en cero con el registrador apagado (o apagarlo durante un registro)', 'no hay lecturas nuevas: el registro no se crea o se corta'),
  e(2, 'INSTRUMENTATION', 'err', 'soltar una punta o el codificador durante un registro', 'el circuito de medición queda abierto a mitad del ensayo'),
  e(3, 'INSTRUMENTATION', 'err', 'registrar sin poner en cero el voltímetro o medir R sin anular las puntas', 'un corrimiento fijo se suma a cada lectura'),
  e(4, 'INSTRUMENTATION', 'err', 'leer la rapidez con el codificador en sentido invertido', 'la rapidez sale con el signo opuesto al movimiento'),
  e(5, 'INSTRUMENTATION', 'err', 'registrar con un rango menor que la fem (±0,2 V)', 'la señal satura (recortada) y el pico queda truncado'),
  e(6, 'INSTRUMENTATION', 'err', 'registrar o medir R antes de que el instrumento se estabilice', 'se toma un transitorio como valor'),
  e(7, 'INSTRUMENTATION', 'err', 'cambiar el rango del voltímetro durante un registro', 'el registro mezcla dos escalas'),
  e(8, 'INSTRUMENTATION', 'nb', 'escribir la masa del carro sin unidad', 'el dato queda sin escala: la libreta lo marca incompleto'),
  e(9, 'INSTRUMENTATION', 'nb', 'convertir mal g → kg o mV → V en el balance de energía', 'el resultado queda en una escala errónea'),
  e(10, 'INSTRUMENTATION', 'nb', 'menos de tres ensayos nominales', 'la incertidumbre estadística no se puede estimar'),
  e(11, 'INSTRUMENTATION', 'nb', 'mezclar en la tabla nominal ensayos con otra bobina, polaridad o carga', 'los metadatos rechazan la agrupación'),
  e(12, 'INSTRUMENTATION', 'nb', 'repetir en dos filas lecturas del mismo registro', 'no hay evidencia de un nuevo ensayo'),
  e(13, 'INSTRUMENTATION', 'err', 'soltar una bobina en el aire fuera de su asiento o del portabobinas', 'cae y golpea la mesada'),
  e(14, 'INSTRUMENTATION', 'err', 'sacar o deslizar una bobina con el tornillo apretado', 'el gesto se limita: el tornillo conserva la pose'),
  e(15, 'INSTRUMENTATION', 'err', 'llevar una pieza a través de la mesada', 'el contacto detiene el movimiento'),
  e(16, 'INSTRUMENTATION', 'err', 'montar una bobina en un asiento ocupado o la maciza alrededor del carril', 'el encaje se rechaza sin penetración'),
  e(17, 'INSTRUMENTATION', 'err', 'lanzar el carro contra el tope a más de 1,2 m/s', 'golpe: el registro queda marcado y, sin el clip, el imán sale despedido'),
  e(18, 'INSTRUMENTATION', 'err', 'levantar o manipular el imán sin su guarda', 'riesgo de pellizco: el interbloqueo rechaza la acción', true, true),
  e(19, 'INSTRUMENTATION', 'err', 'desmontar o cerrar el puesto con el carro en movimiento o registrando', 'el cierre se bloquea hasta detener todo', true, true),
  e(20, 'INSTRUMENTATION', 'nb', 'escribir datos a mano sin importar la lectura del instrumento', 'la rúbrica no acredita una medida sin procedencia'),
  // E21–E40: errores específicos de la inducción (§9)
  e(21, 'EXPERIMENTAL', 'err', 'leer un pico de un registro con el imán quieto', 'el flujo no cambia: la fem es nula y el «pico» es ruido'),
  e(22, 'EXPERIMENTAL', 'err', 'invertir el movimiento cerca de la bobina durante el registro', 'la fem cambia de polaridad y las pasadas se superponen'),
  e(23, 'EXPERIMENTAL', 'nb', 'predecir el mismo pico al doble de rapidez', 'se ignora que la fem es proporcional a la tasa de cambio del flujo'),
  e(24, 'EXPERIMENTAL', 'nb', 'predecir el mismo signo con el imán invertido', 'se ignora que B cambia de sentido y la fem también'),
  e(25, 'EXPERIMENTAL', 'nb', 'calcular corriente en el ensayo con la bobina abierta', 'con el circuito abierto no hay corriente aunque haya tensión'),
  e(26, 'EXPERIMENTAL', 'err', 'leer el pico con la bobina en corto', 'la tensión en bornes es casi nula aunque la corriente frene el carro'),
  e(27, 'EXPERIMENTAL', 'err', 'registrar con una punta o el codificador sin conectar', 'el voltímetro o la posición no registran señal'),
  e(28, 'EXPERIMENTAL', 'err', 'conectar la punta roja en el borne negro', 'la traza aparece invertida'),
  e(29, 'EXPERIMENTAL', 'err', 'girar la bobina (normal hacia −x) sin registrarlo', 'la proyección cambia de signo y los valores no son comparables'),
  e(30, 'EXPERIMENTAL', 'nb', 'atribuir fem a un imán quieto dentro de la bobina', 'el modelo predice cero: hipótesis refutada'),
  e(31, 'EXPERIMENTAL', 'err', 'forzar el imán contra la bobina maciza del extremo', 'la colisión detiene la trayectoria'),
  e(32, 'EXPERIMENTAL', 'err', 'soltar el imán desde más de 2 cm sobre la cuna', 'el golpe lo astilla (pierde momento) y el ensayo se invalida'),
  e(33, 'EXPERIMENTAL', 'nb', 'usar la R de la bobina de 200 vueltas para la de 400', 'el modelo del circuito queda inconsistente con N'),
  e(34, 'EXPERIMENTAL', 'err', 'pasar el imán lejos de la bobina o con la guarda puesta', 'el flujo es muy débil y la tensión pequeña'),
  e(35, 'EXPERIMENTAL', 'err', 'cambiar la bobina o el imán sin reiniciar el registro', 'el registro mezcla dos series'),
  e(36, 'EXPERIMENTAL', 'err', 'mover la bobina en vez del imán durante el registro', 'la cinemática del codificador no describe el movimiento relativo'),
  e(37, 'EXPERIMENTAL', 'err', 'cambiar la carga durante el registro o medir R con la carga puesta', 'la corriente y la tensión en bornes cambian'),
  e(38, 'EXPERIMENTAL', 'nb', 'escribir picos en mV donde se piden V', 'la comparación queda mil veces fuera de escala'),
  e(39, 'EXPERIMENTAL', 'err', 'muestrear tan lento que un lóbulo tiene menos de 12 muestras', 'el pico se pierde entre muestras: aviso de ancho de banda'),
  e(40, 'EXPERIMENTAL', 'nb', 'afirmar que la energía eléctrica supera el trabajo mecánico', 'el balance detecta energía sin aporte'),
];

/** Clave corta (E01…E40), que también es la clave de retroalimentación `f23fb.Exx`. */
export const errKeyF23 = (x: SimulatedErrorF23) => x.evidenceKey.replace(/^(err|nb):/, '');
