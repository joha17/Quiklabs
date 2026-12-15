import { it } from 'vitest';
import { idealRouteF19, fillNotebookF19 } from '../helpersF19';
import { f19StageEvidence } from '../../practices/practice-f19/evidence';
import { notebookIssuesF19, evaluateF19 } from '../../practices/practice-f19/rubric';
it('probe', () => {
  for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
    const t0 = Date.now();
    const { w, ids } = idealRouteF19(119, [], mode);
    const nb = fillNotebookF19(w, ids);
    console.log(mode, 'ms', Date.now() - t0, 't', w.timeS);
    console.log(JSON.stringify(f19StageEvidence(w, nb)));
    console.log('issues', notebookIssuesF19(w, nb));
    console.log('errs', Object.keys(w.evidence).filter((k) => k.startsWith('err:') || k.startsWith('inst:')));
    for (const id of w.readingOrder) { const r = w.readings[id]; console.log(id, r.kind, r.target, r.value, r.unit, r.qualityFlags.join(','), r.setup?.topo, r.setup?.point, r.setup?.vSet); }
    console.log(JSON.stringify(nb.calc), nb.lamp.map((r) => r.r + '/' + r.tFil).join(' '));
    console.log(JSON.stringify(evaluateF19(w, nb).components.map((c) => [c.id ?? (c as any).key, c.score])));
    console.log(w.events.filter((e) => e.severity !== 'INFO').map((e) => e.code + JSON.stringify(e.params)).join('\n'));
    console.log('energy', w.energy, 'charge', w.charge);
  }
});
