// De qué cuenta es un evento, y si este workspace puede aceptarlo.
//
// Cada workspace de Twenty es una cuenta de Chatwoot (ESQUEMA §4), y el receptor
// cruza el `account.id` del evento con la suya desde #48. Hasta #42 había un hueco:
// un workspace **sin aprovisionar** no tenía cuenta con la que cruzar, se saltaba
// el cruce y espejaba cualquier evento firmado con el secreto del entorno. Ahora
// lo rechaza, con el motivo dicho: aprovisionar es un paso de la instalación
// (`docs/runbooks/railway.md` §11), no algo opcional.

/** Por qué se rechaza el evento, o `null` si es de la cuenta de este workspace. */
export const accountMismatch = (
  ownAccountId: number | string | null | undefined,
  eventAccountId: number | string | null | undefined,
): string | null => {
  if (ownAccountId === null || ownAccountId === undefined || ownAccountId === '') {
    return 'this workspace is not provisioned: it has no Chatwoot account to check the event against (docs/runbooks/railway.md §11)';
  }

  if (Number(eventAccountId) !== Number(ownAccountId)) {
    return `the event is of Chatwoot account ${eventAccountId ?? '?'} and this workspace is ${ownAccountId}`;
  }

  return null;
};
