import { useMemo } from 'react';
import { Skia, useTypeface } from '@shopify/react-native-skia';

// Plus Jakarta Sans for what is drawn on a canvas. Each weight is read once and then kept, so a
// ruler or wheel has its numbers from its first frame. Onboarding reads both ahead of time.
const FILES = {
  500: require('@expo-google-fonts/plus-jakarta-sans/500Medium/PlusJakartaSans_500Medium.ttf'),
  600: require('@expo-google-fonts/plus-jakarta-sans/600SemiBold/PlusJakartaSans_600SemiBold.ttf'),
  700: require('@expo-google-fonts/plus-jakarta-sans/700Bold/PlusJakartaSans_700Bold.ttf'),
  800: require('@expo-google-fonts/plus-jakarta-sans/800ExtraBold/PlusJakartaSans_800ExtraBold.ttf'),
};
const kept = {};
export function useFace(w) {
  const got = useTypeface(kept[w] ? null : FILES[w]);
  if (got) kept[w] = got;
  return kept[w] || null;
}
export function useSkFont(w, size) {
  if (!FILES[w]) throw new Error(`No canvas font of weight ${w}`); // or the numbers would just be missing
  const face = useFace(w);
  return useMemo(() => (face ? Skia.Font(face, size) : null), [face, size]);
}
