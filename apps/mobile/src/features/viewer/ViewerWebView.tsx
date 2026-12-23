import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import { StyleSheet } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { color, palette } from '../../theme';
import { VIEWER_JS } from './viewer-bundle.generated';

export type ViewerMode = 'solid' | 'margin' | 'wire';
export interface ViewerHandle {
  loadDemo: () => void;
  loadBase64: (format: 'stl' | 'glb', base64: string) => void;
  setMode: (m: ViewerMode) => void;
  reset: () => void;
}
export type ViewerEvent =
  { type: 'ready' } | { type: 'loaded'; triangles?: number } | { type: 'error'; message: string };

/**
 * three.js viewer in a WebView (chosen over expo-gl + r3f/native because it
 * builds reliably on both platforms and three's STL/GLTF loaders + OrbitControls
 * run unmodified). The bundle is inlined, so nothing loads from a CDN.
 */
export const ViewerWebView = forwardRef<ViewerHandle, { onEvent?: (e: ViewerEvent) => void }>(
  function ViewerWebView({ onEvent }, ref) {
    const web = useRef<WebView>(null);
    const html = useMemo(() => {
      const t = {
        restoration: color.surfaceRaised,
        gingiva: color.border,
        margin: palette.warningIcon,
        lightSky: color.onDark,
        lightGround: palette.forest800,
        lightKey: color.surfaceRaised,
        lightRim: palette.lime400,
      };
      return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><style>html,body{margin:0;height:100%;overflow:hidden;background:transparent;touch-action:none}canvas{display:block}</style></head><body><script>window.__DF_THEME__=${JSON.stringify(
        t,
      )};</script><script>${VIEWER_JS.replace(/<\/script>/g, '<\\/script>')}</script></body></html>`;
    }, []);

    const run = (js: string) => web.current?.injectJavaScript(`try{${js}}catch(e){}true;`);
    useImperativeHandle(ref, () => ({
      loadDemo: () => run('window.dfViewer.loadDemo()'),
      loadBase64: (format, b64) =>
        run(`window.dfViewer.loadBase64(${JSON.stringify(format)}, ${JSON.stringify(b64)})`),
      setMode: (m) => run(`window.dfViewer.setMode(${JSON.stringify(m)})`),
      reset: () => run('window.dfViewer.reset()'),
    }));

    return (
      <WebView
        ref={web}
        originWhitelist={['*']}
        source={{ html }}
        style={styles.web}
        containerStyle={styles.web}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        javaScriptEnabled
        // Protected preview: no long-press save/copy, no zoom of the page itself.
        allowsLinkPreview={false}
        textInteractionEnabled={false}
        setBuiltInZoomControls={false}
        onMessage={(e: WebViewMessageEvent) => {
          try {
            onEvent?.(JSON.parse(e.nativeEvent.data) as ViewerEvent);
          } catch {
            /* ignore */
          }
        }}
      />
    );
  },
);

const styles = StyleSheet.create({ web: { flex: 1, backgroundColor: 'transparent' } });
