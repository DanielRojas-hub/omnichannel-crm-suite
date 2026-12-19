import { FieldType, defineObject } from 'twenty-sdk/define';

import {
  CHAT_TEAM_OBJECT,
  TEAM_AUTO_ASSIGN_FIELD,
  TEAM_CHATWOOT_ID_FIELD,
  TEAM_NAME_FIELD,
} from 'src/constants/universal-identifiers';

// Espejo del equipo de Chatwoot.
//
// Chatwoot asigna conversaciones a un agente **o** a un equipo, y la bandeja del
// agente se organiza por equipos. Sin el objeto no se puede filtrar por equipo
// ni saber a quién le toca una cola.
export default defineObject({
  universalIdentifier: CHAT_TEAM_OBJECT,
  nameSingular: 'chatTeam',
  namePlural: 'chatTeams',
  labelSingular: 'Support team',
  labelPlural: 'Support teams',
  description: 'A Chatwoot team that conversations can be assigned to',
  icon: 'IconUsers',
  isSearchable: true,
  // Lo llena solo la sincronización con Chatwoot: uno creado a mano en Twenty no
  // existe allí. Sin «+ Nuevo» para nadie; es la interfaz, no un cerrojo (#234).
  isUICreatable: false,
  labelIdentifierFieldMetadataUniversalIdentifier: TEAM_NAME_FIELD,
  fields: [
    {
      universalIdentifier: TEAM_NAME_FIELD,
      type: FieldType.TEXT,
      label: 'Name',
      icon: 'IconAbc',
      name: 'name',
    },
    {
      universalIdentifier: TEAM_CHATWOOT_ID_FIELD,
      type: FieldType.NUMBER,
      label: 'Chatwoot ID',
      description: 'Correlation key with Chatwoot',
      icon: 'IconHash',
      name: 'chatwootTeamId',
    },
    {
      universalIdentifier: TEAM_AUTO_ASSIGN_FIELD,
      type: FieldType.BOOLEAN,
      label: 'Auto-assign',
      description:
        'Whether Chatwoot distributes the conversations that arrive to this team by itself',
      icon: 'IconArrowsShuffle',
      name: 'allowAutoAssign',
      defaultValue: false,
    },
  ],
});
