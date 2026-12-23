/** Duplicación, transcripción, procesamiento, traducción y plegamiento: secuencias reales, dirección y conteos comprobables. */
import type { ModelState } from '../atlas-world/types';
import { clamp, cohort, defineModel, flag, hill, num, opt, setStage } from './define';
import { rand } from '../core/rng';

export type Base = 'A' | 'T' | 'G' | 'C' | 'U';
const DNA: Base[] = ['A', 'T', 'G', 'C'];
export const complement = (b: string, rna = false): string => ({ A: rna ? 'U' : 'T', T: 'A', U: 'A', G: 'C', C: 'G' })[b] ?? 'N';
export const complementStrand = (s: string, rna = false) => [...s].map((b) => complement(b, rna)).join('');

/** Código genético estándar (codones de ARNm). */
const AA = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';
const ORDER = 'UCAG';
export const codonToAa = (c: string): string => {
  const i = ORDER.indexOf(c[0]) * 16 + ORDER.indexOf(c[1]) * 4 + ORDER.indexOf(c[2]);
  return AA[i] ?? '?';
};
export const translateSeq = (mrna: string): string => {
  let out = '';
  for (let i = 0; i + 2 < mrna.length; i += 3) {
    const a = codonToAa(mrna.slice(i, i + 3));
    if (a === '*') break;
    out += a;
  }
  return out;
};

const randomDna = (s: { rng: number }, n: number) => Array.from({ length: n }, () => DNA[Math.floor(rand(s) * 4)]).join('');

// ── Duplicación ──────────────────────────────────────────────────────────────────────────────────────────────────────

export const REP = { len: 48, frag: 12, primer: 3 };
/** Fragmento de Okazaki: se sintetiza de `hi` hacia `lo` (5′→3′, alejándose de la horquilla). */
export interface Okazaki { hi: number; lo: number; pos: number; primer: number; lig: boolean }
export interface ReplicationState extends ModelState { seq: string; fork: number; lead: number; frags: Okazaki[]; hold: number; twist: number }
export const replication = defineModel<ReplicationState>({
  id: 'replication', unit: 'ev',
  init: (_p, b) => ({ seq: randomDna(b, REP.len), fork: 0, lead: 0, frags: [], hold: 0, twist: 0 }),
  step(s, dt) {
    s.bt += dt;
    s.hold = Math.max(0, s.hold - dt);
    const mark = (n: number, force = false) => { if (force || s.hold <= 0) { if (n !== s.stage) s.hold = 1.1; setStage(s, n); } };
    const nt = hill(num(s.p, 'nucleotides', 1), 0.25, 2) * 1.06;
    s.fork = Math.min(REP.len, s.fork + dt * 1.7 * num(s.p, 'helicase', 1) * (s.lead > s.fork - 9 ? 1 : 0.15));
    s.twist += dt * 1.7;
    if (s.fork < 4) mark(0);
    const lead = Math.min(Math.max(0, s.fork - 2.5), s.lead + dt * 2.2 * nt);
    if (Math.floor(lead) !== Math.floor(s.lead)) mark(2);
    s.lead = s.fork >= REP.len ? Math.min(REP.len, s.lead + dt * 2.2 * nt) : lead;
    const next = s.frags.length;
    if (next * REP.frag < REP.len && s.fork >= Math.min(REP.len, (next + 1) * REP.frag)) {
      const hi = (next + 1) * REP.frag;
      s.frags.push({ hi, lo: next * REP.frag, pos: hi - REP.primer, primer: REP.primer, lig: false });
      mark(1, true);
    }
    s.frags.forEach((f, i) => {
      if (f.pos > f.lo) {
        f.pos = Math.max(f.lo, f.pos - dt * 1.8 * nt);
        if (f.pos < f.hi - REP.primer - 0.5) mark(3);
        return;
      }
      const prev = s.frags[i - 1];
      if (!prev) return;
      if (prev.primer > 0) {
        prev.primer = Math.max(0, prev.primer - dt * 1.6 * nt);
        mark(4, true);
      } else if (!prev.lig && flag(s.p, 'ligase', true)) {
        prev.lig = true;
        s.hold = 0;
        mark(5, true);
      }
    });
    const lastF = s.frags[s.frags.length - 1];
    if (s.lead >= REP.len && s.frags.length === REP.len / REP.frag && lastF.pos <= lastF.lo && s.frags.slice(0, -1).every((f) => f.primer === 0 && (f.lig || !flag(s.p, 'ligase', true)))) { s.done = true; s.ev++; }
  },
  observe: (s) => ({ forkPos: s.fork, leadingNt: Math.floor(s.lead), laggingNt: Math.floor(s.frags.reduce((a, f) => a + f.hi - f.pos, 0)), okazaki: s.frags.length, nicks: s.frags.filter((f, i) => i < s.frags.length - 1 && !f.lig).length }),
  validate: (s) => (s.lead > s.fork + 1e-9 ? ['LEADING_AHEAD'] : s.frags.some((f) => f.pos < f.lo - 1e-9 || f.pos > f.hi) ? ['FRAGMENT'] : []),
});

