import {
  FieldType,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineField,
} from 'twenty-sdk/define';

import {
  EMPLOYEES_ON_MEMBER_FIELD,
  EMPLOYEE_MEMBER_FIELD,
  EMPLOYEE_OBJECT,
} from 'src/constants/universal-identifiers';

// Inverse side of `employee.workspaceMember`.
export default defineField({
  universalIdentifier: EMPLOYEES_ON_MEMBER_FIELD,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.workspaceMember.universalIdentifier,
  type: FieldType.RELATION,
  name: 'employees',
  label: 'Employee profile',
  description:
    'The employee record of this member, if the member sells.',
  icon: 'IconUserStar',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: EMPLOYEE_OBJECT,
  relationTargetFieldMetadataUniversalIdentifier: EMPLOYEE_MEMBER_FIELD,
  universalSettings: { relationType: RelationType.ONE_TO_MANY },
  isUIEditable: false,
});
