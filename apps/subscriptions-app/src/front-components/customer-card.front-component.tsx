import {
  IconBuildingStore,
  IconCalendar,
  IconFlag,
  IconMail,
  IconMoodSad,
  IconPackage,
  IconPhone,
  IconProgress,
  IconRepeat,
  IconTag,
  IconUser,
} from '@tabler/icons-react';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import { SidePanelPages, msg, openSidePanelPage, useLocale, useRecordId, useTranslate } from 'twenty-sdk/front-component';
import { Avatar, Tag } from 'twenty-ui/primitives/data-display';
import { IconRefresh } from 'twenty-ui/icon';
import { LightIconButton } from 'twenty-ui/components';

import { CUSTOMER_CARD_FRONT_COMPONENT } from 'src/constants/universal-identifiers';
import { type Stage, asStage } from 'src/logic-functions/handlers/stages';
import { type Card, loadCard } from 'src/ui/customer-card-api';
import { type DetailRow, customerRows, monthFirstDate, nextStepOf, quoteLine, subscriptionLineOf } from 'src/ui/customer-card-logic';
import { spanFrom } from 'src/ui/home-logic';
import { STAGE_COLORS, STAGE_LABELS } from 'src/ui/stage-labels';
import { createGlobalStyle, styled } from 'src/ui/styled';
import { ICON_SIZE, ICON_STROKE, T } from 'src/ui/tokens';

// THE CUSTOMER'S DETAILS, IN THE CONVERSATION'S "CUSTOMER" TAB (2026-09-27)
//
// On top of Chat's "Customer" tab, which the inbox opens in the side panel:
// the agent answers from there, so the customer has to be right there, in
// order. Below come their subscriptions, payments and conversations, as tables.
//
// IN TWENTY'S OWN KEY–VALUE FORMAT (the owner's call, 2026-09-27)
// The same rows every time and in the same order, drawn like the fields of any
// record: the field's icon and its name in grey in a 110 px column, the value
// beside it (measured on the conversation's own fields: 24 px rows, 8 px apart,
// the key at `font.sm` in `font.tertiary`, the value at `font.md`). An empty
// value shows its name in a paler grey, as Twenty does, so each row stays in
// its place. The icons are the fields' own (person-*.field.ts). The name and the
// platform are chips with Twenty's avatar, and open their record; the stage and
// the price tier are tags in their fields' colours; a day reads «sept 11, 2026».
// Then the next step, a line per stage, here and not in a note: a component
// says it in the viewer's language.
//
// Why not Twenty's own widget: on a conversation page its field list only shows
// the conversation's fields, and its person card lists every field by internal
// name, without relations like the platform. So this is ours, looking like
// theirs, and read-only: a person's field is edited on the person, one click
// away on the name.
//
// No buttons (the owner's call, 2026-09-27): the actions live with the page's
// others, at the bottom of the side panel. New payment and New service are
// pinned next to the heart; Quote and Follow up are in ⋯, and in ⌘K.
//
// It reads with the viewer's token, so it shows what their role may see, and
// only with a customer: the widget's `conditionalDisplay` reads the
// conversation's `personId`. It loads again whenever the tab is drawn. The
// phone and the email are plain text.

const NEXT_STEP = {
  NONE: msg('Not in the funnel yet: the first conversation or payment puts them there.'),
  LEAD: msg('Send them a price: «Quote the customer», in ⋯ or ⌘K.'),
  QUOTED: msg('Follow up until they decide; offer a trial if they doubt.'),
  TRIAL: msg('Quote the plan before the trial ends.'),
  ACTIVE: msg('Nothing to do now: they will be up for renewal before it ends.'),
  RENEWAL: msg('Offer the renewal and register the payment.'),
  INACTIVE: msg('Win them back: write with an offer.'),
  LOST: msg('Lost. If they write again, they come back as a lead; a new quote brings them back too.'),
  BLOCKED: msg('Do not serve this customer.'),
};

const LOST_REASONS: Record<string, ReturnType<typeof msg>> = {
  PRICE: msg('Price'),
  NO_RESPONSE: msg('No response'),
  COMPETITOR: msg('Competitor'),
  OTHER: msg('Other'),
};

/** Each row with its field's icon, as Twenty draws the field. */
const ICONS: Record<DetailRow, typeof IconUser> = {
  name: IconUser,
  stage: IconProgress,
  phone: IconPhone,
  email: IconMail,
  platform: IconBuildingStore,
  priceTier: IconTag,
  customerSince: IconCalendar,
  quote: IconPackage,
  subscription: IconRepeat,
  lostReason: IconMoodSad,
};

