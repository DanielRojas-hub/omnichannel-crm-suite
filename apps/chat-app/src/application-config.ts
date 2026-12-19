import { defineApplication } from 'twenty-sdk/define';

import {
  APP_DESCRIPTION,
  APP_DISPLAY_NAME,
  APPLICATION_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

export default defineApplication({
  universalIdentifier: APPLICATION_UNIVERSAL_IDENTIFIER,
  displayName: APP_DISPLAY_NAME,
  description: APP_DESCRIPTION,
  author: 'Daniel Rojas',
  category: 'Communication',
  websiteUrl: 'https://github.com/DanielRojas-hub/omnichannel-crm-suite',
  issueReportUrl:
    'https://github.com/DanielRojas-hub/omnichannel-crm-suite/issues',
  serverVariables: {
    CHATWOOT_BASE_URL: {
      description:
        'The Chatwoot instance URL, with no trailing slash. E.g. https://chat.example.com',
      isSecret: false,
      isRequired: true,
    },
    CHATWOOT_PUBLIC_URL: {
      description:
        'The Chatwoot URL **reachable from the agent’s browser**, with no trailing slash. Only needed when it differs from CHATWOOT_BASE_URL, which is the one the server uses: in Docker the internal one is usually http://chatwoot-rails:3000, and a browser cannot resolve that. It is what real time connects to.',
      isSecret: false,
      isRequired: false,
    },
    CHAT_SLA_FIRST_RESPONSE_MINUTES: {
      description:
        'How many minutes a customer may wait for the first reply before their conversation counts as breached. Defaults to 60. In Chatwoot this is a paid feature; here it is computed from data its webhook already sends.',
      isSecret: false,
      isRequired: false,
    },
    CHAT_SLA_NEXT_RESPONSE_MINUTES: {
      description:
        'The same for later replies, once there has been a first one. Defaults to 120.',
      isSecret: false,
      isRequired: false,
    },
    CHATWOOT_PLATFORM_APP_TOKEN: {
      description:
        'Chatwoot platform app token, created in its super admin. It provisions accounts and users per workspace.',
      isSecret: true,
      isRequired: true,
    },
    CHATWOOT_WEBHOOK_SECRET: {
      description:
        'Only for a Chatwoot account adopted without a stored secret. Normally it is not needed: each account generates its own secret when the webhook is created, and provisioning stores it in the workspace key-value. An unprovisioned workspace rejects webhooks even when this secret matches (#42).',
      isSecret: true,
      isRequired: false,
    },
    CHATWOOT_WEBHOOK_URL: {
      description:
        'The public or internal URL of this app where Chatwoot must deliver its webhooks. E.g. https://crm.example.com/s/chatwoot/webhook. There is a single one for the whole instance: several workspaces on subdomains would need one each, and that was deferred until there is real multi-workspace (#42).',
      isSecret: false,
      isRequired: false,
    },
    CHAT_DISABLE_COMPANY_LINK: {
      description:
        'Set it to `true` when the Company object is disabled in the workspace: the mirror stops looking up each conversation’s company by email domain. It deletes nothing; it just saves one query per webhook.',
      isSecret: false,
      isRequired: false,
    },
    CHAT_ATTACHMENTS_DRY_RUN: {
      description:
        'Set it to `true` to test the «Attachments» tab without writing to anyone: every file is checked (the conversation, the reply window, the size) and downloaded, but not sent, and it stays as «Dry run». Leave it empty in production.',
      isSecret: false,
      isRequired: false,
    },
    OPS_SHARED_SECRET: {
      description:
        'Signs calls to the app’s operational endpoints, which have no user session: above all register-account, which infra/scripts/provision-workspace.py uses to provision the workspace’s Chatwoot account.',
      isSecret: true,
      isRequired: false,
    },
  },
});
