// Stable identifiers of the app. NEVER change one once published: they are
// the identity of each entity in the instance. Changing one creates a new
// entity and abandons the old one with its data inside.
//
// Generated once with uuid5 over the constant name; edit by hand from here on.

export const APP_DISPLAY_NAME = 'Subscriptions';
export const APP_DESCRIPTION =
  'Customers, subscriptions, payments and commissions for entertainment service platforms, with the workflows that run them.';

export const APPLICATION_UNIVERSAL_IDENTIFIER = 'cbb14e2f-5ec0-5358-898d-d02178c60672';
export const DEFAULT_ROLE_UNIVERSAL_IDENTIFIER = '71aee71f-1da9-59a7-82db-b68a8f9eb385';
export const AGENT_ROLE_UNIVERSAL_IDENTIFIER = 'e1f689a2-66a2-5dfd-b7c2-af23b165ad7a';
export const OWNER_ROLE_UNIVERSAL_IDENTIFIER = '135c6d27-6cd3-569c-8308-ed1e033459b2';
export const SETTINGS_FRONT_COMPONENT = '8bee17ae-49da-5238-9a3f-debc1c6ed90e';

// ── The agent's forms: one front component each, opened by a command in the side panel ──
export const FORM_ONBOARD_FRONT_COMPONENT = 'aa7486da-3355-5403-8231-09d9e186ca7a';
export const FORM_REGISTER_PAYMENT_FRONT_COMPONENT = 'c8290596-a636-5ff3-8b3e-a5d2201bea69';
export const FORM_QUOTE_FRONT_COMPONENT = '8b166d2b-5fb7-5e8c-b89f-5bad60d0b432';
export const FORM_MARK_LOST_FRONT_COMPONENT = 'fe316322-3d9a-58fb-8a08-725cb01ee318';
export const FORM_FOLLOW_UP_FRONT_COMPONENT = '512c6333-c246-5fe2-ab89-09dd4dace980';
// The owner's "Offboard a member" (#228): what someone leaves behind, passed on before Remove.
export const FORM_OFFBOARD_FRONT_COMPONENT = '902cde07-374d-5396-9a55-c0910079ec61';
export const FORM_PAY_TEAM_FRONT_COMPONENT = '761b07bc-ed60-5adb-8b13-8e3e92cae5e5';
// "Home" (plan de mejoras, PR10): the page where the day starts, first in the sidebar.
export const HOME_FRONT_COMPONENT = '609a9516-e727-5fe9-a144-fbbede0b4f95';
export const HOME_PAGE_LAYOUT = '0cf93a48-75a2-561f-92b1-24be2700180d';
export const HOME_PAGE_LAYOUT_TAB = 'caa00d3d-2641-5411-83d9-9bcd83c71365';
export const HOME_PAGE_WIDGET = 'ee00deb0-4345-5d33-ba36-21146c7aa014';
export const NAV_HOME = '8ee7753a-3b5d-5430-b941-88fa535d9d90';
// Retired on 2026-09-26, do not reuse: the customer panel of the person page and its "Customer"
// button (21ccc339-c696-5b2a-8948-6e9399fa6bce, ef54581c-8bac-5a68-ad12-4027df861922). The customer
// card on the conversation page took its place.
// The customer's details (2026-09-27): an ordered, read-only list on top of the "Customer" tab of
// Chat's conversation page. Until that day it was the customer card on top of the "Record" tab,
// with the buttons Quote, Follow up and New service; the ids stayed. The three are commands on a
// conversation, and New service is pinned next to the heart; since 2026-10-21 so is New payment,
// which takes the footer's one label.
export const CUSTOMER_CARD_FRONT_COMPONENT = 'd20ce613-c9c4-5842-b672-d8e3742534cb';
export const CONVERSATION_CUSTOMER_CARD_WIDGET = 'e73f25f1-240e-5545-a0c3-1105d16844dc';
export const CMD_CONVERSATION_QUOTE = 'b597f5a8-a9c7-54b2-8ac8-d012a1a6d9ab';
export const CMD_CONVERSATION_FOLLOW_UP = '3483d6d4-9655-5371-a0b3-0db27d6c6acd';
export const CMD_CONVERSATION_NEW_SERVICE = '8998f4ed-97ed-56c4-860c-1dedb4982d10';
export const CMD_CONVERSATION_NEW_PAYMENT = '15ced2a8-3e97-4be7-a3c2-95d6c286b172';
// The "Next step" notes of the person's "Customer" tab, one per stage that asks for something (S5).
export const PERSON_NEXT_STEP_WIDGETS = {
  LEAD: '545e3034-158a-5ee6-9618-653cdb1a8dd1',
  QUOTED: 'f2a1e476-6ac5-5473-ac77-0e21880daddd',
  TRIAL: '9a4fc80c-9bc5-5293-8f50-ba56377e0695',
  RENEWAL: '49deb0cf-3bb0-532a-a587-4a1696b994e9',
  INACTIVE: '6d90426c-9aeb-5834-a313-1d67b78c754a',
  BLOCKED: '12058fc3-b110-58c2-86a9-09bb67998278',
} as const;
// The Chat app's inbox page (chat-app INBOX_PAGE_LAYOUT_UNIVERSAL_IDENTIFIER): Home links to it
// when Chat is installed. Found by this id at run time; without Chat, no link.
export const CHAT_INBOX_PAGE_LAYOUT = '881dc1e5-9277-4513-b76e-f9acb25a5791';
export const CMD_NEW_CUSTOMER = '56b0ec8d-9343-5df0-98bf-6193fe25ec39';
export const CMD_NEW_SUBSCRIPTION = '9ff0fb7c-4e16-546e-abc5-a0e2c25b1d6e';
export const CMD_REGISTER_PAYMENT = '89a12976-2f07-54d6-9a61-a7423577eb63';
export const CMD_QUOTE_SENT = 'ad707efc-4498-50ef-93db-6ff999ca17e8';
export const CMD_MARK_LOST = 'efd145b7-ddb3-529b-b284-0c7e3051c0ba';
export const CMD_FOLLOW_UP_TASK = '11ca94aa-a3fd-5a91-9862-bb751b90cce5';
export const CMD_OFFBOARD_MEMBER = '2ec6a3ca-3d2d-52ac-8c33-93e457d08410';
export const CMD_PAY_TEAM = '77821a36-eb36-51a0-9c14-6a366a3e2590';