// TWENTY'S FRAME, OFF (2026-09-27)
//
// Twenty draws a 1 px border with rounded corners around every app component on
// a page (`StyledWidgetContentFrame`, its «containment boundary» for third-party
// content), and no widget option removes it. The owner wanted the details to sit
// like the page's own fields, without it. The same rule as Chat's inbox: scoped
// to the widget that holds our own marker (`data-customer-details`), never to
// Linaria's hashed classes, and reaching every ancestor inside that widget
// without counting levels. If Twenty renames `.widget` or `data-widget-id`, the
// rule stops matching and the frame comes back: nothing breaks. Specificity
// (0,4,0) beats Linaria's one or two classes without `!important`.
const FlushFrame = createGlobalStyle`
  .widget[data-widget-id]:has([data-customer-details]) :has([data-customer-details]) {
    border: none;
    border-radius: 0;
  }
`;

const Box = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${T.space(2)};
  padding: ${T.space(1, 3, 3)};
  color: ${T.font.primary};
  font-size: ${T.font.md};
`;

const Row = styled.div`
  display: flex;
  align-items: center;
  gap: ${T.space(2)};
  min-width: 0;
  min-height: 24px;
`;

const Key = styled.span`
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: ${T.space(1)};
  width: 110px;
  min-width: 0;
  color: ${T.font.tertiary};
  font-size: ${T.font.sm};
`;

const Clip = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const Value = styled.span`
  display: flex;
  flex: 1;
  align-items: center;
  gap: ${T.space(1)};
  min-width: 0;
`;

const Empty = styled.span`
  overflow: hidden;
  color: ${T.font.light};
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const Since = styled.span`
  color: ${T.font.tertiary};
  font-size: ${T.font.sm};
  white-space: nowrap;
`;

// A record chip as Twenty draws one: its avatar and its name on a faint
// background. It opens the record on top of the conversation: the side panel's
// «Back» brings the agent here again.
const Chip = styled.button`
  display: inline-flex;
  align-items: center;
  gap: ${T.space(1)};
  min-width: 0;
  max-width: 100%;
  height: 20px;
  padding: 0 ${T.space(1)};
  border: none;
  border-radius: ${T.border.radiusSm};
  background: ${T.background.transparentLight};
  color: ${T.font.primary};
  font-family: inherit;
  font-size: ${T.font.md};
  cursor: pointer;
  transition: ${T.clickableTransition};

  &:hover {
    background: ${T.background.transparentMedium};
  }
`;

const Muted = styled.span`
  color: ${T.font.secondary};
  font-size: ${T.font.sm};
`;

const Spacer = styled.span`
  flex: 1;
`;

const Next = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${T.space(1)};
  margin-top: ${T.space(1)};
  padding-top: ${T.space(2)};
  border-top: 1px solid ${T.border.light};
  line-height: ${T.lineHeight.lg};
