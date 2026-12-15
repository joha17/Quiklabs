/**
 * F28 — demostración automática: se reproduce completa en el navegador con los gestos reales, sin errores,
 * y deja el puesto cerrado.
 */
import { expect, test } from '@playwright/test';
import { openPanel } from './auth';

type AnyState = any;

test('la demostración de F28 se reproduce completa y deja el puesto cerrado', async ({ page }) => {
  test.setTimeout(20 * 60_000);
  const errors: string[] = [];
  const fallbacks: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    const txt = m.text();
    if (txt.includes('[demo f28]')) fallbacks.push(txt);
    if (m.type() === 'error') errors.push(txt);
  });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await openPanel(page);
  await page.getByRole('button', { name: /Entrar al laboratorio: Espectro solar/ }).click();
  await page.waitForFunction(() => !!(window as AnyState).__f28);
  await page.evaluate(() => (window as AnyState).__f28.getState().setSettings({ quality: 'MEDIUM' }));
  await page.getByRole('button', { name: /Ver demostración/ }).click();
  await expect(page.locator('.demo-panel')).toBeVisible();
  await page.waitForFunction(() => (window as AnyState).__f28.getState().demo?.index >= 0, undefined, { timeout: 60_000 });
  await page.locator('.demo-panel select').selectOption('4');
  const seen = new Set<string>();
  const t0 = Date.now();
  while (Date.now() - t0 < 18 * 60_000) {
    const d = await page.evaluate(() => (window as AnyState).__f28.getState().demo);
    if (d?.key && !seen.has(d.key)) {
      seen.add(d.key);
      console.log(`· paso ${d.index + 1}/${d.total}: ${d.key}`);
      await page.screenshot({ path: `test-results/f28-demo-${String(d.index + 1).padStart(2, '0')}-${d.key}.png` });
    }
    if (d?.done) break;
    await page.waitForTimeout(1000);
  }
  await expect(page.getByRole('heading', { name: /Demostración terminada/ })).toBeVisible();
  const w = await page.evaluate(() => JSON.parse(JSON.stringify((window as AnyState).__f28.getState().runtime.world)));
  console.log(`· tiempo de práctica ${(w.timeS / 60).toFixed(1)} min · respaldos: ${fallbacks.length}`);
  for (const f of fallbacks) console.log(`  ${f}`);
  expect(errors).toEqual([]);
  expect(fallbacks).toEqual([]);
  const errs = Object.keys(w.evidence).filter((k) => k.startsWith('err:'));
  console.log(`· errores de técnica: ${errs.join(', ') || 'ninguno'}`);
  expect(errs).toEqual([]);
  const readings = Object.values(w.readings) as AnyState[];
  const count = (k: string) => readings.filter((r) => r.kind === k).length;
  const kinds = ['angle', 'light', 'ruler', 'ring'];
  console.log(`· lecturas: ${kinds.map((k) => `${k} ${count(k)}`).join(' · ')}`);
  expect(count('angle')).toBeGreaterThanOrEqual(7);
  expect(count('light')).toBeGreaterThanOrEqual(17);
  expect(count('ruler')).toBeGreaterThanOrEqual(8);
  expect(count('ring')).toBeGreaterThanOrEqual(4);
  // Ninguna lectura de la demostración lleva banderas de error de técnica (las descriptivas, como LAMP_OFF del fondo
  // o FILTER_IN de los filtros, son parte del ensayo).
  const BAD = ['NO_POWER', 'UNPLUGGED', 'NO_ZERO', 'BAD_ZERO', 'TILTED', 'REVERSED', 'OVER', 'UNSTABLE', 'MOVING', 'WIDE_SLIT', 'GRATING_TILTED', 'NO_LIGHT', 'AMBIENT', 'SATURATED', 'UNLABELED_PROFILE', 'NO_ZERO_ANGLE', 'PARALLAX'];
  const flagged = readings.filter((r) => r.valid === false || r.qualityFlags.some((f: string) => BAD.includes(f)));
  expect(flagged.map((r) => `${r.id}:${r.qualityFlags.join('+')}`), 'lecturas válidas y sin banderas de error').toEqual([]);
  expect(w.evidence.stationClosed).toBeTruthy();
  const bad = w.events.filter((e: AnyState) => e.severity === 'CRITICAL' || e.severity === 'ALERT').map((e: AnyState) => e.code);
  expect(bad, 'sin alertas de seguridad durante la demostración').toEqual([]);
});
