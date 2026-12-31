const { withInfoPlist } = require('expo/config-plugins');

/**
 * Takes out of the iPhone app what libraries add for features ALLI Walk does not have: Apple asks about every
 * permission text and background mode it finds. First in the list of plugins, because the first one has the last word.
 */
module.exports = (config) =>
  withInfoPlist(config, (c) => {
    for (const key of ['NSCameraUsageDescription', 'NSPhotoLibraryUsageDescription', 'NSPhotoLibraryAddUsageDescription', 'NSMicrophoneUsageDescription', 'NSFaceIDUsageDescription']) {
      delete c.modResults[key];
    }
    c.modResults.UIBackgroundModes = ['location'];
    c.modResults.NSAppTransportSecurity = { NSAllowsArbitraryLoads: false };
    return c;
  });