// Not ours: chat-app's chatConversation object
// (apps/chat-app/src/constants/universal-identifiers.ts). Only the workflow
// editor reads it, to show a conversation input as a record; without chat-app
// the workflows that use it are not created, and the input shows as text.
export const CHAT_CONVERSATION_OBJECT = '775a23d6-1546-403d-827e-1efb9fcfa586';
// Not ours either: chat-app's "Atención" dashboard layout (LAYOUT_DASHBOARD_ATTENTION
// there). The installer creates its Dashboard record, next to this app's two;
// without chat-app the layout is not in the workspace and the dashboard is skipped.
export const CHAT_DASHBOARD_ATTENTION_LAYOUT = '6dcca843-56c6-4f80-9a57-5c85da46aa83';
// Not ours, and NOT optional (2026-09-27): the "Customer" tab of chat-app's conversation page
// (CONV_TAB_CUSTOMER there) and its `person` relation (CONV_PERSON_FIELD). This app hangs on that
// tab the customer's details, their subscriptions and their payments (indexes 0 to 2, which Chat
// leaves free), so the agent has the customer inside the conversation; the tables start from that
// relation, and every `conditionalDisplay` reads its join column `personId`. With
// CHAT_CONVERSATION_OBJECT, which the three conversation commands name, they are the three Chat ids
// of the manifest: an apply without Chat installed fails ("Page layout tab not found"), so Chat goes
// first (tests/unit/ficha-de-la-conversacion.test.ts). Until that day this app named the page layout
// and its "Record" tab instead, to hang tabs of its own and the card.
export const CHAT_CONVERSATION_CUSTOMER_TAB = '8c0c3e47-ee15-4e8d-8305-a97500222c8c';
export const CHAT_CONVERSATION_PERSON_FIELD = 'f6ae20a6-9411-4a15-8d80-0a4c144d7fd2';

// ── Platform ──
export const PLATFORM_OBJECT = '8aadd7dd-0e97-5059-828e-8d3c5c03c765';
export const PLATFORM_NAME_FIELD = '450ba0c8-4de5-5ba9-9ede-0e9e850bbbd3';
export const PLATFORM_CODE_FIELD = '8307b33e-2ab4-5d31-bd5b-d0fed1366483';
export const PLATFORM_DESCRIPTION_FIELD = '894cb4a3-850f-5c01-80dc-7511d8358c8f';
export const PLATFORM_IS_ACTIVE_FIELD = '8e4d49df-404e-588f-8497-f46605753cf2';
export const PLATFORM_COMMISSION_RATE_FIELD = '11e9821e-eeee-5992-8e99-3eab072266bb';
/** Which payment methods earn a commission on this platform; empty = the `COMMISSION_METHODS` default. */
export const PLATFORM_COMMISSION_METHODS_FIELD = '0bae623a-dec0-5358-89ef-03f0c4d6ec51';

// ── Service ──
export const SERVICE_OBJECT = '0959b734-38ed-51a1-aeda-91a4f1676685';
export const SERVICE_NAME_FIELD = '2e27981e-8215-5a61-a7ea-9798e2662548';
export const SERVICE_PLATFORM_FIELD = 'd49985d5-9cfd-51b6-af8c-007878c8c688';
export const SERVICE_DESCRIPTION_FIELD = 'c78f221e-8df6-549e-bd6f-8f324b34ef35';
export const SERVICE_IS_ACTIVE_FIELD = '81b69075-33ba-5575-b252-85ff8c04e796';
export const SERVICE_SORT_ORDER_FIELD = '2281dbf0-6c17-5d8e-8bb0-c30aae5920d6';
export const SERVICES_ON_PLATFORM_FIELD = '639bdc75-288d-50b5-8eda-950bda95c5ae';

// ── Plan ──
export const SERVICE_PLAN_OBJECT = '1c4610f1-d48e-5e81-9217-0df11a54fbba';
export const PLAN_NAME_FIELD = 'f9af50f0-5103-5535-9f86-b04764d49cfd';
export const PLAN_SERVICE_FIELD = '8fa46e3f-336d-560c-bdd6-edeeecaa255b';
export const PLAN_DEVICE_COUNT_FIELD = '3b83d570-b841-5dd6-9cdf-04d7970d51cc';
export const PLAN_DESCRIPTION_FIELD = 'ada06784-c0e8-5525-b189-6be56fe7be4d';
export const PLAN_IS_ACTIVE_FIELD = 'ee46723a-7a12-5cef-8f39-ac4679e3b2e1';
export const PLAN_SORT_ORDER_FIELD = '95f6161e-59d3-59b5-acbc-ab174bf9728b';
export const PLANS_ON_SERVICE_FIELD = 'aa60ac32-eecb-5f66-b4cc-835cadf379ee';

// ── Package ──
export const PRICE_PACKAGE_OBJECT = 'c50c6ee6-083a-5dc7-880c-056b631d3405';
export const PACKAGE_NAME_FIELD = '93f43493-7d51-5f05-90bf-4ae96acfbb98';
export const PACKAGE_PLAN_FIELD = 'd073ed92-574c-5f5b-9d1d-569685a5aa09';
export const PACKAGE_DURATION_FIELD = 'd92aa2a8-5e38-53a4-99aa-958eb3eac96d';
export const PACKAGE_BONUS_FIELD = 'da704bb1-5598-566e-94a5-e7127aad339b';
export const PACKAGE_DURATION_UNIT_FIELD = '695056f9-6868-5e24-9afd-d818509ac70d';
export const PACKAGE_PRICE_FIELD = 'd5ccde99-367e-5ce9-ad5d-5750d43b00d1';
export const PACKAGE_PRICE_TIER_FIELD = '0cfe6cbe-05f6-522d-8d43-caebae979cf3';
export const PACKAGE_IS_ACTIVE_FIELD = '2a01ff89-94df-59ce-8a8e-6470af94be9a';
export const PACKAGE_SORT_ORDER_FIELD = '1139336f-7a11-507e-94b7-7f59d29a4af0';
export const PACKAGES_ON_PLAN_FIELD = '090c8e4f-f3d4-5df7-8be2-d51e9480b760';