`;

const CustomerDetails = () => {
  const { t } = useTranslate();
  const locale = useLocale();
  const recordId = useRecordId();
  const [card, setCard] = useState<Card | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'none' | 'failed'>('loading');

  const load = useCallback(async () => {
    if (!recordId) {
      setState('none');
      return;
    }

    try {
      const found = await loadCard(recordId);

      setCard(found);
      setState(found ? 'ready' : 'none');
    } catch {
      setState('failed');
    }
  }, [recordId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (state === 'loading') {
    return (
      <Box data-customer-details="">
        <FlushFrame />
        <Muted>{t('Loading…')}</Muted>
      </Box>
    );
  }
  if (state === 'failed') {
    return (
      <Box data-customer-details="">
        <FlushFrame />
        <Row>
          <Muted>{t('The customer could not load.')}</Muted>
          <Spacer />
          <LightIconButton size="sm" title={t('Refresh')} aria-label={t('Refresh')} onClick={() => void load()}>
            <IconRefresh />
          </LightIconButton>
        </Row>
      </Box>
    );
  }
  // Without a customer the widget is not drawn; this covers the moment the
  // person is unlinked while the page is open.
  if (state === 'none' || !card) return null;

  const { customer, subscriptions } = card;
  const stage: Stage | null = asStage(customer.stage);
  const unit = (value: 'min' | 'h' | 'd') => (value === 'min' ? t('min') : value === 'h' ? t('h') : t('d'));
  const now = new Date();
  const since = spanFrom(customer.since, now);
  const quote = quoteLine(customer.quotedPackage, customer.quotedPackagePrice, customer.quotedAmount);
  const line = subscriptionLineOf(stage, subscriptions);
  const lineSpan = line ? spanFrom(line.expiresAt, now) : null;
  const lineText = !line || !lineSpan
    ? ''
    : line.ended || lineSpan.past
      ? t('ended {count} {unit} ago', { count: lineSpan.amount, unit: unit(lineSpan.unit) })
      : t('ends in {count} {unit}', { count: lineSpan.amount, unit: unit(lineSpan.unit) });

  const openPerson = () =>
    void openSidePanelPage({ page: SidePanelPages.ViewRecord, objectNameSingular: 'person', recordId: customer.id });
  const openPlatform = (platformId: string) =>
    void openSidePanelPage({ page: SidePanelPages.ViewRecord, objectNameSingular: 'platform', recordId: platformId });

  /** A plain value, or the field's name in pale grey when there is none. */
  const plain = (value: string | null | undefined, label: string): ReactNode =>
    value ? <Clip>{value}</Clip> : <Empty>{label}</Empty>;

  const labels: Record<DetailRow, string> = {
    name: t('Name'),
    stage: t('Stage'),
    phone: t('Phone'),
    email: t('Email'),
    platform: t('Platform'),
    priceTier: t('Price tier'),
    customerSince: t('Customer since'),
    quote: t('Quoted'),
    subscription: line?.kind === 'trial' ? t('Trial') : t('Subscription'),
    lostReason: t('Lost reason'),
  };

  const values: Record<DetailRow, ReactNode> = {
    name: (
      <Chip type="button" title={t('Open the customer')} onClick={openPerson}>
        <Avatar name={customer.name || '?'} colorSeed={customer.id} size="sm" shape="circle" />
        <Clip>{customer.name || t('No name')}</Clip>
      </Chip>
    ),
    stage: stage ? (
      <>
        <Tag color={STAGE_COLORS[stage]} variant="solid" preventShrink>
          {t(STAGE_LABELS[stage])}
        </Tag>
        {since ? <Since>{t('for {count} {unit}', { count: since.amount, unit: unit(since.unit) })}</Since> : null}
      </>
    ) : (
      <Empty>{labels.stage}</Empty>
    ),
    phone: plain(customer.phone, labels.phone),
    email: plain(customer.email, labels.email),
    platform:
      customer.platform && customer.platformId ? (
        <Chip type="button" title={customer.platform} onClick={() => openPlatform(customer.platformId as string)}>
          <Avatar name={customer.platform} colorSeed={customer.platformId} size="sm" shape="rounded-square" />
          <Clip>{customer.platform}</Clip>
        </Chip>
      ) : (
        plain(customer.platform, labels.platform)
      ),
    // The colours of the field's options (person-price-tier.field.ts).
    priceTier:
      customer.priceTier === 'DISCOUNT' ? (
        <Tag color="orange" variant="solid" preventShrink>{t('Discount')}</Tag>
      ) : customer.priceTier === 'STANDARD' ? (
        <Tag color="blue" variant="solid" preventShrink>{t('Standard')}</Tag>
      ) : (
        <Empty>{labels.priceTier}</Empty>
      ),
    customerSince: plain(monthFirstDate(customer.customerSince, locale), labels.customerSince),
    quote: plain(quote, labels.quote),
    subscription: plain(lineText, labels.subscription),
    lostReason: plain(
      customer.lostReason ? (LOST_REASONS[customer.lostReason] ? t(LOST_REASONS[customer.lostReason]) : customer.lostReason) : null,
      labels.lostReason,
    ),
  };

  return (
    <Box data-customer-details="">
      <FlushFrame />
      {customerRows(stage).map((key) => {
        const Icon = ICONS[key];

        return (
          <Row key={key}>
            <Key>
              <Icon size={ICON_SIZE.md} stroke={ICON_STROKE.sm} />
              <Clip>{labels[key]}</Clip>
            </Key>
            <Value>{values[key]}</Value>
          </Row>
        );
      })}

      <Next>
        <Key>
          <IconFlag size={ICON_SIZE.md} stroke={ICON_STROKE.sm} />
          <Clip>{t('Next step')}</Clip>
        </Key>
        <span>{t(NEXT_STEP[nextStepOf(stage)])}</span>
      </Next>
    </Box>
  );
};

export default defineFrontComponent({
  universalIdentifier: CUSTOMER_CARD_FRONT_COMPONENT,
  name: 'Customer details',
  description:
    "The customer on a Chat conversation's Customer tab: name, stage, phone, email, platform, price tier, customer since, quote, subscription and the next step, in that order.",
  isHeadless: false,
  component: CustomerDetails,
});
