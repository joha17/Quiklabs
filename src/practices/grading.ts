/**
 * Calificación verificable de un intento. Código puro que comparten el Worker (la nota la calcula el servidor) y el
 * navegador del docente (repetición del intento):
 *
 * - `gradeSnapshot` recalcula la evaluación con la rúbrica a partir del estado final del mundo y la libreta, y hace
 *   comprobaciones de plausibilidad contra un mundo reconstruido desde las opciones de creación (semilla, parámetros,
 *   incógnita, conservación de la materia). La nota que envía el cliente no se usa.
 * - `replayTape` reconstruye el mundo inicial y vuelve a aplicar, tic a tic, todos los comandos de la cinta. Si el
 *   estado final y la evaluación coinciden con lo entregado, el intento ocurrió en el simulador tal como se entregó.
 */
import type { Evaluation } from '../simulation/scoring/types';
import { RESUME, type AttemptSnapshot, type AttemptTape, type GradedLab } from './tape';
import { ATTEMPT_ID_PATTERN, isLabId, LAB_IDS } from '../labs/registry';
import { dispatchMut, stepMut } from '../simulation/world/world';
import { dispatchFlame, stepFlame } from '../simulation/flame-world/world';
import { dispatchReaction, globalTotals, stepReaction } from '../simulation/reaction-world/world';
import { dispatchStoich, elementTotals, stepStoich } from '../simulation/stoich-world/world';
import { dispatchCalor, stepCalor } from '../simulation/calorimetry-world/world';
import type { World } from '../simulation/entities/types';
import type { FlameWorld } from '../simulation/flame-world/types';
import type { P4World } from '../simulation/reaction-world/types';
import type { P5World } from '../simulation/stoich-world/types';
import type { P6World } from '../simulation/calorimetry-world/types';
import type { P10World } from '../simulation/gas-world/types';
import { dispatchGas, elementTotals as gasElements, stepGasWorld } from '../simulation/gas-world/world';
import type { P01World } from '../simulation/density-world/types';
import { conservedTotals as densityTotals, dispatchP01, stepP01World } from '../simulation/density-world/world';
import { CTX, newPracticeWorld, type PracticeOptions } from './practice-02';
import { stageEvidence } from './practice-02/evidence';
import { evaluate } from './practice-02/rubric';
import { sanitizeOnResume2 } from './practice-02/resume';
import type { NotebookState } from './practice-02/notebook';
import { CTX3, newPractice3World, type Practice3Options } from './practice-03';
import { p3StageEvidence } from './practice-03/evidence';
import { evaluateP3 } from './practice-03/rubric';
import { sanitizeOnResume3 } from './practice-03/resume';
import type { P3Notebook } from './practice-03/notebook';
import { contextFor, newPractice4World, type Practice4Options } from './practice-04';
import { p4StageEvidence } from './practice-04/evidence';
import { evaluateP4 } from './practice-04/rubric';
import { sanitizeOnResume4 } from './practice-04/resume';
import type { P4Notebook } from './practice-04/notebook';
import { CTX5, newPractice5World, type Practice5Options } from './practice-05';
import { p5StageEvidence } from './practice-05/evidence';
import { evaluateP5 } from './practice-05/rubric';
import { sanitizeOnResume5 } from './practice-05/resume';
import type { P5Notebook } from './practice-05/notebook';
import { newPractice6World, type Practice6Options } from './practice-06';
import { p6StageEvidence } from './practice-06/evidence';
import { evaluateP6 } from './practice-06/rubric';
import { sanitizeOnResume6 } from './practice-06/resume';
import type { P6Notebook } from './practice-06/notebook';
import { newPractice10World, type Practice10Options } from './practice-10';
import { p10StageEvidence } from './practice-10/evidence';
import { evaluateP10 } from './practice-10/rubric';
import { sanitizeOnResume10 } from './practice-10/resume';
import type { P10Notebook } from './practice-10/notebook';
import { newPractice01World, type Practice01Options } from './practice-01';
import type { P07World } from '../simulation/bonding-world/types';
import { conservedTotals as bondingTotals, dispatchP07, stepP07World } from '../simulation/bonding-world/world';
import { newPractice07World, type Practice07Options } from './practice-07';
import { p07StageEvidence } from './practice-07/evidence';
import { evaluateP07 } from './practice-07/rubric';
import { sanitizeOnResume07 } from './practice-07/resume';
import type { P07Notebook } from './practice-07/notebook';
import { p01StageEvidence } from './practice-01/evidence';
import { evaluateP01 } from './practice-01/rubric';
import { sanitizeOnResume01 } from './practice-01/resume';
import type { P01Notebook } from './practice-01/notebook';
import type { P08World } from '../simulation/organic-world/types';
import { conservedTotals08, dispatchP08, stepP08World } from '../simulation/organic-world/world';
import { newPractice08World, type Practice08Options } from './practice-08';
import { p08StageEvidence } from './practice-08/evidence';
import { evaluateP08 } from './practice-08/rubric';
import { sanitizeOnResume08 } from './practice-08/resume';
import type { P08Notebook } from './practice-08/notebook';
import type { P09World } from '../simulation/cation-analysis-world/types';
import { conservedTotals09, dispatchP09, stepP09World } from '../simulation/cation-analysis-world/world';
import { newPractice09World, type Practice09Options } from './practice-09';
import { p09StageEvidence } from './practice-09/evidence';
import { evaluateP09 } from './practice-09/rubric';
import { sanitizeOnResume09 } from './practice-09/resume';
import type { P09Notebook } from './practice-09/notebook';
import type { OpticalWorld } from '../simulation/optical-world/types';
import { conservedB01, dispatchB01, stepB01World } from '../simulation/optical-world/world';
import { newPracticeB01World, type PracticeB01Options } from './practice-b01';
import { b01StageEvidence } from './practice-b01/evidence';
import { evaluateB01 } from './practice-b01/rubric';
import { sanitizeOnResumeB01 } from './practice-b01/resume';
import type { B01Notebook } from './practice-b01/notebook';
import { newPracticeB02World, type PracticeB02Options } from './practice-b02';
import { b02StageEvidence } from './practice-b02/evidence';
import { evaluateB02 } from './practice-b02/rubric';
import { sanitizeOnResumeB02 } from './practice-b02/resume';
import type { B02Notebook } from './practice-b02/notebook';
import { newPracticeB03World, type PracticeB03Options } from './practice-b03';
import { b03StageEvidence } from './practice-b03/evidence';
import { evaluateB03 } from './practice-b03/rubric';
import { sanitizeOnResumeB03 } from './practice-b03/resume';
import type { B03Notebook } from './practice-b03/notebook';
import type { PermWorld } from '../simulation/perm-world/types';
import { conservedPerm, dispatchPerm, stepPermWorld } from '../simulation/perm-world/world';
import { newPracticeB04World, type PracticeB04Options } from './practice-b04';
import { b04StageEvidence } from './practice-b04/evidence';
import { evaluateB04 } from './practice-b04/rubric';
import { sanitizeOnResumeB04 } from './practice-b04/resume';
import type { B04Notebook } from './practice-b04/notebook';
import type { BioWorld } from '../simulation/bio-world/types';
import { conservedBio, dispatchBio, stepBioWorld } from '../simulation/bio-world/world';
import { newPracticeB05World, type PracticeB05Options } from './practice-b05';
import { b05StageEvidence } from './practice-b05/evidence';
import { evaluateB05 } from './practice-b05/rubric';
import { sanitizeOnResumeB05 } from './practice-b05/resume';
import type { B05Notebook } from './practice-b05/notebook';
import type { EnzWorld } from '../simulation/enz-world/types';
import { conservedEnz, dispatchEnz, stepEnzWorld } from '../simulation/enz-world/world';
import { newPracticeB06World, type PracticeB06Options } from './practice-b06';
import { b06StageEvidence } from './practice-b06/evidence';
import { evaluateB06 } from './practice-b06/rubric';
import { sanitizeOnResumeB06 } from './practice-b06/resume';
import type { B06Notebook } from './practice-b06/notebook';
import { newPracticeB07World, type PracticeB07Options } from './practice-b07';
import { b07StageEvidence } from './practice-b07/evidence';
import { evaluateB07 } from './practice-b07/rubric';
import { sanitizeOnResumeB07 } from './practice-b07/resume';
import type { B07Notebook } from './practice-b07/notebook';
import type { MicroWorld } from '../simulation/micro-world/types';
import { conservedMicro, dispatchMicro, stepMicroWorld } from '../simulation/micro-world/world';
import { newPracticeB08World, type PracticeB08Options } from './practice-b08';
import { b08StageEvidence } from './practice-b08/evidence';
import { evaluateB08 } from './practice-b08/rubric';
import { sanitizeOnResumeB08 } from './practice-b08/resume';
import type { B08Notebook } from './practice-b08/notebook';
import { newPracticeB09World, type PracticeB09Options } from './practice-b09';
import { b09StageEvidence } from './practice-b09/evidence';
import { evaluateB09 } from './practice-b09/rubric';
import { sanitizeOnResumeB09 } from './practice-b09/resume';
import type { B09Notebook } from './practice-b09/notebook';
import { newPracticeB10World, type PracticeB10Options } from './practice-b10';
import { b10StageEvidence } from './practice-b10/evidence';
import { evaluateB10 } from './practice-b10/rubric';
import { sanitizeOnResumeB10 } from './practice-b10/resume';
import type { B10Notebook } from './practice-b10/notebook';
import type { AnimalWorld } from '../simulation/animal-world/types';
import { conservedAnimal, dispatchAnimal, stepAnimalWorld } from '../simulation/animal-world/world';
import { newPracticeF101World, type PracticeF101Options } from './practice-f101';
import { f101StageEvidence } from './practice-f101/evidence';
import { evaluateF101 } from './practice-f101/rubric';
import { sanitizeOnResumeF101 } from './practice-f101/resume';
import type { F101Notebook } from './practice-f101/notebook';
import type { F101World } from '../simulation/f101-world/types';
import { conservedTotals as conservedF101, dispatchF101, stepF101World } from '../simulation/f101-world/world';
import { newPracticeF102World, type PracticeF102Options } from './practice-f102';
import { f102StageEvidence } from './practice-f102/evidence';
import { evaluateF102 } from './practice-f102/rubric';
import { sanitizeOnResumeF102 } from './practice-f102/resume';
import type { F102Notebook } from './practice-f102/notebook';
import type { F102World } from '../simulation/f102-world/types';
import { dispatchF102, stepF102World } from '../simulation/f102-world/world';
import { conservedTotalsF102 } from '../simulation/f102-world/conservation';
import { newPracticeF103World, type PracticeF103Options } from './practice-f103';
import { f103StageEvidence } from './practice-f103/evidence';
import { evaluateF103 } from './practice-f103/rubric';
import { sanitizeOnResumeF103 } from './practice-f103/resume';
import type { F103Notebook } from './practice-f103/notebook';
import type { F103World } from '../simulation/f103-world/types';
import { dispatchF103, stepF103World } from '../simulation/f103-world/world';
import { conservedTotalsF103 } from '../simulation/f103-world/conservation';
import { newPracticeF04World, type PracticeF04Options } from './practice-f04';
import { f04StageEvidence } from './practice-f04/evidence';
import { evaluateF04 } from './practice-f04/rubric';
import { sanitizeOnResumeF04 } from './practice-f04/resume';
import type { F04Notebook } from './practice-f04/notebook';
import type { F04World } from '../simulation/f04-world/types';
import { dispatchF04, stepF04World } from '../simulation/f04-world/world';
import { conservedTotalsF04 } from '../simulation/f04-world/conservation';
import { newPracticeF05World, type PracticeF05Options } from './practice-f05';
import { f05StageEvidence } from './practice-f05/evidence';
import { evaluateF05 } from './practice-f05/rubric';
import { sanitizeOnResumeF05 } from './practice-f05/resume';
import type { F05Notebook } from './practice-f05/notebook';
import type { F05World } from '../simulation/f05-world/types';
import { dispatchF05, stepF05World } from '../simulation/f05-world/world';
import { conservedTotalsF05 } from '../simulation/f05-world/conservation';
import { newPracticeF06World, type PracticeF06Options } from './practice-f06';
import { f06StageEvidence } from './practice-f06/evidence';
import { evaluateF06 } from './practice-f06/rubric';
import { sanitizeOnResumeF06 } from './practice-f06/resume';
import type { F06Notebook } from './practice-f06/notebook';
import type { F06World } from '../simulation/f06-world/types';
import { dispatchF06, stepF06World } from '../simulation/f06-world/world';
import { conservedTotalsF06 } from '../simulation/f06-world/conservation';
import { newPracticeF07World, type PracticeF07Options } from './practice-f07';
import { f07StageEvidence } from './practice-f07/evidence';
import { evaluateF07 } from './practice-f07/rubric';
import { sanitizeOnResumeF07 } from './practice-f07/resume';
import type { F07Notebook } from './practice-f07/notebook';
import type { F07World } from '../simulation/f07-world/types';
import { dispatchF07, stepF07World } from '../simulation/f07-world/world';
import { conservedTotalsF07 } from '../simulation/f07-world/conservation';
import { newPracticeF08World, type PracticeF08Options } from './practice-f08';
import { f08StageEvidence } from './practice-f08/evidence';
import { evaluateF08 } from './practice-f08/rubric';
import { sanitizeOnResumeF08 } from './practice-f08/resume';
import type { F08Notebook } from './practice-f08/notebook';
import type { F08World } from '../simulation/f08-world/types';
import { dispatchF08, stepF08World } from '../simulation/f08-world/world';
import { conservedTotalsF08 } from '../simulation/f08-world/conservation';
import { newPracticeF09World, type PracticeF09Options } from './practice-f09';
import { f09StageEvidence } from './practice-f09/evidence';
import { evaluateF09 } from './practice-f09/rubric';
import { sanitizeOnResumeF09 } from './practice-f09/resume';
import type { F09Notebook } from './practice-f09/notebook';
import type { F09World } from '../simulation/f09-world/types';
import { dispatchF09, stepF09World } from '../simulation/f09-world/world';
import { conservedTotalsF09 } from '../simulation/f09-world/conservation';
import { newPracticeF10World, type PracticeF10Options } from './practice-f10';
import { f10StageEvidence } from './practice-f10/evidence';
import { evaluateF10 } from './practice-f10/rubric';
import { sanitizeOnResumeF10 } from './practice-f10/resume';
import type { F10Notebook } from './practice-f10/notebook';
import type { F10World } from '../simulation/f10-world/types';
import { dispatchF10, stepF10World } from '../simulation/f10-world/world';
import { conservedTotalsF10 } from '../simulation/f10-world/conservation';
import { newPracticeF11World, type PracticeF11Options } from './practice-f11';
import { f11StageEvidence } from './practice-f11/evidence';
import { evaluateF11 } from './practice-f11/rubric';
import { sanitizeOnResumeF11 } from './practice-f11/resume';
import type { F11Notebook } from './practice-f11/notebook';
import type { F11World } from '../simulation/f11-world/types';
import { dispatchF11, stepF11World } from '../simulation/f11-world/world';
import { conservedTotalsF11 } from '../simulation/f11-world/conservation';
import { newPracticeF12World, type PracticeF12Options } from './practice-f12';
import { f12StageEvidence } from './practice-f12/evidence';
import { evaluateF12 } from './practice-f12/rubric';
import { sanitizeOnResumeF12 } from './practice-f12/resume';
import type { F12Notebook } from './practice-f12/notebook';
import type { F12World } from '../simulation/f12-world/types';
import { dispatchF12, stepF12World } from '../simulation/f12-world/world';
import { conservedTotalsF12 } from '../simulation/f12-world/conservation';
import { newPracticeF13World, type PracticeF13Options } from './practice-f13';
import { f13StageEvidence } from './practice-f13/evidence';
import { evaluateF13 } from './practice-f13/rubric';
import { sanitizeOnResumeF13 } from './practice-f13/resume';
import type { F13Notebook } from './practice-f13/notebook';
import type { F13World } from '../simulation/f13-world/types';
import { dispatchF13, stepF13World } from '../simulation/f13-world/world';
import { conservedTotalsF13 } from '../simulation/f13-world/conservation';
import { newPracticeF14World, type PracticeF14Options } from './practice-f14';
import { f14StageEvidence } from './practice-f14/evidence';
import { evaluateF14 } from './practice-f14/rubric';
import { sanitizeOnResumeF14 } from './practice-f14/resume';
import type { F14Notebook } from './practice-f14/notebook';
import type { F14World } from '../simulation/f14-world/types';
import { dispatchF14, stepF14World } from '../simulation/f14-world/world';
import { conservedTotalsF14 } from '../simulation/f14-world/conservation';
import { newPracticeF15World, type PracticeF15Options } from './practice-f15';
import { f15StageEvidence } from './practice-f15/evidence';
import { evaluateF15 } from './practice-f15/rubric';
import { sanitizeOnResumeF15 } from './practice-f15/resume';
import type { F15Notebook } from './practice-f15/notebook';
import type { F15World } from '../simulation/f15-world/types';
import { dispatchF15, stepF15World } from '../simulation/f15-world/world';
import { conservedTotalsF15 } from '../simulation/f15-world/conservation';
import { newPracticeF16World, type PracticeF16Options } from './practice-f16';
import { f16StageEvidence } from './practice-f16/evidence';
import { evaluateF16 } from './practice-f16/rubric';
import { sanitizeOnResumeF16 } from './practice-f16/resume';
import type { F16Notebook } from './practice-f16/notebook';
import type { F16World } from '../simulation/f16-world/types';
import { dispatchF16, stepF16World } from '../simulation/f16-world/world';
import { conservedTotalsF16 } from '../simulation/f16-world/conservation';
import { newPracticeF17World, type PracticeF17Options } from './practice-f17';
import { f17StageEvidence } from './practice-f17/evidence';
import { evaluateF17 } from './practice-f17/rubric';
import { sanitizeOnResumeF17 } from './practice-f17/resume';
import type { F17Notebook } from './practice-f17/notebook';
import type { F17World } from '../simulation/f17-world/types';
import { dispatchF17, stepF17World } from '../simulation/f17-world/world';
import { conservedTotalsF17 } from '../simulation/f17-world/conservation';
import { newPracticeF18World, type PracticeF18Options } from './practice-f18';
import { f18StageEvidence } from './practice-f18/evidence';
import { evaluateF18 } from './practice-f18/rubric';
import { sanitizeOnResumeF18 } from './practice-f18/resume';
import type { F18Notebook } from './practice-f18/notebook';
import type { F18World } from '../simulation/f18-world/types';
import { dispatchF18, stepF18World } from '../simulation/f18-world/world';
import { conservedTotalsF18 } from '../simulation/f18-world/conservation';
import { newPracticeF19World, type PracticeF19Options } from './practice-f19';
import { f19StageEvidence } from './practice-f19/evidence';
import { evaluateF19 } from './practice-f19/rubric';
import { sanitizeOnResumeF19 } from './practice-f19/resume';
import type { F19Notebook } from './practice-f19/notebook';
import type { F19World } from '../simulation/f19-world/types';
import { dispatchF19, stepF19World } from '../simulation/f19-world/world';
import { conservedTotalsF19 } from '../simulation/f19-world/conservation';
import { newPracticeF20World, type PracticeF20Options } from './practice-f20';
import { f20StageEvidence } from './practice-f20/evidence';
import { evaluateF20 } from './practice-f20/rubric';
import { sanitizeOnResumeF20 } from './practice-f20/resume';
import type { F20Notebook } from './practice-f20/notebook';
import type { F20World } from '../simulation/f20-world/types';
import { dispatchF20, stepF20World } from '../simulation/f20-world/world';
import { conservedTotalsF20 } from '../simulation/f20-world/conservation';
import { newPracticeF21World, type PracticeF21Options } from './practice-f21';
import { f21StageEvidence } from './practice-f21/evidence';
import { evaluateF21 } from './practice-f21/rubric';
import { sanitizeOnResumeF21 } from './practice-f21/resume';
import type { F21Notebook } from './practice-f21/notebook';
import type { F21World } from '../simulation/f21-world/types';
import { dispatchF21, stepF21World } from '../simulation/f21-world/world';
import { conservedTotalsF21 } from '../simulation/f21-world/conservation';
import { newPracticeF22World, type PracticeF22Options } from './practice-f22';
import { f22StageEvidence } from './practice-f22/evidence';
import { evaluateF22 } from './practice-f22/rubric';
import { sanitizeOnResumeF22 } from './practice-f22/resume';
import type { F22Notebook } from './practice-f22/notebook';
import type { F22World } from '../simulation/f22-world/types';
import { dispatchF22, stepF22World } from '../simulation/f22-world/world';
import { conservedTotalsF22 } from '../simulation/f22-world/conservation';
import { newPracticeF23World, type PracticeF23Options } from './practice-f23';
import { f23StageEvidence } from './practice-f23/evidence';
import { evaluateF23 } from './practice-f23/rubric';
import { sanitizeOnResumeF23 } from './practice-f23/resume';
import type { F23Notebook } from './practice-f23/notebook';
import type { F23World } from '../simulation/f23-world/types';
import { dispatchF23, stepF23World } from '../simulation/f23-world/world';
import { conservedTotalsF23 } from '../simulation/f23-world/conservation';
import { newPracticeF24World, type PracticeF24Options } from './practice-f24';
import { f24StageEvidence } from './practice-f24/evidence';
import { evaluateF24 } from './practice-f24/rubric';
import { sanitizeOnResumeF24 } from './practice-f24/resume';
import type { F24Notebook } from './practice-f24/notebook';
import type { F24World } from '../simulation/f24-world/types';
import { dispatchF24, stepF24World } from '../simulation/f24-world/world';
import { conservedTotalsF24 } from '../simulation/f24-world/conservation';
import { newPracticeF25World, type PracticeF25Options } from './practice-f25';
import { f25StageEvidence } from './practice-f25/evidence';
import { evaluateF25 } from './practice-f25/rubric';
import { sanitizeOnResumeF25 } from './practice-f25/resume';
import type { F25Notebook } from './practice-f25/notebook';
import type { F25World } from '../simulation/f25-world/types';
import { dispatchF25, stepF25World } from '../simulation/f25-world/world';
import { conservedTotalsF25 } from '../simulation/f25-world/conservation';
import { newPracticeF26World, type PracticeF26Options } from './practice-f26';
import { f26StageEvidence } from './practice-f26/evidence';
import { evaluateF26 } from './practice-f26/rubric';
import { sanitizeOnResumeF26 } from './practice-f26/resume';
import type { F26Notebook } from './practice-f26/notebook';
import type { F26World } from '../simulation/f26-world/types';
import { dispatchF26, stepF26World } from '../simulation/f26-world/world';
import { conservedTotalsF26 } from '../simulation/f26-world/conservation';
import { newPracticeF27World, type PracticeF27Options } from './practice-f27';
import { f27StageEvidence } from './practice-f27/evidence';
import { evaluateF27 } from './practice-f27/rubric';
import { sanitizeOnResumeF27 } from './practice-f27/resume';
import type { F27Notebook } from './practice-f27/notebook';
import type { F27World } from '../simulation/f27-world/types';
import { dispatchF27, stepF27World } from '../simulation/f27-world/world';
import { conservedTotalsF27 } from '../simulation/f27-world/conservation';
import { newPracticeF28World, type PracticeF28Options } from './practice-f28';
import { f28StageEvidence } from './practice-f28/evidence';
import { evaluateF28 } from './practice-f28/rubric';
import { sanitizeOnResumeF28 } from './practice-f28/resume';
import type { F28Notebook } from './practice-f28/notebook';
import type { F28World } from '../simulation/f28-world/types';
import { dispatchF28, stepF28World } from '../simulation/f28-world/world';
import { conservedTotalsF28 } from '../simulation/f28-world/conservation';
import { newPracticeF29World, type PracticeF29Options } from './practice-f29';
import { f29StageEvidence } from './practice-f29/evidence';
import { evaluateF29 } from './practice-f29/rubric';
import { sanitizeOnResumeF29 } from './practice-f29/resume';
import type { F29Notebook } from './practice-f29/notebook';
import type { F29World } from '../simulation/f29-world/types';
import { dispatchF29, stepF29World } from '../simulation/f29-world/world';
import { conservedTotalsF29 } from '../simulation/f29-world/conservation';
import { newPracticeF30World, type PracticeF30Options } from './practice-f30';
import { f30StageEvidence } from './practice-f30/evidence';
import { evaluateF30 } from './practice-f30/rubric';
import { sanitizeOnResumeF30 } from './practice-f30/resume';
import type { F30Notebook } from './practice-f30/notebook';
import type { F30World } from '../simulation/f30-world/types';
import { dispatchF30, stepF30World } from '../simulation/f30-world/world';
import { conservedTotalsF30 } from '../simulation/f30-world/conservation';
import type { PlantWorld } from '../simulation/plant-world/types';
import { conservedPlant, dispatchPlant, stepPlantWorld } from '../simulation/plant-world/world';
import type { PhotoWorld } from '../simulation/photo-world/types';
import { conservedPhoto, dispatchPhoto, stepPhotoWorld } from '../simulation/photo-world/world';
import type { DivWorld } from '../simulation/div-world/types';
import { conservedDiv, dispatchDiv, stepDivWorld } from '../simulation/div-world/world';
import { conservedCell, dispatchCell, stepCellWorld } from '../simulation/cell-world/world';
import type { CellWorld } from '../simulation/cell-world/types';