// ── Person (customer fields the app adds to the standard object) ──
export const PERSON_CUSTOMER_STATUS_FIELD = 'fe75ca8e-edcd-5d39-a829-4337a1264c2c';
export const PERSON_PRICE_TIER_FIELD = '5a477955-7508-500b-98a4-5880a7115e45';
export const PERSON_CUSTOMER_SINCE_FIELD = 'e17d538f-eced-5499-81b5-c0005804f76d';
/** What a customer has paid, left as commission and left to the business: kept by `sync-person-totals`. */
export const PERSON_REVENUE_TOTAL_FIELD = '55e65ead-2338-5551-b2ee-9a3c78163879';
export const PERSON_COMMISSION_TOTAL_FIELD = '3f9cf299-494c-5e52-af10-aa1fd607528d';
export const PERSON_BUSINESS_TOTAL_FIELD = 'd01eb92c-8378-5637-8a8a-db7ee9cf9641';
export const SUBSCRIPTIONS_ON_PERSON_FIELD = 'e4780074-5e44-50d4-8942-c8791552817a';
/** The customer funnel on the person (handlers/stages.ts): where they buy, the quote and when the stage last moved. */
// Retired in #312, not to be reused: the person's owner (84a6bf0f-93bb-5d61-9a86-33ec16239062) and its
// reverse on the member (635c7bbc-6d55-5d9f-aa7a-d6b3e5a5515c). Nobody owns a customer: the platform's team does.
export const PERSON_PLATFORM_FIELD = '2a29c119-e4dd-57d7-94d3-73ed0de23b08';
export const PEOPLE_ON_PLATFORM_FIELD = 'f12e430b-d129-5d60-b9a1-1228e0b93660';
export const PERSON_LOST_REASON_FIELD = 'cb0a7b59-5732-50b7-8438-03983ed2969c';
export const PERSON_QUOTED_PACKAGE_FIELD = '03289547-d824-5c74-8981-b7215943c720';
export const QUOTED_PEOPLE_ON_PACKAGE_FIELD = '97c7a022-3b45-52db-8133-1017bb1f6e22';
export const PERSON_QUOTED_AMOUNT_FIELD = 'bc64c1d1-1a70-5803-a6e0-44fddb2851fa';
export const PERSON_STAGE_CHANGED_AT_FIELD = '3193275e-2098-5a7f-96eb-3519be5e9f3a';

// ── Subscription ──
export const SUBSCRIPTION_OBJECT = '116dcd6e-105e-5815-8df1-5c26e40730f5';
export const SUB_NAME_FIELD = '74dc0779-5f5d-524b-b32b-6dbfff8d34d9';
export const SUB_PERSON_FIELD = '25531941-f52f-5b25-b44d-652ca0cc9014';
export const SUB_PLATFORM_FIELD = 'd2cd629d-3e8b-5b51-92bf-1c167d9c74fd';
export const SUB_EXTERNAL_ID_FIELD = 'd492b048-99bb-596f-ac8c-b2e79e8fd728';
export const SUB_SERVICE_FIELD = 'fd20d6c1-96a9-562a-b787-808ec7f2c61c';
export const SUB_PLAN_FIELD = '639d4c88-b479-5667-95f3-924303a057b8';
export const SUB_STATUS_FIELD = '1f6426e1-006f-5174-8dc3-4d2f0947c6c9';
export const SUB_STARTS_AT_FIELD = 'fb5a6bb2-06e4-51fe-b842-4e0f86d8bae2';
export const SUB_EXPIRES_AT_FIELD = '8a32f65f-f700-573c-a5cd-59fc90c82293';
export const SUB_LAST_PAYMENT_AT_FIELD = '82326267-4351-514a-b454-9ef87c45f98e';
export const SUB_ACCESS_USER_FIELD = '4460504b-20be-51ff-bc5c-3fd53b855300';
export const SUB_ACCESS_PASSWORD_FIELD = '12e821c4-25d0-4113-9382-e5560366953d';
export const SUB_ACCESS_NOTES_FIELD = '2343c8d0-233e-54cb-b5a6-c9951e0302bc';

// The access to the provider's app, apart from the subscription (#292). The
// three SUB_ACCESS_* fields above stay, empty and hidden, until production has
// moved them here; then they go.
export const SUBSCRIPTION_ACCESS_OBJECT = 'aa177ad1-088a-5693-a8fd-d96d47e11f3b';
export const ACCESS_LOGIN_FIELD = '550831c2-0fd7-5653-941f-0b0de6878ac0';
export const ACCESS_PASSWORD_FIELD = 'c24fefd0-0b91-5bf4-8717-1c4552ce3b91';
export const ACCESS_NOTES_FIELD = 'aff9596d-1003-55ec-8c64-4b761a604ec0';
export const ACCESS_SUBSCRIPTION_FIELD = '5408c1b6-3952-5dc9-9e3c-aaf1f3e6541a';
export const ACCESSES_ON_SUBSCRIPTION_FIELD = 'a519e15c-db3e-5c49-a741-0c63c1d1a8b9';
export const IDX_ACCESS_SUBSCRIPTION = '0133d5cb-0d90-5f1d-a0e6-5c989b4740f5';
export const IDX_ACCESS_SUBSCRIPTION_FIELD = '1d578001-4f07-5c1c-b0c4-38b18497d289';
export const VIEW_WIDGET_SUBSCRIPTION_ACCESS = 'd4ba8523-d05f-5cdd-8672-ed0acce7f86a';
export const SUB_IS_TRIAL_FIELD = 'a3315258-64b5-50ef-a89f-9223b6e9f751';
export const SUB_REMINDER_SENT_AT_FIELD = 'ebdc7b1d-cb96-57d9-86f7-63335e1db19b';
// Twenty's own createdAt. Derived by getFieldUniversalIdentifier(app, object, 'createdAt'), so it is the same in every workspace.
export const SUB_CREATED_AT_FIELD = '942886e8-3df8-5bef-b058-c1f7668cfeeb';
export const SUBSCRIPTIONS_ON_PLATFORM_FIELD = 'd26f88a3-4714-54b3-8aa7-82f22c48b546';
export const SUBSCRIPTIONS_ON_SERVICE_FIELD = 'c20b4099-5cd9-547b-9873-2b30ae045468';
export const SUBSCRIPTIONS_ON_PLAN_FIELD = 'd2c80c7b-b7f2-5a32-974c-cf0e71393578';

