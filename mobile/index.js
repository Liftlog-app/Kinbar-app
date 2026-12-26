import { registerRootComponent } from 'expo';

import App from './App';
import { withDebug } from './src/debug';

// Registers the app as 'main' for Expo Go and native builds. withDebug adds the debug menu in
// test builds; the store app gets src/debugOff.js, which returns the app as it is.
registerRootComponent(withDebug(App));
