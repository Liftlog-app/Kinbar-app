// Kinbar Expo app config. Dev builds use their own app ID so they install
// next to the current Lift Log app (com.nheil.liftlog) without touching its data.
// CI sets KINBAR_BUILD to the run number so each dev APK has a higher versionCode.
const build = parseInt(process.env.KINBAR_BUILD || '1', 10);

module.exports = {
  expo: {
    name: 'Kinbar',
    slug: 'kinbar',
    version: '0.1.0',
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'automatic',
    backgroundColor: '#0B0C0E',
    ios: {
      supportsTablet: false,
      bundleIdentifier: 'com.nheil.kinbar.dev',
      buildNumber: String(build),
    },
    android: {
      package: 'com.nheil.kinbar.dev',
      versionCode: build,
      adaptiveIcon: {
        backgroundColor: '#0B0C0E',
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
      // Rest-over notification: white Progress bar mark in the status bar, Kinbar red accent.
      ['expo-notifications', { icon: './assets/notification-icon.png', color: '#d8342c' }],
      [
        'expo-splash-screen',
        {
          // Progress bar mark, matching the phone's light or dark setting.
          image: './assets/splash-icon-light.png',
          backgroundColor: '#FFFFFF',
          imageWidth: 200,
          dark: { image: './assets/splash-icon.png', backgroundColor: '#0B0C0E' },
        },
      ],
    ],
  },
};
