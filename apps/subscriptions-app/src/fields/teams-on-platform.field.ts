import { FieldType, RelationType, defineField } from 'twenty-sdk/define';

import { PLATFORM_OBJECT, TEAMS_ON_PLATFORM_FIELD, TEAM_OBJECT, TEAM_PLATFORM_FIELD } from 'src/constants/universal-identifiers';

// Inverse side of `team.platform`.
export default defineField({
  universalIdentifier: TEAMS_ON_PLATFORM_FIELD,
  objectUniversalIdentifier: PLATFORM_OBJECT,
  type: FieldType.RELATION,
  name: 'teams',
  label: 'Teams',
  description: 'The teams that sell for this platform.',
  icon: 'IconUsersGroup',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: TEAM_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: TEAM_PLATFORM_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
