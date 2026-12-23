import * as ImagePicker from 'expo-image-picker';

export interface PickedImage {
  uri: string;
  name: string;
  size: number;
  mimeType: string;
}

/**
 * Opens the phone's photo library (not Files) to choose one or more images.
 * HEIC photos come back as JPEG so the designer can open them anywhere.
 */
export async function pickImages(limit = 10): Promise<PickedImage[] | null> {
  const r = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: limit > 1,
    selectionLimit: limit,
    quality: 0.9,
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  if (r.canceled) return null;
  return r.assets.map((a, i) => {
    const ext = (a.mimeType ?? 'image/jpeg').split('/')[1]?.replace('jpeg', 'jpg') ?? 'jpg';
    return {
      uri: a.uri,
      name: a.fileName ?? `photo-${Date.now()}-${i + 1}.${ext}`,
      size: a.fileSize ?? 0,
      mimeType: a.mimeType ?? 'image/jpeg',
    };
  });
}
