import { MetadataApiClient } from 'twenty-client-sdk/metadata';

import { MANAGE_CHATWOOT_FLAG_KEY } from 'src/constants/universal-identifiers';

/**
 * ¿Puede quien llama administrar el chat —canales, panel de Chatwoot,
 * plantillas, etiquetas—?
 *
 * Se comprueba en el servidor y no ocultando el botón: esconder un control no
 * es un permiso, y la ruta es alcanzable por quien conozca su URL.
 *
 * Vale como permiso ser administrador del workspace —`canUpdateAllSettings`, que
 * es lo que Twenty entiende por admin— o tener el permiso de Aplicaciones,
 * que es el mismo que gobierna la pantalla desde la que se pide.
 *
 * Vivía dentro de `chatwoot-manage-inbox`, con una copia en
 * `chat-sync-templates`; ahora la comparten, con la ruta de etiquetas (#282).
 */
export const canManageChatwoot = async (workspaceMemberId: string | null): Promise<boolean> => {
  // Una API key o un agente no son un miembro del workspace: no hay a quién
  // atribuir la decisión.
  if (workspaceMemberId === null) return false;

  // `currentUser` resuelve al llamante real, no a la app, y sus
  // `permissionFlags` ya vienen expandidos: un rol con `canUpdateAllSettings`
  // los trae todos, así que el administrador entra sin que haya que preguntar
  // por su rol.
  //
  // Se consulta esto y no `getRoles` a propósito. `getRoles` está protegido por
  // el flag ROLES, que casi nadie tiene, y la consulta se autoriza contra el
  // llamante —no contra el rol de la app—: usarlo denegaba a todo el mundo
  // menos a quien ya administraba roles, que es justo al revés de lo que hace
  // falta. Se descubrió demotando al único miembro del workspace y viendo la
  // llamada romper con «Entity performing the request does not have
  // permission».
  const { currentUser } = await new MetadataApiClient().query({
    currentUser: { currentUserWorkspace: { permissionFlags: true } },
  });

  const flags: string[] = (currentUser?.currentUserWorkspace?.permissionFlags ?? []) as string[];

  return flags.includes(MANAGE_CHATWOOT_FLAG_KEY);
};