// ── Payment ──
export const PAYMENT_OBJECT = '1bd9c5ef-6d18-5d24-8095-b6f59c5e8a6c';
export const PAYMENT_NAME_FIELD = '8645e638-49a1-5a9e-ab82-3fd09470f28a';
export const PAYMENT_SUBSCRIPTION_FIELD = 'dba0d3ba-177f-5621-aa34-9346efd2467a';
export const PAYMENT_PACKAGE_FIELD = '034fe075-24c6-50f6-a256-912427b74526';
export const PAYMENT_AMOUNT_FIELD = '72d91dbb-9e2d-5695-a431-25239618cd5e';
export const PAYMENT_PAID_AT_FIELD = '833f4089-e5b1-5e67-9755-61be1fa388a1';
export const PAYMENT_METHOD_FIELD = '75b3454b-b14c-5a79-a4a9-6f9cf124c2ec';
export const PAYMENT_REFERENCE_FIELD = '34dbd09a-3f7c-5640-857b-4a8fb3e8af1c';
export const PAYMENT_STATUS_FIELD = '0f12d86e-8f07-5a63-96b3-e7e513dc56c2';
export const PAYMENT_EMPLOYEE_FIELD = 'ffb79fb3-2307-5958-b6f5-dc57cb411845';
export const PAYMENT_APPLIED_AT_FIELD = '832e1a33-94c8-59a7-9ef6-7fdc3d2d6857';
export const PAYMENT_EXTENDED_UNTIL_FIELD = '4a503d0d-4d0c-503f-bbe5-15d88f91e9d3';
export const PAYMENT_NOTES_FIELD = '6552e87f-ee23-5f55-9f80-bb83ccb9d025';
/** What the payment left as commission, and what the business keeps: stored, because a dashboard sums one field. */
export const PAYMENT_COMMISSION_AMOUNT_FIELD = 'fe677f14-8d3c-57d7-8323-9f3455430a5d';
export const PAYMENT_BUSINESS_AMOUNT_FIELD = '0bb9ff84-4467-57d5-ad6c-65b9431da331';
/** The platform of the payment's subscription, copied so views and charts can group by it. */
export const PAYMENT_PLATFORM_FIELD = 'f47a0536-943e-5940-9dea-169c9b34b64b';
/**
 * The customer of the payment's subscription, copied like the platform: a record page reaches two
 * relations deep, so a conversation lists a customer's payments through `person.payments`.
 */
export const PAYMENT_PERSON_FIELD = 'a7037585-0392-509b-add9-2f8ba0d55f95';
/** Why a sale earned no commission a team payout will include (#226). */
export const PAYMENT_COMMISSION_ISSUE_FIELD = '62b0cf38-76ef-5663-96c5-a2ff01e0f9d4';
export const PAYMENTS_ON_PLATFORM_FIELD = '9b0c96cf-ab7b-5356-8bc6-90e94427dba3';
export const PAYMENTS_ON_PERSON_FIELD = 'a6898cd0-69bb-5bd7-833d-b6092c6b807a';
export const PAYMENTS_ON_SUBSCRIPTION_FIELD = '410cefec-5f94-5cb8-a4e9-34cd5925cf41';
export const PAYMENTS_ON_PACKAGE_FIELD = 'cd49dc7f-05a6-52fb-a0f2-3532017e0960';
export const PAYMENTS_ON_EMPLOYEE_FIELD = 'e20dadbb-2f3a-5237-b7c8-3dd3f37a7af9';

// ── Employee ──
export const EMPLOYEE_OBJECT = '3307fc70-7004-5361-aa43-f2746c152d9d';
export const EMPLOYEE_NAME_FIELD = 'eec79dfe-5d8c-58d8-9a31-86407d07b40a';
export const EMPLOYEE_MEMBER_FIELD = '932490ab-be00-5c7b-a24f-4ed80bb5b777';
export const EMPLOYEE_TEAM_FIELD = '5c8681c6-cdf4-5f13-b671-955b1e9ed210';
export const EMPLOYEE_IS_ACTIVE_FIELD = '3533ca40-4650-5c2e-a784-621b9bc74a0c';
export const EMPLOYEE_JOINED_AT_FIELD = '5e4c637f-0719-500c-8e1b-48a9e9313c2d';
export const EMPLOYEES_ON_MEMBER_FIELD = 'e37549d1-32ad-59e3-9ec5-a1d117d9df9b';
export const EMPLOYEES_ON_TEAM_FIELD = '84045166-5d14-5cd4-a008-967513bf6bbe';

// ── Team ──
export const TEAM_OBJECT = '2b508599-7821-5b49-ab9e-0ec7eeedccdb';
export const TEAM_NAME_FIELD = 'cc116913-1ebb-588c-b25b-0e62b6511f66';
export const TEAM_DESCRIPTION_FIELD = '99f4ba6e-94fe-5158-9fa9-48a0c1b4c971';
export const TEAM_IS_ACTIVE_FIELD = 'd2ca8dfa-30f2-5b43-9b28-df7c4113c082';
/** The platform (company) a team sells for; its pool is that platform's. Empty: all of them. */
export const TEAM_PLATFORM_FIELD = '04d65302-a134-5d75-9598-373ab4dcc7b2';
export const TEAMS_ON_PLATFORM_FIELD = '376c0367-1537-54a8-8721-fbb51615fff0';

// ── Commission ──
export const COMMISSION_OBJECT = '22e55a2e-50bc-5f89-a2d9-f4527ac39bf5';
export const COMMISSION_NAME_FIELD = '2621419c-8c0f-5b9b-9a13-d9ba12918e95';
export const COMMISSION_PAYMENT_FIELD = '1d9471af-9097-51b1-8c8d-97fea1785e1b';
export const COMMISSION_EMPLOYEE_FIELD = '5f3b807a-fc0e-5011-8e3d-d13061fe6aea';
export const COMMISSION_TEAM_FIELD = 'e4352d3a-9765-51b9-bad1-6a9ad0e4588d';
export const COMMISSION_AMOUNT_FIELD = 'ab517e82-bf29-5441-b1ba-d56939697177';
export const COMMISSION_RATE_FIELD = 'f5016fad-9846-59a4-8464-3699a26f01c3';
export const COMMISSION_STATUS_FIELD = '09ba1b59-ec86-5567-a63f-747ec6ffddea';
export const COMMISSION_EARNED_AT_FIELD = 'd9c5f1ef-4958-5dc2-8241-f422b80df7c4';
export const COMMISSION_PAID_AT_FIELD = 'e148a5e7-fe5e-5a91-ade8-126a6cfe0605';
export const COMMISSION_PAYOUT_BATCH_FIELD = '5d290a28-d489-59b5-af81-a1be22ecabd1';
/** The method of the payment, copied when the commission is born: what the owner's review view groups by. */
export const COMMISSION_PAYMENT_METHOD_FIELD = 'e9f109e9-16d4-5b43-90dd-6a26a85ba022';
export const COMMISSION_PLATFORM_FIELD = '578e7fe8-32a6-5df7-9e3b-a835c585ad85';
export const COMMISSIONS_ON_PLATFORM_FIELD = '56a62d87-aeae-5703-a4fb-02093b48b2ba';
export const COMMISSIONS_ON_PAYMENT_FIELD = 'f368d44f-e219-5820-a902-04a0415f41f5';
export const COMMISSIONS_ON_EMPLOYEE_FIELD = '4b3561b2-f4cc-5f15-a76f-98822f2407cb';
export const COMMISSIONS_ON_TEAM_FIELD = '7f122c59-2e1e-5a40-b6a9-ab85d9c6949a';