// ── Transcripción ────────────────────────────────────────────────────────────────────────────────────────────────────

export const TX = { len: 44, promoter: 6, end: 40 };
export interface TranscriptionState extends ModelState { top: string; pos: number; rna: string; open: number; free: number }
/** Sentido de avance de la polimerasa: lee la hebra molde 3′→5′ y alarga el ARN 5′→3′. La hebra superior va 5′→3′ de izquierda a derecha. */
export const txDirection = (p: ModelState['p']) => (opt(p, 'template', 'lower') === 'lower' ? 1 : -1);
export const transcription = defineModel<TranscriptionState>({
  id: 'transcription', unit: 'ev',
  init: (_p, b) => ({ top: randomDna(b, TX.len), pos: TX.promoter, rna: '', open: 0, free: 0 }),
  step(s, dt) {
    s.bt += dt;
    if (s.stage === 0) { if (s.t > 2.2) setStage(s, 1); return; }
    if (s.stage === 1) { s.open = clamp(s.open + dt * 0.6); if (s.open >= 1) setStage(s, 2); return; }
    if (s.stage === 2) {
      const before = Math.floor(s.pos);
      s.pos = Math.min(TX.end, s.pos + dt * 2 * hill(num(s.p, 'nucleotides', 1), 0.25, 2) * 1.06);
      for (let i = before; i < Math.floor(s.pos); i++) {
        const dir = txDirection(s.p);
        const at = dir > 0 ? i : TX.len - 1 - i;
        const template = dir > 0 ? complement(s.top[at]) : s.top[at];
        s.rna += complement(template, true);
        if (s.rna.length % 6 === 0) s.ev++;
      }
      if (s.pos >= TX.end) setStage(s, 3);
      return;
    }
    s.free = clamp(s.free + dt * 0.35);
    if (s.free >= 1) { s.done = true; s.ev++; }
  },
  observe: (s) => ({ rnaLength: s.rna.length, rnaSeq: s.rna.slice(-12) || '—' }),
});

// ── Procesamiento del ARN ────────────────────────────────────────────────────────────────────────────────────────────

export const PRE = { exons: [60, 45, 75], introns: [90, 110], polyA: 200 };
export interface SplicingState extends ModelState { u: number }
export const splicing = defineModel<SplicingState>({
  id: 'splicing', unit: 'ev',
  init: () => ({ u: 0 }),
  step(s, dt) { s.bt += dt; cohort(s, 0.17, dt, 6, false); },
  observe(s) {
    const alt = flag(s.p, 'exonSkip');
    const ex = PRE.exons[0] + PRE.exons[2] + (alt ? 0 : PRE.exons[1]);
    const pre = PRE.exons.reduce((a, b) => a + b, 0) + PRE.introns.reduce((a, b) => a + b, 0);
    const now = s.stage < 3 ? pre : s.stage === 3 ? pre - PRE.introns[0] - (alt ? PRE.exons[1] : 0) : ex;
    return { transcriptNt: now + (s.stage >= 5 ? PRE.polyA : 0), exonsKept: alt ? 2 : 3, intronsLeft: s.stage < 3 ? 2 : s.stage === 3 ? (alt ? 0 : 1) : 0 };
  },
});

