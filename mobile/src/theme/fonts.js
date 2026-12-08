import { useFonts } from 'expo-font';
import Ionicons from '@expo/vector-icons/Ionicons';
// Per-weight imports so only these six font files ship (the package index pulls in all of them).
import { Barlow_400Regular } from '@expo-google-fonts/barlow/400Regular';
import { Barlow_600SemiBold } from '@expo-google-fonts/barlow/600SemiBold';
import { Barlow_700Bold } from '@expo-google-fonts/barlow/700Bold';
import { BarlowCondensed_300Light } from '@expo-google-fonts/barlow-condensed/300Light';
import { BarlowCondensed_600SemiBold } from '@expo-google-fonts/barlow-condensed/600SemiBold';
import { BarlowCondensed_700Bold } from '@expo-google-fonts/barlow-condensed/700Bold';

// Returns { ready, loaded }. ready is true once fonts loaded OR failed, so the app
// never hangs on a font error; components then fall back to system fonts.
export function useKinbarFonts() {
  const [loaded, error] = useFonts({
    Barlow_400Regular,
    Barlow_600SemiBold,
    Barlow_700Bold,
    BarlowCondensed_300Light,
    BarlowCondensed_600SemiBold,
    BarlowCondensed_700Bold,
    ...Ionicons.font, // tab bar icons
  });
  return { ready: loaded || !!error, loaded: loaded && !error };
}
