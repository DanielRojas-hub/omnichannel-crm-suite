import {
  FieldType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineObject,
} from 'twenty-sdk/define';

import {
  EMPLOYEES_ON_MEMBER_FIELD,
  EMPLOYEES_ON_TEAM_FIELD,
  EMPLOYEE_IS_ACTIVE_FIELD,
  EMPLOYEE_JOINED_AT_FIELD,
  EMPLOYEE_MEMBER_FIELD,
  EMPLOYEE_NAME_FIELD,
  EMPLOYEE_OBJECT,
  EMPLOYEE_TEAM_FIELD,
  TEAM_OBJECT,
} from 'src/constants/universal-identifiers';

// A person who sells for the company, in one team. Linked to a workspace member so sales can be attributed automatically; payouts are recorded here.
// Someone who sells for two platforms is in a team of each, with a row per team (index employee-member-team).
export default defineObject({
  universalIdentifier: EMPLOYEE_OBJECT,
  nameSingular: 'employee',
  namePlural: 'employees',
  labelSingular: 'Employee',
  labelPlural: 'Employees',
  description:
    'A person who sells for the company. Linked to a workspace member so sales can be attributed automatically; payouts are recorded here.',
  icon: 'IconUserStar',
  isSearchable: true,
  labelIdentifierFieldMetadataUniversalIdentifier: EMPLOYEE_NAME_FIELD,
  fields: [
    {
      universalIdentifier: EMPLOYEE_NAME_FIELD,
      type: FieldType.TEXT,
      label: 'Name',
      icon: 'IconAbc',
      name: 'name',
    },
    {
      universalIdentifier: EMPLOYEE_MEMBER_FIELD,
      type: FieldType.RELATION,
      label: 'Workspace member',
      description:
        'The Twenty user behind this employee. Someone who sells for two platforms has a row in a team of each.',
      icon: 'IconUserCircle',
      name: 'workspaceMember',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.workspaceMember.universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier:
        EMPLOYEES_ON_MEMBER_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'workspaceMemberId',
      },
    },
    {
      universalIdentifier: EMPLOYEE_TEAM_FIELD,
      type: FieldType.RELATION,
      label: 'Team',
      icon: 'IconUsersGroup',
      name: 'team',
      isNullable: true,
      relationTargetObjectMetadataUniversalIdentifier:
        TEAM_OBJECT,
      relationTargetFieldMetadataUniversalIdentifier:
        EMPLOYEES_ON_TEAM_FIELD,
      universalSettings: {
        relationType: RelationType.MANY_TO_ONE,
        onDelete: OnDeleteAction.SET_NULL,
        joinColumnName: 'teamId',
      },
    },
    {
      universalIdentifier: EMPLOYEE_IS_ACTIVE_FIELD,
      type: FieldType.BOOLEAN,
      label: 'Active',
      description:
        'Only active employees take part in the team payout split.',
      icon: 'IconToggleRight',
      name: 'isActive',
      defaultValue: true,
    },
    {
      universalIdentifier: EMPLOYEE_JOINED_AT_FIELD,
      type: FieldType.DATE,
      label: 'Joined at',
      icon: 'IconCalendar',
      name: 'joinedAt',
      isNullable: true,
    },
  ],
});
