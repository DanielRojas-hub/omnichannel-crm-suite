import {
  FieldType,
  OnDeleteAction,
  RelationType,
  defineObject,
} from 'twenty-sdk/define';

import {
  PLATFORM_OBJECT,
  TEAMS_ON_PLATFORM_FIELD,
  TEAM_DESCRIPTION_FIELD,
  TEAM_IS_ACTIVE_FIELD,
  TEAM_NAME_FIELD,
  TEAM_OBJECT,
  TEAM_PLATFORM_FIELD,
} from 'src/constants/universal-identifiers';

// Employees work as a team: commissions accrue to the team pool and are split equally among its active members when paid.
//
// A team sells for one platform — for this business, each platform is one of its
// companies — so each company has its own pool. A member who sells for two is in
// a team of each, with an Employee row per team, and the sale goes to the team of
// the subscription's platform (accrue-commission.ts). A team with no platform
// sells for all of them.
export default defineObject({
  universalIdentifier: TEAM_OBJECT,
  nameSingular: 'team',
  namePlural: 'teams',
  labelSingular: 'Team',
  labelPlural: 'Teams',
  description:
    'Employees work as a team: commissions accrue to the team pool and are split equally among its active members when paid.',
  icon: 'IconUsersGroup',
  isSearchable: true,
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
      universalIdentifier: TEAM_DESCRIPTION_FIELD,
      type: FieldType.TEXT,
      label: 'Description',
      icon: 'IconFileDescription',
      name: 'description',
    },
    {
      universalIdentifier: TEAM_IS_ACTIVE_FIELD,
      type: FieldType.BOOLEAN,
      label: 'Active',
      icon: 'IconToggleRight',
      name: 'isActive',
      defaultValue: true,
    },
    {
      universalIdentifier: TEAM_PLATFORM_FIELD,
      type: FieldType.RELATION,
      label: 'Platform',
      description: 'The platform this team sells for: its sales, and so its pool, are that platform’s. Empty: all of them.',
      icon: 'IconBuildingStore',
      name: 'platform',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier: PLATFORM_OBJECT,
      relationTargetFieldMetadataUniversalIdentifier: TEAMS_ON_PLATFORM_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'platformId',
      },
    },
  ],
});
