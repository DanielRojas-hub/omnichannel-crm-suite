import { LightIconButton } from 'twenty-ui/components';
import { Pill } from 'twenty-ui/primitives/data-display';
import { Loader } from 'twenty-ui/primitives/feedback';
import { IconAlertTriangle, IconArrowBackUp, IconLock, IconPaperclip } from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';
import { HorizontalSeparator } from 'twenty-ui/primitives/layout';

import {
  canQuote,
  clockTime,
  dayHeading,
  dayKey,
  humanFileSize,
  isActivity,
  isBot,
  isOutgoing,
  quoteAuthor,
  quoteText,
  senderLabel,
} from './chat-format';
import { t, useColorScheme } from 'twenty-sdk/front-component';

import { styled } from './chat-styled';
import { ICON_SIZE, T } from './chat-tokens';
import type { Attachment, Message } from './chat-types';
import { EmptyState } from './empty-state';
import { LinkifiedText } from './linkified-text';
import { type UnreadMark, firstUnreadId, unreadLabel } from './unread';

type Props = {
  messages: Message[];
  attachments: Map<string, Attachment[]>;
  hasOlder: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
  /** El contenedor que hace scroll es este, así que el aviso de actividad de la bandeja entra por aquí. */
  onScroll: () => void;
  /** Lo que había sin leer al abrir la conversación, para el separador (#13). */
  unread?: UnreadMark | null;
  /**
   * Responder citando un mensaje (#293). Sin él, las burbujas no ofrecen
   * «Responder»: la bandeja no lo pasa en una conversación que ya no se puede
   * cambiar.
   */
  onReply?: (message: Message) => void;
};

// Las tres marcas dicen tres cosas distintas, y la primera es la que más se
// presta a confusión: `SENT` es el **default** de todo mensaje al crearse en
// Chatwoot. Significa «lo aceptó», no «llegó». Por eso no lleva tic: un ✓ ahí se
// lee como confirmación de entrega, y en Telegram —que nunca pasa de `sent`— lo
// llevaría cada mensaje saliente para siempre.
//
// `FAILED` no está en la tabla a propósito: ya lo dicen el icono de aviso, el
// rojo de la línea y el texto del error. Una marca más encima era ruido.
const DELIVERY_MARKS: Record<string, string> = {
  SENT: '·',
  DELIVERED: '✓',
  READ: '✓✓',
};

/**
 * EL HILO SE ANCLA ABAJO CON `column-reverse`, Y ES LA ÚNICA VÍA QUE HAY
 *
 * Lo natural sería `el.scrollTop = el.scrollHeight` al abrir una conversación y
 * al llegar un mensaje. No se puede: dentro del sandbox no hay acceso al nodo —
 * `ref.focus()` lanza y `document` es virtual (ADR-0001)—, así que el anclaje
 * tiene que salir de CSS, que es el único canal que cruza el puente.
 *
 * `column-reverse` lo da gratis y de paso arregla lo otro: el navegador ancla el
 * scroll al **inicio** del eje, que aquí es abajo, así que un mensaje nuevo no
 * mueve la vista y **anteponer una página vieja tampoco la salta** — que era el
 * tercer síntoma del issue.
 *
 * El precio es que el orden del DOM va al revés del visual: el primer hijo se
 * pinta abajo. Por eso `ChatThread` compone las filas en orden cronológico —para
 * que la agrupación por día y por remitente siga leyéndose de viejo a nuevo— y
 * les da la vuelta **solo al final**, al emitirlas.
 */
const ThreadScroller = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column-reverse;
  padding: ${T.space(3)};
`;

/**
 * El hilo vacío va en un contenedor **sin** invertir.
 *
 * Dentro de `ThreadScroller` el texto quedaría pegado abajo, que es donde
 * `column-reverse` pone el primer hijo. No está roto, pero es un cambio visual
 * que este arreglo no tenía por qué traer: antes se leía arriba.
 */
const EmptyScroller = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
`;

