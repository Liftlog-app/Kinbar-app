import { Linking } from 'react-native';

// Kinbar's own pages, opened in the phone's browser. Resolves false when nothing could open them.
export const PRIVACY_URL = 'https://kinbar.app/privacy.html';
export const HEALTH_URL = 'https://kinbar.app/health-privacy.html';
export const openWeb = (url) => Linking.openURL(url).then(() => true, () => false);