export { RESUME, type AttemptSnapshot, type AttemptTape, type GradedLab, type TapeEntry } from './tape';

export const GRADED_LABS: GradedLab[] = LAB_IDS;

interface WorldBase {
  tick: number;
  timeS: number;
  seed: number;
  params: { dtS: number };
  evidence: Record<string, number>;
  events: unknown[];
}

interface Adapter {
  /** Holgura de conservación si el mundo redondea cantidades a 1e-6: cada redondeo pierde hasta 5e-7, y una sesión larga los acumula. */
  conservedTol?: number;
  create(options: unknown): WorldBase;
  dispatch(w: WorldBase, cmd: unknown): void;
  step(w: WorldBase): void;
  sanitize(w: WorldBase): void;
  /** Banderas de etapa que la aplicación fija periódicamente (algunas cuentan en la rúbrica). */
  latch(w: WorldBase, nb: unknown): void;
  evaluate(w: WorldBase, s: AttemptSnapshot): Evaluation;
  /** Lo que no puede cambiar durante el intento (semilla, parámetros, incógnita). */
  fixed(w: WorldBase): unknown;
  /** Cantidades que se conservan (átomos, carga); vacío si la práctica no las audita. */
  conserved(w: WorldBase): Record<string, number>;
  /** Modo declarado en las opciones de creación. */
  mode(options: unknown): string;
}

