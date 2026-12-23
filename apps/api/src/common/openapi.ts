/**
 * Zod -> OpenAPI glue so /docs shows the real request/response shapes from
 * @dd/shared (single source of truth; no duplicated DTO classes).
 */
import { applyDecorators } from '@nestjs/common';
import { ApiBody, ApiOkResponse, ApiQuery } from '@nestjs/swagger';
import type { ZodTypeAny } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';

export function zodJsonSchema(schema: ZodTypeAny): Record<string, unknown> {
  const out = zodToJsonSchema(schema, { target: 'openApi3', $refStrategy: 'none' }) as Record<
    string,
    unknown
  >;
  delete out.$schema;
  return out;
}

export const ApiZodBody = (schema: ZodTypeAny) =>
  ApiBody({ schema: zodJsonSchema(schema) as never });

export const ApiZodResponse = (schema: ZodTypeAny, description = 'OK') =>
  ApiOkResponse({ description, schema: zodJsonSchema(schema) as never });

/** Document each top-level property of a zod object as a query parameter. */
export function ApiZodQuery(schema: ZodTypeAny) {
  const json = zodJsonSchema(schema) as {
    properties?: Record<string, Record<string, unknown>>;
    required?: string[];
  };
  const props = json.properties ?? {};
  return applyDecorators(
    ...Object.entries(props).map(([name, s]) =>
      ApiQuery({ name, required: json.required?.includes(name) ?? false, schema: s as never }),
    ),
  );
}
