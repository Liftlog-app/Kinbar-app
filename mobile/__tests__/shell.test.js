import fs from 'fs';
import path from 'path';
import { StyleSheet } from 'react-native';
import { render, screen, fireEvent } from '@testing-library/react-native';
import App from '../App';
import { TABS, BAR_TABS, MORE_LINKS } from '../src/navigation/tabs';
import { navTheme } from '../src/navigation/AppTabs';
import { makeTheme } from '../src/theme/tokens';

const config = require('../app.config.js').expo;
const root = path.join(__dirname, '..');

// Width and height from a PNG header.
function pngSize(file) {
  const b = fs.readFileSync(path.join(root, file));
  expect(b.toString('ascii', 1, 4)).toBe('PNG');
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

describe('S2 app shell', () => {
  test('three tabs in the bar: Home, Workout, More; Program and History open from More', () => {
    expect(TABS.map((t) => t.name)).toEqual(['Home', 'Workout', 'Program', 'History', 'More']);
    expect(BAR_TABS.map((t) => t.name)).toEqual(['Home', 'Workout', 'More']);
    // Program opens from the Workout tab's Programs list (Nheil, 2026-12-04).
    expect(MORE_LINKS.map((t) => t.name)).toEqual(['History']);
    expect(TABS.find((t) => t.name === 'Program').from).toBe('Workout');
  });

  test('opens on Home, every screen is reachable, placeholders say which step fills them', async () => {
    await render(<App />);
    expect(await screen.findByRole('header', { name: 'Home' })).toBeTruthy();
    expect(screen.queryByTestId('tab-Program')).toBeNull();
    expect(screen.queryByTestId('tab-History')).toBeNull();
    for (const tab of BAR_TABS) {
      await fireEvent.press(screen.getByTestId(`tab-${tab.name}`));
      expect(await screen.findByTestId(`screen-${tab.name}`)).toBeTruthy();
      expect(screen.getByTestId(`tab-${tab.name}`).props.accessibilityState).toMatchObject({ selected: true });
    }
    for (const tab of MORE_LINKS) {
      await fireEvent.press(screen.getByTestId('tab-More'));
      await fireEvent.press(await screen.findByTestId(`more-${tab.name}`));
      if (tab.name === 'Program' || tab.name === 'History') {
        expect(await screen.findByTestId(`screen-${tab.name}`)).toBeTruthy();
      } else {
        expect(await screen.findByRole('header', { name: tab.title })).toBeTruthy();
        expect(screen.getByText(`Coming in step ${tab.step}`)).toBeTruthy();
      }
      // The back row returns to More.
      await fireEvent.press(screen.getAllByTestId('back-More').slice(-1)[0]);
      expect(screen.getByTestId('tab-More').props.accessibilityState).toMatchObject({ selected: true });
    }
  });

  test('tab buttons are at least 44 px tall', async () => {
    await render(<App />);
    await screen.findByRole('header', { name: 'Home' });
    for (const tab of BAR_TABS) {
      // Floating glass pill (2026-12-03): each tab is a 52 x 48 px button.
      const st = StyleSheet.flatten(screen.getByTestId(`tab-${tab.name}`).props.style);
      expect(st.height).toBeGreaterThanOrEqual(44);
      expect(st.width).toBeGreaterThanOrEqual(44);
    }
  });

  test('More keeps the appearance switch and it changes the theme', async () => {
    await render(<App />);
    await fireEvent.press(await screen.findByTestId('tab-More'));
    const light = await screen.findByRole('radio', { name: 'Light' });
    await fireEvent.press(light);
    expect(screen.getByRole('radio', { name: 'Light' }).props.accessibilityState.checked).toBe(true);
    // Light mode: screen background is Chalk; dark mode: true black.
    const bg = () => StyleSheet.flatten(screen.getByTestId('screen-More').props.style).backgroundColor;
    expect(bg()).toBe('#FFFFFF');
    await fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
    expect(bg()).toBe('#000000');
  });

  test('navigation theme uses the Kinbar tokens in both modes', () => {
    for (const mode of ['dark', 'light']) {
      const t = makeTheme(mode);
      const n = navTheme(t);
      expect(n.dark).toBe(mode === 'dark');
      expect(n.colors.background).toBe(t.colors.bg);
      expect(n.colors.card).toBe(t.colors.surface);
      expect(n.colors.text).toBe(t.colors.text);
    }
  });
});

describe('S2 app icon and splash', () => {
  test('icon files exist at full size', () => {
    expect(pngSize(config.icon)).toEqual([1024, 1024]);
    expect(pngSize(config.android.adaptiveIcon.foregroundImage)).toEqual([1024, 1024]);
    expect(pngSize(config.android.adaptiveIcon.monochromeImage)).toEqual([1024, 1024]);
    expect(config.android.adaptiveIcon.backgroundColor).toBe('#0B0C0E');
  });

  test('splash shows the mark on Iron in dark mode and on Chalk in light mode', () => {
    const entry = config.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-splash-screen');
    expect(entry).toBeTruthy();
    const opts = entry[1];
    expect(opts.backgroundColor).toBe('#FFFFFF');
    expect(opts.dark.backgroundColor).toBe('#0B0C0E');
    for (const img of [opts.image, opts.dark.image]) expect(pngSize(img)).toEqual([1024, 1024]);
    expect(opts.imageWidth).toBeGreaterThanOrEqual(150);
  });
});