// ── Payout ──
export const PAYOUT_OBJECT = 'd1cd20ba-bf40-5482-b24e-f0c86f254f5f';
export const PAYOUT_NAME_FIELD = 'd3ed0c19-f133-5bfd-aa90-5fd6a5dd6024';
export const PAYOUT_TEAM_FIELD = 'd6e7133e-4f7a-515c-b52d-0ead4943f7a6';
export const PAYOUT_EMPLOYEE_FIELD = 'd8ae870b-855e-5737-9941-5dd40c8c961b';
export const PAYOUT_AMOUNT_FIELD = '9f614dd4-3244-560e-a649-e380585c257e';
export const PAYOUT_PAID_AT_FIELD = '88b66180-df16-57da-856f-d1ebcb3aa1f7';
export const PAYOUT_PAID_BY_FIELD = '8d3042de-e75b-526b-9ef9-395b5c836d51';
export const PAYOUT_METHOD_FIELD = '480b6e0f-a1a3-53aa-89c4-5ed66bdc203d';
export const PAYOUT_REFERENCE_FIELD = '5d3056bb-e99b-5196-a9f1-07e68c668e05';
export const PAYOUT_BATCH_FIELD = '9262d24e-db5a-531d-b068-4ee2f623fc4e';
export const PAYOUT_COMMISSION_COUNT_FIELD = '6803231b-f239-555d-8017-c9bc1b8ca40d';
export const PAYOUT_NOTES_FIELD = 'f853e5ce-844f-5a88-899a-20402861ced7';
export const PAYOUTS_ON_TEAM_FIELD = 'be0ee475-cc43-5a47-be6d-65bb25f2ed9a';
export const PAYOUTS_ON_EMPLOYEE_FIELD = '11ecac46-22ed-5d36-a3d2-dc9b0a34e181';
export const PAYOUTS_PAID_ON_MEMBER_FIELD = '32247abf-7a18-5d6b-8216-4678db2336ed';

// ── Opportunity (funnel fields the app adds to the standard object) ──
export const OPP_FUNNEL_KIND_FIELD = '857ffa3f-a488-5ce4-8e2a-66fe5a97f57d';
export const OPP_FUNNEL_STAGE_FIELD = '967600f3-cd49-5d12-a337-99578e904a9b';
export const OPP_SOURCE_FIELD = 'dc5312e9-8100-5bc9-bd22-03b229ddfc7e';
export const OPP_LOST_REASON_FIELD = 'a635e497-28af-5cd4-b9ed-2ec09db91379';
export const OPP_TRIAL_ENDS_AT_FIELD = '61f64181-062f-5996-af01-2e44aa769e9a';
export const OPP_PLATFORM_FIELD = '54247233-3882-5cff-a28d-442bd936eb50';
export const OPP_SERVICE_FIELD = '3d4c6b5f-7044-5623-9f9f-47c27b9d937a';
export const OPP_PACKAGE_FIELD = '2e9a5f1e-07a9-578d-a862-610933bf18bf';
export const OPP_SUBSCRIPTION_FIELD = 'a836b846-dec3-5bee-8df9-40ecc0363975';
export const OPPORTUNITIES_ON_PLATFORM_FIELD = '8dfc52f8-8484-5f19-a087-e8a1ae7420da';
export const OPPORTUNITIES_ON_SERVICE_FIELD = '04eb6d88-da4f-53d7-859d-bbb8cdd1a881';
export const OPPORTUNITIES_ON_PACKAGE_FIELD = '4226b620-68c8-548b-aae3-f28e73fb718f';
export const OPPORTUNITIES_ON_SUBSCRIPTION_FIELD = 'eeca61f6-9f45-5e1a-839a-dcb6ccbd75f7';

// ── Unique indexes ──
export const IDX_PLATFORM_CODE = 'af9126f8-9dc1-5406-b985-1a192fdc8f19';
export const IDX_PLATFORM_CODE_FIELD = '23052c81-c5f9-54bb-adfe-01723b970290';
// One employee row per member and team (2026-09-23): a member who sells for two platforms is in
// a team of each. It replaces IDX_EMPLOYEE_MEMBER (23954b2f-c1b0-59a8-a2aa-5d6c5f25892b), one row per member.
export const IDX_EMPLOYEE_MEMBER_TEAM = 'dbefde9c-5baa-5fa5-82dd-bb8ba0520668';
export const IDX_EMPLOYEE_MEMBER_TEAM_MEMBER_FIELD = '632db821-cd6a-5abd-854b-d5b9c4583362';
export const IDX_EMPLOYEE_MEMBER_TEAM_TEAM_FIELD = '8818baf5-c13d-5e87-b751-19de8535a2c2';
export const IDX_COMMISSION_PAYMENT = '58faf289-bb64-51ef-ad54-59f9238dffc5';
export const IDX_COMMISSION_PAYMENT_FIELD = '71aeaa5b-9325-58d1-8adc-e91ea8120c46';