const opt = <T>(o: unknown) => o as T;

export const ADAPTERS: Record<GradedLab, Adapter> = {
  p01: {
    create: (o) => newPractice01World(opt<Practice01Options>(o)),
    dispatch: (w, c) => void dispatchP01(w as P01World, c as never),
    step: (w) => stepP01World(w as P01World),
    sanitize: (w) => sanitizeOnResume01(w as P01World),
    latch: (w, nb) => void p01StageEvidence(w as P01World, nb as P01Notebook),
    evaluate: (w, s) => evaluateP01(w as P01World, s.notebook as P01Notebook),
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as P01World).scenarios, initialTotals: (w as P01World).initialTotals }),
    conserved: (w) => densityTotals(w as P01World),
    mode: (o) => opt<Practice01Options>(o).mode,
  },
  p7: {
    create: (o) => newPractice07World(opt<Practice07Options>(o)),
    dispatch: (w, c) => void dispatchP07(w as P07World, c as never),
    step: (w) => stepP07World(w as P07World),
    sanitize: (w) => sanitizeOnResume07(w as P07World),
    latch: (w, nb) => void p07StageEvidence(w as P07World, nb as P07Notebook),
    evaluate: (w, s) => evaluateP07(w as P07World, s.notebook as P07Notebook),
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as P07World).scenarios, unknowns: (w as P07World).unknowns, initialTotals: (w as P07World).initialTotals }),
    conserved: (w) => bondingTotals(w as P07World),
    mode: (o) => opt<Practice07Options>(o).mode,
  },
  p2: {
    create: (o) => newPracticeWorld(opt<PracticeOptions>(o)),
    dispatch: (w, c) => void dispatchMut(w as World, c as never, CTX),
    step: (w) => stepMut(w as World, CTX),
    sanitize: (w) => sanitizeOnResume2(w as World),
    latch: (w, nb) => void stageEvidence(w as World, nb as NotebookState),
    evaluate: (w, s) => evaluate(w as World, s.notebook as NotebookState, { ppeConfirmed: s.ppe, mode: s.mode }),
    fixed: (w) => ({ seed: w.seed, params: w.params, initialTotals: (w as World).initialTotals, reagentInitial: (w as World).reagentInitial }),
    conserved: () => ({}),
    mode: (o) => opt<PracticeOptions>(o).mode,
  },
  p3: {
    create: (o) => newPractice3World(opt<Practice3Options>(o)),
    dispatch: (w, c) => void dispatchFlame(w as FlameWorld, c as never, CTX3),
    step: (w) => stepFlame(w as FlameWorld, CTX3),
    sanitize: (w) => void sanitizeOnResume3(w as FlameWorld),
    latch: (w, nb) => void p3StageEvidence(w as FlameWorld, nb as P3Notebook),
    evaluate: (w, s) => evaluateP3(w as FlameWorld, s.notebook as P3Notebook, { ppeConfirmed: (w as FlameWorld).ppe }),
    fixed: (w) => ({ seed: w.seed, params: w.params, unknown: (w as FlameWorld).unknown }),
    conserved: () => ({}),
    mode: (o) => opt<Practice3Options>(o).mode,
  },
  p4: {
    create: (o) => newPractice4World(opt<Practice4Options>(o)),
    dispatch: (w, c) => void dispatchReaction(w as P4World, c as never, contextFor(w as P4World)),
    step: (w) => stepReaction(w as P4World, contextFor(w as P4World)),
    sanitize: (w) => void sanitizeOnResume4(w as P4World),
    latch: (w, nb) => void p4StageEvidence(w as P4World, nb as P4Notebook),
    evaluate: (w, s) => evaluateP4(w as P4World, s.notebook as P4Notebook, { ppeConfirmed: (w as P4World).ppe }),
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as P4World).scenarios }),
    conserved: (w) => globalTotals(w as P4World, contextFor(w as P4World)),
    mode: (o) => opt<Practice4Options>(o).mode,
  },
  p5: {
    create: (o) => newPractice5World(opt<Practice5Options>(o)),
    dispatch: (w, c) => void dispatchStoich(w as P5World, c as never, CTX5),
    step: (w) => stepStoich(w as P5World, CTX5),
    sanitize: (w) => void sanitizeOnResume5(w as P5World),
    latch: (w, nb) => void p5StageEvidence(w as P5World, nb as P5Notebook),
    evaluate: (w, s) => evaluateP5(w as P5World, s.notebook as P5Notebook),
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as P5World).scenarios, initialElements: (w as P5World).initialElements }),
    conserved: (w) => elementTotals(w as P5World),
    mode: (o) => opt<Practice5Options>(o).mode,
  },
  p6: {
    create: (o) => newPractice6World(opt<Practice6Options>(o)),
    dispatch: (w, c) => void dispatchCalor(w as P6World, c as never),
    step: (w) => stepCalor(w as P6World),
    sanitize: (w) => void sanitizeOnResume6(w as P6World),
    latch: (w, nb) => void p6StageEvidence(w as P6World, nb as P6Notebook),
    evaluate: (w, s) => evaluateP6(w as P6World, s.notebook as P6Notebook),
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as P6World).scenarios, initialWaterG: (w as P6World).initialWaterG, initialMetalG: (w as P6World).initialMetalG }),
    conserved: () => ({}),
    mode: (o) => opt<Practice6Options>(o).mode,
  },
  p8: {
    create: (o) => newPractice08World(opt<Practice08Options>(o)),
    dispatch: (w, c) => void dispatchP08(w as P08World, c as never),
    step: (w) => stepP08World(w as P08World),
    sanitize: (w) => sanitizeOnResume08(w as P08World),
    latch: (w, nb) => void p08StageEvidence(w as P08World, nb as P08Notebook),
    evaluate: (w, s) => evaluateP08(w as P08World, s.notebook as P08Notebook),
    // La ruta es inmutable dentro del intento (§17.2).
    fixed: (w) => ({ seed: w.seed, params: w.params, route: (w as P08World).route, scenarios: (w as P08World).scenarios, initialElements: (w as P08World).initialElements }),
    conserved: (w) => conservedTotals08(w as P08World),
    mode: (o) => opt<Practice08Options>(o).mode,
  },
  p9: {
    create: (o) => newPractice09World(opt<Practice09Options>(o)),
    dispatch: (w, c) => void dispatchP09(w as P09World, c as never),
    step: (w) => stepP09World(w as P09World),
    sanitize: (w) => sanitizeOnResume09(w as P09World),
    latch: (w, nb) => void p09StageEvidence(w as P09World, nb as P09Notebook),
    evaluate: (w, s) => evaluateP09(w as P09World, s.notebook as P09Notebook),
    // La composición de la incógnita se fija con el escenario antes de la semilla (§7) y no puede cambiar.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as P09World).scenarios, unknown: (w as P09World).unknown, initialElements: (w as P09World).initialElements }),
    conserved: (w) => conservedTotals09(w as P09World),
    mode: (o) => opt<Practice09Options>(o).mode,
  },
  p10: {
    create: (o) => newPractice10World(opt<Practice10Options>(o)),
    dispatch: (w, c) => void dispatchGas(w as P10World, c as never),
    step: (w) => stepGasWorld(w as P10World),
    sanitize: (w) => sanitizeOnResume10(w as P10World),
    latch: (w, nb) => void p10StageEvidence(w as P10World, nb as P10Notebook),
    evaluate: (w, s) => evaluateP10(w as P10World, s.notebook as P10Notebook),
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as P10World).scenarios, initialElements: (w as P10World).initialElements }),
    conserved: (w) => gasElements(w as P10World),
    mode: (o) => opt<Practice10Options>(o).mode,
  },
  b01: {
    create: (o) => newPracticeB01World(opt<PracticeB01Options>(o)),
    dispatch: (w, c) => void dispatchB01(w as OpticalWorld, c as never),
    step: (w) => stepB01World(w as OpticalWorld),
    sanitize: (w) => sanitizeOnResumeB01(w as OpticalWorld),
    latch: (w, nb) => void b01StageEvidence(w as OpticalWorld, nb as B01Notebook),
    evaluate: (w, s) => evaluateB01(w as OpticalWorld, s.notebook as B01Notebook),
    // La asignación de activos (manifiestos versionados) se congela con el intento (§4.3).
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as OpticalWorld).scenarios, assignment: (w as OpticalWorld).assignment }),
    conserved: (w) => conservedB01(w as OpticalWorld),
    mode: (o) => opt<PracticeB01Options>(o).mode,
  },
  b02: {
    create: (o) => newPracticeB02World(opt<PracticeB02Options>(o)),
    dispatch: (w, c) => void dispatchCell(w as CellWorld, c as never),
    step: (w) => stepCellWorld(w as CellWorld),
    sanitize: (w) => sanitizeOnResumeB02(w as CellWorld),
    latch: (w, nb) => void b02StageEvidence(w as CellWorld, nb as B02Notebook),
    evaluate: (w, s) => evaluateB02(w as CellWorld, s.notebook as B02Notebook),
    // Asignación de activos, muestras asignadas, rutas opcionales y recursos docentes o faltantes: congelados con el intento.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as CellWorld).scenarios, assignment: (w as CellWorld).assignment, cellAssignment: { assigned: (w as CellWorld).cell.assigned, routes: (w as CellWorld).cell.routes, assetOverride: (w as CellWorld).cell.assetOverride, missingAssets: (w as CellWorld).cell.missingAssets } }),
    conserved: (w) => conservedCell(w as CellWorld),
    mode: (o) => opt<PracticeB02Options>(o).mode,
  },
  b03: {
    conservedTol: 1e-3,
    create: (o) => newPracticeB03World(opt<PracticeB03Options>(o)),
    dispatch: (w, c) => void dispatchPerm(w as PermWorld, c as never),
    step: (w) => stepPermWorld(w as PermWorld),
    sanitize: (w) => sanitizeOnResumeB03(w as PermWorld),
    latch: (w, nb) => void b03StageEvidence(w as PermWorld, nb as B03Notebook),
    evaluate: (w, s) => evaluateB03(w as PermWorld, s.notebook as B03Notebook),
    // Además de lo de B02: membrana y frascos asignados, y la concentración salina del intento.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as PermWorld).scenarios, assignment: (w as PermWorld).assignment, cellAssignment: { missingAssets: (w as PermWorld).cell.missingAssets }, permAssigned: (w as PermWorld).perm.assigned, saltMmolMl: (w as PermWorld).perm.saltMmolMl }),
    conserved: (w) => conservedPerm(w as PermWorld),
    mode: (o) => opt<PracticeB03Options>(o).mode,
  },
  b04: {
    conservedTol: 1e-3,
    create: (o) => newPracticeB04World(opt<PracticeB04Options>(o)),
    dispatch: (w, c) => void dispatchBio(w as BioWorld, c as never),
    step: (w) => stepBioWorld(w as BioWorld),
    sanitize: (w) => sanitizeOnResumeB04(w as BioWorld),
    latch: (w, nb) => void b04StageEvidence(w as BioWorld, nb as B04Notebook),
    evaluate: (w, s) => evaluateB04(w as BioWorld, s.notebook as B04Notebook),
    // Además de lo de B02: lotes asignados (composición sembrada), módulo ADH y el inventario inicial del balance.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as BioWorld).scenarios, assignment: (w as BioWorld).assignment, cellAssignment: { missingAssets: (w as BioWorld).cell.missingAssets }, lots: (w as BioWorld).bio.lots, adh: (w as BioWorld).bio.adhEnabled, initial: (w as BioWorld).bio.initial }),
    conserved: (w) => conservedBio(w as BioWorld),
    mode: (o) => opt<PracticeB04Options>(o).mode,
  },
  b05: {
    create: (o) => newPracticeB05World(opt<PracticeB05Options>(o)),
    dispatch: (w, c) => void dispatchEnz(w as EnzWorld, c as never),
    step: (w) => stepEnzWorld(w as EnzWorld),
    sanitize: (w) => sanitizeOnResumeB05(w as EnzWorld),
    latch: (w, nb) => void b05StageEvidence(w as EnzWorld, nb as B05Notebook),
    evaluate: (w, s) => evaluateB05(w as EnzWorld, s.notebook as B05Notebook),
    // Además de lo de B02: escenarios enzimáticos, módulo ADH y el inventario inicial del balance (ledger).
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as EnzWorld).scenarios, assignment: (w as EnzWorld).assignment, cellAssignment: { missingAssets: (w as EnzWorld).cell.missingAssets }, adh: (w as EnzWorld).enz.adhEnabled, initial: (w as EnzWorld).enz.initial }),
    conserved: (w) => conservedEnz(w as EnzWorld),
    mode: (o) => opt<PracticeB05Options>(o).mode,
  },
  b06: {
    create: (o) => newPracticeB06World(opt<PracticeB06Options>(o)),
    dispatch: (w, c) => void dispatchDiv(w as DivWorld, c as never),
    step: (w) => stepDivWorld(w as DivWorld),
    sanitize: (w) => sanitizeOnResumeB06(w as DivWorld),
    latch: (w, nb) => void b06StageEvidence(w as DivWorld, nb as B06Notebook),
    evaluate: (w, s) => evaluateB06(w as DivWorld, s.notebook as B06Notebook),
    // Además de lo de B02: módulo de inmersión, escala certificada, láminas rotas y los inventarios de aceite y Wright.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as DivWorld).scenarios, assignment: (w as DivWorld).assignment, cellAssignment: { assigned: (w as DivWorld).cell.assigned, assetOverride: (w as DivWorld).cell.assetOverride, missingAssets: (w as DivWorld).cell.missingAssets, variants: (w as DivWorld).cell.variants }, div: { immersion: (w as DivWorld).div.immersion, scale: (w as DivWorld).div.scale, brokenSlides: (w as DivWorld).div.brokenSlides, brokenFixed: (w as DivWorld).div.brokenFixed, ledger: { oil: (w as DivWorld).div.ledger.oil.initialMl, wri: (w as DivWorld).div.ledger.wri.initialMl, buf: (w as DivWorld).div.ledger.buf.initialMl } } }),
    conserved: (w) => conservedDiv(w as DivWorld),
    mode: (o) => opt<PracticeB06Options>(o).mode,
  },
  b07: {
    create: (o) => newPracticeB07World(opt<PracticeB07Options>(o)),
    dispatch: (w, c) => void dispatchMicro(w as MicroWorld, c as never),
    step: (w) => stepMicroWorld(w as MicroWorld),
    sanitize: (w) => sanitizeOnResumeB07(w as MicroWorld),
    latch: (w, nb) => void b07StageEvidence(w as MicroWorld, nb as B07Notebook),
    evaluate: (w, s) => evaluateB07(w as MicroWorld, s.notebook as B07Notebook),
    // Además de lo de B06: disposición de placas, disponibilidad de escala, inventario de tinción y recursos autorizados.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as MicroWorld).scenarios, assignment: (w as MicroWorld).assignment, immersion: (w as MicroWorld).div.immersion, micro: { plates: (w as MicroWorld).micro.plates, scaleAvailable: (w as MicroWorld).micro.scaleAvailable, assetScope: (w as MicroWorld).micro.assetScope, ledger: Object.fromEntries(Object.entries((w as MicroWorld).micro.ledger).map(([k, v]) => [k, v.initialMl])) } }),
    conserved: (w) => conservedMicro(w as MicroWorld),
    mode: (o) => opt<PracticeB07Options>(o).mode,
  },
  b08: {
    create: (o) => newPracticeB08World(opt<PracticeB08Options>(o)),
    dispatch: (w, c) => void dispatchPhoto(w as PhotoWorld, c as never),
    step: (w) => stepPhotoWorld(w as PhotoWorld),
    sanitize: (w) => sanitizeOnResumeB08(w as PhotoWorld),
    latch: (w, nb) => void b08StageEvidence(w as PhotoWorld, nb as B08Notebook),
    evaluate: (w, s) => evaluateB08(w as PhotoWorld, s.notebook as B08Notebook),
    // Además de lo de B06: módulos asignados, ramas, cinética y radio certificado.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as PhotoWorld).scenarios, assignment: (w as PhotoWorld).assignment, photo: { modules: (w as PhotoWorld).photo.modules, sprigs: (w as PhotoWorld).photo.sprigs, rateFactor: (w as PhotoWorld).photo.rateFactor, radiusCertified: (w as PhotoWorld).photo.radiusCertified, assetScope: (w as PhotoWorld).photo.assetScope } }),
    conserved: (w) => conservedPhoto(w as PhotoWorld),
    mode: (o) => opt<PracticeB08Options>(o).mode,
  },
  b09: {
    create: (o) => newPracticeB09World(opt<PracticeB09Options>(o)),
    dispatch: (w, c) => void dispatchPlant(w as PlantWorld, c as never),
    step: (w) => stepPlantWorld(w as PlantWorld),
    sanitize: (w) => sanitizeOnResumeB09(w as PlantWorld),
    latch: (w, nb) => void b09StageEvidence(w as PlantWorld, nb as B09Notebook),
    evaluate: (w, s) => evaluateB09(w as PlantWorld, s.notebook as B09Notebook),
    // Lo inmutable del intento: rutas, láminas exigidas y escala (cortes, rótulos y áreas cambian con el trabajo).
    fixed: (w) => {
      const p = w as PlantWorld;
      return { seed: w.seed, params: w.params, scenarios: p.scenarios, assignment: p.assignment, plant: { wiesnerAssigned: p.plant.wiesnerAssigned, stereoRequired: p.plant.stereoRequired, requiredSlides: p.plant.requiredSlides, mislabeled: p.plant.mislabeled, assetScope: p.plant.assetScope }, scale: p.div.scale };
    },
    conserved: (w) => conservedPlant(w as PlantWorld),
    mode: (o) => opt<PracticeB09Options>(o).mode,
  },
  b10: {
    create: (o) => newPracticeB10World(opt<PracticeB10Options>(o)),
    dispatch: (w, c) => void dispatchAnimal(w as AnimalWorld, c as never),
    step: (w) => stepAnimalWorld(w as AnimalWorld),
    sanitize: (w) => sanitizeOnResumeB10(w as AnimalWorld),
    latch: (w, nb) => void b10StageEvidence(w as AnimalWorld, nb as B10Notebook),
    evaluate: (w, s) => evaluateB10(w as AnimalWorld, s.notebook as B10Notebook),
    // Lo inmutable del intento: rutas, láminas exigidas y escala (cortes, rótulos y áreas cambian con el trabajo).
    fixed: (w) => {
      const p = w as AnimalWorld;
      return { seed: w.seed, params: w.params, scenarios: p.scenarios, assignment: p.assignment, animal: { modules: p.animal.modules, requiredSlides: p.animal.requiredSlides, requiredModels: p.animal.requiredModels, requiredTracks: p.animal.requiredTracks, stereoRequired: p.animal.stereoRequired, faultyModel: p.animal.faultyModel, assetScope: p.animal.assetScope, neutralNames: p.animal.neutralNames }, scale: p.div.scale };
    },
    conserved: (w) => conservedAnimal(w as AnimalWorld),
    mode: (o) => opt<PracticeB10Options>(o).mode,
  },
  f101: {
    create: (o) => newPracticeF101World(opt<PracticeF101Options>(o)),
    dispatch: (w, c) => void dispatchF101(w as F101World, c as never),
    step: (w) => stepF101World(w as F101World),
    sanitize: (w) => sanitizeOnResumeF101(w as F101World),
    latch: (w, nb) => void f101StageEvidence(w as F101World, nb as F101Notebook),
    evaluate: (w, s) => evaluateF101(w as F101World, s.notebook as F101Notebook),
    // Lo inmutable del intento: semilla, parámetros (fricciones, sesgos de cero), escenarios y totales iniciales.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F101World).scenarios, initialTotals: (w as F101World).initialTotals }),
    conserved: (w) => conservedF101(w as F101World),
    mode: (o) => opt<PracticeF101Options>(o).mode,
  },
  f102: {
    create: (o) => newPracticeF102World(opt<PracticeF102Options>(o)),
    dispatch: (w, c) => void dispatchF102(w as F102World, c as never),
    step: (w) => stepF102World(w as F102World),
    sanitize: (w) => sanitizeOnResumeF102(w as F102World),
    latch: (w, nb) => void f102StageEvidence(w as F102World, nb as F102Notebook),
    evaluate: (w, s) => evaluateF102(w as F102World, s.notebook as F102Notebook),
    // Lo inmutable del intento: semilla, parámetros (rozamientos, inercia de la polea, retardo del imán) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F102World).scenarios, initialTotals: (w as F102World).initialTotals }),
    conserved: (w) => conservedTotalsF102(w as F102World),
    mode: (o) => opt<PracticeF102Options>(o).mode,
  },
  f103: {
    create: (o) => newPracticeF103World(opt<PracticeF103Options>(o)),
    dispatch: (w, c) => void dispatchF103(w as F103World, c as never),
    step: (w) => stepF103World(w as F103World),
    sanitize: (w) => sanitizeOnResumeF103(w as F103World),
    latch: (w, nb) => void f103StageEvidence(w as F103World, nb as F103Notebook),
    evaluate: (w, s) => evaluateF103(w as F103World, s.notebook as F103Notebook),
    // Lo inmutable del intento: semilla, parámetros (resorte, arrastre, sesgo del transportador, viento) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F103World).scenarios, initialTotals: (w as F103World).initialTotals }),
    conserved: (w) => conservedTotalsF103(w as F103World),
    mode: (o) => opt<PracticeF103Options>(o).mode,
  },
  f04: {
    create: (o) => newPracticeF04World(opt<PracticeF04Options>(o)),
    dispatch: (w, c) => void dispatchF04(w as F04World, c as never),
    step: (w) => stepF04World(w as F04World),
    sanitize: (w) => sanitizeOnResumeF04(w as F04World),
    latch: (w, nb) => void f04StageEvidence(w as F04World, nb as F04Notebook),
    evaluate: (w, s) => evaluateF04(w as F04World, s.notebook as F04Notebook),
    // Lo inmutable del intento: semilla, parámetros (masas, polea, roces, sensores) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F04World).scenarios, initialTotals: (w as F04World).initialTotals }),
    conserved: (w) => conservedTotalsF04(w as F04World),
    mode: (o) => opt<PracticeF04Options>(o).mode,
  },
  f05: {
    create: (o) => newPracticeF05World(opt<PracticeF05Options>(o)),
    dispatch: (w, c) => void dispatchF05(w as F05World, c as never),
    step: (w) => stepF05World(w as F05World),
    sanitize: (w) => sanitizeOnResumeF05(w as F05World),
    latch: (w, nb) => void f05StageEvidence(w as F05World, nb as F05Notebook),
    evaluate: (w, s) => evaluateF05(w as F05World, s.notebook as F05Notebook),
    // Lo inmutable del intento: semilla, parámetros (masas, coeficientes, resorte, sensores) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F05World).scenarios, initialTotals: (w as F05World).initialTotals }),
    conserved: (w) => conservedTotalsF05(w as F05World),
    mode: (o) => opt<PracticeF05Options>(o).mode,
  },
  f06: {
    create: (o) => newPracticeF06World(opt<PracticeF06Options>(o)),
    dispatch: (w, c) => void dispatchF06(w as F06World, c as never),
    step: (w) => stepF06World(w as F06World),
    sanitize: (w) => sanitizeOnResumeF06(w as F06World),
    latch: (w, nb) => void f06StageEvidence(w as F06World, nb as F06Notebook),
    evaluate: (w, s) => evaluateF06(w as F06World, s.notebook as F06Notebook),
    // Lo inmutable del intento: semilla, parámetros (resorte, masas, riel, péndulo, sensores) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F06World).scenarios, initialTotals: (w as F06World).initialTotals }),
    conserved: (w) => conservedTotalsF06(w as F06World),
    mode: (o) => opt<PracticeF06Options>(o).mode,
  },
  f07: {
    create: (o) => newPracticeF07World(opt<PracticeF07Options>(o)),
    dispatch: (w, c) => void dispatchF07(w as F07World, c as never),
    step: (w) => stepF07World(w as F07World),
    sanitize: (w) => sanitizeOnResumeF07(w as F07World),
    latch: (w, nb) => void f07StageEvidence(w as F07World, nb as F07Notebook),
    evaluate: (w, s) => evaluateF07(w as F07World, s.notebook as F07Notebook),
    // Lo inmutable del intento: semilla, parámetros (masas, lanzadores, paragolpes, riel, sensores) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F07World).scenarios, initialTotals: (w as F07World).initialTotals }),
    conserved: (w) => conservedTotalsF07(w as F07World),
    mode: (o) => opt<PracticeF07Options>(o).mode,
  },
  f08: {
    create: (o) => newPracticeF08World(opt<PracticeF08Options>(o)),
    dispatch: (w, c) => void dispatchF08(w as F08World, c as never),
    step: (w) => stepF08World(w as F08World),
    sanitize: (w) => sanitizeOnResumeF08(w as F08World),
    latch: (w, nb) => void f08StageEvidence(w as F08World, nb as F08Notebook),
    evaluate: (w, s) => evaluateF08(w as F08World, s.notebook as F08Notebook),
    // Lo inmutable del intento: semilla, parámetros (sólidos, tambor, masas, roce, sensores) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F08World).scenarios, initialTotals: (w as F08World).initialTotals }),
    conserved: (w) => conservedTotalsF08(w as F08World),
    mode: (o) => opt<PracticeF08Options>(o).mode,
  },
  f09: {
    create: (o) => newPracticeF09World(opt<PracticeF09Options>(o)),
    dispatch: (w, c) => void dispatchF09(w as F09World, c as never),
    step: (w) => stepF09World(w as F09World),
    sanitize: (w) => sanitizeOnResumeF09(w as F09World),
    latch: (w, nb) => void f09StageEvidence(w as F09World, nb as F09Notebook),
    evaluate: (w, s) => evaluateF09(w as F09World, s.notebook as F09Notebook),
    // Lo inmutable del intento: semilla, parámetros (mesa, masas, tambor, motor, roce, sensores) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F09World).scenarios, initialTotals: (w as F09World).initialTotals }),
    conserved: (w) => conservedTotalsF09(w as F09World),
    mode: (o) => opt<PracticeF09Options>(o).mode,
  },
  f10: {
    create: (o) => newPracticeF10World(opt<PracticeF10Options>(o)),
    dispatch: (w, c) => void dispatchF10(w as F10World, c as never),
    step: (w) => stepF10World(w as F10World),
    sanitize: (w) => sanitizeOnResumeF10(w as F10World),
    latch: (w, nb) => void f10StageEvidence(w as F10World, nb as F10Notebook),
    evaluate: (w, s) => evaluateF10(w as F10World, s.notebook as F10Notebook),
    // Lo inmutable del intento: semilla, parámetros (viga, apoyos, carga, probetas, prensa, sensores) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F10World).scenarios, initialTotals: (w as F10World).initialTotals }),
    conserved: (w) => conservedTotalsF10(w as F10World),
    mode: (o) => opt<PracticeF10Options>(o).mode,
  },
  f11: {
    create: (o) => newPracticeF11World(opt<PracticeF11Options>(o)),
    dispatch: (w, c) => void dispatchF11(w as F11World, c as never),
    step: (w) => stepF11World(w as F11World),
    sanitize: (w) => sanitizeOnResumeF11(w as F11World),
    latch: (w, nb) => void f11StageEvidence(w as F11World, nb as F11Notebook),
    evaluate: (w, s) => evaluateF11(w as F11World, s.notebook as F11Notebook),
    // Lo inmutable del intento: semilla, parámetros (líquidos, tanque, sonda, objetos, balanza, sensores) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F11World).scenarios, initialTotals: (w as F11World).initialTotals }),
    conserved: (w) => conservedTotalsF11(w as F11World),
    mode: (o) => opt<PracticeF11Options>(o).mode,
  },
  f12: {
    create: (o) => newPracticeF12World(opt<PracticeF12Options>(o)),
    dispatch: (w, c) => void dispatchF12(w as F12World, c as never),
    step: (w) => stepF12World(w as F12World),
    sanitize: (w) => sanitizeOnResumeF12(w as F12World),
    latch: (w, nb) => void f12StageEvidence(w as F12World, nb as F12Notebook),
    evaluate: (w, s) => evaluateF12(w as F12World, s.notebook as F12Notebook),
    // Lo inmutable del intento: semilla, parámetros (circuito, bomba, Venturi, sensores, caudalímetro) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F12World).scenarios, initialTotals: (w as F12World).initialTotals }),
    conserved: (w) => conservedTotalsF12(w as F12World),
    mode: (o) => opt<PracticeF12Options>(o).mode,
  },
  f13: {
    create: (o) => newPracticeF13World(opt<PracticeF13Options>(o)),
    dispatch: (w, c) => void dispatchF13(w as F13World, c as never),
    step: (w) => stepF13World(w as F13World),
    sanitize: (w) => sanitizeOnResumeF13(w as F13World),
    latch: (w, nb) => void f13StageEvidence(w as F13World, nb as F13Notebook),
    evaluate: (w, s) => evaluateF13(w as F13World, s.notebook as F13Notebook),
    // Lo inmutable del intento: semilla, parámetros (resorte, masas, péndulo, sensores, balanza) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F13World).scenarios, initialTotals: (w as F13World).initialTotals }),
    conserved: (w) => conservedTotalsF13(w as F13World),
    mode: (o) => opt<PracticeF13Options>(o).mode,
  },
  f14: {
    create: (o) => newPracticeF14World(opt<PracticeF14Options>(o)),
    dispatch: (w, c) => void dispatchF14(w as F14World, c as never),
    step: (w) => stepF14World(w as F14World),
    sanitize: (w) => sanitizeOnResumeF14(w as F14World),
    latch: (w, nb) => void f14StageEvidence(w as F14World, nb as F14Notebook),
    evaluate: (w, s) => evaluateF14(w as F14World, s.notebook as F14Notebook),
    // Lo inmutable del intento: semilla, parámetros (resorte, carro, émbolo, motor, sensores) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F14World).scenarios, initialTotals: (w as F14World).initialTotals }),
    conserved: (w) => conservedTotalsF14(w as F14World),
    mode: (o) => opt<PracticeF14Options>(o).mode,
  },
  f15: {
    create: (o) => newPracticeF15World(opt<PracticeF15Options>(o)),
    dispatch: (w, c) => void dispatchF15(w as F15World, c as never),
    step: (w) => stepF15World(w as F15World),
    sanitize: (w) => sanitizeOnResumeF15(w as F15World),
    latch: (w, nb) => void f15StageEvidence(w as F15World, nb as F15Notebook),
    evaluate: (w, s) => evaluateF15(w as F15World, s.notebook as F15Notebook),
    // Lo inmutable del intento: semilla, parámetros (cuerdas, sensores, tubo, diapasones) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F15World).scenarios, initialTotals: (w as F15World).initialTotals }),
    conserved: (w) => conservedTotalsF15(w as F15World),
    mode: (o) => opt<PracticeF15Options>(o).mode,
  },  f16: {
    create: (o) => newPracticeF16World(opt<PracticeF16Options>(o)),
    dispatch: (w, c) => void dispatchF16(w as F16World, c as never),
    step: (w) => stepF16World(w as F16World),
    sanitize: (w) => sanitizeOnResumeF16(w as F16World),
    latch: (w, nb) => void f16StageEvidence(w as F16World, nb as F16Notebook),
    evaluate: (w, s) => evaluateF16(w as F16World, s.notebook as F16Notebook),
    // Lo inmutable del intento: semilla, parámetros (bloques, vaso, baño, sondas, barras, fuente) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F16World).scenarios, initialTotals: (w as F16World).initialTotals }),
    conserved: (w) => conservedTotalsF16(w as F16World),
    mode: (o) => opt<PracticeF16Options>(o).mode,
  },
  f17: {
    create: (o) => newPracticeF17World(opt<PracticeF17Options>(o)),
    dispatch: (w, c) => void dispatchF17(w as F17World, c as never),
    step: (w) => stepF17World(w as F17World),
    sanitize: (w) => sanitizeOnResumeF17(w as F17World),
    latch: (w, nb) => void f17StageEvidence(w as F17World, nb as F17Notebook),
    evaluate: (w, s) => evaluateF17(w as F17World, s.notebook as F17Notebook),
    // Lo inmutable del intento: semilla, parámetros (cargas, sensores, papel) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F17World).scenarios, initialTotals: (w as F17World).initialTotals }),
    conserved: (w) => conservedTotalsF17(w as F17World),
    mode: (o) => opt<PracticeF17Options>(o).mode,
  },
  f18: {
    create: (o) => newPracticeF18World(opt<PracticeF18Options>(o)),
    dispatch: (w, c) => void dispatchF18(w as F18World, c as never),
    step: (w) => stepF18World(w as F18World),
    sanitize: (w) => sanitizeOnResumeF18(w as F18World),
    latch: (w, nb) => void f18StageEvidence(w as F18World, nb as F18Notebook),
    evaluate: (w, s) => evaluateF18(w as F18World, s.notebook as F18Notebook),
    // Lo inmutable del intento: semilla, parámetros (componentes, instrumentos, placas) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F18World).scenarios, initialTotals: (w as F18World).initialTotals }),
    conserved: (w) => conservedTotalsF18(w as F18World),
    mode: (o) => opt<PracticeF18Options>(o).mode,
  },
  f19: {
    create: (o) => newPracticeF19World(opt<PracticeF19Options>(o)),
    dispatch: (w, c) => void dispatchF19(w as F19World, c as never),
    step: (w) => stepF19World(w as F19World),
    sanitize: (w) => sanitizeOnResumeF19(w as F19World),
    latch: (w, nb) => void f19StageEvidence(w as F19World, nb as F19Notebook),
    evaluate: (w, s) => evaluateF19(w as F19World, s.notebook as F19Notebook),
    // Lo inmutable del intento: semilla, parámetros (componentes, fuente, multímetros, termopar) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F19World).scenarios, initialTotals: (w as F19World).initialTotals }),
    conserved: (w) => conservedTotalsF19(w as F19World),
    mode: (o) => opt<PracticeF19Options>(o).mode,
  },
  f20: {
    create: (o) => newPracticeF20World(opt<PracticeF20Options>(o)),
    dispatch: (w, c) => void dispatchF20(w as F20World, c as never),
    step: (w) => stepF20World(w as F20World),
    sanitize: (w) => sanitizeOnResumeF20(w as F20World),
    latch: (w, nb) => void f20StageEvidence(w as F20World, nb as F20Notebook),
    evaluate: (w, s) => evaluateF20(w as F20World, s.notebook as F20Notebook),
    // Lo inmutable del intento: semilla, parámetros (cuerdas, sensores, tubo, diapasones) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F20World).scenarios, initialTotals: (w as F20World).initialTotals }),
    conserved: (w) => conservedTotalsF20(w as F20World),
    mode: (o) => opt<PracticeF20Options>(o).mode,
  },
  f21: {
    create: (o) => newPracticeF21World(opt<PracticeF21Options>(o)),
    dispatch: (w, c) => void dispatchF21(w as F21World, c as never),
    step: (w) => stepF21World(w as F21World),
    sanitize: (w) => sanitizeOnResumeF21(w as F21World),
    latch: (w, nb) => void f21StageEvidence(w as F21World, nb as F21Notebook),
    evaluate: (w, s) => evaluateF21(w as F21World, s.notebook as F21Notebook),
    // Lo inmutable del intento: semilla, parámetros (sitio, imán, sondas, bobina, fuente) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F21World).scenarios, initialTotals: (w as F21World).initialTotals }),
    conserved: (w) => conservedTotalsF21(w as F21World),
    mode: (o) => opt<PracticeF21Options>(o).mode,
  },
  f22: {
    create: (o) => newPracticeF22World(opt<PracticeF22Options>(o)),
    dispatch: (w, c) => void dispatchF22(w as F22World, c as never),
    step: (w) => stepF22World(w as F22World),
    sanitize: (w) => sanitizeOnResumeF22(w as F22World),
    latch: (w, nb) => void f22StageEvidence(w as F22World, nb as F22Notebook),
    evaluate: (w, s) => evaluateF22(w as F22World, s.notebook as F22Notebook),
    // Lo inmutable del intento: semilla, parámetros (imán, balanza, fuente, sondas, espira) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F22World).scenarios, initialTotals: (w as F22World).initialTotals }),
    conserved: (w) => conservedTotalsF22(w as F22World),
    mode: (o) => opt<PracticeF22Options>(o).mode,
  },
  f23: {
    create: (o) => newPracticeF23World(opt<PracticeF23Options>(o)),
    dispatch: (w, c) => void dispatchF23(w as F23World, c as never),
    step: (w) => stepF23World(w as F23World),
    sanitize: (w) => sanitizeOnResumeF23(w as F23World),
    latch: (w, nb) => void f23StageEvidence(w as F23World, nb as F23Notebook),
    evaluate: (w, s) => evaluateF23(w as F23World, s.notebook as F23Notebook),
    // Lo inmutable del intento: semilla, parámetros (imán, carro, bobinas, registrador) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F23World).scenarios, initialTotals: (w as F23World).initialTotals }),
    conserved: (w) => conservedTotalsF23(w as F23World),
    mode: (o) => opt<PracticeF23Options>(o).mode,
  },
  f24: {
    create: (o) => newPracticeF24World(opt<PracticeF24Options>(o)),
    dispatch: (w, c) => void dispatchF24(w as F24World, c as never),
    step: (w) => stepF24World(w as F24World),
    sanitize: (w) => sanitizeOnResumeF24(w as F24World),
    latch: (w, nb) => void f24StageEvidence(w as F24World, nb as F24Notebook),
    evaluate: (w, s) => evaluateF24(w as F24World, s.notebook as F24Notebook),
    // Lo inmutable del intento: semilla, parámetros (campo, rotores, rozamientos, instrumentos) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F24World).scenarios, initialTotals: (w as F24World).initialTotals }),
    conserved: (w) => conservedTotalsF24(w as F24World),
    mode: (o) => opt<PracticeF24Options>(o).mode,
  },
  f25: {
    create: (o) => newPracticeF25World(opt<PracticeF25Options>(o)),
    dispatch: (w, c) => void dispatchF25(w as F25World, c as never),
    step: (w) => stepF25World(w as F25World),
    sanitize: (w) => sanitizeOnResumeF25(w as F25World),
    latch: (w, nb) => void f25StageEvidence(w as F25World, nb as F25Notebook),
    evaluate: (w, s) => evaluateF25(w as F25World, s.notebook as F25Notebook),
    // Lo inmutable del intento: semilla, parámetros (componentes, instrumentos, placas) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F25World).scenarios, initialTotals: (w as F25World).initialTotals }),
    conserved: (w) => conservedTotalsF25(w as F25World),
    mode: (o) => opt<PracticeF25Options>(o).mode,
  },
  f26: {
    create: (o) => newPracticeF26World(opt<PracticeF26Options>(o)),
    dispatch: (w, c) => void dispatchF26(w as F26World, c as never),
    step: (w) => stepF26World(w as F26World),
    sanitize: (w) => sanitizeOnResumeF26(w as F26World),
    latch: (w, nb) => void f26StageEvidence(w as F26World, nb as F26Notebook),
    evaluate: (w, s) => evaluateF26(w as F26World, s.notebook as F26Notebook),
    // Lo inmutable del intento: semilla, parámetros (componentes e instrumentos) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F26World).scenarios, initialTotals: (w as F26World).initialTotals }),
    conserved: (w) => conservedTotalsF26(w as F26World),
    mode: (o) => opt<PracticeF26Options>(o).mode,
  },
  f27: {
    create: (o) => newPracticeF27World(opt<PracticeF27Options>(o)),
    dispatch: (w, c) => void dispatchF27(w as F27World, c as never),
    step: (w) => stepF27World(w as F27World),
    sanitize: (w) => sanitizeOnResumeF27(w as F27World),
    latch: (w, nb) => void f27StageEvidence(w as F27World, nb as F27Notebook),
    evaluate: (w, s) => evaluateF27(w as F27World, s.notebook as F27Notebook),
    // Lo inmutable del intento: semilla, parámetros (módulos, generador, osciloscopio, LCR, multímetro) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F27World).scenarios, initialTotals: (w as F27World).initialTotals }),
    conserved: (w) => conservedTotalsF27(w as F27World),
    mode: (o) => opt<PracticeF27Options>(o).mode,
  },
  f28: {
    create: (o) => newPracticeF28World(opt<PracticeF28Options>(o)),
    dispatch: (w, c) => void dispatchF28(w as F28World, c as never),
    step: (w) => stepF28World(w as F28World),
    sanitize: (w) => sanitizeOnResumeF28(w as F28World),
    latch: (w, nb) => void f28StageEvidence(w as F28World, nb as F28Notebook),
    evaluate: (w, s) => evaluateF28(w as F28World, s.notebook as F28Notebook),
    // Lo inmutable del intento: semilla, parámetros (red, detector, lámparas, luxómetro, polarizadores) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F28World).scenarios, initialTotals: (w as F28World).initialTotals }),
    conserved: (w) => conservedTotalsF28(w as F28World),
    mode: (o) => opt<PracticeF28Options>(o).mode,
  },
  f29: {
    create: (o) => newPracticeF29World(opt<PracticeF29Options>(o)),
    dispatch: (w, c) => void dispatchF29(w as F29World, c as never),
    step: (w) => stepF29World(w as F29World),
    sanitize: (w) => sanitizeOnResumeF29(w as F29World),
    latch: (w, nb) => void f29StageEvidence(w as F29World, nb as F29Notebook),
    evaluate: (w, s) => evaluateF29(w as F29World, s.notebook as F29Notebook),
    // Lo inmutable del intento: semilla, parámetros (bloque, espejos, fotómetro, banco), verdades del lote y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, truth: (w as F29World).truth, scenarios: (w as F29World).scenarios, initialTotals: (w as F29World).initialTotals }),
    conserved: (w) => conservedTotalsF29(w as F29World),
    mode: (o) => opt<PracticeF29Options>(o).mode,
  },
  f30: {
    create: (o) => newPracticeF30World(opt<PracticeF30Options>(o)),
    dispatch: (w, c) => void dispatchF30(w as F30World, c as never),
    step: (w) => stepF30World(w as F30World),
    sanitize: (w) => sanitizeOnResumeF30(w as F30World),
    latch: (w, nb) => void f30StageEvidence(w as F30World, nb as F30Notebook),
    evaluate: (w, s) => evaluateF30(w as F30World, s.notebook as F30Notebook),
    // Lo inmutable del intento: semilla, parámetros (láser, rendijas, diapositiva, fotómetro) y escenarios.
    fixed: (w) => ({ seed: w.seed, params: w.params, scenarios: (w as F30World).scenarios, initialTotals: (w as F30World).initialTotals }),
    conserved: (w) => conservedTotalsF30(w as F30World),
    mode: (o) => opt<PracticeF30Options>(o).mode,
  },
};

