/**
 * F23 — demostración automática: se reproduce completa en el navegador con los gestos reales, sin errores,
 * y deja el puesto cerrado.
 */
import { expect, test } from '@playwright/test';
import { openPanel } from './auth';

type AnyState = any;

test('la demostración de F23 se reproduce completa y deja el puesto cerrado', async ({ page }) => {
  test.setTimeout(20 * 60_000);
  const errors: string[] = [];
  const fallbacks: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    const txt = m.text();
    if (txt.includes('[demo f23]')) fallbacks.push(txt);
    if (m.type() === 'error') errors.push(txt);
  });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await openPanel(page);
  await page.getByRole('button', { name: /Entrar al laboratorio: Ondas mecánicas/ }).click();
  await page.waitForFunction(() => !!(window as AnyState).__f23);
  await page.evaluate(() => (window as AnyState).__f23.getState().setSettings({ quality: 'MEDIUM' }));
  await page.getByRole('button', { name: /Ver demostración/ }).click();
  await expect(page.locator('.demo-panel')).toBeVisible();
  await page.waitForFunction(() => (window as AnyState).__f23.getState().demo?.index >= 0, undefined, { timeout: 60_000 });
  await page.locator('.demo-panel select').selectOption('4');
  const seen = new Set<string>();
  const t0 = Date.now();
  while (Date.now() - t0 < 18 * 60_000) {
    const d = await page.evaluate(() => (window as AnyState).__f23.getState().demo);
    if (d?.key && !seen.has(d.key)) {
      seen.add(d.key);
      console.log(`· paso ${d.index + 1}/${d.total}: ${d.key}`);
      await page.screenshot({ path: `test-results/f23-demo-${String(d.index + 1).padStart(2, '0')}-${d.key}.png` });
    }
    if (d?.done) break;
    await page.waitForTimeout(1000);
  }
  await expect(page.getByRole('heading', { name: /Demostración terminada/ })).toBeVisible();
  const w = await page.evaluate(() => JSON.parse(JSON.stringify((window as AnyState).__f23.getState().runtime.world)));
  console.log(`· tiempo de práctica ${(w.timeS / 60).toFixed(1)} min · respaldos: ${fallbacks.length}`);
  for (const f of fallbacks) console.log(`  ${f}`);
  expect(errors).toEqual([]);
  expect(fallbacks).toEqual([]);
  const errs = Object.keys(w.evidence).filter((k) => k.startsWith('err:'));
  console.log(`· errores de técnica: ${errs.join(', ') || 'ninguno'}`);
  expect(errs).toEqual([]);
  const readings = Object.values(w.readings) as AnyState[];
  const count = (k: string) => readings.filter((r) => r.kind === k).length;
  const kinds = ['tension', 'mass', 'ruler', 'drive', 'arrival', 'amplitude', 'temperature', 'frequency', 'envelope'];
  console.log(`· lecturas: ${kinds.map((k) => `${k} ${count(k)}`).join(' · ')}`);
  expect(count('tension')).toBeGreaterThanOrEqual(1);
  expect(count('mass')).toBeGreaterThanOrEqual(1);
  expect(count('ruler')).toBeGreaterThanOrEqual(7);
  expect(count('arrival')).toBeGreaterThanOrEqual(7);
  expect(count('amplitude')).toBeGreaterThanOrEqual(6);
  expect(count('drive')).toBeGreaterThanOrEqual(3);
  expect(count('temperature')).toBeGreaterThanOrEqual(2);
  expect(count('frequency')).toBeGreaterThanOrEqual(2);
  expect(count('envelope')).toBeGreaterThanOrEqual(2);
  // Ninguna lectura de la demostración lleva banderas de calidad.
  const flagged = readings.filter((r) => r.valid === false || r.qualityFlags.length > 0);
  expect(flagged.map((r) => `${r.id}:${r.qualityFlags.join('+')}`), 'lecturas válidas y sin banderas').toEqual([]);
  expect(w.evidence.stationClosed).toBeTruthy();
  const bad = w.events.filter((e: AnyState) => e.severity === 'CRITICAL' || e.severity === 'ALERT').map((e: AnyState) => e.code);
  expect(bad, 'sin alertas de seguridad durante la demostración').toEqual([]);
});
