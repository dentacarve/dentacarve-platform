import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type AddTrustedDevice,
  AddTrustedDeviceSchema,
  type DeviceTrustRequest,
  DeviceTrustRequestSchema,
  DeviceTrustResponseSchema,
  type RenameTrustedDevice,
  RenameTrustedDeviceSchema,
  TrustedDeviceDtoSchema,
} from '@dd/shared';
import { z } from 'zod';
import {
  ApiAuth,
  type AuthContext,
  CurrentAuth,
  Public,
  RequirePermission,
} from '../../common/auth.decorators';
import { ApiZodBody, ApiZodResponse } from '../../common/openapi';
import { RateLimit } from '../../common/throttle';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { TrustedDevicesService } from './trusted-devices.service';

/** Who may use the console from a phone is part of managing staff. */
const P = 'user.manage';

@ApiTags('app')
@Controller('app')
export class DeviceTrustController {
  constructor(private readonly devices: TrustedDevicesService) {}

  @Public()
  @RateLimit({ limit: 30, windowSeconds: 60 })
  @Post('device-trust')
  @HttpCode(200)
  @ApiOperation({ summary: 'May this phone show the hidden admin sign-in? (yes or no only)' })
  @ApiZodBody(DeviceTrustRequestSchema)
  @ApiZodResponse(DeviceTrustResponseSchema)
  async trust(@Body(new ZodPipe(DeviceTrustRequestSchema)) body: DeviceTrustRequest) {
    return { trusted: await this.devices.isTrusted(body.deviceId) };
  }
}

@ApiTags('admin')
@ApiAuth()
@Controller('admin/trusted-devices')
export class TrustedDevicesAdminController {
  constructor(private readonly devices: TrustedDevicesService) {}

  @Get()
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: 'Phones that may open the admin sign-in in the app' })
  @ApiZodResponse(z.array(TrustedDeviceDtoSchema))
  list() {
    return this.devices.list();
  }

  @Post()
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: 'Add a phone by the device ID the app shows after 12 taps' })
  @ApiZodBody(AddTrustedDeviceSchema)
  @ApiZodResponse(TrustedDeviceDtoSchema)
  add(
    @CurrentAuth() a: AuthContext,
    @Body(new ZodPipe(AddTrustedDeviceSchema)) body: AddTrustedDevice,
  ) {
    return this.devices.add(a.userId, body);
  }

  @Put(':id')
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: 'Rename a phone' })
  @ApiZodBody(RenameTrustedDeviceSchema)
  @ApiZodResponse(TrustedDeviceDtoSchema)
  rename(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body(new ZodPipe(RenameTrustedDeviceSchema)) body: RenameTrustedDevice,
  ) {
    return this.devices.rename(a.userId, id, body.label);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: 'Remove a phone (the hidden entry stops working on it)' })
  remove(@CurrentAuth() a: AuthContext, @Param('id') id: string): Promise<void> {
    return this.devices.remove(a.userId, id);
  }
}