// ── Views ──
// v2: the first one was deactivated by hand during QA and a manifest cannot reactivate a view; a new id recreates it.
export const VIEW_CUSTOMERS = 'a89e8a4a-78cb-5940-886d-7c5df45458d6';
export const VIEW_FUNNEL_SALES = '25c5ed48-83aa-5583-8fbc-6b5d4c171908';
export const VIEW_FUNNEL_RENEWALS = 'f67e5678-027e-5508-98d7-d0f41daad252';
export const VIEW_LEADS = 'bd9d5254-b081-5e37-899d-e6efa7966fcc';
// Retired in #312, not to be reused: VIEW_CUSTOMERS_UNOWNED (3fbaed83-7d33-5ff9-813f-e5cc20e1a388), the people with no owner.
export const VIEW_WIDGET_PERSON_SUBSCRIPTIONS = '484bdd41-d887-5b83-a8fc-ae6686793346';
/** The subscriptions of the conversation's customer: narrower than the person page's, for the ~400 px side panel. */
export const VIEW_WIDGET_CONVERSATION_SUBSCRIPTIONS = '28d07a94-fb60-5e9b-90ae-a7f465f57db2';
/** The payments of a customer, through `payment.person`: on the person page and on their conversations. */
export const VIEW_WIDGET_PERSON_PAYMENTS = '07825f76-c609-5d41-a3a3-7d93b23d94bf';
export const VIEW_WIDGET_PLATFORM_SUBSCRIPTIONS = '08745d8e-c1ec-561d-952e-ba4fc3a0027d';
export const VIEW_SUBSCRIPTIONS_ACTIVE = '3b03c2dd-8353-539d-946c-ad5601e9b28d';
export const VIEW_SUBSCRIPTIONS_EXPIRING = '68124dd7-84c9-559f-a09e-13622a939132';
export const VIEW_SUBSCRIPTIONS_EXPIRED = 'ab8bbbc3-f465-5597-bfbd-1b24b1b71d04';
export const VIEW_SUBSCRIPTIONS_PIPELINE = 'c9c08ca9-03ae-57ab-9d2c-35b7ca040b50';
export const VIEW_PAYMENTS_RECENT = '36fc4286-dcb5-5d0d-98a6-7a862ae72f26';
export const VIEW_PAYMENTS_PENDING = '236b27fa-5ca7-5b0b-b667-6d9177bd1d17';
export const VIEW_PAYMENTS_WITHOUT_COMMISSION = 'a7ed6f0c-1882-5df8-9716-7243922905d3';
export const VIEW_COMMISSIONS_PENDING = '54ca21ce-e088-500f-baff-cd336a4cc8b8';
export const VIEW_COMMISSIONS_BY_STATUS = 'c14c5f66-0c58-59b0-96a8-63d5b1d5d73d';
export const VIEW_COMMISSIONS_PENDING_BY_METHOD = '1d029a52-177e-5bf0-b49c-1420722334e1';
export const VIEW_PAYMENT_MONEY_FIELDS = '9af1ae9e-533f-57d8-b9ee-8d0a7c169af8';
export const VIEW_PERSON_TOTALS_FIELDS = '80e3223f-5539-5512-bc0a-b290e1b2f5c4';
export const VIEW_PAYOUTS_RECENT = '7871c29e-b88c-5c39-9d75-c78f01674759';
export const VIEW_PRICE_LIST = '8c2884f1-a6b8-5199-a36f-fedd5648bcf8';
export const VIEW_PRICE_LIST_STANDARD = '4cceeff5-7ee9-58a8-9e84-c077421b9187';
export const VIEW_PRICE_LIST_DISCOUNT = '9869c52d-d297-5974-b5d8-19892e24a5a3';
export const VIEW_EMPLOYEES_ACTIVE = 'a5dc5ba0-de91-5bee-be9c-ad0ff96634a9';
export const VIEW_PLATFORM_RECORD_FIELDS = 'ead94d9e-7981-5f78-9f96-455c70c9da05';
export const VIEW_SERVICE_RECORD_FIELDS = '1971d241-9350-55c8-8977-816a46c3eb48';
export const VIEW_PLAN_RECORD_FIELDS = '22432a34-d4c5-579f-b328-3675d402f391';
export const VIEW_PACKAGE_RECORD_FIELDS = '7bfbd988-550c-5a9b-9226-623fe109e21e';
export const VIEW_SUBSCRIPTION_RECORD_FIELDS = 'b7957dad-9371-59c1-95bc-661a0ec28c90';
export const VIEW_PAYMENT_RECORD_FIELDS = '9e425f0f-1b88-5db4-9d26-980a41f8408a';
export const VIEW_EMPLOYEE_RECORD_FIELDS = 'df615096-42fb-56e8-a887-a5f9dd503ae9';
export const VIEW_TEAM_RECORD_FIELDS = '9f4ab712-364b-5214-beec-6f95179d1a6a';
export const VIEW_COMMISSION_RECORD_FIELDS = 'def4c74a-b39e-5581-8ba9-49951e50509a';
export const VIEW_PAYOUT_RECORD_FIELDS = '411ee623-26a9-5028-be3c-4527e2218ee0';
export const VIEW_WIDGET_PLATFORM_SERVICES = '88308130-c0e4-5561-b486-dbd1c65e226a';
export const VIEW_WIDGET_SERVICE_PLANS = '055bde1b-e8f4-5eff-ba9a-1bb40c006075';
export const VIEW_WIDGET_SERVICE_SUBSCRIPTIONS = 'e20d8930-f20e-5666-8e65-b3cb1d0a7685';
export const VIEW_WIDGET_PLAN_PACKAGES = '05f24af8-83bb-509d-8570-ccc9955dc032';
export const VIEW_WIDGET_PLAN_SUBSCRIPTIONS = '1f3915dd-793a-5842-bd07-84b6f1caa506';
export const VIEW_WIDGET_PACKAGE_PAYMENTS = '4da55052-364a-522c-95fa-40a2d6e2ff03';
export const VIEW_WIDGET_SUBSCRIPTION_PAYMENTS = '425eb735-1a8d-5535-b5f4-49eb08f94a52';
export const VIEW_WIDGET_PAYMENT_COMMISSIONS = 'd06612af-2235-59c2-92f5-7751859c1dbd';
export const VIEW_WIDGET_EMPLOYEE_COMMISSIONS = 'a5a089fe-ec44-58ed-9eaa-3c8730cc9cc4';
export const VIEW_WIDGET_EMPLOYEE_PAYOUTS = 'dab967a5-1cd7-5d47-9346-ee15450ea3d9';
export const VIEW_WIDGET_EMPLOYEE_PAYMENTS_REGISTERED = 'f8d4b524-8290-5d2a-a7de-8dc816e62634';
export const VIEW_WIDGET_TEAM_MEMBERS = 'b00c9a2f-9432-5b27-9a38-894de410de0e';
export const VIEW_WIDGET_TEAM_COMMISSIONS = 'fc179a83-0330-5951-95d1-f80e01d58980';
export const VIEW_WIDGET_TEAM_PAYOUTS = '127534a4-b4bb-5330-be93-e956f259fdc3';
// Views by persona (layout and roles): what each member opens first in the day.
export const VIEW_MY_TASKS = '505a5b05-dd74-5e9b-9d22-7d770cd4f50c';
export const VIEW_TASKS_UNASSIGNED = 'b6369958-6056-59ca-a13c-77f44dedc108';
export const VIEW_MY_PIPELINE = '90542f27-ca90-5cb9-b60d-223436bc77c8';
export const VIEW_MY_RENEWALS = 'a0afb908-6786-58d5-9a82-4e5af62c56bc';
export const VIEW_OPPORTUNITIES_UNOWNED = '244cd859-b7fc-5afa-8839-7f63a9353d91';
export const VIEW_OPPORTUNITIES_LOST = '5e666bb1-1a7e-5502-81ce-26fa38b4c81d';
export const VIEW_CUSTOMERS_BLOCKED = '8a01dc71-4f47-5ddf-8e10-dd4aee207ea3';
// The customer funnel, on the person: the team's and the lost ones. One's own, VIEW_MY_FUNNEL
// (8a259434-aba3-5da3-ba86-27ac065a4a04), was retired in #312 and is not to be reused.
export const VIEW_CUSTOMER_FUNNEL = '2b50e7a5-a2dd-5af2-bf2a-84f8eb2e762e';
export const VIEW_CUSTOMERS_LOST = '36ebee87-f5e5-597d-beae-4760915a3791';
export const VIEW_SUBSCRIPTIONS_TRIALS = '19bb3385-051e-58af-882f-29bdbd5ac30f';
export const VIEW_SUBSCRIPTIONS_PENDING = '88ced667-550d-54d6-8011-cbd609a202c6';

