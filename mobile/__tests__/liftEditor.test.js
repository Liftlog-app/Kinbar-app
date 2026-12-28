import React from 'react';
import { BackHandler } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import App from '../App';
import { createStore } from '../src/data/store';
import { readText, runEnd, setValue, typeKey } from '../src/edit/numbers';

// The shared lift editor (src/edit): the same card, number pad and Cancel / Update everywhere.
const ROW = { id: 'r1', name: 'Arms', at: 1, ex: [{ n: 'Barbell curl', sets: 3, reps: '8–12' }, { n: 'Triceps pushdown', sets: 3, reps: '10–15' }, { n: 'Hammer curl', sets: 2, reps: '10' }] };
const memStorage = () => {
  const mem = new Map();
  return { getItem: async (k) => (mem.has(k) ? mem.get(k) : null), setItem: async (k, v) => void mem.set(k, v) };
};
let backs;
beforeEach(() => {
  jest.useFakeTimers();
  backs = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, fn) => {
    backs.push(fn);
    return { remove: () => { backs = backs.filter((x) => x !== fn); } };
  });
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

const wait = (ms = 400) => act(async () => jest.advanceTimersByTime(ms));
const press = async (id) => { await fireEvent.press(screen.getByTestId(id)); await wait(); };
const keys = async (...k) => { for (const x of k) await press(`key-${x}`); };
const has = (id) => !!screen.queryByTestId(id);
const text = (id) => {
  const flat = (n) => (typeof n === 'string' ? n : n ? [].concat(n.children || []).map(flat).join('') : '');
  return flat(screen.getByTestId(id));
};
const phoneBack = async () => { await act(async () => { [...backs].reverse().some((fn) => fn()); }); await wait(); };
async function open(profile = { routines: [ROW] }, ...path) {
  const store = createStore({ storage: memStorage(), now: () => Date.now() });
  await store.load();
  await store.putProfile(profile);
  await render(<App store={store} />);
  await act(async () => {});
  for (const id of ['tab-Workout', 'wk-free', ...path]) await press(id);
  return store;
}
const edit = (p) => open(p, 'wk-r-edit');
const ex = (store) => store.get().profile.routines[0].ex;

describe('numbers', () => {
  const s = (r, kg) => ({ r, ...(kg ? { kg } : {}) });
  test('identical sets under the one you type in follow it, a different one stops them', () => {
    expect(runEnd([s('8'), s('8'), s('6'), s('8')], 0, 'r')).toBe(1);
    expect(runEnd([s('8'), s('8'), s('8')], 1, 'r')).toBe(2);
  });
  test('typing: the first digit replaces, one half, a range only for reps', () => {
    expect(typeKey('r', '6', { txt: '8–12', fresh: true }, s('8–12'), 1)).toBe('6');
    expect(typeKey('r', 'to', { txt: '6', fresh: false }, s('8'), 1)).toBe('6–');
    expect(readText('r', '12–8', 'kg')).toBe('8–12');
    expect(readText('r', '', 'kg')).toBe(undefined);
    expect(readText('w', '32.5', 'kg')).toBe(32.5);
    expect(setValue([s('8'), s('8', 20), s('8', 20)], 1, 2, 'w', 25).map((x) => x.kg)).toEqual([undefined, 25, 25]);
  });
});

