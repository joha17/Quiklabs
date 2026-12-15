/**
 * Escenarios docentes (§10) y catálogo de 40 errores simulables (§9). Contrato de cada error: `id`, `group`,
 * `trigger` (comando o predicado de libreta), `effect` (estado o sesgo calculado), `evidenceKey` (`err:Exx` en el
 * mundo o `nb:Exx` en la libreta), `feedbackKey` (`f14fb.Exx`), `recoverable` y `fixture` (prueba de integración).
 */
import { SF14 } from '../../simulation/f14-world/world';

export type F14Scenario = (typeof SF14)[keyof typeof SF14];
export const F14_SCENARIOS: F14Scenario[] = Object.values(SF14);

export interface SimulatedErrorF14 {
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

const e = (n: number, group: SimulatedErrorF14['group'], src: 'err' | 'nb', trigger: string, effect: string, recoverable = true, safety = false): SimulatedErrorF14 => {
  const id = `E${String(n).padStart(2, '0')}`;
  return { id: `F14-${id}`, group, trigger, effect, evidenceKey: `${src}:${id}`, feedbackKey: `f14fb.${id}`, recoverable, fixture: `f14-flow:${id}`, safety };
};

export const SIMULATED_ERRORS_F14: SimulatedErrorF14[] = [
  // 20 errores experimentales específicos
  e(1, 'EXPERIMENTAL', 'err', 'montar el amortiguador con la articulación invertida', 'la biela trabaja cruzada: el émbolo frena una cuarta parte y el decaimiento no corresponde al dial'),
  e(2, 'EXPERIMENTAL', 'nb', 'usar el valor del dial (sin calibrar) como b del cálculo', 'la disipación medida difiere de la predicha con el dial'),
  e(3, 'EXPERIMENTAL', 'err', 'soltar o forzar con una amplitud mayor que el recorrido entre topes', 'la aleta golpea los topes y trunca la oscilación'),
  e(4, 'EXPERIMENTAL', 'nb', 'tomar como amplitud la distancia entre máximos de signo opuesto', 'la amplitud y la energía salen con un factor 2 y 4'),
  e(5, 'EXPERIMENTAL', 'nb', 'usar el coseno del desfase en la potencia media', 'la potencia media queda mal evaluada'),
  e(6, 'EXPERIMENTAL', 'err', 'girar el dial del amortiguador con el carro oscilando', 'el registro mezcla dos modelos experimentales'),
  e(7, 'EXPERIMENTAL', 'err', 'encender el motor con la biela suelta o sin el oscilador armado', 'la excéntrica sacude el soporte y el puesto se bloquea', true, true),
  e(8, 'EXPERIMENTAL', 'err', 'llevar el motor por encima de 4 Hz', 'la protección de velocidad corta el motor'),
  e(9, 'EXPERIMENTAL', 'nb', 'tomar la frecuencia natural como frecuencia del pico de amplitud con b grande', 'la frecuencia de resonancia predicha queda corrida'),
  e(10, 'EXPERIMENTAL', 'err', 'leer la respuesta estacionaria antes de que se apague el transitorio', 'la amplitud de los dos últimos ciclos difiere: lectura contaminada'),
  e(11, 'EXPERIMENTAL', 'nb', 'atribuir la energía perdida solo al aire', 'se omite el émbolo, el canal principal de disipación'),
  e(12, 'EXPERIMENTAL', 'nb', 'clasificar como subamortiguado un registro sin cruces', 'se aplica la envolvente exponencial a un régimen crítico o sobreamortiguado'),
  e(13, 'EXPERIMENTAL', 'nb', 'escribir F₀ con unidades de desplazamiento (el radio de la excéntrica)', 'la amplitud forzada predicha no tiene sentido físico'),
  e(14, 'EXPERIMENTAL', 'err', 'soltar el carro con el motor ya forzando', 'la condición inicial no es controlada'),
  e(15, 'EXPERIMENTAL', 'err', 'leer crestas o la respuesta de un registro con golpes contra los topes', 'la energía cambió de golpe: el modelo lineal no vale'),
  e(16, 'EXPERIMENTAL', 'err', 'girar el mando del motor con el engranaje embragado', 'cambio brusco de frecuencia a mitad del registro'),
  e(17, 'EXPERIMENTAL', 'nb', 'omitir el calor disipado en el balance (Q = 0)', 'se declara una pérdida de energía física que no existe'),
  e(18, 'EXPERIMENTAL', 'nb', 'confundir b con la razón de amortiguamiento ζ', 'el modelo queda mal parametrizado'),
  e(19, 'EXPERIMENTAL', 'nb', 'estimar la energía cinética sin una lectura de velocidad', 'la energía cinética queda incompleta'),
  e(20, 'EXPERIMENTAL', 'err', 'cerrar el puesto con el motor encendido o el carro oscilando', 'el carro sigue forzado y no se puede desmontar: el cierre se rechaza'),
  // 20 errores de instrumentación, registro o montaje
  e(21, 'INSTRUMENTATION', 'err', 'medir sin hacer el cero (cámara o sensor de fuerza)', 'cada lectura incorpora el sesgo de origen'),
  e(22, 'INSTRUMENTATION', 'err', 'dejar la cámara en el campo de ±5 cm', 'las oscilaciones grandes saturan (clipped)'),
  e(23, 'INSTRUMENTATION', 'err', 'leer la cámara o el sensor de fuerza sin conector', 'no hay señal: la etapa no se acredita'),
  e(24, 'INSTRUMENTATION', 'err', 'registrar a menos de 25 Hz o por debajo de seis muestras por ciclo forzado', 'se pierden crestas y aparece aliasing'),
  e(25, 'INSTRUMENTATION', 'err', 'dejar la tarjeta de calibración delante del carro', 'la cámara ve la tarjeta y no el carro'),
  e(26, 'INSTRUMENTATION', 'err', 'girar la cámara respecto del eje de la guía', 'mide la proyección x / cos α'),
  e(27, 'INSTRUMENTATION', 'err', 'usar la cámara sin calibrar su escala con la tarjeta', 'las posiciones quedan multiplicadas por su factor'),
  e(28, 'INSTRUMENTATION', 'err', 'dejar la base sin asegurar', 'la reacción la hace deslizar bajo la cámara'),
  e(29, 'INSTRUMENTATION', 'err', 'leer el dial del amortiguador de costado', 'error de paralaje'),
  e(30, 'INSTRUMENTATION', 'err', 'leer antes de que el sensor se estabilice o con el carro moviéndose', 'valor transitorio tomado como estacionario'),
  e(31, 'INSTRUMENTATION', 'nb', 'dato bruto escrito a mano en lugar de importarlo de una lectura', 'sin procedencia: dato no observado'),
  e(32, 'INSTRUMENTATION', 'err', 'cambiar la configuración de la cámara durante un registro', 'el registro mezcla dos condiciones'),
  e(33, 'INSTRUMENTATION', 'nb', 'lecturas de otro ensayo en la misma fila (crestas de registros distintos, posición y fuerza de agarres distintos)', 'datos incompatibles con el montaje'),
  e(34, 'INSTRUMENTATION', 'nb', 'conversión cm → m, g → kg, Hz → rad/s o similar errónea', 'resultado en escala incorrecta'),
  e(35, 'INSTRUMENTATION', 'nb', 'periodo redondeado a 0,01 s antes de usarlo', 'sesgo por truncamiento'),
  e(36, 'INSTRUMENTATION', 'nb', 'k o b con el signo cambiado o tomados de la recta con los ejes invertidos', 'resultado incompatible con la dirección real'),
  e(37, 'INSTRUMENTATION', 'nb', 'menos de tres agarres, tres regímenes o seis frecuencias', 'tendencia y repetibilidad no sustentadas'),
  e(38, 'INSTRUMENTATION', 'nb', 'u escrita menor que la tipo B de los instrumentos', 'intervalo subestimado'),
  e(39, 'INSTRUMENTATION', 'err', 'seguir midiendo con los topes aflojados por un golpe fuerte', 'el modelo del ensayo ya no describe la señal'),
  e(40, 'INSTRUMENTATION', 'err', 'desacoplar el resorte, el émbolo, la biela o los topes con el carro oscilando o el motor encendido', 'queda energía en el sistema: el desmontaje se rechaza', true, true),
];

/** Clave corta (E01…E40), que también es la clave de retroalimentación `f14fb.Exx`. */
export const errKeyF14 = (x: SimulatedErrorF14) => x.evidenceKey.replace(/^(err|nb):/, '');
