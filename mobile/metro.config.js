// The debug menu (src/debug) is only for the test app, com.nheil.kinbar.V2. In a build with any
// other app ID, every import of that folder gets src/debugOff.js instead, so none of its code is
// in the store app. __tests__/storeBuild.test.js and scripts/check-store-bundle.js check it.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const TEST_ID = 'com.nheil.kinbar.V2';
const appId = () => require('./app.config.js').expo.android.package;
const OFF = path.join(__dirname, 'src', 'debugOff.js');
const DIR = path.join(__dirname, 'src', 'debug') + path.sep;

function withoutDebug(next, id) {
  if (id === TEST_ID) return next;
  return (context, name, platform) => {
    const got = next ? next(context, name, platform) : context.resolveRequest(context, name, platform);
    return got && got.type === 'sourceFile' && got.filePath.startsWith(DIR) ? { type: 'sourceFile', filePath: OFF } : got;
  };
}

const config = getDefaultConfig(__dirname);
config.resolver.resolveRequest = withoutDebug(config.resolver.resolveRequest, appId());
// Two app IDs must never share a cached bundle.
config.cacheVersion = `${config.cacheVersion || ''}${appId()}`;

module.exports = config;
module.exports.withoutDebug = withoutDebug;
