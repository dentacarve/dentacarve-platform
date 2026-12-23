/** Phones allowed to open the hidden admin sign-in inside the app. */
import { z } from 'zod';

export const DeviceIdSchema = z
  .string()
  .trim()
  .min(8, 'Paste the full device ID')
  .max(128)
  .regex(/^[A-Za-z0-9-]+$/, 'A device ID has only letters, numbers and dashes');

export const DeviceTrustRequestSchema = z.object({ deviceId: DeviceIdSchema });
export type DeviceTrustRequest = z.infer<typeof DeviceTrustRequestSchema>;
export const DeviceTrustResponseSchema = z.object({ trusted: z.boolean() });
export type DeviceTrustResponse = z.infer<typeof DeviceTrustResponseSchema>;

export const TrustedDeviceDtoSchema = z.object({
  id: z.string(),
  deviceId: z.string(),
  label: z.string(),
  platform: z.enum(['ios', 'android']).nullable(),
  addedByName: z.string().nullable(),
  createdAt: z.string(),
  lastSeenAt: z.string().nullable(),
});
export type TrustedDeviceDto = z.infer<typeof TrustedDeviceDtoSchema>;

const LabelSchema = z.string().trim().min(1, 'Give the phone a name').max(120);

export const AddTrustedDeviceSchema = z.object({
  deviceId: DeviceIdSchema,
  label: LabelSchema,
  platform: z.enum(['ios', 'android']).nullish(),
});
export type AddTrustedDevice = z.infer<typeof AddTrustedDeviceSchema>;

export const RenameTrustedDeviceSchema = z.object({ label: LabelSchema });
export type RenameTrustedDevice = z.infer<typeof RenameTrustedDeviceSchema>;
