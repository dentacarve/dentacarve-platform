import { Global, Module } from '@nestjs/common';
import { WorkerClient } from '../../infra/worker/worker-client';
import { ProcessingService } from './processing.service';

/** Worker pipeline job handlers (preview.generate, dicom.deidentify). */
@Global()
@Module({
  providers: [ProcessingService],
  exports: [ProcessingService],
})
export class ProcessingModule {}

/** WorkerClient is provided by WorkerModule (global) so CasesModule can use it too. */
@Global()
@Module({ providers: [WorkerClient], exports: [WorkerClient] })
export class WorkerModule {}
