// A raw GraphQL client for the workflow builder mutations.
//
// The typed client the CLI generates covers records and part of the metadata,
// not the builder resolvers (`createWorkflowVersionStep`, `updateWorkflowVersionTrigger`,
// `activateWorkflowVersion`…), which live on `/graphql` next to the records
// but are not part of the generated schema. So: the same URL and the same
// token the typed client uses, read from the environment the executor sets
// (`TWENTY_API_URL`, `TWENTY_APP_ACCESS_TOKEN`), and a hand-written query.
//
// The token is the *delegated* one when a person triggered the run, which is
// the only case in which these mutations are allowed (`UserAuthGuard`): the
// installer is a button, never a cron.

export type GraphqlResult<T> = { data?: T; errors?: { message: string }[] };

export const graphql = async <T = unknown>(
  query: string,
  variables: Record<string, unknown> = {},
  endpoint: 'graphql' | 'metadata' = 'graphql',
): Promise<T> => {
  const url = `${(process.env.TWENTY_API_URL ?? '').replace(/\/$/, '')}/${endpoint}`;
  const token = process.env.TWENTY_APP_ACCESS_TOKEN ?? process.env.TWENTY_API_KEY ?? '';
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ query, variables }),
  });
  const body = (await response.json()) as GraphqlResult<T>;

  if (body.errors?.length) {
    throw new Error(body.errors.map((error) => error.message).join('; '));
  }

  if (!body.data) throw new Error(`GraphQL returned no data (HTTP ${response.status})`);

  return body.data;
};