export const isGradedLab = (x: unknown): x is GradedLab => isLabId(x);

/** Problemas de plausibilidad que el servidor anota en la entrega (no la rechazan: los revisa el docente). */
export type GradeIssue =
  | 'SEED_MISMATCH'
  | 'FIXED_STATE_CHANGED'
  | 'CLOCK_INCONSISTENT'
  | 'NOT_CONSERVED'
  | 'MODE_MISMATCH'
  | 'CLIENT_SCORE_MISMATCH'
  | 'NO_TAPE';

export interface GradeResult {
  evaluation: Evaluation;
  issues: GradeIssue[];
  /** Tiempo simulado del intento (s), tomado del mundo. */
  durationS: number;
}

/** El intento empezó con la semilla del identificador (`pN-` o `bNN-<semilla base 36>-<marca>`). */
export function seedFromAttemptId(attemptId: string): number | null {
  const m = ATTEMPT_ID_PATTERN.exec(attemptId);
  return m ? parseInt(m[1], 36) : null;
}

/** Igualdad estructural con tolerancia numérica relativa (la serialización JSON puede cambiar −0 por 0). */
export function sameValue(a: unknown, b: unknown, rel = 1e-9): boolean {
  if (typeof a === 'number' && typeof b === 'number') return a === b || Math.abs(a - b) <= rel * Math.max(1, Math.abs(a), Math.abs(b));
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return a === b || (a == null && b == null);
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
  const kb = Object.keys(b).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => sameValue((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], rel));
}

