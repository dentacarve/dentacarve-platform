// Same preset the earlier app uses (babel-preset-expo). the earlier app also adds the
// react-native-worklets plugin for Reanimated 4; DentaCarve doesn't ship
// Reanimated yet, so the plugin is left out.
module.exports = {
  presets: ['babel-preset-expo'],
};