// ── Traducción ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** Diez primeros codones de la preproinsulina humana (MALWMRLLPL) y un codón de paro añadido para cerrar el ejemplo. */
export const INS_MRNA = 'AUGGCCCUGUGGAUGCGCCUCCUGCCCCUGUAG';
export interface TranslationState extends ModelState { mrna: string; i: number; x: number; sub: number; pep: string; bonds: number }
export const translation = defineModel<TranslationState>({
  id: 'translation', unit: 'ev',
  init: () => ({ mrna: INS_MRNA, i: 0, x: 0, sub: 0, pep: '', bonds: 0 }),
  step(s, dt) {
    // sub: 0 inicio, 1 entra el aminoacil-ARNt en A, 2 enlace peptídico, 3 translocación, 4 terminación.
    s.bt += dt;
    const trna = hill(num(s.p, 'trna', 1), 0.25, 2) * 1.06;
    const rate = [0.4, 0.75 * trna, 1.2, 0.95, 0.4][s.sub];
    s.x += dt * rate;
    if (s.x < 1) return;
    s.x = 0;
    if (s.sub === 0) { s.pep = codonToAa(s.mrna.slice(0, 3)); s.i = 1; s.sub = 1; }
    else if (s.sub === 1) s.sub = 2;
    else if (s.sub === 2) { s.pep += codonToAa(s.mrna.slice(s.i * 3, s.i * 3 + 3)); s.bonds++; s.sub = 3; }
    else if (s.sub === 3) { s.i++; s.sub = codonToAa(s.mrna.slice(s.i * 3, s.i * 3 + 3)) === '*' ? 4 : 1; }
    else { s.x = 1; s.done = true; s.ev++; return; }
    s.ev++;
    s.stage = s.sub;
  },
  // Ningún ARNt reconoce el codón de paro: ahí entra un factor de liberación.
  observe: (s) => ({ codon: s.mrna.slice(s.i * 3, s.i * 3 + 3) || '—', anticodon: s.sub === 4 ? '—' : complementStrand(s.mrna.slice(s.i * 3, s.i * 3 + 3), true) || '—', peptideLength: s.pep.length, peptideSeq: s.pep || '—' }),
  validate: (s) => (translateSeq(s.mrna).startsWith(s.pep) && s.bonds === Math.max(0, s.pep.length - 1) ? [] : ['PEPTIDE']),
});

// ── Aminoácidos y plegamiento ────────────────────────────────────────────────────────────────────────────────────────

export interface AminoState extends ModelState { u: number }
export const aminoacid = defineModel<AminoState>({
  id: 'aminoacid', unit: 'ev', loops: false,
  init: () => ({ u: 0 }),
  step(s, dt) { s.bt += dt; cohort(s, 0.2, dt, 5, false); },
  observe: (s) => ({ bonds: s.stage >= 3 ? 1 : 0, waterReleased: s.stage >= 3 ? 1 : 0 }),
});

export interface FoldingState extends ModelState { u: number; fold: number; mis: number }
export const folding = defineModel<FoldingState>({
  id: 'folding', unit: 'ev',
  init: () => ({ u: 0, fold: 0, mis: 0 }),
  step(s, dt) {
    s.bt += dt;
    const heat = hill(Math.max(0, num(s.p, 'temp', 37) - 37), 7, 3);
    const ch = flag(s.p, 'chaperone', true) ? 1 : 0;
    s.mis = clamp(s.mis + dt * (0.09 * (0.25 + heat) * (1 - 0.92 * ch * (1 - heat * 0.5)) * (s.u > 1 && s.u < 3 ? 1 : 0)));
    s.fold = clamp(s.fold + dt * (0.13 * (1 - heat) * (s.u > 0.8 ? 1 : 0) - 0.22 * heat * s.fold));
    if (s.stage === 2 && s.fold < 0.9 && s.u > 2.95) { s.u = 2.95; if (s.t > 40) { s.done = true; s.ev++; } return; }
    cohort(s, 0.16, dt, 5, false);
  },
  observe: (s) => ({ foldedPct: 100 * s.fold * (1 - s.mis), misfoldedPct: 100 * s.mis }),
});
