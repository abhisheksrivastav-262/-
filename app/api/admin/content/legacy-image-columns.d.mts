export function missingOptionalImageColumn(error: unknown, expectedTable: string): string | null;
export function retryWithoutMissingImageAlt<TValues extends Record<string, unknown>, TResult extends { data: unknown; error: unknown }>(
  operation: (values: TValues) => PromiseLike<TResult>,
  table: string,
  inputValues: TValues,
): Promise<TResult & { skippedColumns: string[] }>;
export function legacyImageColumnWarning(skippedColumns: string[] | undefined): string | null;
