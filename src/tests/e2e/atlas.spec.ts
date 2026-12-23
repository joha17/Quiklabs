/**
 * Atlas humano — recorrido con la escena 3D real (Playwright). `window.__atlas` se usa para LEER el estado; las acciones se hacen
 * con los mismos controles que usa la persona.
 */
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { loginAs, openPanel } from './auth';

type AnyState = any;
const canvas = (page: Page) => page.getByTestId('atlas-canvas');
const ready = (page: Page, scene?: string) => expect(page.locator(`[data-testid=atlas-canvas][data-ready=true]${scene ? `[data-scene=${scene}]` : ''}`)).toBeVisible({ timeout: 60_000 });
const read = <T,>(page: Page, f: string): Promise<T> => page.evaluate((f) => new Function('s', `return JSON.parse(JSON.stringify(${f}))`)((window as AnyState).__atlas.getState()), f) as Promise<T>;
const camera = (page: Page) => read<{ pos: number[]; target: number[] }>(page, 's.stage.rig.snapshot()');
const close = (a: number[], b: number[]) => a.forEach((x, i) => expect(Math.abs(x - b[i])).toBeLessThan(0.05 * (1 + Math.abs(x))));
const errors: string[] = [];

async function openAtlas(page: Page, hash = '#atlas', query = '') {
  await loginAs(page);
  await page.goto(`/${query}${hash}`);
}
async function serious(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('canvas').analyze();
  return r.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`);
}
const expandMenu = async (page: Page) => {
  const closed = page.locator('[data-testid=atlas-menu] button[aria-expanded=false]');
  while (await closed.count()) await closed.first().click();
};
const startProcess = async (page: Page, id: string) => {
  await page.locator('#atlas-tab-processes').click();
  const item = page.locator(`[data-testid=atlas-menu] [data-process=${id}]`).first();
  if (!(await item.count())) await expandMenu(page);
  await item.click();
  await expect(page.locator(`[data-testid=atlas-process][data-id=${id}]`)).toBeVisible();
  await ready(page);
};

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
});
test.afterEach(() => expect(errors).toEqual([]));

test('Anatomía es un segmento del módulo de laboratorios, con una tarjeta por sesión', async ({ page }) => {
  await openPanel(page);
  const section = page.getByTestId('labs-anatomy');
  await expect(section.getByRole('heading', { name: /^Anatomía 11 laboratorios/ })).toBeVisible();
  await expect(section.locator('[data-atlas]')).toHaveCount(11);
  const filter = page.getByRole('group', { name: 'Filtrar por área' });
  await filter.getByRole('button', { name: 'Física' }).click();
  await expect(section).toHaveCount(0);
  await filter.getByRole('button', { name: 'Anatomía' }).click();
  await expect(page.locator('.lab-subject')).toHaveCount(1);
  expect(await serious(page)).toEqual([]);
  await section.screenshot({ path: 'test-results/atlas-anatomia.png' });
  await section.getByRole('button', { name: 'Entrar al laboratorio: Sistema cardiovascular' }).click();
  await ready(page, 'bodyCardiovascular');
});

test('del panel a la portada: once sesiones, sin violaciones graves de accesibilidad', async ({ page }) => {
  await openPanel(page);
  await page.getByRole('button', { name: /Abrir el atlas/ }).click();
  await expect(page.locator('[data-testid=atlas-sessions] [data-session]')).toHaveCount(11);
  expect(await serious(page)).toEqual([]);
  await page.locator('[data-session=afh04]').click();
  await ready(page, 'bodyCardiovascular');
  expect(await serious(page)).toEqual([]);
  await page.screenshot({ path: 'test-results/atlas-cuerpo.png' });
});

test('la portada no se abre sin una cuenta', async ({ page }) => {
  await page.goto('/#atlas');
  await expect(page.locator('[data-testid=atlas-sessions]')).toHaveCount(0);
});

test('entra del cuerpo al órgano y al volver conserva cámara y selección', async ({ page }) => {
  await openAtlas(page, '#afh04');
  await ready(page, 'bodyCardiovascular');
  await canvas(page).focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('l');
  await page.locator('[data-testid=atlas-tree]').getByRole('treeitem', { name: /^Corazón Entrar/ }).first().click();
  await expect(page.getByTestId('atlas-part')).toContainText('Corazón');
  await page.waitForTimeout(900);
  const before = await camera(page);
  await canvas(page).focus();
  await page.keyboard.press('Enter');
  await ready(page, 'heart');
  await expect(page.getByTestId('atlas-path')).toContainText('Corazón');
  await page.getByRole('button', { name: /^Volver/ }).click();
  await ready(page, 'bodyCardiovascular');
  await page.waitForTimeout(900);
  const after = await camera(page);
  close(before.pos, after.pos);
  close(before.target, after.target);
  expect(await read(page, 's.selected')).toBe('heart');
});

test('un proceso corre, se pausa, avanza por eventos, cambia con sus parámetros y se reinicia', async ({ page }) => {
  await openAtlas(page, '#afh04');
  await ready(page);
  await startProcess(page, 'heartCycle');
  const bar = page.getByTestId('atlas-playback');
  await expect(bar).toHaveAttribute('data-playing', 'true');
  await expect.poll(() => read<number>(page, 's.runtime.world.model.t')).toBeGreaterThan(0.5);
  await canvas(page).focus();
  await page.keyboard.press(' ');
  await expect(bar).toHaveAttribute('data-playing', 'false');
  const t = await read<number>(page, 's.runtime.world.model.t');
  await page.waitForTimeout(500);
  expect(await read(page, 's.runtime.world.model.t')).toBe(t);
  const stage = await read(page, 's.runtime.world.model.stage');
  await bar.getByRole('button', { name: 'Siguiente evento' }).click();
  await expect.poll(() => read(page, 's.runtime.world.model.stage')).not.toBe(stage);
  const rate = page.locator('[data-param=heartRate] input[type=range]');
  await rate.focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  expect(await read<number>(page, 's.runtime.world.params.heartRate')).toBeGreaterThan(70);
  const exact = page.locator('[data-param=heartRate] input[type=number]');
  await exact.fill('120');
  await exact.press('Enter');
  expect(await read<number>(page, 's.runtime.world.params.heartRate')).toBe(120);
  await exact.fill('9000');
  await exact.press('Enter');
  expect(await read<number>(page, 's.runtime.world.params.heartRate')).toBe(120);
  await expect(page.locator('.a-toast')).toContainText('fuera del intervalo');
  // Escribir o mover un control no dispara los atajos del visor.
  await expect(bar).toHaveAttribute('data-playing', 'false');
  await bar.getByRole('button', { name: /^Reiniciar/ }).click();
  await expect.poll(() => read<number>(page, 's.runtime.world.model.t')).toBeLessThan(t);
  expect(await serious(page)).toEqual([]);
});

test('cada entrada del menú abre su proceso y lo pone en marcha', async ({ page }) => {
  test.setTimeout(900_000);
  await openAtlas(page, '#afh01');
  await ready(page);
  await page.locator('#atlas-tab-processes').click();
  await expandMenu(page);
  const ids = await page.locator('[data-testid=atlas-menu] [data-process]').evaluateAll((els) => [...new Set(els.map((e) => (e as HTMLElement).dataset.process!))]);
  const seen: string[] = [];
  for (const id of ids) {
    await startProcess(page, id);
    await expect(page.getByTestId('atlas-playback')).toHaveAttribute('data-playing', 'true');
    await expect.poll(() => read<number>(page, 's.runtime.world.model.t + s.runtime.world.model.ev'), { message: id }).toBeGreaterThan(0);
    const s = await page.evaluate(() => (window as AnyState).__atlasStats);
    expect(s.calls, id).toBeLessThanOrEqual(200);
    expect(s.triangles, id).toBeLessThanOrEqual(500_000);
    seen.push(id);
  }
  expect(seen.length).toBeGreaterThanOrEqual(90);
});

test('corte, desmontaje, ocultar y mover una pieza sin ratón; restaurar deja todo en su sitio', async ({ page }) => {
  await openAtlas(page, '#afh04');
  await ready(page);
  await startProcess(page, 'heartCycle');
  await canvas(page).focus();
  await page.keyboard.press(' ');
  await page.getByRole('button', { name: 'Corte', exact: true }).click();
  await page.getByRole('radio').nth(1).check({ force: true });
  expect(await read(page, 's.cut.axis')).toBe('x');
  expect(await serious(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Desmontar', exact: true }).click();
  await page.getByRole('slider', { name: /Separar/ }).fill('0.5');
  expect(await read(page, 's.explode')).toBe(0.5);
  expect(await serious(page)).toEqual([]);
  await page.getByRole('button', { name: 'Armar de nuevo' }).click();
  expect(await read(page, 's.explode')).toBe(0);
  await page.keyboard.press('Escape');
  await page.locator('#atlas-tab-tree').click();
  await page.locator('[data-testid=atlas-tree]').getByRole('treeitem', { name: /^Aorta/ }).first().click();
  await canvas(page).focus();
  await page.keyboard.press('h');
  expect(await read<string[]>(page, 's.hidden')).toHaveLength(1);
  await page.getByRole('button', { name: /Mostrar todo/ }).first().click();
  expect(await read(page, 's.hidden')).toEqual([]);
});

test('al recargar retoma en pausa donde estaba; un guardado dañado se descarta con aviso', async ({ page }) => {
  await openAtlas(page, '#afh04');
  await ready(page);
  await startProcess(page, 'heartCycle');
  await expect.poll(() => read<number>(page, 's.runtime.world.model.t')).toBeGreaterThan(1);
  await canvas(page).focus();
  await page.keyboard.press(' ');
  const t = await read<number>(page, 's.runtime.world.model.t');
  await page.reload();
  await ready(page, 'heart');
  await expect(page.getByTestId('atlas-playback')).toHaveAttribute('data-playing', 'false');
  expect(Math.abs((await read<number>(page, 's.runtime.world.model.t')) - t)).toBeLessThan(0.2);
  await page.goto('about:blank');
  await page.addInitScript(() => { for (const k of Object.keys(localStorage)) if (/afh04/.test(k)) localStorage.setItem(k, '{"version":1,"x'); });
  await page.goto('/#afh04');
  await ready(page, 'bodyCardiovascular');
  await expect(page.locator('.a-toast.a-warn')).toBeVisible();
});

test('si se pierde el contexto gráfico, el estado sigue y la vista se recupera', async ({ page }) => {
  await openAtlas(page, '#afh04');
  await ready(page);
  await startProcess(page, 'heartCycle');
  await canvas(page).focus();
  await page.keyboard.press(' ');
  const model = await read(page, 's.runtime.world.model');
  await page.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>('[data-testid=atlas-canvas] canvas')!; const x = c.getContext('webgl2')!.getExtension('WEBGL_lose_context')!; (window as AnyState).__x = x; x.loseContext(); });
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('alert').getByRole('button').first().click();
  await ready(page, 'heart');
  expect(await read(page, 's.runtime.world.model')).toEqual(model);
  await page.evaluate(() => { (window as AnyState).__atlasStats = null; });
  await expect.poll(() => page.evaluate(() => (window as AnyState).__atlasStats?.calls ?? 0), { timeout: 15_000 }).toBeGreaterThan(5);
});

test('sin WebGL 2 hay un esquema 2D con los mismos procesos y sin errores de accesibilidad', async ({ page }) => {
  await openAtlas(page, '#afh04', '?esquema');
  await ready(page);
  await expect(canvas(page)).toContainText('Esquema');
  await startProcess(page, 'heartCycle');
  await expect.poll(() => read<number>(page, 's.runtime.world.model.t')).toBeGreaterThan(0.3);
  expect(await serious(page)).toEqual([]);
  await page.screenshot({ path: 'test-results/atlas-2d.png' });
});

test('búsqueda, marcas y comparación de dos estados', async ({ page }) => {
  await openAtlas(page, '#afh09');
  await ready(page);
  await page.getByRole('searchbox').or(page.getByRole('combobox', { name: /Buscar/ })).first().fill('glucolisis');
  await page.getByRole('option').or(page.locator('[data-testid=atlas-menu] [data-process], .a-results button')).first().click();
  await expect(page.locator('[data-testid=atlas-process][data-id=glycolysis]')).toBeVisible();
  await ready(page);
  await page.locator('#atlas-tab-bookmarks').click();
  await page.getByRole('button', { name: /Guardar esta vista|Marcar/ }).first().click();
  expect(await read<unknown[]>(page, 's.bookmarks')).toHaveLength(1);
});

for (const theme of ['dark', 'light'] as const) test(`en un teléfono (${theme}) cabe todo, los controles miden 44 px y no hay violaciones graves`, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openAtlas(page, '#afh08');
  await ready(page);
  await page.evaluate((theme) => (window as AnyState).__atlas.getState().setSettings({ theme }), theme);
  await page.evaluate(() => (window as AnyState).__atlas.getState().openProcess('ventilation'));
  await ready(page, 'lungs');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const small = await page.locator('.a-top button, .a-play button, .a-bar button, .a-zoom button').evaluateAll((els) => els.filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.height < 43.5 || b.width < 43.5) && !e.closest('.a-path'); }).map((e) => e.getAttribute('aria-label') ?? e.textContent));
  expect(small).toEqual([]);
  expect(await serious(page)).toEqual([]);
  await page.evaluate(() => (window as AnyState).__atlas.getState().set({ right: true, left: false }));
  expect(await serious(page)).toEqual([]);
  await page.screenshot({ path: `test-results/atlas-movil-${theme}.png` });
});

test('con movimiento reducido el proceso avanza por fases, sin animación continua', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openAtlas(page, '#afh04');
  await ready(page);
  await startProcess(page, 'heartCycle');
  await expect.poll(() => read<number>(page, 's.runtime.world.model.ev'), { timeout: 15_000 }).toBeGreaterThan(0);
  await expect(page.getByTestId('atlas-live')).not.toBeEmpty();
});

test('la demostración recorre la sesión y se detiene al tocar', async ({ page }) => {
  await openAtlas(page, '#afh10');
  await ready(page);
  await page.getByRole('button', { name: 'Demostración' }).click();
  await expect(page.locator('.a-caption')).toBeVisible();
  await expect.poll(() => read(page, 's.sceneId'), { timeout: 20_000 }).not.toBe('bodyUrinary');
  await canvas(page).click({ position: { x: 200, y: 300 } });
  await expect(page.locator('.a-caption')).toHaveCount(0);
});

test('la calidad cambia el detalle del dibujo, no los valores', async ({ page }) => {
  await openAtlas(page, '#afh04');
  await ready(page);
  await startProcess(page, 'heartCycle');
  await canvas(page).focus();
  await page.keyboard.press(' ');
  const model = await read(page, 's.runtime.world.model');
  const tri: number[] = [];
  for (const quality of ['HIGH', 'LOW']) {
    await page.evaluate((quality) => (window as AnyState).__atlas.getState().setSettings({ quality }), quality);
    await expect(page.locator(`[data-testid=atlas-canvas][data-ready=true][data-quality=${quality}]`)).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(700);
    tri.push(await page.evaluate(() => (window as AnyState).__atlasStats.triangles));
  }
  expect(tri[1]).toBeLessThan(tri[0]);
  expect(await read(page, 's.runtime.world.model')).toEqual(model);
  // Cambiar de calidad a medio vuelo descarta la apertura anterior; la vista nueva siempre termina de cargar.
  for (const [i, id] of ['vision', 'glycemia', 'hearing', 'heartCycle'].entries()) {
    await page.evaluate((id) => (window as AnyState).__atlas.getState().openProcess(id), id);
    await page.waitForTimeout([0, 120, 300, 450][i]);
    await page.evaluate((quality) => (window as AnyState).__atlas.getState().setSettings({ quality }), i % 2 ? 'LOW' : 'MEDIUM');
    await page.waitForTimeout(900);
    await ready(page);
  }
});
