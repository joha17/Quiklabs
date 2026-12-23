/** Barra inferior: reproducir, siguiente evento, reiniciar, velocidad, fase y tiempo biológico. */
import { PROCESSES } from '../../atlas/processes';
import { MODELS } from '../../simulation/atlas-models';
import { t } from '../i18n';
import { Icon } from './Icon';
import { SPEEDS } from './persistence';
import { useAtlas } from './store';
import { bioTimeText, num, processName, stagesOf, u } from './texts';

export function PlaybackControls() {
  const w = useAtlas((s) => s.world);
  const play = useAtlas((s) => s.play);
  const speed = useAtlas((s) => s.settings.speed);
  const { setPlaying, nextEvent, restart, setSettings, set } = useAtlas.getState();
  if (!w.processId || !w.model) {
    return (
      <div className="a-play a-idle" role="group" aria-label={u('playback')}>
        <p>{u('idle')}</p>
        <button type="button" className="a-btn a-primary" onClick={() => set({ panel: 'processes', left: true })}><Icon name="play" />{u('chooseProcess')}</button>
      </div>
    );
  }
  const m = w.model;
  const on = play === 'PROCESS_PLAYING';
  const stages = stagesOf(w.processId, w.params);
  const time = bioTimeText(w)!;
  const loops = MODELS[PROCESSES[w.processId].model].loops;
  return (
    <div className="a-play" role="group" aria-label={u('playback')} data-testid="atlas-playback" data-playing={on} data-done={m.done}>
      <div className="a-play-btns">
        <button type="button" className="a-playbtn" aria-label={u(m.done ? 'repeat' : on ? 'pause' : 'play')} title={u(m.done ? 'repeat' : on ? 'pause' : 'play')} onClick={() => setPlaying(!on)}><Icon name={m.done ? 'restart' : on ? 'pause' : 'play'} /></button>
        <button type="button" className="a-btn" disabled={m.done} onClick={nextEvent} aria-label={u('nextEvent')} title={u('nextEvent')}><Icon name="next" /><span>{u('nextEvent')}</span></button>
        <button type="button" className="a-btn" onClick={restart} aria-label={u('restart')} title={u('restart')}><Icon name="restart" /><span>{u('restart')}</span></button>
        <label className="a-speed"><span>{u('speed')}</span>
          <select aria-label={u('speed')} value={speed} onChange={(e) => setSettings({ speed: Number(e.target.value) })}>{SPEEDS.map((x) => <option key={x} value={x}>{u('times', { x: x.toLocaleString('es-CR') })}</option>)}</select>
        </label>
      </div>
      <div className="a-play-stage">
        <p><b>{processName(w.processId)}</b><span>{m.done ? u('ended') : stages[m.stage]?.n}</span></p>
        <div className="a-steps" aria-hidden="true">{stages.map((_, i) => <i key={i} className={i === m.stage ? 'is-on' : !loops && i < m.stage ? 'is-past' : ''} />)}</div>
      </div>
      <div className="a-play-time"><b data-testid="atlas-time">{time.time}</b><span>{time.rate || t('atlas.ui.atStart')}</span><span className="sr-only">{num(m.t, 1)} s</span></div>
    </div>
  );
}
