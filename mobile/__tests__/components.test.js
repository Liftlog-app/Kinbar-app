import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { ThemeProvider } from '../src/theme';
import { colors } from '../src/theme/tokens';
import { Button, Card, Chip, Input, Sheet, Text } from '../src/components';
import { Gallery } from '../App';

const wrap = (ui, scheme = 'dark') => render(<ThemeProvider scheme={scheme}>{ui}</ThemeProvider>);
const flat = (el) => StyleSheet.flatten(typeof el.props.style === 'function' ? el.props.style({ pressed: false }) : el.props.style);

describe('components', () => {
  test('Button: press fires, 44 px minimum, disabled and loading block presses', async () => {
    const onPress = jest.fn();
    await wrap(
      <>
        <Button label="Go" onPress={onPress} testID="go" />
        <Button label="Small" size="sm" onPress={onPress} testID="sm" />
        <Button label="Off" disabled onPress={onPress} testID="off" />
        <Button label="Busy" loading onPress={onPress} testID="busy" />
      </>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Go' }));
    await fireEvent.press(screen.getByTestId('off'));
    await fireEvent.press(screen.getByTestId('busy'));
    expect(onPress).toHaveBeenCalledTimes(1);
    for (const id of ['go', 'sm']) {
      const s = flat(screen.getByTestId(id));
      expect(s.minHeight).toBeGreaterThanOrEqual(44);
      expect(s.minWidth).toBeGreaterThanOrEqual(44);
    }
    expect(screen.getByTestId('off').props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId('busy').props.accessibilityState.busy).toBe(true);
  });

  test('Button colours follow dark and light themes', async () => {
    const { unmount } = await wrap(<Button label="P" testID="p" />, 'dark');
    expect(flat(screen.getByTestId('p')).backgroundColor).toBe(colors.dark.primary);
    await unmount();
    await wrap(<Button label="P" testID="p" />, 'light');
    expect(flat(screen.getByTestId('p')).backgroundColor).toBe(colors.light.primary);
  });

  test('Text headings are announced as headers and use theme colours', async () => {
    await wrap(<><Text variant="title">Today</Text><Text tone="muted">sub</Text></>, 'light');
    expect(screen.getByRole('header', { name: 'Today' })).toBeTruthy();
    expect(flat(screen.getByText('sub')).color).toBe(colors.light.textMuted);
  });

  test('Card: plate accent stripe, pressable card is a 44 px button', async () => {
    const onPress = jest.fn();
    await wrap(
      <>
        <Card accent="push" testID="push"><Text>Push</Text></Card>
        <Card onPress={onPress} accessibilityLabel="Open" testID="tap"><Text>Tap</Text></Card>
      </>,
    );
    const push = flat(screen.getByTestId('push'));
    expect(push.borderLeftColor).toBe('#d8342c');
    expect(push.borderRadius).toBe(14);
    await fireEvent.press(screen.getByRole('button', { name: 'Open' }));
    expect(onPress).toHaveBeenCalled();
    expect(flat(screen.getByTestId('tap')).minHeight).toBeGreaterThanOrEqual(44);
  });

  test('Input: labelled, typing works, error is shown', async () => {
    const onChange = jest.fn();
    const { rerender } = await wrap(<Input label="Weight" value="" onChangeText={onChange} testID="w" />);
    expect(screen.getByLabelText('Weight')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('w'), '102.5');
    expect(onChange).toHaveBeenCalledWith('102.5');
    await fireEvent(screen.getByTestId('w'), 'focus');
    await rerender(
      <ThemeProvider scheme="dark"><Input label="Weight" value="0" onChangeText={onChange} error="Enter a weight above 0" testID="w" /></ThemeProvider>,
    );
    expect(screen.getByText('Enter a weight above 0')).toBeTruthy();
  });

  test('Chip: radio state and press', async () => {
    const onPress = jest.fn();
    await wrap(<><Chip label="8" role="radio" selected onPress={onPress} /><Chip label="9" role="radio" onPress={onPress} /></>);
    expect(screen.getByRole('radio', { name: '8' }).props.accessibilityState.checked).toBe(true);
    await fireEvent.press(screen.getByRole('radio', { name: '9' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('Sheet: shows content when visible and closes from the Close button', async () => {
    const onClose = jest.fn();
    await wrap(<Sheet visible title="Details" onClose={onClose}><Text>Inside</Text></Sheet>);
    expect(screen.getByText('Inside')).toBeTruthy();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Close' }).at(-1));
    expect(onClose).toHaveBeenCalled();
  });

  test('Gallery: theme switch, RPE pick, weight error and sheet', async () => {
    let scheme = 'system';
    const setScheme = (s) => { scheme = s; };
    await wrap(<Gallery scheme={scheme} setScheme={setScheme} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Light' }));
    expect(scheme).toBe('light');
    await fireEvent.press(screen.getByRole('radio', { name: '9' }));
    expect(screen.getByRole('radio', { name: '9' }).props.accessibilityState.checked).toBe(true);
    await fireEvent.changeText(screen.getByLabelText('Weight'), '0');
    expect(screen.getByText('Enter a weight above 0')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Open sheet' }));
    expect(screen.getByText(/Sheets slide up/)).toBeTruthy();
  });
});
