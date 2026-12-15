/**
 * Escenarios docentes (§10) y catálogo de 40 errores simulables (§9). Contrato de cada error: `id`, `group`,
 * `trigger` (comando o predicado de libreta), `effect` (estado o sesgo calculado), `evidenceKey` (`err:Exx` en el
 * mundo o `nb:Exx` en la libreta), `feedbackKey` (`f19fb.Exx`), `recoverable` y `fixture` (prueba de integración).
 */
import { SF19 } from '../../simulation/f19-world/world';

export type F19Scenario = (typeof SF19)[keyof typeof SF19];
export const F19_SCENARIOS: F19Scenario[] = Object.values(SF19);

export interface SimulatedErrorF19 {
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

const e = (n: number, group: SimulatedErrorF19['group'], src: 'err' | 'nb', trigger: string, effect: string, recoverable = true, safety = false): SimulatedErrorF19 => {
  const id = `E${String(n).padStart(2, '0')}`;
  return { id: `F19-${id}`, group, trigger, effect, evidenceKey: `${src}:${id}`, feedbackKey: `f19fb.${id}`, recoverable, fixture: `f19-flow:${id}`, safety };
};

export const SIMULATED_ERRORS_F19: SimulatedErrorF19[] = [
  // 20 errores experimentales específicos
  e(1, 'EXPERIMENTAL', 'err', 'conectar el amperímetro en paralelo con el componente o con la fuente', 'la derivación casi sin resistencia cortocircuita: la fuente pasa a corriente constante y el fusible de mA se funde', true, true),
  e(2, 'EXPERIMENTAL', 'err', 'conectar el voltímetro en serie con el componente', 'su resistencia de entrada de 1 MΩ abre el circuito: la corriente cae casi a cero'),
  e(3, 'EXPERIMENTAL', 'err', 'insertar las dos patas del resistor en la misma tira', 'el componente queda puenteado: la corriente no pasa por él'),
  e(4, 'EXPERIMENTAL', 'nb', 'rotular la tabla con un resistor distinto al que se midió', 'la pendiente V–I no corresponde al valor anotado'),
  e(5, 'EXPERIMENTAL', 'err', 'enchufar cables de la fuente o puentes con la salida encendida', 'chispa en el contacto y circuito transitorio mientras se cablea', true, true),
  e(6, 'EXPERIMENTAL', 'nb', 'comparar con el valor rotulado sin medir la R real con el óhmetro', 'la desviación ignora la tolerancia del componente'),
  e(7, 'EXPERIMENTAL', 'nb', 'tomar la tensión de la aguja de la fuente en lugar de la del resistor', 'se incluye la caída en los cables y en el amperímetro'),
  e(8, 'EXPERIMENTAL', 'err', 'leer en un rango demasiado grueso (menos del 4 % del fondo de escala)', 'la lectura queda cuantizada: pocas cifras significativas'),
  e(9, 'EXPERIMENTAL', 'err', 'tomar con la mano un componente caliente (más de 70 °C)', 'quemadura: se rechaza el gesto hasta que se enfríe', true, true),
  e(10, 'EXPERIMENTAL', 'err', 'leer la lámpara antes de que el filamento llegue a su temperatura', 'la corriente transitoria no es la estacionaria'),
  e(11, 'EXPERIMENTAL', 'nb', 'tratar la lámpara como resistencia fija', 'la curva I(V) curva se interpreta como recta'),
  e(12, 'EXPERIMENTAL', 'nb', 'calcular R = I/V', 'se obtiene la conductancia: el recíproco en lugar de ohmios'),
  e(13, 'EXPERIMENTAL', 'nb', 'usar miliamperios como amperios', 'la potencia o la resistencia quedan escaladas por mil'),
  e(14, 'EXPERIMENTAL', 'err', 'superar la potencia nominal de un resistor (0,5 W)', 'el resistor se recalienta: a 150 °C deriva y a 220 °C se quema', true, true),
  e(15, 'EXPERIMENTAL', 'err', 'insertar o retirar un componente con la salida encendida', 'transitorio y chispa en la protoboard', true, true),
  e(16, 'EXPERIMENTAL', 'err', 'medir con un componente o un cable en un agujero flojo', 'la resistencia de contacto varía y la corriente fluctúa'),
  e(17, 'EXPERIMENTAL', 'err', 'invertir las puntas (rojo al retorno)', 'la lectura sale negativa: el sentido de la corriente se confunde'),
  e(18, 'EXPERIMENTAL', 'nb', 'ignorar que el amperímetro también lleva la corriente del voltímetro', 'la carga del voltímetro no se considera'),
  e(19, 'EXPERIMENTAL', 'nb', 'forzar la recta por el origen con un cero del amperímetro sin corregir', 'la resistencia estimada se sesga'),
  e(20, 'EXPERIMENTAL', 'nb', 'calcular P con la tensión de otra fila', 'la potencia no corresponde al punto de operación'),
  // 20 errores de instrumentación, registro o montaje
  e(21, 'INSTRUMENTATION', 'err', 'leer el óhmetro o el amperímetro sin REL (cero)', 'cada lectura incorpora la resistencia de los cables o el cero del conversor'),
  e(22, 'INSTRUMENTATION', 'err', 'elegir un rango menor que la señal', 'la pantalla muestra OL: la lectura no existe'),
  e(23, 'INSTRUMENTATION', 'err', 'leer un multímetro apagado, sin puntas o el termopar apagado', 'no hay señal: la etapa no se acredita'),
  e(24, 'INSTRUMENTATION', 'err', 'leer en velocidad lenta mientras la magnitud cambia', 'la pantalla promedia un segundo de transitorio'),
  e(25, 'INSTRUMENTATION', 'err', 'pinzar el termopar en la pata y no en el cuerpo', 'mide una temperatura menor que la del resistor'),
  e(26, 'INSTRUMENTATION', 'err', 'leer las agujas con la fuente apoyada en su pata desplegada', 'las agujas trabajan inclinadas y se corren'),
  e(27, 'INSTRUMENTATION', 'err', 'usar un multímetro sin calibrarlo con el patrón de 1 V', 'las magnitudes quedan multiplicadas por su factor de escala'),
  e(28, 'INSTRUMENTATION', 'err', 'cablear con la protoboard sin trabar', 'cada enchufe la corre y los cables de la fuente se salen'),
  e(29, 'INSTRUMENTATION', 'err', 'leer una aguja de costado', 'error de paralaje'),
  e(30, 'INSTRUMENTATION', 'err', 'leer antes de que la pantalla complete una lectura tras un cambio', 'valor transitorio tomado como estacionario'),
  e(31, 'INSTRUMENTATION', 'nb', 'dato bruto escrito a mano en lugar de importarlo de una lectura', 'sin procedencia: dato no observado'),
  e(32, 'INSTRUMENTATION', 'err', 'cambiar el rango, el REL o la velocidad a mitad de una serie', 'la serie mezcla dos configuraciones'),
  e(33, 'INSTRUMENTATION', 'nb', 'emparejar V e I de puntos de operación distintos', 'datos incompatibles con el montaje'),
  e(34, 'INSTRUMENTATION', 'nb', 'conversión de unidades errónea (Ω ↔ kΩ, W ↔ mW…)', 'resultado en escala incorrecta'),
  e(35, 'INSTRUMENTATION', 'nb', 'redondear la corriente a centésimas de amperio antes de calcular', 'sesgo por truncamiento'),
  e(36, 'INSTRUMENTATION', 'nb', 'resistencia o potencia con signo negativo (ejes o puntas invertidos)', 'resultado incompatible con el sentido real de la corriente'),
  e(37, 'INSTRUMENTATION', 'nb', 'menos de cinco puntos válidos por curva', 'tendencia y repetibilidad no sustentadas'),
  e(38, 'INSTRUMENTATION', 'nb', 'u escrita menor que la tipo B de los multímetros', 'intervalo subestimado'),
  e(39, 'INSTRUMENTATION', 'err', 'seguir midiendo un resistor recalentado o quemado', 'su resistencia derivó: el modelo del ensayo ya no describe la señal'),
  e(40, 'INSTRUMENTATION', 'err', 'cerrar el puesto con la salida encendida o un componente caliente', 'queda energía en el puesto: el cierre se rechaza', true, true),
];

/** Clave corta (E01…E40), que también es la clave de retroalimentación `f19fb.Exx`. */
export const errKeyF19 = (x: SimulatedErrorF19) => x.evidenceKey.replace(/^(err|nb):/, '');
