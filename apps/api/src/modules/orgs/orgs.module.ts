import { Global, Module } from '@nestjs/common';
import { AccessService } from './access.service';
import { OrgsController } from './orgs.controller';
import { OrgsService } from './orgs.service';

/** Organisations, memberships, invitations; AccessService (live permission resolution) is global. */
@Global()
@Module({
  controllers: [OrgsController],
  providers: [AccessService, OrgsService],
  exports: [AccessService, OrgsService],
})
export class OrgsModule {}
