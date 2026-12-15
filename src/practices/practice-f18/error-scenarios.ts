/**
 * Escenarios docentes (§10) y catálogo de 45 errores simulables (§9). Contrato de cada error: `id`, `group`,
 * `trigger` (comando o predicado de libreta), `effect` (estado o sesgo calculado), `evidenceKey` (`err:Exx` en el
 * mundo o `nb:Exx` en la libreta), `feedbackKey` (`f18fb.Exx`), `recoverable` y `fixture` (prueba de integración).
 */
import { SF18 } from '../../simulation/f18-world/world';

export type F18Scenario = (typeof SF18)[keyof typeof SF18];
export const F18_SCENARIOS: F18Scenario[] = Object.values(SF18);

export interface SimulatedErrorF18 {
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

const e = (n: number, group: SimulatedErrorF18['group'], src: 'err' | 'nb', trigger: string, effect: string, recoverable = true, safety = false): SimulatedErrorF18 => {
  const id = `E${String(n).padStart(2, '0')}`;
  return { id: `F18-${id}`, group, trigger, effect, evidenceKey: `${src}:${id}`, feedbackKey: `f18fb.${id}`, recoverable, fixture: `f18-flow:${id}`, safety };
};

export const SIMULATED_ERRORS_F18: SimulatedErrorF18[] = [
  // Errores experimentales específicos
  e(1, 'EXPERIMENTAL', 'err', 'enchufar un resistor en el zócalo en paralelo con el capacitor', 'el capacitor se descarga por esa rama: la carga final y τ cambian (divisor de tensión)'),
  e(2, 'EXPERIMENTAL', 'err', 'energizar el circuito con el puente en lugar del resistor en serie', 'la fuente entra en límite de corriente: la carga es casi lineal y τ no es RC'),
  e(3, 'INSTRUMENTATION', 'err', 'intercalar el multímetro en serie en modo voltímetro', 'sus 10 MΩ abren el lazo: el capacitor casi no se carga'),
  e(4, 'INSTRUMENTATION', 'err', 'poner el multímetro en modo amperímetro en paralelo con un elemento', 'cortocircuito de 10 Ω: la fuente se limita y el fusible puede fundirse', true, true),
  e(5, 'EXPERIMENTAL', 'err', 'tocar los terminales de un capacitor cargado con más de 2 V', 'la seguridad lo impide: hay que descargarlo antes', true, true),
  e(6, 'EXPERIMENTAL', 'err', 'cargar el electrolítico conectado al revés por encima de 1 V inverso', 'el capacitor se daña (fuga enorme) y hay que reemplazarlo', false, true),
  e(7, 'EXPERIMENTAL', 'err', 'cambiar el resistor o el capacitor con el circuito energizado o durante un registro', 'el registro mezcla dos τ distintas'),
  e(8, 'INSTRUMENTATION', 'err', 'leer el capacitor con el multímetro durante el transitorio', 'el valor cambia mientras se lee: no es el estacionario'),
  e(9, 'EXPERIMENTAL', 'nb', 'tomar τ como el tiempo de carga completa', 'τ sale unas cinco veces mayor'),
  e(10, 'EXPERIMENTAL', 'nb', 'confundir nF con µF (o pF con nF) al escribir C', 'C y τ quedan mil veces fuera de escala'),
  e(11, 'EXPERIMENTAL', 'nb', 'suponer carga fija con la batería conectada a las placas', 'la predicción de V y de U con la lámina sale invertida'),
  e(12, 'EXPERIMENTAL', 'err', 'medir con la lámina a medio insertar', 'la capacitancia corresponde a un dieléctrico parcial'),
  e(13, 'EXPERIMENTAL', 'err', 'cerrar las placas contra la lámina o la galga', 'el carro llega al tope: la separación no es la que se pide'),
  e(14, 'INSTRUMENTATION', 'err', 'leer el vernier sobre las caras externas de las placas', 'd sale 4 mm mayor (dos espesores de placa)'),
  e(15, 'EXPERIMENTAL', 'err', 'iniciar una carga sin descargar el capacitor', 'la curva no parte de cero: τ estimada con el cruce sale corta'),
  e(16, 'EXPERIMENTAL', 'nb', 'creer que la corriente de carga crece con el tiempo', 'se confunde i(t) con v_C(t)'),
  e(17, 'EXPERIMENTAL', 'err', 'medir las placas con más de 8 mm de separación', 'el campo de borde agrega capacitancia y C deja de ser ε₀A/d'),
  e(18, 'INSTRUMENTATION', 'err', 'medir resistencia con el circuito energizado', 'el óhmetro suma la tensión del circuito: la lectura no es R'),
  e(19, 'EXPERIMENTAL', 'err', 'pulsar la llave de descarga mientras se carga', 'el capacitor queda en un divisor y nunca llega a la tensión de la fuente'),
  e(20, 'EXPERIMENTAL', 'nb', 'creer que a tensión fija la energía baja al insertar el dieléctrico', 'se confunden los casos de V fija y Q fija'),
  // Errores de instrumentación, registro o montaje
  e(21, 'INSTRUMENTATION', 'err', 'leer el electrómetro o el vernier sin ajustar su cero', 'cada lectura incorpora el sesgo de origen'),
  e(22, 'INSTRUMENTATION', 'err', 'dejar el canal en una escala de V/div demasiado chica', 'la señal se recorta (clipped) y el final de la curva se pierde'),
  e(23, 'INSTRUMENTATION', 'err', 'registrar o leer un canal sin punta o sin pinza de masa, o el electrómetro sin cable', 'no hay señal: la etapa no se acredita'),
  e(24, 'INSTRUMENTATION', 'err', 'registrar con una base de tiempo que deja menos de 10 muestras por τ', 'el cruce de τ queda entre muestras y pierde resolución'),
  e(25, 'INSTRUMENTATION', 'err', 'dejar la galga o el capacitor patrón puestos al medir las placas', 'el electrómetro mide otra capacitancia'),
  e(26, 'INSTRUMENTATION', 'err', 'medir con la placa móvil girada 1° o más', 'la separación no es uniforme: C sale mayor'),
  e(27, 'INSTRUMENTATION', 'err', 'leer la carga sin calibrar el electrómetro con el patrón', 'las cargas quedan multiplicadas por su factor de escala'),
  e(28, 'INSTRUMENTATION', 'err', 'medir con el carro sin trabar', 'la atracción acerca las placas durante la lectura'),
  e(29, 'INSTRUMENTATION', 'err', 'leer el vernier de costado', 'error de paralaje en la separación'),
  e(30, 'INSTRUMENTATION', 'err', 'leer antes de que el instrumento se estabilice', 'valor transitorio tomado como estacionario'),
  e(31, 'INSTRUMENTATION', 'nb', 'dato bruto escrito a mano en lugar de importarlo de una lectura', 'sin procedencia: dato no observado'),
  e(32, 'INSTRUMENTATION', 'err', 'cambiar la escala, las puntas o la fuente durante un registro', 'el registro mezcla dos condiciones'),
  e(33, 'INSTRUMENTATION', 'nb', 'lecturas de otro ensayo o de otro montaje en la misma fila', 'datos incompatibles con el montaje'),
  e(34, 'INSTRUMENTATION', 'nb', 'conversión kΩ → Ω, µF → F, mm → m o nC → C errónea', 'resultado en escala incorrecta'),
  e(35, 'INSTRUMENTATION', 'nb', 'τ redondeada a la décima de segundo antes de usarla', 'sesgo por truncamiento'),
  e(36, 'INSTRUMENTATION', 'nb', 'ln de la descarga con el signo cambiado (pendiente positiva)', 'τ negativa o sin sentido físico'),
  e(37, 'INSTRUMENTATION', 'nb', 'menos de dos configuraciones R·C válidas en la descarga', 'la proporcionalidad τ ∝ RC no queda sustentada'),
  e(38, 'INSTRUMENTATION', 'nb', 'u escrita menor que la tipo B de los instrumentos', 'intervalo subestimado'),
  e(39, 'INSTRUMENTATION', 'err', 'seguir midiendo con el capacitor dañado', 'el capacitor ya no es el del modelo: la medida no vale'),
  e(40, 'INSTRUMENTATION', 'err', 'desarmar o cerrar el puesto con la fuente encendida, un capacitor cargado o la batería conectada', 'queda energía en el sistema: la acción se rechaza', true, true),
  e(41, 'INSTRUMENTATION', 'err', 'registrar sin disparo o con una ventana más corta que 3τ', 'no hay origen de tiempo o no se ve la asíntota: τ no se puede medir'),
  e(42, 'INSTRUMENTATION', 'err', 'medir el cruce de τ en un canal que no está sobre el capacitor', 'se mide la fuente o el conmutador, no v_C'),
  e(43, 'INSTRUMENTATION', 'err', 'poner la pinza de masa del osciloscopio en el borne + del capacitor', 'la masa cortocircuita el capacitor: la fuente se limita', true, true),
  e(44, 'EXPERIMENTAL', 'nb', 'creer que la tensión del capacitor salta en los flancos de la onda cuadrada', 'se olvida la continuidad de v_C'),
  e(45, 'EXPERIMENTAL', 'nb', 'tomar la amplitud de la cuadrada como su tensión pico a pico', 'las tensiones de la onda cuadrada quedan a la mitad'),
];

/** Clave corta (E01…E45), que también es la clave de retroalimentación `f18fb.Exx`. */
export const errKeyF18 = (x: SimulatedErrorF18) => x.evidenceKey.replace(/^(err|nb):/, '');
