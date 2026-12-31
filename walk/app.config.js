const LOCATION = 'ALLI Walk uses your location only while you record a route, to draw it and measure its distance.';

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
  version: '0.4.0',
  ios: {
    ...config.ios,
    bundleIdentifier: 'io.alliapp.walk',
    buildNumber: '4',
    infoPlist: {
      UIBackgroundModes: ['location'],
      NSMotionUsageDescription: 'ALLI Walk counts your steps.',
      NSLocationWhenInUseUsageDescription: LOCATION,
      // Apple wants this text because the library could ask for "Always". ALLI Walk never does.
      NSLocationAlwaysAndWhenInUseUsageDescription: LOCATION,
    },
    privacyManifests: { NSPrivacyTracking: false, NSPrivacyTrackingDomains: [], NSPrivacyCollectedDataTypes: [] },
  },
  android: {
    package: 'io.alliapp.walk',
    versionCode: 4,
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
    './walk/with-lean-plist',
    ['expo-router', { root: './walk/app' }],
    ['expo-sensors', { motionPermission: 'ALLI Walk counts your steps.' }],
    [
      'expo-location',
      {
        locationWhenInUsePermission: LOCATION,
        locationAlwaysAndWhenInUsePermission: LOCATION,
        locationAlwaysPermission: false,
        motionUsagePermission: 'ALLI Walk counts your steps.',
        isIosBackgroundLocationEnabled: true,
        isAndroidBackgroundLocationEnabled: false,
        isAndroidForegroundServiceEnabled: true,
      },
    ],
  ],
});