/**
 * Calificación en el servidor: evaluación por rúbrica del estado entregado y comprobaciones de plausibilidad.
 * `options` son las opciones de creación del mundo (cabecera de la cinta); sin ellas solo se evalúa.
 */
export function gradeSnapshot(
  labId: GradedLab,
  snap: AttemptSnapshot,
  ctx: { attemptId: string; options: unknown | null; requiredMode?: string | null; clientScore?: number | null },
): GradeResult {
  const a = ADAPTERS[labId];
  const w = snap.world as WorldBase;
  if (!w || typeof w !== 'object' || typeof w.tick !== 'number' || !w.params || !w.evidence) throw new Error('INVALID_WORLD');
  if (!snap.notebook || typeof snap.notebook !== 'object') throw new Error('INVALID_NOTEBOOK');
  w.events ??= [];
  const issues: GradeIssue[] = [];
  const seed = seedFromAttemptId(ctx.attemptId);
  if (seed === null || seed !== w.seed) issues.push('SEED_MISMATCH');
  if (Math.abs(w.timeS - w.tick * w.params.dtS) > 1e-6 * Math.max(1, w.tick)) issues.push('CLOCK_INCONSISTENT');
  if (ctx.options == null) issues.push('NO_TAPE');
  else {
    const o = ctx.options as { seed?: number };
    if (o.seed !== w.seed) issues.push('SEED_MISMATCH');
    const initial = a.create(ctx.options);
    if (!sameValue(a.fixed(initial), a.fixed(w))) issues.push('FIXED_STATE_CHANGED');
    const c0 = a.conserved(initial);
    const c1 = a.conserved(w);
    for (const k of Object.keys(c0)) {
      if (Math.abs((c1[k] ?? 0) - c0[k]) > (a.conservedTol ?? 1e-9) * Math.max(1, Math.abs(c0[k]))) {
        issues.push('NOT_CONSERVED');
        break;
      }
    }
    if (ctx.requiredMode === 'EVALUATION' && a.mode(ctx.options) !== 'EVALUATION') issues.push('MODE_MISMATCH');
  }
  let evaluation: Evaluation;
  try {
    evaluation = a.evaluate(w, snap);
  } catch {
    throw new Error('INVALID_NOTEBOOK');
  }
  if (!Number.isFinite(evaluation.total)) throw new Error('INVALID_WORLD');
  evaluation = { ...evaluation, total: Math.min(1, Math.max(0, evaluation.total)) };
  if (typeof ctx.clientScore === 'number' && Math.abs(ctx.clientScore - evaluation.total) > 0.005) issues.push('CLIENT_SCORE_MISMATCH');
  return { evaluation, issues: [...new Set(issues)], durationS: w.timeS };
}

