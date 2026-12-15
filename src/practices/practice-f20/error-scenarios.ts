/**
 * Escenarios docentes (§10) y catálogo de errores simulables (§9: 40 casos más E41–E46). Contrato de cada error: `id`,
 * `group`, `trigger` (comando o predicado de libreta), `effect` (estado o sesgo calculado), `evidenceKey` (`err:Exx`
 * en el mundo o `nb:Exx` en la libreta), `feedbackKey` (`f20fb.Exx`), `recoverable` y `fixture` (prueba de integración).
 */
import { SF20 } from '../../simulation/f20-world/world';

export type F20Scenario = (typeof SF20)[keyof typeof SF20];
export const F20_SCENARIOS: F20Scenario[] = Object.values(SF20);

export interface SimulatedErrorF20 {
  id: string;
  group: 'EXPERIMENTAL' | 'INSTRUMENTATION' | 'NETWORK';
  trigger: string;
  effect: string;
  evidenceKey: string;
  feedbackKey: string;
  recoverable: boolean;
  fixture: string;
  safety?: boolean;
}

const e = (n: number, group: SimulatedErrorF20['group'], src: 'err' | 'nb', trigger: string, effect: string, recoverable = true, safety = false): SimulatedErrorF20 => {
  const id = `E${String(n).padStart(2, '0')}`;
  return { id: `F20-${id}`, group, trigger, effect, evidenceKey: `${src}:${id}`, feedbackKey: `f20fb.${id}`, recoverable, fixture: `f20-flow:${id}`, safety };
};

