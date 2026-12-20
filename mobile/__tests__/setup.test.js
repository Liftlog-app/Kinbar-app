import { render, screen } from '@testing-library/react-native';
import App from '../App';

const config = require('../app.config.js').expo;

describe('S0 setup', () => {
  test('dev app ID and name', () => {
    expect(config.name).toBe('Kinbar V2');
    expect(config.android.package).toBe('com.nheil.kinbar.V2');
    expect(config.ios.bundleIdentifier).toBe('com.nheil.kinbar.V2');
    // Must never collide with the current app, or it would replace it.
    expect(config.android.package).not.toBe('com.nheil.liftlog');
  });

  test('app renders', async () => {
    await render(<App />);
    expect(await screen.findByRole('header', { name: 'Home' })).toBeTruthy();
  });
});