/** El vacío del hilo, con el título y la descripción del vacío de Twenty en vez de una línea gris. */
const Empty = () => (
  <EmptyState title={t('No messages')} description={t('Nothing has been mirrored from this conversation yet.')} />
);

/** Lo más alto del hilo: un botón de verdad, y el `Loader` de Twenty al cargar. */
const LoadOlder = styled.div`
  display: flex;
  justify-content: center;
  padding: ${T.space(2)};
`;

/**
 * El separador de día: `HorizontalSeparator` de `twenty-ui/primitives/layout`
 * con `text`, que es **exactamente** este dibujo —una regla a cada lado de una
 * palabra—. Hasta Twenty 2.41 era `SeparatorLineText`, que 2.42 quitó; antes de
 * eso lo teníamos copiado a mano en tres `styled`.
 */
const SeparatorRow = styled.div`
  padding: ${T.space(3)} 0 ${T.space(2)} 0;
`;

/**
 * «3 mensajes sin leer», encima del primero que el agente no había visto (#13).
 *
 * La forma del separador de día —una regla a cada lado del texto— en azul, que
 * es el color con el que Chatwoot pinta este aviso: la regla dice «a partir de
 * aquí» y el color lo distingue de un cambio de día. `HorizontalSeparator` no
 * sirve tal cual porque el color de su texto va fijo en su hoja, así que se
 * copia su forma.
 */
const UnreadRow = styled.div`
  display: flex;
  align-items: center;
  padding: ${T.space(2)} 0;
  color: ${T.color.blue};
  font-size: ${T.font.xs};
  font-weight: ${T.font.semiBold};
  white-space: nowrap;

  &::before,
  &::after {
    content: '';
    height: 1px;
    flex-grow: 1;
    background: ${T.color.blue};
  }

  &::before {
    margin-right: ${T.space(4)};
  }

  &::after {
    margin-left: ${T.space(4)};
  }
`;

const ActivityRow = styled.div`
  text-align: center;
  color: ${T.font.light};
  font-size: ${T.font.xs};
  padding: ${T.space(1)};
`;

const BubbleRow = styled.div<{ $outgoing: boolean }>`
  display: flex;
  justify-content: ${({ $outgoing }) => ($outgoing ? 'flex-end' : 'flex-start')};
  padding: ${T.space(1)} 0;
`;

const BubbleColumn = styled.div`
  max-width: 72%;
  min-width: 0;
`;

const Sender = styled.div<{ $outgoing: boolean }>`
  color: ${T.font.light};
  font-size: ${T.font.xs};
  margin-bottom: ${T.space(1)};
  text-align: ${({ $outgoing }) => ($outgoing ? 'right' : 'left')};
`;

// La nota interna se pinta deliberadamente distinta de un mensaje enviado. Si se
// parecieran, alguien escribiría para el equipo creyendo que es interno y lo
// leería el cliente.
const Bubble = styled.div<{
  $outgoing: boolean;
  $note: boolean;
  $deleted: boolean;
  $pending: boolean;
}>`
  padding: ${T.space(2)} ${T.space(3)};
  border-radius: ${T.border.radiusMd};
  font-size: ${T.font.md};
  white-space: pre-wrap;
  word-break: break-word;
  background-color: ${({ $note, $outgoing }) =>
    $note ? T.background.transparentOrange : $outgoing ? T.color.blue : T.background.tertiary};
  color: ${({ $note, $outgoing }) =>
    $note ? T.font.primary : $outgoing ? T.font.inverted : T.font.primary};
  border: ${({ $note }) => ($note ? `1px solid ${T.color.orange}` : 'none')};
  opacity: ${({ $deleted, $pending }) => ($deleted ? 0.6 : $pending ? 0.75 : 1)};
  font-style: ${({ $deleted }) => ($deleted ? 'italic' : 'normal')};
`;