describe('the lift editor on a routine', () => {
  test('a weight goes to every identical set under it; the ones above keep Kinbar’s', async () => {
    const store = await edit();
    await press('ed-Barbell curl-w-1');
    await keys('3', '2', 'dot', '5');
    expect(text('ed-Barbell curl-w-1-v')).toBe('32.5');
    expect(text('ed-Barbell curl-w-2-v')).toBe('32.5');
    expect(text('ed-Barbell curl-w-0-v')).not.toBe('32.5');
    expect(ex(store)[0].each).toBe(undefined); // a copy until Update
    await press('edit-update');
    expect(ex(store)[0].each.map((x) => x.kg)).toEqual([undefined, 32.5, 32.5]);
  });

  test('the same weight on all sets stays one number, and Back to Kinbar’s pick drops it', async () => {
    const store = await edit();
    await press('ed-Barbell curl-w-0');
    await keys('3', '0');
    await press('key-close');
    expect(has('keypad')).toBe(false);
    await press('edit-update');
    expect(ex(store)[0]).toMatchObject({ kg: 30 });
    expect(ex(store)[0].each).toBe(undefined);
    await press('wk-r-edit');
    await press('ed-Barbell curl-w-0');
    await press('key-auto');
    await press('edit-update');
    expect(ex(store)[0].kg).toBe(undefined);
  });

  test('a rep range, and an unfinished one keeps what makes sense', async () => {
    const store = await edit();
    await press('ed-Hammer curl-r-0');
    await keys('6', 'to', '9');
    await press('ed-Triceps pushdown-r-0');
    await keys('1', '2', 'to');
    await press('edit-update');
    expect(ex(store)[2].reps).toBe('6–9');
    expect(ex(store)[1].reps).toBe('12');
  });

  test('the pad’s bin takes one set out, Undo brings it back; one set always stays', async () => {
    await edit();
    await press('ed-Hammer curl-w-1');
    await keys('1', '4');
    await press('ed-Hammer curl-w-0');
    await press('key-trash');
    await wait();
    expect(has('ed-Hammer curl-row-1')).toBe(false);
    expect(has('ed-Hammer curl-less')).toBe(false);
    await press('toast-action');
    expect(has('ed-Hammer curl-row-1')).toBe(true);
  });

  test('changed and put back is no change: Update is grey and Cancel just leaves', async () => {
    await edit();
    await press('ed-Hammer curl-more');
    expect(screen.getByTestId('edit-update').props.accessibilityState.disabled).toBe(false);
    await press('ed-Hammer curl-less');
    expect(screen.getByTestId('edit-update').props.accessibilityState.disabled).toBe(true);
    await press('edit-cancel');
    expect(has('discard-sheet')).toBe(false);
    expect(has('edit-lifts')).toBe(false);
  });

  test('phone Back: first the pad, then the question, only with changes', async () => {
    const store = await edit();
    await press('ed-Barbell curl-w-0');
    await keys('4', '0');
    await phoneBack();
    expect(has('keypad')).toBe(false);
    expect(has('edit-lifts')).toBe(true);
    await phoneBack();
    expect(has('discard-sheet')).toBe(true);
    await press('discard-go');
    expect(has('edit-lifts')).toBe(false);
    expect(ex(store)).toEqual(ROW.ex);
  });

  test('a note, a swap and a removal from the menu are kept with Update', async () => {
    const store = await edit();
    await press('ed-Barbell curl-menu');
    await press('edit-note');
    await fireEvent.changeText(screen.getByTestId('edit-note-input'), 'slow down');
    await press('edit-note-save');
    expect(text('ed-Barbell curl-note')).toBe('slow down');
    await press('ed-Hammer curl-menu');
    await press('edit-remove');
    await press('edit-update');
    expect(ex(store).map((x) => x.n)).toEqual(['Barbell curl', 'Triceps pushdown']);
    expect(store.get().profile.liftNotes['Barbell curl']).toBe('slow down'); // it belongs to the lift
  });

  test('a typed number is not lost when the next tap is another button', async () => {
    const store = await edit();
    await press('ed-Barbell curl-w-0');
    await keys('3', '5');
    await press('ed-Barbell curl-more');
    await press('edit-update');
    expect(ex(store)[0]).toMatchObject({ sets: 4, kg: 35 });
  });

  test('minus after typing keeps what was typed too', async () => {
    const store = await edit();
    await press('ed-Barbell curl-w-0');
    await keys('3', '5');
    await press('ed-Barbell curl-less');
    await press('edit-update');
    expect(ex(store)[0]).toMatchObject({ sets: 2, kg: 35 });
  });

  test('a routine without a name keeps the old one', async () => {
    const store = await edit();
    await fireEvent.changeText(screen.getByTestId('wk-r-name'), '');
    await press('ed-Hammer curl-more');
    await press('edit-update');
    expect(store.get().profile.routines[0].name).toBe('Arms');
  });
});
