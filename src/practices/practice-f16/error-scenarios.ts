/**
 * Escenarios docentes (§10) y catálogo de 40 errores simulables (§9). Contrato de cada error: `id`, `group`,
 * `trigger` (comando o predicado de libreta), `effect` (estado o sesgo calculado), `evidenceKey` (`err:Exx` en el
 * mundo o `nb:Exx` en la libreta), `feedbackKey` (`f16fb.Exx`), `recoverable` y `fixture` (prueba de integración).
 */
import { SF16 } from '../../simulation/f16-world/world';

export type F16Scenario = (typeof SF16)[keyof typeof SF16];
export const F16_SCENARIOS: F16Scenario[] = Object.values(SF16);

export interface SimulatedErrorF16 {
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

const e = (n: number, group: SimulatedErrorF16['group'], src: 'err' | 'nb', trigger: string, effect: string, recoverable = true, safety = false): SimulatedErrorF16 => {
  const id = `E${String(n).padStart(2, '0')}`;
  return { id: `F16-${id}`, group, trigger, effect, evidenceKey: `${src}:${id}`, feedbackKey: `f16fb.${id}`, recoverable, fixture: `f16-flow:${id}`, safety };
};

export const SIMULATED_ERRORS_F16: SimulatedErrorF16[] = [
  // 20 errores experimentales específicos
  e(1, 'EXPERIMENTAL', 'err', 'pesar el agua con el vaso en el platillo sin tarar con el vaso', 'la masa de agua incluye la del vaso: sale demasiado alta'),
  e(2, 'EXPERIMENTAL', 'err', 'dejar la tapa abierta más de 5 s con el bloque dentro', 'se pierde calor por la superficie y T_eq queda menor'),
  e(3, 'EXPERIMENTAL', 'err', 'leer la temperatura del metal antes de que se iguale con el baño', 'la T inicial del metal es la del baño, no la del bloque'),
  e(4, 'EXPERIMENTAL', 'err', 'tomar el bloque caliente con la mano', 'quemadura: bloqueo de seguridad del puesto', true, true),
  e(5, 'EXPERIMENTAL', 'err', 'tardar más de 10 s en llevar el bloque del baño al calorímetro', 'el metal pierde calor en el aire durante el traslado'),
  e(6, 'EXPERIMENTAL', 'err', 'poner el bloque en el vaso sin agua', 'el metal intercambia con la pared y el aire, no con el agua'),
  e(7, 'EXPERIMENTAL', 'err', 'leer sin agitar lo suficiente', 'la sonda lee una zona del agua distinta de la otra (campo no uniforme)'),
  e(8, 'EXPERIMENTAL', 'err', 'leer con la punta de la sonda fuera del agua', 'la sonda mide el aire del vaso'),
  e(9, 'EXPERIMENTAL', 'nb', 'escribir ΔT restando una temperatura en K de otra en °C', 'la diferencia queda corrida 273,15 K'),
  e(10, 'EXPERIMENTAL', 'nb', 'predecir T_eq del cobre con el c del aluminio', 'la T_eq predicha no corresponde al metal ensayado'),
  e(11, 'EXPERIMENTAL', 'nb', 'calcular c sin la capacidad del vaso (C_cal = 0)', 'c del metal sale bajo: falta el calor que se llevó el vaso'),
  e(12, 'EXPERIMENTAL', 'nb', 'suponer aislamiento perfecto cuando hay fuga (residual atribuido a error de cálculo)', 'el residual del balance queda sin explicar'),
  e(13, 'EXPERIMENTAL', 'err', 'llenar de más: el agua más el bloque pasan los 250 mL', 'se derrama agua después de pesarla: la masa real cambia'),
  e(14, 'EXPERIMENTAL', 'err', 'dejar un termopar sobre la barra que no está acoplada a la fuente', 'la señal es de otro material (no sube)'),
  e(15, 'EXPERIMENTAL', 'nb', 'usar en Δx otra distancia que la leída en la regla', 'el gradiente calculado no corresponde a la barra'),
  e(16, 'EXPERIMENTAL', 'err', 'acoplar la fuente al mango de plástico', 'la protección térmica corta la fuente'),
  e(17, 'EXPERIMENTAL', 'err', 'leer T_eq mientras la temperatura aún cambia', 'T_eq prematura'),
  e(18, 'EXPERIMENTAL', 'nb', 'creer que la temperatura «fluye» o que el calor va de frío a caliente', 'la dirección de la conducción queda invertida'),
  e(19, 'EXPERIMENTAL', 'nb', 'decir que la energía perdida desapareció', 'la energía cedida al ambiente no se contabiliza'),
  e(20, 'EXPERIMENTAL', 'err', 'dejar la fuente encendida y acoplada mucho después del registro', 'la barra sigue calentándose y altera el ensayo siguiente'),
  // 20 errores de instrumentación, registro o montaje
  e(21, 'INSTRUMENTATION', 'err', 'leer sin cero (sonda sin hielo, balanza sin tara o termopares sin cero)', 'cada lectura incorpora el sesgo de origen'),
  e(22, 'INSTRUMENTATION', 'err', 'medir el baño caliente con la sonda en el rango bajo (−10…50 °C)', 'la señal satura y subestima la temperatura'),
  e(23, 'INSTRUMENTATION', 'err', 'leer una sonda o un termopar sin conector', 'no hay señal: la etapa no se acredita'),
  e(24, 'INSTRUMENTATION', 'err', 'registrar la barra cada más de 5 s', 'se pierden los transitorios: el retardo sale con poca resolución'),
  e(25, 'INSTRUMENTATION', 'err', 'poner un termopar sobre el mango aislante', 'mide el plástico, no el metal'),
  e(26, 'INSTRUMENTATION', 'err', 'dejar la pinza del termopar girada', 'el contacto es parcial: la lectura se arrastra hacia el aire'),
  e(27, 'INSTRUMENTATION', 'err', 'usar una sonda sin calibrar su pendiente en el baño de referencia', 'las temperaturas quedan multiplicadas por un factor incorrecto'),
  e(28, 'INSTRUMENTATION', 'err', 'dejar el soporte de la barra sin trabar', 'la reacción de la mordaza corre la barra y el contacto térmico cae'),
  e(29, 'INSTRUMENTATION', 'err', 'leer el termómetro, la probeta o la regla de costado', 'error de paralaje en la lectura'),
  e(30, 'INSTRUMENTATION', 'err', 'leer o calibrar antes de que la punta o el baño se estabilicen', 'valor transitorio tomado como estacionario'),
  e(31, 'INSTRUMENTATION', 'nb', 'dato bruto escrito a mano en lugar de importarlo de una lectura', 'sin procedencia: dato no observado'),
  e(32, 'INSTRUMENTATION', 'err', 'cambiar el cero, la pendiente o el rango de una sonda, o mover un termopar, a mitad de un ensayo', 'el ensayo mezcla dos configuraciones'),
  e(33, 'INSTRUMENTATION', 'nb', 'lecturas de otro ensayo en la misma fila', 'datos incompatibles con el montaje'),
  e(34, 'INSTRUMENTATION', 'nb', 'conversión g → kg, cm → m o similar errónea', 'resultado en escala incorrecta'),
  e(35, 'INSTRUMENTATION', 'nb', 'temperaturas redondeadas al grado antes de calcular c', 'sesgo por truncamiento'),
  e(36, 'INSTRUMENTATION', 'nb', 'ΔT, gradiente o flujo con el signo cambiado', 'resultado incompatible con la dirección real del calor'),
  e(37, 'INSTRUMENTATION', 'nb', 'menos de dos mezclas o de dos barras válidas', 'comparación y repetibilidad no sustentadas'),
  e(38, 'INSTRUMENTATION', 'nb', 'u escrita menor que la propagada desde los instrumentos', 'intervalo subestimado'),
  e(39, 'INSTRUMENTATION', 'err', 'soltar el bloque desde arriba: salpica y golpea el vaso', 'se pierde agua ya pesada: el ensayo no es el modelado'),
  e(40, 'INSTRUMENTATION', 'err', 'desacoplar la fuente o cerrar el puesto con la plancha o la fuente encendidas', 'queda energía entrando al puesto: se rechaza', true, true),
];

/** Clave corta (E01…E40), que también es la clave de retroalimentación `f16fb.Exx`. */
export const errKeyF16 = (x: SimulatedErrorF16) => x.evidenceKey.replace(/^(err|nb):/, '');