export const SIMULATED_ERRORS_F20: SimulatedErrorF20[] = [
  // 20 errores experimentales específicos
  e(1, 'EXPERIMENTAL', 'err', 'insertar las dos patas de un resistor en la misma franja', 'el resistor queda puenteado: no cae tensión en él ni lleva corriente'),
  e(2, 'EXPERIMENTAL', 'err', 'unir los buses de la fuente sin carga y encenderla', 'la fuente entra en límite de corriente con 0 V y su protección la corta', true, true),
  e(3, 'EXPERIMENTAL', 'err', 'conectar un sensor de corriente en paralelo con la fuente o una carga', 'su derivador de 0,1 Ω cortocircuita la rama y la fuente se limita', true, true),
  e(4, 'EXPERIMENTAL', 'err', 'conectar el voltímetro en serie', 'sus 10 MΩ abren la rama: la corriente cae a µA y lee casi toda la fuente'),
  e(5, 'EXPERIMENTAL', 'err', 'no distinguir el bus partido de la protoboard', 'la mitad del bus sin fuente deja el circuito abierto'),
  e(6, 'EXPERIMENTAL', 'err', 'poner un resistor de la red en otra franja o bus', 'la red armada es distinta del esquema: R_eq y corrientes cambian'),
  e(7, 'EXPERIMENTAL', 'nb', 'tomar como corriente total la de una sola rama', 'I_total queda subestimada'),
  e(8, 'EXPERIMENTAL', 'nb', 'usar la fórmula de serie para un paralelo (o al revés)', 'R_eq equivocada'),
  e(9, 'EXPERIMENTAL', 'err', 'conectar la fuente con la polaridad invertida respecto de los buses marcados', 'las tensiones salen con el signo cambiado y la suma no cierra'),
  e(10, 'EXPERIMENTAL', 'err', 'reconfigurar sin apagar la fuente', 'chispa en el contacto y transitorio en la rama'),
  e(11, 'EXPERIMENTAL', 'nb', 'olvidar una rama en la suma de corrientes de un nodo', 'ΣI residual distinto de cero'),
  e(12, 'EXPERIMENTAL', 'nb', 'usar la tensión de un resistor como la de la fuente', 'ΣV no cierra'),
  e(13, 'EXPERIMENTAL', 'nb', 'calcular con los valores nominales sin medir la tolerancia', 'la predicción difiere de lo medido por la tolerancia de los resistores'),
  e(14, 'EXPERIMENTAL', 'err', 'dejar una pata apoyada sin empujarla dentro del agujero', 'la rama queda abierta'),
  e(15, 'EXPERIMENTAL', 'err', 'crear un lazo de puentes que evita un resistor', 'caída nula en el resistor y corriente mayor'),
  e(16, 'EXPERIMENTAL', 'nb', 'suponer que la corriente se divide por igual entre ramas distintas', 'las corrientes de rama no coinciden con R distintas'),
  e(17, 'INSTRUMENTATION', 'err', 'medir con el amperímetro de 10 Ω (rango de 20 mA) en una rama de pocos ohmios', 'la carga del instrumento cambia la corriente medida'),
  e(18, 'EXPERIMENTAL', 'nb', 'usar una tensión de nodo (respecto del negativo) como caída en un resistor', 'error de signo y de magnitud en la caída'),
  e(19, 'EXPERIMENTAL', 'err', 'exceder la potencia de un resistor', 'se calienta, cambia su valor y se abre al quemarse', false, true),
  e(20, 'EXPERIMENTAL', 'err', 'cerrar el puesto con la fuente encendida', 'el banco queda energizado y el cierre se rechaza', true, true),
  // 20 errores de instrumentación, registro o montaje
  e(21, 'INSTRUMENTATION', 'err', 'medir ohmios sin el REL de las puntas o leer un sensor sin cero', 'cada lectura incorpora el sesgo de origen'),
  e(22, 'INSTRUMENTATION', 'err', 'elegir un rango menor que la magnitud', 'el instrumento satura (OL) y recorta el valor'),
  e(23, 'INSTRUMENTATION', 'err', 'leer con una punta enfundada o un sensor sin sus puntas en la placa', 'no hay señal: la lectura no vale'),
  e(24, 'INSTRUMENTATION', 'err', 'leer un sensor a 2 Hz justo después de cambiar el circuito', 'la pantalla muestra la muestra anterior al cambio'),
  e(25, 'INSTRUMENTATION', 'err', 'apoyar una punta en un agujero tapado por el cuerpo de otro componente', 'la punta no llega al contacto: lectura abierta o falsa'),
  e(26, 'INSTRUMENTATION', 'err', 'conectar un sensor con su flecha contra la corriente', 'mide la corriente con el signo cambiado'),
  e(27, 'INSTRUMENTATION', 'err', 'usar un sensor sin calibrar su pendiente contra el multímetro', 'las corrientes quedan multiplicadas por su factor de escala'),
  e(28, 'INSTRUMENTATION', 'err', 'trabajar con la protoboard sin sujetar', 'la placa se corre al empujar las patas y los contactos se aflojan'),
  e(29, 'INSTRUMENTATION', 'err', 'leer las agujas de la fuente de costado', 'error de paralaje'),
  e(30, 'INSTRUMENTATION', 'err', 'leer antes de que el multímetro se estabilice o con un resistor todavía calentándose', 'valor transitorio tomado como estacionario'),
  e(31, 'INSTRUMENTATION', 'nb', 'dato bruto escrito a mano en lugar de importarlo de una lectura', 'sin procedencia: dato no observado'),
  e(32, 'INSTRUMENTATION', 'nb', 'mezclar en una fila lecturas con otra configuración (tensión de la fuente, rango)', 'la fila combina dos condiciones'),
  e(33, 'INSTRUMENTATION', 'nb', 'lecturas de otro circuito en la misma fila', 'datos incompatibles con el montaje'),
  e(34, 'INSTRUMENTATION', 'nb', 'conversión mA → A, kΩ → Ω o mW → W errónea', 'resultado en escala incorrecta'),
  e(35, 'INSTRUMENTATION', 'nb', 'redondear la corriente antes de calcular', 'sesgo por truncamiento'),
  e(36, 'INSTRUMENTATION', 'nb', 'escribir caídas o corrientes con el signo cambiado', 'la suma de Kirchhoff no cierra'),
  e(37, 'INSTRUMENTATION', 'nb', 'una sola lectura de la corriente en serie', 'repetibilidad no sustentada'),
  e(38, 'INSTRUMENTATION', 'nb', 'u escrita menor que la tipo B de los instrumentos', 'intervalo subestimado'),
  e(39, 'INSTRUMENTATION', 'err', 'seguir midiendo con un resistor quemado o con el fusible fundido', 'el modelo del ensayo ya no describe la red'),
  e(40, 'INSTRUMENTATION', 'err', 'retirar un borne de la fuente con la salida encendida', 'queda energía en el banco: el desmontaje se rechaza', true, true),
  // E41–E46 de la red mixta (§9)
  e(41, 'NETWORK', 'err', 'insertar dos terminales en la misma fila cuando debían quedar aislados', 'corto o derivación: R_eq y corrientes cambian'),
  e(42, 'NETWORK', 'err', 'medir corriente con el multímetro en paralelo', 'camino de baja impedancia: la fuente se limita y el fusible se funde', true, true),
  e(43, 'NETWORK', 'err', 'medir ohmios con la fuente conectada y encendida', 'lectura inválida: el óhmetro suma su fuente a la del circuito'),
  e(44, 'NETWORK', 'nb', 'usar como normales datos tomados con la rama R7–R8 abierta', 'KCL cambia: la corriente de esa rama es 0'),
  e(45, 'NETWORK', 'nb', 'tomar la resistencia de R3 en el circuito como la de R3 aislada', 'los caminos en paralelo bajan la lectura'),
  e(46, 'NETWORK', 'nb', 'asignar la corriente total a todos los resistores', 'la verificación por nodo contradice la rama'),
];

/** Clave corta (E01…E46), que también es la clave de retroalimentación `f20fb.Exx`. */
export const errKeyF20 = (x: SimulatedErrorF20) => x.evidenceKey.replace(/^(err|nb):/, '');
