import { type PipeTransform } from '@nestjs/common';
import { type ZodTypeAny, type z } from 'zod';

/** `@Body(new ZodPipe(CreateCaseRequestSchema)) body: CreateCaseRequest` — schemas come from @dd/shared. */
export class ZodPipe<T extends ZodTypeAny> implements PipeTransform<unknown, z.infer<T>> {
  constructor(private readonly schema: T) {}
  transform(value: unknown): z.infer<T> {
    return this.schema.parse(value);
  }
}
