// Kinbar Expo app config. The bento build is its own app, "Kinbar V2" (Nheil, 2026-12-19),
// so it installs next to the old Kinbar dev app (com.nheil.kinbar.dev) and Lift Log
// (com.nheil.liftlog) instead of updating over them. It starts with its own empty data.
// CI sets KINBAR_BUILD to the run number so each dev APK has a higher versionCode.
const build = parseInt(process.env.KINBAR_BUILD || '1', 10);
// CI also sets KINBAR_V2_N, the "Kinbar V2 build N" number, shown at the bottom of More.
const buildN = process.env.KINBAR_V2_N || null;

// The app ID. The debug menu is only in com.nheil.kinbar.V2 (metro.config.js); the store build
// sets KINBAR_APP_ID=com.nheil.kinbar and gets none of it.
const id = process.env.KINBAR_APP_ID || 'com.nheil.kinbar.V2';

module.exports = {
  expo: {
    name: 'Kinbar V2',
    slug: 'kinbar',
    version: '0.1.0',
    extra: { buildN, appId: id }, // appId: src/debug checks it before it opens
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'dark',
    backgroundColor: '#0B0C0E',
    ios: {
      supportsTablet: false,
      bundleIdentifier: id,
      buildNumber: String(build),
    },
    android: {
      package: id,
      versionCode: build,
      // Kinbar has its own backup. Google's would keep a copy of the phone's data, health answers
      // included, that comes back after someone deletes it (privacy policy).
      allowBackup: false,
      adaptiveIcon: {
        backgroundColor: '#0A0A0B',
        backgroundImage: './assets/android-icon-background.png',
        foregroundImage: './assets/android-icon-foreground.png',
        monochromeImage: './assets/android-icon-monochrome.png',
      },
      blockedPermissions: [
        'android.permission.SYSTEM_ALERT_WINDOW',
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        // Rest-timer alerts use normal scheduled notifications. Google Play only allows
        // exact alarms for alarm-clock and calendar apps, so never ask for them.
        'android.permission.SCHEDULE_EXACT_ALARM',
        'android.permission.USE_EXACT_ALARM',
      ],
    },
    web: { favicon: './assets/favicon.png' },
    plugins: [
      // Rest-over notification: white feather in the status bar, Kinbar red accent.
      ['expo-notifications', { icon: './assets/notification-icon.png', color: '#d8342c' }],
      [
        'expo-splash-screen',
        {
          // The feather on the app's pure black, whatever the phone's setting (the app is dark only).
          image: './assets/splash-icon.png',
          backgroundColor: '#000000',
          imageWidth: 200,
        },
      ],
    ],
  },
};
