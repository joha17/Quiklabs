/**
 * Escenarios docentes (§10) y catálogo de 40 errores simulables (§9). Contrato de cada error: `id`, `group`,
 * `trigger` (comando o predicado de libreta), `effect` (estado o sesgo calculado), `evidenceKey` (`err:Exx` en el
 * mundo o `nb:Exx` en la libreta), `feedbackKey` (`f21fb.Exx`), `recoverable` y `fixture` (prueba de integración).
 * La numeración es propia de F21; `spec` indica el código de la especificación F301 que cubre (DECISIONES F21-2).
 */
import { SF21 } from '../../simulation/f21-world/world';

export type F21Scenario = (typeof SF21)[keyof typeof SF21];
export const F21_SCENARIOS: F21Scenario[] = Object.values(SF21);

export interface SimulatedErrorF21 {
  id: string;
  group: 'EXPERIMENTAL' | 'INSTRUMENTATION';
  trigger: string;
  effect: string;
  evidenceKey: string;
  feedbackKey: string;
  recoverable: boolean;
  fixture: string;
  spec: string;
  safety?: boolean;
}

const e = (n: number, group: SimulatedErrorF21['group'], src: 'err' | 'nb', spec: string, trigger: string, effect: string, recoverable = true, safety = false): SimulatedErrorF21 => {
  const id = `E${String(n).padStart(2, '0')}`;
  return { id: `F21-${id}`, group, trigger, effect, evidenceKey: `${src}:${id}`, feedbackKey: `f21fb.${id}`, recoverable, fixture: `f21-flow:${id}`, spec, safety };
};

