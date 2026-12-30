import { THEMES, contrast, getStoreTheme } from './themes';

test('בכל עיצוב ובכל צבע הטקסט קריא', () => {
  const colors = [undefined, '#ffffff', '#000000', '#ffff00', '#777777', '#ff6a4d', '#00ff88', '#0050d8'];
  for (const id of Object.keys(THEMES)) {
    for (const color of colors) {
      const { vars } = getStoreTheme(id, color);
      expect(contrast(vars['on-accent'], vars.accent)).toBeGreaterThanOrEqual(4.5);
      for (const background of [vars.page, vars.panel]) {
        for (const text of ['accent-text', 'ink', 'muted', 'danger', 'success']) {
          expect(contrast(vars[text], background)).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  }
});

test('עיצוב לא מוכר מחזיר את ברירת המחדל', () => {
  expect(getStoreTheme('no-such-theme').name).toBe(THEMES.clean.name);
  expect(getStoreTheme('constructor').name).toBe(THEMES.clean.name);
});
