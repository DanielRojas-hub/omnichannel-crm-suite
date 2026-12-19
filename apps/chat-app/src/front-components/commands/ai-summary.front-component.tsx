import { defineFrontComponent } from 'twenty-sdk/define';
import { Command, useSelectedRecordIds } from 'twenty-sdk/front-component';

import { CMD_AI_SUMMARY_FC } from 'src/constants/universal-identifiers';
import { askAiAbout } from 'src/front-components/commands/ask-ai-command';

const AiSummary = () => {
  const recordIds = useSelectedRecordIds();

  return <Command execute={() => askAiAbout(recordIds, 'summary')} />;
};

export default defineFrontComponent({
  universalIdentifier: CMD_AI_SUMMARY_FC,
  name: 'ai-summary-command',
  description: 'Leaves the request to summarize the conversation written in the assistant.',
  isHeadless: true,
  component: AiSummary,
});
