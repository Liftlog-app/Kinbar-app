import { GOOGLE_WEB_CLIENT_ID } from './config';

// Google's own account picker. The native part isn't in Expo Go or the web preview, so it loads
// only when used and answers { error: 'unavailable' } there.
const lib = () => {
  const { GoogleSignin, isErrorWithCode, statusCodes } = require('@react-native-google-signin/google-signin');
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
  return { GoogleSignin, isErrorWithCode, statusCodes };
};

export const google = {
  // { idToken } | { cancelled: true } | { error: 'offline' | 'play' | 'unavailable' | 'other', code }
  async signIn() {
    let g;
    try {
      g = lib();
    } catch {
      return { error: 'unavailable' };
    }
    try {
      await g.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const r = await g.GoogleSignin.signIn();
      if (r.type !== 'success') return { cancelled: true };
      return r.data && r.data.idToken ? { idToken: r.data.idToken } : { error: 'other', code: 'no-token' };
    } catch (e) {
      const code = String((e && e.code) || '');
      const S = g.statusCodes || {};
      if (code === S.SIGN_IN_CANCELLED || code === S.IN_PROGRESS) return { cancelled: true };
      if (code === S.PLAY_SERVICES_NOT_AVAILABLE) return { error: 'play' };
      // 7 = NETWORK_ERROR in Google Play services.
      return { error: code === '7' || code === 'NETWORK_ERROR' ? 'offline' : 'other', code };
    }
  },
  // Forget the picked account, so the next login asks again. Never blocks a log out.
  async signOut() {
    try {
      await lib().GoogleSignin.signOut();
    } catch {
      // Nothing to undo.
    }
  },
  async revoke() {
    try {
      await lib().GoogleSignin.revokeAccess();
    } catch {
      await google.signOut();
    }
  },
};
