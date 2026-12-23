import {
  SOCIAL_MAX_IMAGE_BYTES,
  SOCIAL_MAX_VIDEO_BYTES,
  SOCIAL_VIDEO_TYPES,
  type SocialMediaType,
  type SocialUploadRequest,
} from '@dd/shared';

export interface PickedMedia {
  file: Blob;
  type: SocialMediaType;
  contentType: SocialUploadRequest['contentType'];
  /** Object URL for the preview. */
  url: string;
}

const MAX_SIDE = 2048;

/** Every platform takes JPEG (Instagram takes nothing else), so pictures are always sent as JPEG. */
async function toJpeg(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file).catch(() => {
    throw new Error('This picture cannot be opened. Use a JPG or PNG.');
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.9));
  if (!blob) throw new Error('This picture cannot be used. Try another one.');
  return blob;
}

export async function pickMedia(file: File): Promise<PickedMedia> {
  if (file.type.startsWith('image/')) {
    const jpeg = await toJpeg(file);
    if (jpeg.size > SOCIAL_MAX_IMAGE_BYTES) throw new Error('Pictures can be up to 5 MB.');
    return {
      file: jpeg,
      type: 'IMAGE',
      contentType: 'image/jpeg',
      url: URL.createObjectURL(jpeg),
    };
  }
  const contentType = SOCIAL_VIDEO_TYPES.find((t) => t === file.type);
  if (!contentType) throw new Error('Use a JPG or PNG picture, or an MP4 or MOV video.');
  if (file.size > SOCIAL_MAX_VIDEO_BYTES) throw new Error('Videos can be up to 100 MB.');
  return { file, type: 'VIDEO', contentType, url: URL.createObjectURL(file) };
}