/**
 * La cita se pinta **dentro** de la burbuja y en `currentColor`, sin fondo
 * propio.
 *
 * Es lo único que funciona en los tres fondos que tiene una burbuja —el azul del
 * saliente, el gris del entrante y el amarillo de la nota— y en los dos temas.
 * Un token de fondo del tema aquí resolvería contra la página, no contra la
 * burbuja, y sobre el azul quedaría invisible en uno de los dos.
 */
const Quote = styled.div`
  border-left: 2px solid currentColor;
  padding-left: ${T.space(2)};
  margin-bottom: ${T.space(1)};
  opacity: 0.75;
  font-size: ${T.font.xs};
  word-break: break-word;
`;

const QuoteAuthor = styled.div`
  font-weight: ${T.font.semiBold};
`;

// La marca de nota interna, en el naranja de aviso de Twenty y sin mayúsculas:
// el producto no grita en ningún sitio. El color lo comparten los tres sitios
// que dicen «esto no le llega al cliente» —esta marca, el fondo de la burbuja y
// la caja del composer—, que antes eran dos amarillos distintos.
const NoteBadge = styled.div`
  display: flex;
  align-items: center;
  gap: ${T.space(1)};
  margin-bottom: ${T.space(1)};
  color: ${T.color.orange};
  font-size: ${T.font.xs};
  font-weight: ${T.font.medium};
`;

/**
 * El pie: hora, entrega y —cuando falla— por qué.
 *
 * `flex-wrap` y la hora sin partirse. Un error de Chatwoot puede ser una línea
 * entera —«400, Bad Request: failed to send message #1 with the error message
 * "WEBPAGE_CURL_FAILED"»— y sin esto pasaban dos cosas: la hora se partía en
 * «12:07 / AM» para dejarle sitio, y **la columna se ensanchaba hasta el 72 %**,
 * así que la burbuja de arriba se estiraba a lo ancho de la pantalla por un
 * texto que ni siquiera está dentro de ella.
 */
const Footline = styled.div<{ $outgoing: boolean; $failed: boolean }>`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${T.space(1)};
  justify-content: ${({ $outgoing }) => ($outgoing ? 'flex-end' : 'flex-start')};
  margin-top: ${T.space(1)};
  font-size: ${T.font.xs};
  color: ${({ $failed }) => ($failed ? T.color.red : T.font.light)};

  /* La hora es corta y siempre se lee entera. */
  & > span:first-of-type {
    white-space: nowrap;
  }

  /* El icono no se aplasta. Medido en tcs: en el pie de un mensaje fallido, el
     aviso declaraba 14 px y se pintaba a 10 porque la fila flex lo encogía para
     dejarle sitio al texto del error. Un icono encogido no es un icono más
     pequeño: es el mismo dibujo deformado. */
  & > svg {
    flex-shrink: 0;
  }
`;

/**
 * «Responder» aparece al pasar por el mensaje, o con el foco del teclado (#239):
 * así un hilo largo no se llena de botones, y se sigue pudiendo llegar sin ratón.
 */
const ReplySlot = styled.span`
  display: inline-flex;
  opacity: 0;

  ${BubbleRow}:hover &,
  &:focus-within {
    opacity: 1;
  }
`;

// `width: auto` es deliberado: sin él, una imagen diminuta se estira hasta el
// ancho del contenedor. Es la misma familia de fallo que describe
// docs/design-backlog.md con los iconos sin límite de tamaño.
/** Los adjuntos cuando son el mensaje entero: apilados, sin burbuja. */
const SoloAdjuntos = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${T.space(1)};
`;

/** El texto del error ocupa su renglón y envuelve, sin ensanchar la burbuja. */
const Error = styled.span`
  flex-basis: 100%;
  min-width: 0;
  overflow-wrap: anywhere;
  text-align: ${({ theme: _ }) => 'inherit'};
`;

const Thumb = styled.img`
  max-width: 260px;
  max-height: 260px;
  width: auto;
  height: auto;
  border-radius: ${T.border.radiusMd};
  display: block;