// ── Page layouts ──
export const LAYOUT_PLATFORM = '36108493-51de-5e04-b9c4-f6d1fc827c69';
export const LAYOUT_SERVICE = '588c600c-667a-5632-afcb-a442239913ce';
export const LAYOUT_PLAN = '08beb92f-b334-51ff-9ed6-415f086b28d2';
export const LAYOUT_PACKAGE = 'dd56a73d-d383-59d7-bf75-799454327d88';
export const LAYOUT_SUBSCRIPTION = '11745ee5-a06c-5a24-8436-cdfba909c48e';
export const LAYOUT_PAYMENT = '74f7c385-2a59-57c7-8b31-c2876a2a5ed8';
export const LAYOUT_EMPLOYEE = '0add920d-17c7-52d2-a5e4-bbdcce2d88a3';
export const LAYOUT_TEAM = '457b9efa-bf1d-549b-8258-e61d84f9712b';
export const LAYOUT_COMMISSION = 'f7bb5120-9e54-5fb2-9e66-2209500267f7';
export const LAYOUT_PAYOUT = '125aefd6-028b-585c-879c-569b3060f378';
export const LAYOUT_DASHBOARD = '58d0831a-a695-5414-b3b4-4c7cbee2c318';
export const LAYOUT_DASHBOARD_SALES = '3e955f9d-2520-5c3f-8af8-fdcfc7bfd93d';
export const PERSON_SUBSCRIPTIONS_TAB = '66eb3533-bf99-5918-8f81-79595f0ba109';
// The customer's subscriptions and payments tables, on the "Customer" tab of Chat's conversation
// page (indexes 1 and 2), since 2026-09-27. Retired that day, do not reuse: this app's own tabs on that
// page, "Subscriptions" (0cd1c694-ff0e-5aac-a12d-44a2430b7dfe) and "Payments"
// (c79428b7-844f-5247-afec-25dca0af9aaa), and their tables (173ccdbb-dcc7-5658-aa56-6a2fa9fc941b,
// 3c897e75-5638-57c7-9f91-0e954601567b). The tables got new ids on purpose: Twenty deletes tabs
// before it updates widgets, the delete cascades to their widgets, and a widget "moved" out of a
// deleted tab under the same id would vanish in silence.
export const CONVERSATION_CUSTOMER_SUBSCRIPTIONS_WIDGET = 'b2d9b692-95c5-520b-90df-5501380ba64a';
export const CONVERSATION_CUSTOMER_PAYMENTS_WIDGET = 'c1fab40b-1e9d-5f79-9c3e-a2f182f11919';

// ── Navigation ──
// The "Customers" folder; until the layout by persona it was "Subscriptions", the one folder of the module.
export const NAV_FOLDER = '41103f95-7793-51a2-bc5a-28c21aaffbaf';
// New uuid on purpose: the old item was type OBJECT and Twenty refuses to change an item's type in place.
export const NAV_CUSTOMERS_VIEW = '8f43bb26-d329-514d-95e1-9b3cafc25162';
// Retired, not to be reused: NAV_MY_FUNNEL (7eeaa4d8-c8aa-59a4-9daf-17d50b955e04), "My funnel", gone with the
// customer's owner in #312. It had replaced NAV_MY_PIPELINE (2d4c9309-ce48-50d0-be56-0511eab68776), which replaced
// NAV_FUNNEL (a7820cdc-b5e8-5f39-8da2-ad1d62ccf068): an apply never changes the view an item opens.
export const NAV_SUBSCRIPTIONS = '661e1ee4-d050-5cbe-bede-7e257231469c';
export const NAV_PAYMENTS = 'e5cb6092-ad1b-5d11-8c12-83f085ab0092';
export const NAV_COMMISSIONS = 'bc1d1c6d-1578-5b61-aef8-4fc6dbc73f70';
export const NAV_PAYOUTS = '0ea31c18-823f-5978-b1bf-db5bc43e19d3';
export const NAV_PLATFORMS = '7afc1852-209a-51a3-a55f-8f5e7af33a56';
export const NAV_EMPLOYEES = '88888d62-906e-54f6-b94b-c52b1dad5373';
export const NAV_TEAMS = '60a88c1c-e5cd-5eb1-9026-46aa22737de5';
export const NAV_MY_TASKS = '78233161-04eb-5280-8502-17cc918cc0bf';
export const NAV_LEADS = 'cf1dc386-8d17-5f4d-83e2-4f8eaf88c998';
// The team's funnel, on top of the sidebar since #312 (it was in the Customers folder, under "My funnel").
export const NAV_CUSTOMER_FUNNEL = '09b7296c-fe6c-50fb-807b-bd60e4702b16';
export const NAV_BUSINESS_FOLDER = '7c35710a-7ba8-59f6-9bfb-b777ca3267ba';
export const NAV_CATALOG_FOLDER = '2f48a9fe-d682-53a8-afe7-ef5b234bdcd5';
// Replaces NAV_PACKAGES (4d0ce0aa-6390-5ea1-8909-ffb9b98acca3), an OBJECT item, for the same reason as NAV_CUSTOMERS_VIEW.
export const NAV_PRICE_LIST = '89117c98-f450-5695-80e6-91cf8c645f51';
export const NAV_SERVICES = '27282cf1-f665-5a84-97d1-83c7f87c1487';
export const NAV_PLANS = '28383767-466f-54a0-8976-3297ed9992cd';

