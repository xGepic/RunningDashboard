import { HttpErrorResponse } from '@angular/common/http';
import { t } from './language';

/** Field errors as the API reports them in its problem details, keyed by field name. */
export type FieldErrors = Record<string, string[]>;

/** Where errors that belong to no single field go. */
export const formError = 'form';

/**
 * The field errors the API reported for a failed save, in the Language (the API writes them in English); without any
 * (e.g. the API was down), `fallback` for the form.
 */
export function fieldErrorsOf(response: HttpErrorResponse, fallback: string): FieldErrors {
  const errors: FieldErrors | undefined = response.error?.errors;
  if (!errors) return { [formError]: [fallback] };
  return Object.fromEntries(Object.entries(errors).map(([field, messages]) => [field, messages.map((message) => t(message))]));
}
