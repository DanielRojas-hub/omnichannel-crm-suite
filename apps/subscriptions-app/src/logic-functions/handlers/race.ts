// Create-or-reread, for the objects with a unique index.
//
// Two runs of the same workflow can race — a retried step, a payment event
// delivered twice — and both find nothing and both create. With the unique
// index the second insert fails, and that failure becomes "read what the other
// one wrote" instead of a failed run. Copied from the Chat app's mirror
// (`handlers/chatwoot-webhook/mirror-shared.ts`), which closed the same race
// for its webhooks.

export const isUniqueViolation = (error: unknown): boolean => {
  const messages: string[] = [];

  if (error instanceof Error && typeof error.message === 'string') {
    messages.push(error.message);
  }

  const nested = (error as { errors?: { message?: unknown }[] } | null)?.errors;

  for (const entry of nested ?? []) {
    if (typeof entry?.message === 'string') messages.push(entry.message);
  }

  return messages.some((message) =>
    /duplicate key|unique constraint|violates unique|already exists|DUPLICATE/i.test(message),
  );
};

export const createUnlessRaced = async <T>(
  create: () => Promise<T>,
  reread: () => Promise<T>,
): Promise<T> => {
  try {
    return await create();
  } catch (caught) {
    if (!isUniqueViolation(caught)) throw caught;

    return reread();
  }
};
