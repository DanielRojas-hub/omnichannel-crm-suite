import { defineFrontComponent } from 'twenty-sdk/define';
import { Command, useSelectedRecordIds } from 'twenty-sdk/front-component';

import { CMD_AI_LABELS_FC } from 'src/constants/universal-identifiers';
import { askAiAbout } from 'src/front-components/commands/ask-ai-command';

const AiLabels = () => {
  const recordIds = useSelectedRecordIds();

  return <Command execute={() => askAiAbout(recordIds, 'labels')} />;
};

export default defineFrontComponent({
  universalIdentifier: CMD_AI_LABELS_FC,
  name: 'ai-labels-command',
  description: 'Leaves the request to suggest labels from the catalog written in the assistant.',
  isHeadless: true,
  component: AiLabels,
});
