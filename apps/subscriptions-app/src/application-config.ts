import { FieldType, defineApplication } from 'twenty-sdk/define';

import {
  APP_DESCRIPTION,
  APP_DISPLAY_NAME,
  APPLICATION_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

// The app itself. Everything a workspace can tune lives in `applicationVariables`
// (per workspace, editable in Settings → Applications → Subscriptions); there are
// no instance-wide server variables because nothing here talks to a third party.
//
// Chat must be installed first (2026-09-26): this app hangs the customer's
// details, subscriptions and payments on the "Customer" tab of Chat's
// conversation page (2026-09-27), so the agent has the customer inside the
// conversation, and the manifest names that tab and its `person` relation
// (constants, CHAT_CONVERSATION_*). The rest of the integration still
// degrades on its own: the workflows use the chat's notification actions when
// they find them. See docs/runbooks/subscriptions.md.
export default defineApplication({
  universalIdentifier: APPLICATION_UNIVERSAL_IDENTIFIER,
  displayName: APP_DISPLAY_NAME,
  description: APP_DESCRIPTION,
  author: 'Daniel Rojas',
  category: 'Sales',
  websiteUrl: 'https://github.com/DanielRojas-hub/omnichannel-crm-suite',
  issueReportUrl:
    'https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues',
  applicationVariables: {
    DEFAULT_COMMISSION_RATE: {
      universalIdentifier: 'd1f0a4a3-4e6b-5c1e-9a2d-0c8e6f1b2a90',
      label: 'Default commission rate (%)',
      type: FieldType.NUMBER,
      value: 10,
      description:
        'Percentage of every confirmed payment that becomes a commission for the selling team. A platform can override it with its own rate.',
    },
    COMMISSION_METHODS: {
      universalIdentifier: 'c7e2a3b4-33d0-53fe-ac06-ccf2428c2ad9',
      label: 'Payment methods that earn a commission',
      type: FieldType.TEXT,
      value: 'CARD,PAYPAL',
      description:
        'Comma-separated methods (PAYPAL, ZELLE, CARD, CASH, TRANSFER, OTHER) whose payments earn a commission. A platform can set its own list. Empty or unreadable keeps CARD and PAYPAL; to pay no commission on a platform, set its rate to 0.',
    },
    EXPIRY_REMINDER_DAYS: {
      universalIdentifier: '2b7c9e51-6d3a-5f8b-8e4c-1a9d0b3e7c21',
      label: 'Expiry reminder (days before)',
      type: FieldType.NUMBER,
      value: 3,
      description:
        'How many days before a paid subscription expires its customer is put up for renewal, and reminded when the workflow has a notice.',
    },
    TRIAL_REMINDER_MINUTES: {
      universalIdentifier: '6c1e9a2f-3b7d-5e48-9f10-2a5c8d7e4b61',
      label: 'Trial reminder (minutes before)',
      type: FieldType.NUMBER,
      value: 30,
      description:
        'How many minutes before a free trial ends the customer is told, with the offer to buy a package, when the workflow has a notice. The daily reminder leaves trials alone.',
    },
    LEAD_STALE_DAYS: {
      universalIdentifier: '4f2b8c1d-7e3a-5d96-b1c4-8a6e2f0d3b75',
      label: 'Lead follow-up (days)',
      type: FieldType.NUMBER,
      value: 3,
      description:
        "Days a lead can sit in the same stage before their platform's team gets a follow-up task; after twice that, the lead is marked lost, with a task that says so.",
    },
    GRACE_DAYS: {
      universalIdentifier: '8d5c3e2b-1a9f-5b47-9e63-4c7d1a0e6f28',
      label: 'Renewal grace period (days)',
      type: FieldType.NUMBER,
      value: 7,
      description:
        "Days after the last expiry, with nothing live, before a customer up for renewal becomes inactive, with a task for their platform's team.",
    },
    CURRENCY_CODE: {
      universalIdentifier: '9e3d5b72-1c4f-5a6e-b0d8-7f2a4c6e8b13',
      label: 'Currency',
      type: FieldType.TEXT,
      value: 'USD',
      description:
        'ISO 4217 code used for prices, payments and commissions created by the app (the sample seeder and the actions).',
    },
    OWNER_EMAIL: {
      universalIdentifier: 'd1536bef-67ba-5386-9f7e-d6fb1e3b160e',
      label: 'Owner email',
      type: FieldType.TEXT,
      value: '',
      description:
        'Login email of the member who runs the business. The monthly «Pagar comisiones» task, the «Crear empleado» reminders and the tasks of a refund an agent makes are assigned to them; empty leaves those tasks unassigned.',
    },
    TIME_ZONE: {
      universalIdentifier: 'ba25b7c9-d083-56c2-b476-c83102d4a0d0',
      label: 'Time zone',
      type: FieldType.TEXT,
      value: 'America/Caracas',
      description:
        'IANA time zone of the business (America/Caracas, Europe/Madrid). The scheduled workflows run at their hour in this zone, and their trigger says so; a change takes a Reinstall of those workflows.',
    },
  },
});
