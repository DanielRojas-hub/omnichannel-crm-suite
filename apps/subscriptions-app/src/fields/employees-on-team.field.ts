import {
  FieldType,
  RelationType,
  defineField,
} from 'twenty-sdk/define';

import {
  EMPLOYEES_ON_TEAM_FIELD,
  EMPLOYEE_OBJECT,
  EMPLOYEE_TEAM_FIELD,
  TEAM_OBJECT,
} from 'src/constants/universal-identifiers';

// Inverse side of `employee.team`.
export default defineField({
  universalIdentifier: EMPLOYEES_ON_TEAM_FIELD,
  objectUniversalIdentifier:
    TEAM_OBJECT,
  type: FieldType.RELATION,
  name: 'employees',
  label: 'Members',
  icon: 'IconUserStar',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: EMPLOYEE_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: EMPLOYEE_TEAM_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