`;

/**
 * LA TARJETA DE LA NOTA DE VOZ
 *
 * Twenty **no tiene** con qué comparar: no hay un solo `<audio>` en todo
 * `twenty-front`, porque su micrófono es dictado —`useInsertDictatedText` mete
 * el texto transcrito en el editor— y en su chat de IA no queda registro de voz.
 * Comprobado buscando `<audio>` y `styled.audio` en todo el paquete: cero.
 *
 * Lo que sí tiene es una forma para «un fichero dentro del CRM»: la fila de
 * adjuntos (`ActivityRow` + `AttachmentRow`), que es una fila de tarjeta con el
 * icono del tipo a la izquierda y el nombre al lado. Esta tarjeta copia esa
 * forma —borde fino, radio `md`, fondo secundario, `gap` de `spacing[2]`— y
 * mete dentro el reproductor, que es lo único que puede sonar aquí.
 */
/**
 * EL REPRODUCTOR
 *
 * Estaba metida en la burbuja azul del mensaje, así que se veía una píldora
 * blanca del navegador dentro de una caja de color: dos tarjetas, una dentro de
 * otra, y ninguna de las dos nuestra. Un mensaje que solo trae voz **es** la
 * nota de voz; no hay texto que envolver.
 *
 * El reproductor es el nativo a propósito: los controles de `<audio>` los pinta
 * el navegador, y dentro del sandbox no se puede llamar a `play()` sobre un
 * elemento espejado para hacer uno propio. Lo que sí se puede es decirle **en
 * qué tema está**: `color-scheme` hace que Chrome lo pinte oscuro en vez de
 * blanco, que es la mitad de lo feo que tenía.
 */
const Player = styled.audio<{ $scheme: 'dark' | 'light'; $outgoing: boolean }>`
  display: block;
  width: 260px;
  max-width: 100%;
  height: 36px;
  border-radius: ${T.border.radiusMd};

  /* El reproductor **es** la tarjeta: el color del mensaje va en él, no en un
     envoltorio. Con envoltorio se veía una tarjeta dentro de otra, que es lo
     que había que quitar. */
  background-color: ${({ $outgoing }) => ($outgoing ? T.color.blue : T.background.tertiary)};

  /* Y los mandos en negro sobre el azul. Lo decide color-scheme: en light,
     Chrome pinta los iconos, el tiempo y la barra oscuros; en dark, claros. No
     hay otra forma de darles color —viven en el shadow DOM del navegador— y
     tampoco se puede montar un reproductor propio, porque dentro del sandbox no
     se puede llamar a play() sobre un elemento espejado. */
  color-scheme: ${({ $outgoing, $scheme }) => ($outgoing ? 'light' : $scheme)};

  /* La píldora blanca no la pinta el panel sino la **enclosure**, que es el
     contenedor redondeado de fuera; con solo el panel transparente se seguía
     viendo el blanco y el azul asomaba por los bordes. Las dos, y con
     !important, porque la hoja del navegador gana por especificidad. */
  &::-webkit-media-controls-enclosure,
  &::-webkit-media-controls-panel {
    background: transparent !important;
    box-shadow: none !important;
  }

  &::-webkit-media-controls-current-time-display,
  &::-webkit-media-controls-time-remaining-display {
    text-shadow: none;
  }
`;

const Clip = styled.video`
  max-width: 260px;
  border-radius: ${T.border.radiusMd};
`;

/**
 * Un fichero adjunto, con la forma de una tarjeta de Twenty: borde fino, radio
 * `md` y fondo secundario. Suelto y subrayado se quedaba flotando sin anclaje
 * —era un enlace en mitad del hilo—; dentro de la burbuja era la tarjeta dentro
 * de la tarjeta.
 */
const FileLink = styled.a`
  display: flex;
  align-items: center;
  gap: ${T.space(2)};
  padding: ${T.space(2)};
  border: 1px solid ${T.border.light};
  border-radius: ${T.border.radiusMd};
  background-color: ${T.background.secondary};
  color: ${T.font.primary};
  font-size: ${T.font.md};
  text-decoration: none;

  &:hover {
    background-color: ${T.background.tertiary};
  }
