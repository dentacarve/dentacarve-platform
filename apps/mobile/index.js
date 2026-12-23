/**
 * @format
 */
import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';
import { installBackgroundPushHandler } from './src/lib/push';

// Required by @react-native-firebase/messaging: a top-level background /
// quit-state handler (the earlier app index.js). No-op when Firebase isn't configured yet
// (no google-services.json / GoogleService-Info.plist) — see docs/PUSH.md.
installBackgroundPushHandler();

AppRegistry.registerComponent(appName, () => App);
