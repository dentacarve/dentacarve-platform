import { Share, TurboModuleRegistry, type TurboModule } from 'react-native';

// RN core still ships the native Clipboard module (RCTClipboard / ClipboardModule).
// Looking it up through TurboModuleRegistry avoids both a new native dependency
// (no pod install / Gradle download) and the deprecated deep import warning.
interface ClipboardSpec extends TurboModule {
  setString(content: string): void;
}
const NativeClipboard = TurboModuleRegistry.get<ClipboardSpec>('Clipboard');

/** Copy text; falls back to the share sheet (which has its own Copy action). */
export async function copyText(value: string): Promise<'copied' | 'shared'> {
  try {
    if (!NativeClipboard) throw new Error('clipboard unavailable');
    NativeClipboard.setString(value);
    return 'copied';
  } catch {
    await Share.share({ message: value }).catch(() => undefined);
    return 'shared';
  }
}
