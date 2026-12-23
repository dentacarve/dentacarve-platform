import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { mediaProblem, type SocialMedia } from './draft';

/**
 * One picture or video from the phone's library. The picker keeps a PNG as PNG,
 * but its base64 copy is always JPEG, the only kind Instagram takes, so pictures
 * are saved from that copy. iPhone videos are turned into MP4.
 */
export async function pickMedia(kind: SocialMedia['type']): Promise<SocialMedia | null> {
  const image = kind === 'IMAGE';
  const r = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: [image ? 'images' : 'videos'],
    allowsMultipleSelection: false,
    quality: 0.85,
    base64: image,
    videoExportPreset: ImagePicker.VideoExportPreset.H264_1920x1080,
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  const a = r.canceled ? null : r.assets[0];
  if (!a) return null;

  let file = new File(a.uri);
  if (image) {
    if (!a.base64) throw new Error('This picture could not be read. Choose another one.');
    file = new File(Paths.cache, `social-${Date.now()}.jpg`);
    file.write(a.base64, { encoding: 'base64' });
  }
  const contentType = image ? 'image/jpeg' : (a.mimeType ?? 'video/mp4');
  const size = file.size ?? 0;
  const problem = mediaProblem({ type: kind, contentType, size });
  if (problem) throw new Error(problem);
  return {
    uri: file.uri,
    type: kind,
    contentType: contentType as SocialMedia['contentType'],
    size,
  };
}
