/** Admin phones: which devices may open the hidden admin sign-in in the app. */
import {
  type AddTrustedDevice,
  type DeviceTrustResponse,
  DeviceTrustResponseSchema,
  type RenameTrustedDevice,
  type TrustedDeviceDto,
  TrustedDeviceDtoSchema,
} from '@dd/shared';
import { z } from 'zod';
import type { HttpClient } from './client';

const enc = encodeURIComponent;

export function createTrustedDeviceEndpoints(http: HttpClient) {
  return {
    app: {
      deviceTrust: (deviceId: string) =>
        http.request<DeviceTrustResponse>('POST', '/v1/app/device-trust', {
          body: { deviceId },
          anonymous: true,
          schema: DeviceTrustResponseSchema,
        }),
    },
    admin: {
      trustedDevices: () =>
        http.request<TrustedDeviceDto[]>('GET', '/v1/admin/trusted-devices', {
          schema: z.array(TrustedDeviceDtoSchema),
        }),
      addTrustedDevice: (body: AddTrustedDevice) =>
        http.request<TrustedDeviceDto>('POST', '/v1/admin/trusted-devices', {
          body,
          schema: TrustedDeviceDtoSchema,
        }),
      renameTrustedDevice: (id: string, body: RenameTrustedDevice) =>
        http.request<TrustedDeviceDto>('PUT', `/v1/admin/trusted-devices/${enc(id)}`, {
          body,
          schema: TrustedDeviceDtoSchema,
        }),
      removeTrustedDevice: (id: string) =>
        http.request<void>('DELETE', `/v1/admin/trusted-devices/${enc(id)}`),
    },
  };
}