`;

/**
 * Adjuntos, servidos desde la URL firmada de Chatwoot sin copiar el fichero:
 * ActiveStorage las expone públicas y Twenty no impone CSP que lo impida. Una
 * imagen se ve, un audio se escucha y lo demás es un enlace — el mismo reparto
 * que hace Chatwoot.
 */
const AttachmentView = ({
  attachment,
  scheme,
  outgoing,
}: {
  attachment: Attachment;
  scheme: 'dark' | 'light';
  /** Para que la nota de voz tome el color del mensaje, como la burbuja. */
  outgoing: boolean;
}) => {
  const url = attachment.dataUrl ?? undefined;

  if (!url) return null;

  if (attachment.fileType === 'IMAGE') {
    return <Thumb src={attachment.thumbUrl || url} alt={attachment.name ?? t('Image')} />;
  }

  if (attachment.fileType === 'AUDIO') {
    return (
      <Player controls src={url} $scheme={scheme} $outgoing={outgoing} />
    );
  }
  if (attachment.fileType === 'VIDEO') return <Clip controls src={url} />;

  return (
    <FileLink href={url} target="_blank" rel="noreferrer">
      <IconPaperclip size={ICON_SIZE.sm} />
      {attachment.name ?? t('Attachment')}
      {attachment.fileSize ? ` · ${humanFileSize(attachment.fileSize)}` : ''}
    </FileLink>
  );
};

const MessageBubble = ({
  message,
  attachments,
  showSender,
  scheme,
  quoted,
  onReply,
}: {
  message: Message;
  attachments: Attachment[];
  showSender: boolean;
  /** Citar este mensaje en el composer; sin él, no se ofrece (#293). */
  onReply?: () => void;
  /** El tema del host, para que el reproductor nativo no salga blanco en oscuro. */
  scheme: 'dark' | 'light';
  /**
   * El mensaje citado, ya resuelto por el hilo. `null` cubre dos casos que se
   * ven igual desde aquí: que no cite a nadie, y que cite a uno que está más
   * atrás que la ventana cargada. Los distingue `message.inReplyToId`.
   */
  quoted: Message | null;
}) => {
  const outgoing = isOutgoing(message);
  const isNote = message.isPrivate === true;
  const failed = message.deliveryStatus === 'FAILED' || !!message.externalError;
  const bot = isBot(message);

  /**
   * Solo adjuntos: ni texto, ni cita, ni nota interna.
   *
   * Entonces el adjunto **es** el mensaje y va suelto, sin la burbuja de color.
   * Daba igual el tipo: una imagen dentro de una caja azul, un vídeo con marco
   * doble y el reproductor de voz como una píldora blanca dentro de un
   * rectángulo azul — tres formas de la misma tarjeta dentro de otra tarjeta.
   *
   * Con texto, cita o nota interna sí hace falta la burbuja: ahí el adjunto
   * acompaña a algo que hay que envolver.
   */
  const soloAdjuntos =
    !message.content &&
    typeof message.inReplyToId !== 'number' &&
    !isNote &&
    attachments.length > 0;

  return (
    <BubbleRow $outgoing={outgoing}>
      <BubbleColumn>
        {showSender && (senderLabel(message) || bot) ? (
          <Sender $outgoing={outgoing}>
            {senderLabel(message)}
            {/* Sin esto, un mensaje automático se lee como escrito por una
                persona. Chatwoot lo separa en el modelo —`sender_type` excluye
                `AgentBot` de sus métricas de agente— y aquí se separa a la
                vista, que es donde alguien decide si contestar o no. */}
            {bot ? <Pill label="bot" /> : null}
          </Sender>
        ) : null}

        {soloAdjuntos ? (
          <SoloAdjuntos>
            {attachments.map((attachment) => (
              <AttachmentView
                key={attachment.id}
                attachment={attachment}
                scheme={scheme}
                outgoing={outgoing}
              />
            ))}
          </SoloAdjuntos>
        ) : (
        <Bubble
          $outgoing={outgoing}
          $note={isNote}
          $deleted={message.isDeleted === true}
          $pending={message.localState !== undefined}
        >
          {isNote ? (
            <NoteBadge>
              <IconLock size={ICON_SIZE.sm} />
              {t('Internal note')}
            </NoteBadge>
          ) : null}

          {typeof message.inReplyToId === 'number' ? (
            <Quote>
              {quoted ? (
                <>
                  {/* Vacío en las actividades, que no tienen autor. Un
                      `<div>` vacío dejaría un renglón en blanco encima de la
                      cita, así que se omite el elemento entero. */}
                  {quoteAuthor(quoted) === '' ? null : (
                    <QuoteAuthor>{quoteAuthor(quoted)}</QuoteAuthor>
                  )}
                  {quoteText(quoted)}
                </>
              ) : (
                // Se dice que cita algo aunque no se pueda enseñar el qué: la
                // alternativa es no pintar nada, y entonces una respuesta a un
                // mensaje viejo se lee como si respondiera al de justo encima.
                t('Replies to an earlier message')
              )}
            </Quote>
          ) : null}

          {message.content ? <LinkifiedText text={message.content} /> : null}

          {attachments.map((attachment) => (
            <AttachmentView
              key={attachment.id}
              attachment={attachment}
              scheme={scheme}
              outgoing={outgoing}
            />
          ))}
        </Bubble>
        )}

        <Footline $outgoing={outgoing} $failed={failed}>
          {failed ? <IconAlertTriangle size={ICON_SIZE.sm} /> : null}
          <span>{clockTime(message.sentAt)}</span>
          {onReply ? (
            <ReplySlot>
              <LightIconButton
                size="sm"
                title={t('Reply to this message')}
                aria-label={t('Reply to this message')}
                onClick={onReply}
              >
                <IconArrowBackUp />
              </LightIconButton>
            </ReplySlot>
          ) : null}
          {/* El estado lo rellena `handlers/chatwoot/delivery.ts` pidiéndolo por
              REST, porque no viaja en el webhook. Que un hilo entero se quede en
              `·` no es un fallo: hay canales —Telegram, email— que nunca
              confirman entrega, y ahí `·` es toda la verdad disponible. */}
          {outgoing && message.deliveryStatus ? (
            <span>{DELIVERY_MARKS[message.deliveryStatus] ?? ''}</span>
          ) : null}
          {/* El estado local solo existe en las burbujas que el agente acaba de
              mandar y que aún no han vuelto por el webhook, así que un mensaje
              normal no paga ni un nodo de más — que es lo que importa con un
              coste de ~4.5 ms por nodo al cruzar al host (ADR-0001).
              «Sin confirmar» no significa «no se envió»: el POST a Chatwoot
              salió bien y lo que falta es el eco. Por eso no se ofrece
              reintentar: reintentar duplicaría el mensaje del cliente. */}
          {message.localState === 'sending' ? <span>{t('sending…')}</span> : null}
          {message.localState === 'unconfirmed' ? (
            <span>{t('not confirmed in the CRM')}</span>
          ) : null}
          {/* El error, en su propio renglón: es lo más largo del pie y lo que
              hay que poder leer entero cuando algo no salió. */}
          {message.externalError ? <Error>{message.externalError}</Error> : null}
        </Footline>
      </BubbleColumn>
    </BubbleRow>
  );
};

const DaySeparator = ({ label }: { label: string }) => (
  <SeparatorRow>
    <HorizontalSeparator text={label} noMargin />
  </SeparatorRow>
);

export const ChatThread = ({
  messages,
  attachments,
  hasOlder,
  loadingOlder,
  onLoadOlder,
  onScroll,
  unread = null,
  onReply,
}: Props) => {
  // El esquema se pasa a mano al reproductor nativo: `color-scheme` es lo único
  // que decide si Chrome lo pinta oscuro o blanco. Mismo recurso que form-kit
  // usa con los selectores de fecha.
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  if (messages.length === 0) {
    return (
      <EmptyScroller onScroll={onScroll}>
        <Empty />
      </EmptyScroller>
    );
  }

  let lastDay = '';
  let lastSender = '';

  // El índice para resolver las citas, construido una vez por render en vez de
  // recorrer el hilo por cada burbuja. `inReplyToId` apunta siempre a un mensaje
  // de esta misma conversación —Chatwoot lo resuelve contra
  // `conversation.messages` antes de guardarlo—, así que lo que falte es porque
  // está más atrás que la ventana, no porque apunte fuera.
  const byChatwootId = new Map<number, Message>();

  for (const message of messages) {
    if (typeof message.chatwootMessageId === 'number') {
      byChatwootId.set(message.chatwootMessageId, message);
    }
  }

  const primeraSinLeer = firstUnreadId(messages, unread);
  const separadorSinLeer = unread ? <UnreadRow>{unreadLabel(unread.count)}</UnreadRow> : null;

  // En orden cronológico: la agrupación por día y por remitente mira hacia atrás
  // y dejaría de tener sentido al revés.
  const rows = messages.map((message) => {
        const day = dayKey(message.sentAt);
        const isNewDay = day !== lastDay;
        const sinLeer = message.id === primeraSinLeer ? separadorSinLeer : null;

        lastDay = day;

        if (isActivity(message)) {
          lastSender = '';

          return (
            <div key={message.id}>
              {isNewDay ? <DaySeparator label={dayHeading(message.sentAt)} /> : null}
              {sinLeer}
              <ActivityRow>{message.content}</ActivityRow>
            </div>
          );
        }

        // Agrupar por remitente: repetir el nombre en cada burbuja de una ráfaga
        // de cinco mensajes seguidos es ruido.
        //
        // Las burbujas optimistas llegan con `senderName: null` —el componente
        // no sabe cómo se llama uno en Chatwoot— y eso **no rompe el grupo**:
        // la cabecera solo se pinta si hay nombre (abajo, en `MessageBubble`),
        // y los optimistas van siempre al final del array, así que nunca quedan
        // intercalados entre dos mensajes reales del mismo remitente.
        //
        // La condición de bot entra en la clave y no es de adorno: dos mensajes
        // seguidos sin nombre, uno de un bot y otro de un agente, tienen la
        // misma clave sin ella y el segundo hereda la cabecera del primero —o
        // sea, el distintivo «bot» de quien no lo es.
        const sender = `${senderLabel(message)}|${isOutgoing(message)}|${isBot(message)}`;
        // Después del separador se repite el remitente, como después de un día.
        const showSender = isNewDay || sinLeer !== null || sender !== lastSender;

        lastSender = sender;

        return (
          <div key={message.id}>
            {isNewDay ? <DaySeparator label={dayHeading(message.sentAt)} /> : null}
            {sinLeer}
            <MessageBubble
              message={message}
              attachments={attachments.get(message.id) ?? []}
              showSender={showSender}
              scheme={scheme}
              quoted={
                typeof message.inReplyToId === 'number'
                  ? byChatwootId.get(message.inReplyToId) ?? null
                  : null
              }
              onReply={onReply && canQuote(message) ? () => onReply(message) : undefined}
            />
          </div>
        );
  });

  // La vuelta que exige `column-reverse`: el primer hijo se pinta abajo, así que
  // el más nuevo va primero. Y «cargar anteriores» va el último de todos, que es
  // lo más alto de la pantalla — donde estaba antes y donde se espera.
  return (
    <ThreadScroller onScroll={onScroll}>
      {rows.reverse()}

      {hasOlder ? (
        <LoadOlder>
          {loadingOlder ? (
            <Loader />
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={onLoadOlder}>{t('Load older messages')}</Button>
          )}
        </LoadOlder>
      ) : null}
    </ThreadScroller>
  );
};