export interface ReplayResult {
  /** `OK`: la repetición llega al mismo estado y la misma nota; `MISMATCH`: no coinciden; `FAILED`: no se pudo repetir. */
  status: 'OK' | 'MISMATCH' | 'FAILED';
  /** El estado del mundo repetido es idéntico al entregado (salvo banderas de etapa). */
  exactState: boolean;
  replayScore: number | null;
  /** Componentes de la rúbrica cuya nota difiere (repetición vs. entregado). */
  diffs: Array<{ key: string; replay: number; submitted: number }>;
  steps: number;
  error?: string;
}

function touchesPrototype(v: unknown): boolean {
  if (typeof v === 'string') return v in Object.prototype;
  if (!v || typeof v !== 'object') return false;
  return Object.entries(v).some(([k, x]) => k in Object.prototype || touchesPrototype(x));
}

/** Estado comparable: sin eventos ni banderas de etapa (dependen del ritmo de la interfaz, no de la física). */
function comparable(world: unknown) {
  const w = world as WorldBase;
  const evidence = Object.fromEntries(Object.entries(w.evidence ?? {}).filter(([k]) => !k.startsWith('stage:')));
  return { ...w, events: [], evidence };
}

/** Ritmo con el que la repetición fija las banderas de etapa (la aplicación lo hace cada segundo). */
const LATCH_EVERY_S = 1;

