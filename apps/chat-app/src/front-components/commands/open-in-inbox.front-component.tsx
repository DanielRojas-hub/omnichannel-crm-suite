import { defineFrontComponent } from 'twenty-sdk/define';
import { Command, useSelectedRecordIds } from 'twenty-sdk/front-component';

import { CMD_OPEN_IN_INBOX_FC } from 'src/constants/universal-identifiers';
import { openConversationInInbox } from 'src/front-components/commands/open-in-inbox';

// «Abrir en la Bandeja»: la conversación elegida, con su hilo y su composer (#235).
// Desde la persona, una vista o Inicio, el chip de una conversación abría solo su
// ficha, sin forma de contestar.
const OpenInInbox = () => {
  const [conversationId] = useSelectedRecordIds();

  return <Command execute={() => (conversationId ? openConversationInInbox(conversationId) : Promise.resolve())} />;
};

export default defineFrontComponent({
  universalIdentifier: CMD_OPEN_IN_INBOX_FC,
  name: 'open-in-inbox-command',
  description: 'Opens the selected conversation in the inbox, with its thread and composer.',
  isHeadless: true,
  component: OpenInInbox,
});
