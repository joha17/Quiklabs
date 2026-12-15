/**
 * Escenarios docentes (§10) y catálogo de 40 errores simulables (§9). Contrato de cada error: `id`, `group`,
 * `trigger` (comando o predicado de libreta), `effect` (estado o sesgo calculado), `evidenceKey` (`err:Exx` en el
 * mundo o `nb:Exx` en la libreta), `feedbackKey` (`f13fb.Exx`), `recoverable` y `fixture` (prueba de integración).
 */
import { SF13 } from '../../simulation/f13-world/world';

export type F13Scenario = (typeof SF13)[keyof typeof SF13];
export const F13_SCENARIOS: F13Scenario[] = Object.values(SF13);

export interface SimulatedErrorF13 {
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

const e = (n: number, group: SimulatedErrorF13['group'], src: 'err' | 'nb', trigger: string, effect: string, recoverable = true, safety = false): SimulatedErrorF13 => {
  const id = `E${String(n).padStart(2, '0')}`;
  return { id: `F13-${id}`, group, trigger, effect, evidenceKey: `${src}:${id}`, feedbackKey: `f13fb.${id}`, recoverable, fixture: `f13-flow:${id}`, safety };
};

export const SIMULATED_ERRORS_F13: SimulatedErrorF13[] = [
  // 20 errores experimentales específicos
  e(1, 'EXPERIMENTAL', 'err', 'oscilar con el pestillo del gancho abierto y 100 g o más colgados', 'el resorte se zafa: la masa cae sobre la protección (o el sensor) y el puesto se bloquea', true, true),
  e(2, 'EXPERIMENTAL', 'err', 'leer el equilibrio con la masa todavía oscilando', 'la distancia leída no es la de reposo'),
  e(3, 'EXPERIMENTAL', 'err', 'soltar la masa empujándola', 'la amplitud y la fase de partida cambian'),
  e(4, 'EXPERIMENTAL', 'err', 'subir el gato hasta dejar el sensor a menos de 0,15 m de la masa', 'el detector no ve más cerca que su mínimo: la señal satura abajo'),
  e(5, 'EXPERIMENTAL', 'err', 'dejar la protección metálica cruzada en el haz', 'ecos a 3 cm de la cara del sensor: picos falsos'),
  e(6, 'EXPERIMENTAL', 'err', 'agregar o quitar discos (o la aleta) con la masa en movimiento', 'impulso extra y equilibrio nuevo a mitad del registro'),
  e(7, 'EXPERIMENTAL', 'nb', 'usar la masa nominal de los discos sin el portamasas', 'el periodo predicho sale menor'),
  e(8, 'EXPERIMENTAL', 'nb', 'tomar la distancia al sensor como desplazamiento desde el equilibrio', 'la amplitud lleva el desfase y_eq'),
  e(9, 'EXPERIMENTAL', 'nb', 'contar como N ciclos dos crestas que no están separadas N lugares', 'el periodo queda mal dividido'),
  e(10, 'EXPERIMENTAL', 'nb', 'poner el ángulo en grados en la corrección de gran amplitud', 'la predicción no tiene sentido físico'),
  e(11, 'EXPERIMENTAL', 'err', 'soltar el péndulo con desplazamiento lateral', 'movimiento cónico: el periodo y la fotopuerta ven otra trayectoria'),
  e(12, 'EXPERIMENTAL', 'nb', 'usar T = 2π√(L/g) a 30° o más', 'el periodo teórico queda subestimado'),
  e(13, 'EXPERIMENTAL', 'err', 'cambiar la longitud con el péndulo oscilando', 'se hace trabajo sobre el balín: la fase y la amplitud saltan'),
  e(14, 'EXPERIMENTAL', 'nb', 'medir L hasta el borde superior del balín', 'L no es la distancia pivote–centro'),
  e(15, 'EXPERIMENTAL', 'nb', 'escribir el periodo como frecuencia (o al revés)', 'magnitudes recíprocas intercambiadas'),
  e(16, 'EXPERIMENTAL', 'nb', 'declarar MAS el registro con la aleta (amortiguado) o usarlo en la tabla de masas', 'la oscilación decae: no es x = A cos(ωt + φ)'),
  e(17, 'EXPERIMENTAL', 'err', 'apilar los discos descentrados', 'la carga se balancea de lado mientras sube y baja'),
  e(18, 'EXPERIMENTAL', 'nb', 'ignorar la resistencia del aire (decrecimiento = 1)', 'la caída de amplitud medida queda sin explicar'),
  e(19, 'EXPERIMENTAL', 'nb', 'estimar el decrecimiento con dos crestas casi vecinas', 'parámetro no identificable dentro del ruido'),
  e(20, 'EXPERIMENTAL', 'err', 'cerrar el puesto con la masa o el balín oscilando', 'al desmontar la masa golpea el soporte: el cierre se rechaza'),
  // 20 errores de instrumentación, registro o montaje
  e(21, 'INSTRUMENTATION', 'err', 'medir sin hacer el cero (detector sobre la placa a 0,25 m o balanza sin tarar)', 'cada lectura incorpora el sesgo de origen'),
  e(22, 'INSTRUMENTATION', 'err', 'dejar el detector en el rango de 0,6 m', 'la masa está a ≈ 0,7 m: la señal satura (clipped)'),
  e(23, 'INSTRUMENTATION', 'err', 'leer el detector o la fotopuerta sin conector', 'no hay señal: la etapa no se acredita'),
  e(24, 'INSTRUMENTATION', 'err', 'registrar a menos de 25 Hz', 'las crestas caen entre muestras: el periodo sale corrido'),
  e(25, 'INSTRUMENTATION', 'err', 'dejar la placa de referencia en el haz', 'el detector ve la placa en lugar de la masa'),
  e(26, 'INSTRUMENTATION', 'err', 'inclinar el sensor sobre el gato', 'mide d / cos α'),
  e(27, 'INSTRUMENTATION', 'err', 'usar el detector sin calibrar su escala con la segunda marca', 'las distancias quedan multiplicadas por su factor'),
  e(28, 'INSTRUMENTATION', 'err', 'dejar la base del soporte sin asegurar', 'la reacción la hace deslizar: el gancho o el pivote bajan'),
  e(29, 'INSTRUMENTATION', 'err', 'leer la regla o el transportador con la vista oblicua', 'error de paralaje'),
  e(30, 'INSTRUMENTATION', 'err', 'leer antes de que el detector se estabilice', 'valor transitorio tomado como estacionario'),
  e(31, 'INSTRUMENTATION', 'nb', 'dato bruto escrito a mano en lugar de importarlo de una lectura', 'sin procedencia: dato no observado'),
  e(32, 'INSTRUMENTATION', 'err', 'cambiar la configuración del detector durante un registro', 'el registro mezcla dos condiciones'),
  e(33, 'INSTRUMENTATION', 'nb', 'crestas de registros distintos o lecturas de otra carga o longitud en la misma fila', 'datos de otro ensayo'),
  e(34, 'INSTRUMENTATION', 'nb', 'conversión g → kg, cm → m o similar errónea', 'resultado en escala incorrecta'),
  e(35, 'INSTRUMENTATION', 'nb', 'periodos redondeados a 0,01 s antes de elevarlos al cuadrado', 'sesgo por truncamiento'),
  e(36, 'INSTRUMENTATION', 'nb', 'k tomada como la pendiente (o con el eje invertido o el signo cambiado)', 'k incompatible con la dirección real'),
  e(37, 'INSTRUMENTATION', 'nb', 'menos de tres masas o de cuatro filas del péndulo', 'tendencia y repetibilidad no sustentadas'),
  e(38, 'INSTRUMENTATION', 'nb', 'u escrita menor que la tipo B de los instrumentos', 'intervalo subestimado'),
  e(39, 'INSTRUMENTATION', 'err', 'seguir midiendo después de un golpe (sensor golpeado o balín contra la fotopuerta)', 'el modelo del ensayo ya no describe la señal'),
  e(40, 'INSTRUMENTATION', 'err', 'descolgar el portamasas o el resorte con la masa oscilando', 'queda energía en el sistema: el desmontaje se rechaza', true, true),
];

/** Clave corta (E01…E40), que también es la clave de retroalimentación `f13fb.Exx`. */
export const errKeyF13 = (x: SimulatedErrorF13) => x.evidenceKey.replace(/^(err|nb):/, '');
