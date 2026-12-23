import type { ServiceContent } from '../services';

/** Translatable fields of a service page (slug, case types, guides and keywords stay shared). */
export type ServiceText = Pick<
  ServiceContent,
  | 'name'
  | 'shortName'
  | 'title'
  | 'description'
  | 'serviceType'
  | 'intro'
  | 'scope'
  | 'inputs'
  | 'outputs'
  | 'notes'
  | 'faqs'
>;

export type ServiceTranslations = Record<string, ServiceText>;