// ── Timeline activity types ──
export const TIMELINE_SUBSCRIPTION_STARTED = 'c3a477b5-a4c4-5b0b-8a20-f6786e1bbdec';
export const TIMELINE_PAYMENT_REGISTERED = 'a4efd4be-c4a0-5305-9a75-c25e2644f202';

// ── Logic functions ──
export const FN_APPLY_PAYMENT = '1876ca7c-f81c-5b21-b29f-952cbf5d611a';
export const FN_ACCRUE_COMMISSION = '7a65a7b4-db6a-5cb7-8efc-f73dec0ec4b6';
export const FN_COMMISSION_FOLLOW_METHOD = 'a9c68541-f620-52bb-805c-97812010ca3a';
/** A refunded payment voids its pending commission and leaves the owner what is theirs to decide (#195). */
export const FN_SETTLE_REFUND = '7ed30920-6976-5ad7-aebc-c2e76d8801d7';
export const FN_SYNC_PAYMENT_NET = 'bcce130f-347d-5134-9500-6e714cf05b7a';
export const FN_SYNC_PAYMENT_NET_FROM_COMMISSION = '650c3ce1-a85e-5e37-9f49-620062db8216';
/** The net of a payment born already applied — an import — which no update ever reaches (#230). */
export const FN_SYNC_PAYMENT_NET_ON_CREATE = 'b165021b-c474-54ad-958c-22c80120e55f';
/** A subscription that changes customer takes its payments along (`payment.person`). */
export const FN_SYNC_PAYMENTS_PERSON = 'cbd81c0f-8823-5688-9c20-c4f2d386dcb4';
export const FN_SYNC_PERSON_TOTALS = 'ca589d7d-fb50-5357-ae8b-f3ccc5c7afcc';
export const FN_SYNC_PERSON_STAGE = '7151dfb3-4b94-562f-bf79-2dfa4c240759';
export const FN_PAY_TEAM = '272011ed-2f22-5a64-bb1c-12eba127b71b';
export const FN_ONBOARD_CUSTOMER = 'ffe60f89-bc60-5408-9720-15954a9e1e66';
export const FN_REGISTER_PAYMENT = 'bcfde9bb-81ec-5d01-ad4e-6d9eb850f167';
export const FN_FIND_EXPIRING_SUBSCRIPTIONS = '7f63c752-4377-57e9-a722-4a281b3747e1';
export const FN_DESCRIBE_SUBSCRIPTION = 'b7dbc598-6704-568e-a126-30aa31e2f5d5';
export const FN_SWEEP_SUBSCRIPTIONS = '87c7c106-9c12-5c55-87df-e7a18b0c1491';
export const FN_SYNC_SUBSCRIPTION_NAME = '0155d0ef-dfb1-556c-a70c-d83063bb30c6';
export const FN_SYNC_PAYMENT_NAME = '98ae1c22-e9f7-5f01-b9eb-3b50400bf99c';
export const FN_SEED_EXAMPLES = '8843c2c9-9d60-5030-955c-402f4feae5d9';
export const FN_FUNNEL_OPEN_LEAD = '3c2b3248-5203-508f-924f-ad6aa6d033de';
export const FN_FUNNEL_SYNC_LABELS = '9c764c77-8b5f-5bad-b641-07004b56afce';
export const FN_FUNNEL_MOVE = 'ae85cec9-679a-5c08-9835-dc5227ba40ee';
export const FN_FUNNEL_APPLY_PAYMENT = '1e2392b8-56b7-543c-9bf7-12f07b66f7fc';
export const FN_FUNNEL_STALE_LEADS = '26a2b278-0e5c-5964-bdce-722617636543';
export const FN_FUNNEL_OPEN_RENEWAL = '608af295-94c3-584e-854a-9a14d69a4e62';
export const FN_FUNNEL_MOVE_BY_SUBSCRIPTION = '144e3d1c-406f-567e-80ee-ac5a2039cff6';
export const FN_FUNNEL_CHURN = 'cd55be40-93a8-50c8-8f52-19d7a90e9d9c';
export const FN_CREATE_TASK = 'da0cf1da-2d3e-572e-8c0e-3eace6712d61';
// The values of a WhatsApp template for a customer, by meaning: the Chat inbox fills the template it
// is about to send with them (2026-09-26).
export const FN_TEMPLATE_VALUES = '5853e6cc-0924-534c-8e70-cba64223f379';
export const FN_REMIND_COMMISSIONS = '0841a7c3-dc71-586a-b9ae-fa7a93b19b2e';
export const FN_MANAGE_AUTOMATIONS = '868a457d-a66d-5b16-b643-5c131f07b973';
export const FN_MARK_REMINDER_SENT = '33b04ee8-3ae9-599a-acdf-5419ca479324';
export const FN_HOME_SUMMARY = '04cb4eb8-2234-50f8-acb2-6fbaef3d7abc';
// Getting the business going (#240): the owner's buttons of the «Team and platforms» card, and the employee's name that follows the member's.
export const FN_SETUP = '00bc3acd-290b-5ba3-b103-e615690fef86';
export const FN_SYNC_EMPLOYEE_NAME = '3ca204f6-2f58-5531-8350-2039c0a8f25d';
// A package is named by the convention while its name is the app's (#237).
export const FN_SYNC_PACKAGE_NAME = '4769b502-0f64-5a6f-aadd-1ee36d2e51bb';
export const FN_OFFBOARD_MEMBER = 'f2227751-269c-5463-8098-801c13705d0d';
