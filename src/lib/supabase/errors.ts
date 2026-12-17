export interface DatabaseErrorLike {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
}

export interface DatabaseHealthStatus {
  ok: boolean;
  code: string | null;
  message: string | null;
  requiresGrantMigration: boolean;
  fixSqlPath: string;
}

export class DatabaseSetupError extends Error {
  readonly code: string | null;
  readonly requiresGrantMigration: boolean;

  constructor(
    message: string,
    options?: { code?: string | null; requiresGrantMigration?: boolean }
  ) {
    super(message);
    this.name = "DatabaseSetupError";
    this.code = options?.code ?? null;
    this.requiresGrantMigration = Boolean(options?.requiresGrantMigration);
  }
}

export function isPermissionDeniedError(err: DatabaseErrorLike | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === "42501" ||
    Boolean(err.message?.toLowerCase().includes("permission denied"))
  );
}

export function isMissingSchemaError(err: DatabaseErrorLike | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === "42P01" ||
    err.code === "42703" ||
    err.code === "PGRST204" ||
    err.code === "PGRST205" ||
    Boolean(err.message?.toLowerCase().includes("does not exist")) ||
    Boolean(err.message?.toLowerCase().includes("schema cache"))
  );
}

export function formatSupabaseMutationError(
  err: DatabaseErrorLike | string | null | undefined,
  fallbackMessage: string
): string {
  if (!err) return fallbackMessage;
  const errObj: DatabaseErrorLike =
    typeof err === "string" ? { message: err } : err;

  if (isPermissionDeniedError(errObj)) {
    return "Supabase permission denied (42501). Run supabase/migrations/002_repair_grants_and_site_settings.sql in your Supabase SQL Editor to grant table access.";
  }

  if (isMissingSchemaError(errObj)) {
    return `Supabase schema is out of date (${errObj.code ?? "schema"}). Run supabase/migrations/002_repair_grants_and_site_settings.sql in Supabase SQL Editor. (${errObj.message ?? ""})`;
  }

  if (errObj.message?.trim()) {
    return `${fallbackMessage} (${errObj.message.trim()})`;
  }

  return fallbackMessage;
}
