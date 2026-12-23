import { Module } from '@nestjs/common';
import { DeviceTrustController, TrustedDevicesAdminController } from './trusted-devices.controller';
import { TrustedDevicesService } from './trusted-devices.service';

/** Allow-list of phones that may open the hidden admin sign-in in the app. */
@Module({
  controllers: [DeviceTrustController, TrustedDevicesAdminController],
  providers: [TrustedDevicesService],
})
export class TrustedDevicesModule {}
