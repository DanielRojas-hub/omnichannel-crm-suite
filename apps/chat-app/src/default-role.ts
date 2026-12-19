import { defineApplicationRole } from 'twenty-sdk/define';

import {
  APP_DISPLAY_NAME,
  DEFAULT_ROLE_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

export default defineApplicationRole({
  universalIdentifier: DEFAULT_ROLE_UNIVERSAL_IDENTIFIER,
  label: `${APP_DISPLAY_NAME} default function role`,
  description:
    'The role Chat’s logic functions run as. It can read and write records, but never destroy them: a sync error must not delete CRM data.',
  canReadAllObjectRecords: true,
  canUpdateAllObjectRecords: true,
  canSoftDeleteAllObjectRecords: true,
  canDestroyAllObjectRecords: false,
  // Con este rol solo corre la app. Sin estas tres líneas el servidor las pone
  // a true, y el rol salía en el selector de roles de los miembros con
  // lectura, escritura y borrado sobre todos los registros.
  canBeAssignedToUsers: false,
  canBeAssignedToAgents: false,
  canBeAssignedToApiKeys: false,
  // La única flag de sistema, y la exige una función concreta: `runAgent()` está
  // tras `SettingsPermissionGuard(AI)`, así que sin esto los cuatro agentes de
  // fondo de F10 fallan con «Entity performing the request does not have
  // permission». Es el mismo permiso que declara la app oficial `call-recorder`,
  // que resume grabaciones por el mismo camino.
  //
  // Da acceso a ejecutar agentes, no a configurar la IA del workspace: eso es
  // `AI_SETTINGS`, que no se pide.
  permissionFlagUniversalIdentifiers: [
    // SystemPermissionFlag.AI — el paquete no se importa aquí para no arrastrar
    // `twenty-shared` a la app; el identificador es estable y está en
    // `packages/twenty-shared/src/constants/SystemPermissionFlag.ts`.
    '1c7f09a7-367d-568b-a0e8-c274eccd6ee3',
  ],
  // Del resto de flags, ninguna. Se probó darle ROLES para poder consultar
  // `getRoles` y comprobar si el llamante es administrador, y no sirve: esa
  // consulta se autoriza contra el llamante, no contra este rol, así que
  // denegaba a todo el que no administrase roles ya. La comprobación se hace
  // ahora con `currentUser`, que cualquiera puede leer de sí mismo.
});