export const SIMULATED_ERRORS_F21: SimulatedErrorF21[] = [
  // 20 errores experimentales específicos
  e(1, 'EXPERIMENTAL', 'nb', 'E26', 'tomar el norte con la brújula cerca del imán o del acero', 'el rumbo incluye el campo de la fuente: la declinación sale corrida'),
  e(2, 'EXPERIMENTAL', 'nb', 'E34', 'leer la inclinación con el plano del inclinómetro fuera del meridiano magnético', 'la inclinación aparente sale mayor que la real (tan I′ = tan I / cos β)'),
  e(3, 'EXPERIMENTAL', 'err', 'E06', 'leer una aguja que todavía oscila', 'el ángulo leído no es el de equilibrio'),
  e(4, 'EXPERIMENTAL', 'err', 'E24', 'poner la brújula a menos de 6 cm del centro del imán', 'la aguja queda dominada por el polo más cercano: no mide superposición con la Tierra'),
  e(5, 'EXPERIMENTAL', 'err', 'E34', 'usar la brújula sobre el tablero sin nivelarlo', 'la aguja roza el limbo: la fricción la deja varios grados fuera del equilibrio'),
  e(6, 'EXPERIMENTAL', 'err', 'E26', 'medir el mapa con el bloque de acero cerca de la sonda', 'el dipolo inducido en el acero se suma al del imán: el mapa no es el del dipolo limpio'),
  e(7, 'EXPERIMENTAL', 'nb', 'E40', 'girar o mover el imán entre Bx y By de un mismo punto', 'las dos componentes son de campos distintos: |B| y el ángulo no corresponden'),
  e(8, 'EXPERIMENTAL', 'nb', 'E22', 'comparar con el dipolo a menos de 2,5 largos del imán', 'el modelo de dipolo puntual no vale tan cerca: la razón B(r)/B(2r) se aleja de 8'),
  e(9, 'EXPERIMENTAL', 'err', 'E33', 'llevar la punta de la sonda dentro del volumen del imán', 'el carro se detiene en el contacto: la acción se rechaza'),
  e(10, 'EXPERIMENTAL', 'err', 'E32', 'bajar el imán a través del tablero o de la mesada', 'la acción se rechaza por colisión'),
  e(11, 'EXPERIMENTAL', 'err', 'E31', 'cambiar el sitio terrestre con datos ya tomados', 'la serie mezcla dos campos terrestres distintos'),
  e(12, 'EXPERIMENTAL', 'nb', 'E46', 'atribuir a la bobina el campo total sin restar la lectura con I = 0', 'B_bobina queda sumada a la componente terrestre: la intersección se toma como campo de la bobina'),
  e(13, 'EXPERIMENTAL', 'err', 'E43', 'energizar o medir con un extremo de la bobina sin conectar', 'el circuito está abierto: I = 0 y la contribución de la bobina es nula'),
  e(14, 'EXPERIMENTAL', 'err', 'E42', 'hacer el cero de la sonda 2 con la bobina energizada', 'el cero se lleva el campo de la bobina: toda la serie queda corrida'),
  e(15, 'EXPERIMENTAL', 'err', 'E41', 'girar el eje de la sonda 2 lejos del eje de la bobina', 'la lectura es la proyección dot(B, n): cae hacia cero'),
  e(16, 'EXPERIMENTAL', 'err', 'E45', 'enrollar o desenrollar con la fuente encendida', 'el marco bloquea el cambio de vueltas hasta desenergizar'),
  e(17, 'EXPERIMENTAL', 'err', 'E44', 'mantener una corriente que lleva el alambre a más de 75 °C', 'el corte térmico apaga la fuente y bloquea el puesto hasta que el alambre se enfríe', true, true),
  e(18, 'EXPERIMENTAL', 'err', 'E18', 'soltar un cable o mover el inversor con corriente', 'arco entre los contactos con el alambre caliente: la acción se rechaza', true, true),
  e(19, 'EXPERIMENTAL', 'err', 'E06', 'leer B o I mientras la fuente todavía sube o baja la corriente', 'la lectura es de un transitorio y no del estacionario'),
  e(20, 'EXPERIMENTAL', 'nb', 'E11', 'filas de B contra N con corrientes distintas', 'la pendiente mezcla dos variables a la vez'),
  // 20 errores de instrumentación, registro o montaje
  e(21, 'INSTRUMENTATION', 'err', 'E01', 'leer el teslámetro apagado', 'no hay lectura nueva: la etapa no se acredita'),
  e(22, 'INSTRUMENTATION', 'err', 'E02', 'leer una sonda sin su conector', 'no hay señal: la etapa no se acredita'),
  e(23, 'INSTRUMENTATION', 'err', 'E03', 'leer sin hacer el cero de la sonda', 'cada lectura incorpora el corrimiento propio de la sonda'),
  e(24, 'INSTRUMENTATION', 'err', 'E36', 'hacer el cero relativo de la sonda 1 con el imán cerca', 'el cero se lleva el campo del imán: el mapa queda sesgado'),
  e(25, 'INSTRUMENTATION', 'err', 'E04', 'medir con la sonda girada al revés del eje declarado', 'la componente sale con el signo cambiado'),
  e(26, 'INSTRUMENTATION', 'err', 'E05', 'medir en un rango menor que el campo', 'la lectura satura en el fondo de escala'),
  e(27, 'INSTRUMENTATION', 'err', 'E07', 'cambiar de rango sin volver a hacer el cero', 'el corrimiento del nuevo rango queda en la lectura'),
  e(28, 'INSTRUMENTATION', 'err', 'E23', 'medir con la funda de mu-metal puesta', 'la funda blinda la punta: la lectura cae casi a cero'),
  e(29, 'INSTRUMENTATION', 'err', 'E06', 'leer la sonda antes de que se asiente tras moverla', 'valor transitorio tomado como estacionario'),
  e(30, 'INSTRUMENTATION', 'err', 'E38', 'leer el limbo de la brújula o del inclinómetro de costado', 'error de paralaje en el ángulo'),
  e(31, 'INSTRUMENTATION', 'nb', 'E12', 'dato bruto escrito a mano en lugar de importarlo de una lectura', 'sin procedencia: dato no observado'),
  e(32, 'INSTRUMENTATION', 'nb', 'E11', 'lecturas de otro montaje en la misma fila (punto, eje, vueltas o polaridad distintos)', 'datos incompatibles con el montaje'),
  e(33, 'INSTRUMENTATION', 'nb', 'E09', 'conversión µT ↔ T, cm ↔ m o mm ↔ cm errónea', 'resultado en escala incorrecta'),
  e(34, 'INSTRUMENTATION', 'nb', 'E21', 'B o I sin signo en la fila de polaridad invertida', 'la recta B(I) pierde el punto que prueba el cambio de signo'),
  e(35, 'INSTRUMENTATION', 'nb', '§3', 'usar la fórmula de la espira circular μ₀NI/2R para el marco cuadrado', 'el campo teórico sale un 10 % distinto'),
  e(36, 'INSTRUMENTATION', 'nb', 'E10', 'menos de cuatro corrientes o tres números de vueltas válidos', 'tendencia y repetibilidad no sustentadas'),
  e(37, 'INSTRUMENTATION', 'nb', '§8', 'u escrita menor que la tipo B de los instrumentos', 'intervalo subestimado'),
  e(38, 'INSTRUMENTATION', 'nb', 'E39', 'creer que el imán empuja la brújula en lugar de girarla', 'se confunde torque con fuerza neta en un campo casi uniforme'),
  e(39, 'INSTRUMENTATION', 'err', 'E19', 'cerrar el puesto con la fuente encendida', 'queda energía en el circuito: el cierre se rechaza', true, true),
  e(40, 'INSTRUMENTATION', 'nb', 'E12', 'usar la misma lectura en dos filas', 'la cinta no tiene un ensayo nuevo para la segunda fila'),
];

/** Clave corta (E01…E40), que también es la clave de retroalimentación `f21fb.Exx`. */
export const errKeyF21 = (x: SimulatedErrorF21) => x.evidenceKey.replace(/^(err|nb):/, '');
