/**
 * ALLI Walk: its own app, with its own id, icon and permissions. It has no INTERNET permission, so
 * Android itself guarantees that a walk never leaves the phone.
 */
module.exports = (config) => ({
  ...config,
  name: 'ALLI Walk',
  scheme: 'alliwalk',
  // Typed routes are one file for the whole repository, and it belongs to the member app.
  experiments: { ...config.experiments, typedRoutes: false },
  icon: './walk/assets/icon.png',
  splash: { image: './walk/assets/splash.png', resizeMode: 'contain', backgroundColor: '#22C55E' },
  ios: { ...config.ios, bundleIdentifier: 'io.alliapp.walk' },
  android: {
    package: 'io.alliapp.walk',
    versionCode: 1,
    allowBackup: false,
    adaptiveIcon: { foregroundImage: './walk/assets/adaptive.png', backgroundColor: '#22C55E' },
    permissions: [
      'ACCESS_COARSE_LOCATION',
      'ACCESS_FINE_LOCATION',
      'ACTIVITY_RECOGNITION',
      'FOREGROUND_SERVICE',
      'FOREGROUND_SERVICE_LOCATION',
      'POST_NOTIFICATIONS',
      // expo-task-manager hands each position over as a job that Android refuses, with a crash, without this.
      'RECEIVE_BOOT_COMPLETED',
    ],
    blockedPermissions: [
      'android.permission.INTERNET',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.CAMERA',
      'android.permission.RECORD_AUDIO',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
      // Where an install came from: Expo can read it, ALLI Walk never does.
      'com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE',
    ],
  },
  plugins: [
    ['expo-router', { root: './walk/app' }],
    ['expo-sensors', { motionPermission: 'ALLI Walk counts your steps while you record a walk.' }],
    [
      'expo-location',
      {
        locationWhenInUsePermission: 'ALLI Walk uses your location to draw your route and measure its distance.',
        isAndroidBackgroundLocationEnabled: false,
        isAndroidForegroundServiceEnabled: true,
      },
    ],
  ],
});