/**
 * Repite la cinta y compara con la entrega. `onProgress` permite al navegador ceder el hilo cada `yieldEvery` pasos
 * (la repetición de una sesión larga tarda unos segundos).
 */
export async function replayTape(
  tape: AttemptTape,
  snap: AttemptSnapshot,
  submitted: Evaluation,
  opts: { yieldEvery?: number; onProgress?: (done: number, total: number) => Promise<void> | void } = {},
): Promise<ReplayResult> {
  const fail = (error: string, steps = 0): ReplayResult => ({ status: 'FAILED', exactState: false, replayScore: null, diffs: [], steps, error });
  if (!isGradedLab(tape.labId) || tape.v !== 1) return fail('UNSUPPORTED_TAPE');
  const a = ADAPTERS[tape.labId];
  const target = snap.world as WorldBase;
  let w: WorldBase;
  try {
    w = a.create(tape.options);
  } catch {
    return fail('BAD_OPTIONS');
  }
  // La cinta la escribe el navegador del estudiante y se repite en el del docente: un id como `__proto__` escribiría en Object.prototype.
  if (tape.entries.some(([, cmd]) => cmd !== RESUME && touchesPrototype(cmd))) return fail('BAD_TAPE');
  const total = target.tick;
  const latchEvery = Math.max(1, Math.round(LATCH_EVERY_S / w.params.dtS));
  const yieldEvery = opts.yieldEvery ?? 4000;
  let steps = 0;
  const advanceTo = async (tick: number) => {
    while (w.tick < tick) {
      a.step(w);
      steps++;
      if (w.tick % latchEvery === 0) a.latch(w, snap.notebook);
      if (steps % yieldEvery === 0) await opts.onProgress?.(w.tick, total);
      // Un mundo que no avanza el reloj no llegaría nunca al tic pedido.
      if (steps > total + 10) throw new Error('TICK_OVERRUN');
    }
  };
  try {
    for (const [tick, cmd] of tape.entries) {
      if (tick < w.tick) return fail('TAPE_OUT_OF_ORDER', steps);
      if (tick > total) return fail('TAPE_PAST_END', steps);
      await advanceTo(tick);
      if (cmd === RESUME) {
        // Reanudar carga el intento desde JSON: claves `undefined`, su orden y -0 cambian, y con ellos el redondeo de lo que se suma después.
        w = JSON.parse(JSON.stringify(w)) as WorldBase;
        a.sanitize(w);
      } else {
        a.dispatch(w, cmd);
        a.latch(w, snap.notebook);
      }
    }
    await advanceTo(total);
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'REPLAY_ERROR', steps);
  }
  a.latch(w, snap.notebook);
  await opts.onProgress?.(total, total);
  // La entrega viajó como JSON: una lectura fuera de rango (NaN) llega como null, y se compara igual para no acusar a quien no hizo nada.
  const replayed = JSON.parse(JSON.stringify(w)) as WorldBase;
  const exactState = sameValue(comparable(replayed), comparable(target), 0);
  // Se evalúa la repetición con la libreta entregada; solo cambia el mundo.
  const ev = a.evaluate(replayed, { ...snap, world: replayed });
  const diffs = submitted.components
    .map((c) => ({ key: c.id, submitted: c.score, replay: ev.components.find((x) => x.id === c.id)?.score ?? 0 }))
    .filter((d) => Math.abs(d.replay - d.submitted) > 0.005);
  const scoreOk = Math.abs(ev.total - submitted.total) <= 0.005;
  return { status: scoreOk && diffs.length === 0 ? 'OK' : 'MISMATCH', exactState, replayScore: ev.total, diffs, steps };
}
