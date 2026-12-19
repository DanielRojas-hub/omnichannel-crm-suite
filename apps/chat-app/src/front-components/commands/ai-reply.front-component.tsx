import { defineFrontComponent } from 'twenty-sdk/define';
import { Command, useSelectedRecordIds } from 'twenty-sdk/front-component';

import { CMD_AI_REPLY_FC } from 'src/constants/universal-identifiers';
import { askAiAbout } from 'src/front-components/commands/ask-ai-command';

const AiReply = () => {
  const recordIds = useSelectedRecordIds();

  return <Command execute={() => askAiAbout(recordIds, 'reply')} />;
};

export default defineFrontComponent({
  universalIdentifier: CMD_AI_REPLY_FC,
  name: 'ai-reply-command',
  description: 'Leaves the request for a draft reply written in the assistant.',
  isHeadless: true,
  component: AiReply,
});
