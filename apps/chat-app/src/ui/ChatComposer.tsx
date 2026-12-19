import { useEffect, useRef, useState } from 'react';
import {
  IconArrowUp,
  IconBolt,
  IconFileCheck,
  IconLock,
  IconMessage,
  IconPaperclip,
  IconPlayerStop,
  IconX,
} from 'twenty-ui/icon';
import { IconButton, LightIconButton, TabButton } from 'twenty-ui/components';
// `t` suelto y no `useTranslate()`: en este fichero hay cadenas fuera del cuerpo
// del componente —en callbacks de MediaRecorder y en un mapa de módulo—, y el
// hook solo vale dentro del render. `msg` marca las que se resuelven más tarde.
import { msg, t } from 'twenty-sdk/front-component';

import { hasLiquid, missingTemplateValues, renderTemplate } from 'src/shared/whatsapp-template';

import { channelOf, maxMessageLength, quoteIsInboxOnly } from './chat-format';
import { ChatBanner } from './ChatBanner';
import { MicrophoneIcon } from './MicrophoneIcon';
import { styled } from './chat-styled';
import { T } from './chat-tokens';
import type { Conversation, WhatsappTemplate } from './chat-types';
import type { Quote } from './composer-drafts';
import { type PickerItem, mergeFilledValues, pickerModeOf, withCanned } from './composer-menu';
import { ComposerPicker } from './ComposerPicker';
import { type ReplyWindow, windowNotice } from './reply-window';

// `id` es el uuid de Twenty desde F12 —las respuestas rápidas viven en el
// CRM— y un número cuando el catálogo viene de Chatwoot.
export type CannedResponse = { id: number | string; short_code: string; content: string };

/** Una plantilla elegida en el selector, con lo escrito en cada hueco. */
type TemplateDraft = { template: WhatsappTemplate; values: Record<string, string> };

type Props = {
  conversation: Conversation;
  draft: string;
  isNote: boolean;
  sending: boolean;
  cannedResponses: CannedResponse[];
  /** Las plantillas aprobadas de la bandeja de esta conversación; vacío fuera de WhatsApp. */
  templates: WhatsappTemplate[];
  /** La ventana de respuesta de la conversación: ver `reply-window.ts`. */
  replyWindow: ReplyWindow;
  onDraft: (value: string) => void;
  onNoteToggle: (isNote: boolean) => void;
  onSend: () => void;
  /**
   * Manda la plantilla con sus valores, por nombre de variable. Devuelve si
   * salió: si no, el formulario conserva lo escrito para reintentar.
   */
  onSendTemplate: (template: WhatsappTemplate, values: Record<string, string>) => Promise<boolean>;
  /**
   * Los valores de una plantilla que ya se saben del cliente, por nombre de
   * variable (los da Subscriptions). Llegan después de elegirla y nunca pisan
   * lo que el agente escribió; sin nada que rellenar, `{}`.
   */
  fillTemplate: (template: WhatsappTemplate) => Promise<Record<string, string>>;
  /**
   * Falso mientras no se haya podido resolver el id del campo de adjuntos, que
   * es lo que `uploadFile` exige. Sin él la grabadora no puede entregar nada, y
   * un botón que no puede terminar su trabajo es peor que uno que no está.
   */
  canRecord: boolean;
  /** La nota de voz, con la conversación **donde se grabó**: no tiene por qué seguir abierta cuando el host entrega el audio (#219). */
  onVoiceNote: (blob: Blob, extension: string, conversationId: string) => Promise<void>;
  onRecordError: (message: string) => void;
  /**
   * El clip, y arrastrar un fichero encima. No sube nada: abre la pestaña
   * «Adjuntos» de la conversación en el panel lateral, donde la zona de soltar y
   * el selector de ficheros son los nativos. Dentro del sandbox un
   * `<input type="file">` llega sin el contenido del fichero
   * (`serializeFileList`, comprobado en Twenty 2.39.1), y al soltar llegan solo
   * coordenadas.
   */
  onAttach: () => void;
  /** El mensaje que se cita, si se responde citando (#293). */
  replyTo: Quote | null;
  /** Quitar la cita: la X de la cabecera, o Esc. */
  onDropReply: () => void;
};

// Descriptores, no cadenas: el módulo se evalúa al importar, antes de saber en
// qué idioma está el workspace. `t()` los resuelve en el sitio de uso.
const CATEGORY_LABELS = {
  UTILITY: msg('utility'),
  MARKETING: msg('marketing'),
  AUTHENTICATION: msg('authentication'),
} as Record<string, ReturnType<typeof msg>>;

const Wrapper = styled.div`
  border-top: 1px solid ${T.border.light};
  padding: ${T.space(2)} ${T.space(3)} ${T.space(3)};
  background-color: ${T.background.primary};
`;

const ModeRow = styled.div`
  display: flex;
  align-items: center;
  gap: ${T.space(2)};
  margin-bottom: ${T.space(1)};
`;

// Respuesta / Nota interna son dos `TabButton` de twenty-ui, que es la pieza de
// Twenty para elegir entre dos vistas del mismo sitio. Eran dos `div` con
// `cursor: pointer` que cambiaban de color y de peso, sin foco de teclado y sin
// decirle a nadie que eran un control.
//
// La fila que los junta era `StyledTabContainer`, que Twenty 2.42 dejó de
// publicar: `TabRow` es la de su barra de pestañas (`SettingsBillingTabBar`),
// con el hueco de `TAB_LIST_GAP` (4 px).
const TabRow = styled.div`
  display: flex;
  gap: ${T.space(1)};
  min-width: 0;
`;

const Spacer = styled.div`
  flex: 1;
`;

const Counter = styled.span<{ $over: boolean }>`
  font-size: ${T.font.xs};
  color: ${({ $over }) => ($over ? T.color.red : T.font.light)};
`;

/** El aviso de la ventana cerrada y compañía: `Callout` de twenty-ui. */
const Notice = styled.div`
  margin-bottom: ${T.space(1)};
`;

// LA CAJA DEL CHAT DE IA DE TWENTY
//
// Copiada de `AiChatEditorSection` (twenty-front/src/modules/ai): una caja con
// fondo tenue y borde fino que se enciende en azul al escribir, el texto sin
// borde propio, y debajo una fila con las herramientas a la izquierda —clip y
// micrófono— y el envío redondo a la derecha. Así el agente escribe al cliente
// con el mismo gesto con el que le escribe al asistente.
//
// El halo azul es `color.transparent.blue2`, ahora en `T` como los demás.
const BLUE_HALO = T.color.blueHalo;

/**
 * LA NOTA INTERNA SE MARCA EN EL BORDE, NO EN EL FONDO
 *
 * Teñir la caja entera es lo que la hacía fea: primero en amarillo sólido
 * —que en tema oscuro sale verde oliva— y después, aunque el tono ya fuera el
 * naranja de aviso de Twenty, seguía siendo un bloque de color de cuatro
 * renglones. Twenty no tiñe superficies grandes: pinta el borde, el icono y el
 * texto, y deja el fondo en paz.
 *
 * Así que la señal de «esto no le llega al cliente» son tres cosas pequeñas y
 * coincidentes: el borde naranja de aquí, la pestaña «Nota interna» activa y el
 * botón de envío en naranja. El fondo es el mismo que el de una respuesta.
 */
const InputBox = styled.div<{ $note: boolean }>`
  display: flex;
  flex-direction: column;
  gap: ${T.space(2)};
  padding: ${T.space(2)};
  border: 1px solid ${({ $note }) => ($note ? T.color.orange : T.border.medium)};
  border-radius: ${T.border.radiusSm};
  background-color: ${T.background.transparentLighter};

  &:focus-within {
    border-color: ${({ $note }) => ($note ? T.color.orange : T.color.blue)};
    box-shadow: 0 0 0 3px ${({ $note }) => ($note ? 'transparent' : BLUE_HALO)};
  }
`;

const Textarea = styled.textarea`
  width: 100%;
  min-height: 48px;
  max-height: 240px;
  resize: none;
  padding: 0;
  border: none;
  outline: none;
  background: transparent;
  color: ${T.font.primary};
  font-size: ${T.font.md};
  font-family: inherit;
  line-height: ${T.lineHeight.lg};

  &::placeholder {
    color: ${T.font.light};
  }
`;

// LA PLANTILLA, EN EL SITIO DEL TEXTO
//
// Elegida en el selector, la caja deja de ser un texto libre y pasa a ser la
// plantilla: qué es, lo que va a leer el cliente —con su pie— y un campo por
// hueco, rellenado con lo que se sabe del cliente. Se envía con el mismo botón,
// como una respuesta rápida, pero sin dejar editar lo que Meta o Twilio
// aprobaron.
const TemplateForm = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${T.space(2)};
`;

const TemplateHead = styled.div`
  display: flex;
  align-items: center;
  gap: ${T.space(2)};
`;

const TemplateName = styled.span`
  color: ${T.font.primary};
  font-size: ${T.font.md};
  font-weight: ${T.font.semiBold};
`;

const TemplateMeta = styled.span`
  color: ${T.font.light};
  font-size: ${T.font.md};
`;

// Lo que va a leer el cliente, con los huecos que falten a la vista.
const TemplatePreview = styled.div`
  padding: ${T.space(1)} ${T.space(2)};
  border-left: 2px solid ${T.border.medium};
  color: ${T.font.secondary};
  font-size: ${T.font.md};
  line-height: ${T.lineHeight.lg};
  white-space: pre-wrap;
  max-height: 160px;
  overflow-y: auto;
`;

// El pie de la plantilla, como lo pinta WhatsApp: debajo del cuerpo, más claro.
const TemplateFooter = styled.div`
  margin-top: ${T.space(1)};
  color: ${T.font.light};
  font-size: ${T.font.xs};
`;

// Un `label`: pulsar el nombre del hueco pone el cursor en su campo, que es el
// único foco que se puede dar dentro del sandbox (`focus()` lanza).
const VariableRow = styled.label`
  display: grid;
  grid-template-columns: minmax(96px, max-content) 1fr;
  align-items: center;
  gap: ${T.space(2)};
`;

const VariableLabel = styled.span`
  color: ${T.font.light};
  font-size: ${T.font.md};
  font-family: monospace;
`;

const VariableInput = styled.input`
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  height: 32px;
  padding: 0 ${T.space(2)};
  border: 1px solid ${T.border.medium};
  border-radius: ${T.border.radiusSm};
  background-color: ${T.background.primary};
  color: ${T.font.primary};
  font-size: ${T.font.md};
  font-family: inherit;
  outline: none;

  &:focus {
    border-color: ${T.color.blue};
  }

  &::placeholder {
    color: ${T.font.light};
  }

  /* EL AZUL CLARO DE CHROME
   *
   * Cuando el navegador autorrellena un campo le pinta su propio fondo
   * (-webkit-autofill) y en tema oscuro sale una caja azul pálido con texto
   * negro: nada que ver con el resto de la pantalla. No se arregla con
   * background-color, porque el navegador lo pinta por encima; el rodeo
   * conocido es una sombra interior del tamaño de la caja, y el color del texto
   * por -webkit-text-fill-color.
   * (Sin acentos graves aquí dentro: cierran el template de styled-components.)
   */
  &:-webkit-autofill,
  &:-webkit-autofill:hover,
  &:-webkit-autofill:focus {
    -webkit-box-shadow: 0 0 0 1000px ${T.background.primary} inset;
    -webkit-text-fill-color: ${T.font.primary};
    caret-color: ${T.font.primary};
    transition: background-color 100000s ease-in-out 0s;
  }
`;

const Toolbar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const Tools = styled.div`
  display: flex;
  align-items: center;
  gap: ${T.space(1)};
  min-width: 0;
`;

// El clip, el micrófono y la ✕ de la plantilla son `LightIconButton` de
// twenty-ui, que es el botón terciario pequeño del chat de IA. Estaban copiados
// a mano —24×24, sin borde, fondo transparente y `transparent.light` al
// sobrevolar—, con un comentario que ya decía de dónde venía el dibujo.

// El selector y el envío, juntos a la derecha: el selector prepara lo que el
// envío manda.
const SendGroup = styled.div`
  display: flex;
  align-items: center;
  gap: ${T.space(1)};
  flex-shrink: 0;
`;

const ToolHint = styled.span`
  color: ${T.font.light};
  font-size: ${T.font.md};
`;

// LA CITA, ENCIMA DEL TEXTO (#293)
//
// Con la misma raya que la cita del hilo, para que se lea como lo que va a ser.
const QuoteHead = styled.div`
  display: flex;
  align-items: flex-start;
  gap: ${T.space(2)};
`;

const QuoteBody = styled.div`
  flex: 1;
  min-width: 0;
  border-left: 2px solid ${T.border.medium};
  padding-left: ${T.space(2)};
  color: ${T.font.secondary};
  font-size: ${T.font.xs};
  word-break: break-word;
`;

const QuoteAuthor = styled.div`
  font-weight: ${T.font.semiBold};
`;

const QuoteHint = styled.div`
  margin-top: ${T.space(1)};
  color: ${T.font.light};
`;

/**
 * El envío es el `RoundedIconButton` del chat de IA, que es lo que este botón
 * imitaba a mano —28×28, redondo, flecha arriba—.
 *
 * Lo único que se le añade es el amarillo de las notas internas, y se añade
 * desde fuera porque el componente no tiene variantes de color: es lo que avisa,
 * sin leer nada, de que eso **no le llega al cliente**. Perder ese aviso por
 * usar el componente tal cual sería cambiar una señal por una forma.
 */
const Envio = styled.span<{ $note: boolean }>`
  display: flex;
  flex-shrink: 0;

  ${({ $note }) =>
    $note
      ? `& > button { background-color: ${T.color.orange}; }`
      : ''}
`;

/** Rojo mientras graba, que `LightIconButton` no trae. */
const Grabacion = styled.span<{ $recording: boolean }>`
  display: flex;
  color: ${({ $recording }) => ($recording ? T.color.red : 'inherit')};
`;

export const ChatComposer = ({
  conversation,
  draft,
  isNote,
  sending,
  cannedResponses,
  templates,
  replyWindow,
  onDraft,
  onNoteToggle,
  onSend,
  onSendTemplate,
  fillTemplate,
  canRecord,
  onVoiceNote,
  onRecordError,
  onAttach,
  replyTo,
  onDropReply,
}: Props) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  // Un fichero arrastrado encima (2026-09-26): la primera vez que entra se abre
  // la pestaña «Adjuntos», y si se suelta aquí se dice dónde soltarlo.
  const [dropHint, setDropHint] = useState<string | null>(null);
  const draggingRef = useRef(false);
  const dragEndTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dropHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [templateDraft, setTemplateDraft] = useState<TemplateDraft | null>(null);
  /** La última petición de valores de una plantilla: una respuesta vieja no se aplica. */
  const fillRequestRef = useRef(0);
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  /** Las grabaciones que se tiraron al cambiar de conversación: su `onstop` suelta el micrófono y no manda nada. */
  const discardedRef = useRef(new WeakSet<MediaRecorder>());
  const chunksRef = useRef<Blob[]>([]);
  /** Cuántos `dataavailable` llegaron, cuenten o no. Distingue «el host no
   *  entregó nada» de «entregó trozos vacíos», que se arreglan distinto. */
  const eventsRef = useRef(0);
  const watchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Una plantilla a medio rellenar es de esta conversación y de una respuesta:
  // se descarta al cambiar de conversación o al pasar a nota interna. El
  // selector también se cierra, y los valores que estuvieran en camino ya no se
  // aplican: eran de la otra.
  useEffect(() => {
    setTemplateDraft(null);
    setPickerOpen(false);
    fillRequestRef.current += 1;
  }, [conversation.id]);

  useEffect(() => {
    if (isNote) setTemplateDraft(null);
  }, [isNote]);

  const clearWatchdog = () => {
    if (watchdogRef.current) clearTimeout(watchdogRef.current);
    watchdogRef.current = null;
  };

  // Una nota de voz a medio grabar es de la conversación donde se empezó
  // (#219). Al cambiar de conversación —o al cerrar el composer— se para y se
  // tira, y el micrófono se suelta: antes seguía grabando y, al pararla en la
  // otra, salía hacia esa. Es la limpieza del efecto, que corre con la
  // conversación que se deja.
  useEffect(
    () => () => {
      const recorder = recorderRef.current;

      if (!recorder) return;

      recorderRef.current = null;
      discardedRef.current.add(recorder);
      clearWatchdog();

      try {
        recorder.stop();
      } catch {
        // Ya estaba parado: basta con soltar el micrófono.
      }

      for (const track of streamRef.current?.getTracks() ?? []) track.stop();
      streamRef.current = null;
      setRecording(false);
      onRecordError(t('The voice note was discarded: the conversation changed while recording.'));
    },
    [conversation.id],
  );

/**
 * Contenedores por orden de preferencia, y Ogg primero por un motivo concreto.
 *
 * El códec ya es el mismo en los dos: el navegador graba Opus. Lo que cambia es
 * el envoltorio, y de eso depende que el otro lado lo pinte como nota de voz o
 * como una pista de música. Telegram manda sus notas de voz en Ogg/Opus mono a
 * 48 kHz —comprobado sobre una recibida de verdad— y WhatsApp Cloud solo acepta
 * `audio/ogg; codecs=opus` para un PTT.
 *
 * Chrome hoy solo graba WebM, así que casi siempre se cae al segundo; Firefox sí
 * da Ogg. No cuesta nada preguntarlo y algún día dejará de ser hipotético.
 */
const PREFERRED_MIME_TYPES = [
  'audio/ogg;codecs=opus',
  'audio/ogg',
  'audio/webm;codecs=opus',
  'audio/webm',
];

/** La cadena vacía es «sin preferencia» para la spec, y el host la acepta. */
const pickMimeType = (): string =>
  PREFERRED_MIME_TYPES.find((candidate) =>
    MediaRecorder.isTypeSupported(candidate),
  ) ?? '';

  // Grabar una nota de voz, que es lo **único** que este componente puede
  // adjuntar por sí mismo.
  //
  // La diferencia con un fichero elegido a mano no es de permisos: es que la
  // captura de medios sí entrega un `Blob` de verdad al worker —el host empuja
  // cada trozo por el mismo puente— mientras que un `<input type="file">` llega
  // recortado a cuatro metadatos. Por eso el micrófono graba aquí y el clip
  // abre la pestaña «Adjuntos».
  const startRecording = async () => {
    // La conversación de esta grabación, fijada al empezar (#219).
    const conversationId = conversation.id;

    try {
      // Sin opciones, a propósito: el puente de Twenty (2.42.6) las reduce a
      // «audio sí o no», así que pedir mono (`channelCount: 1`) no llegaría al
      // micrófono. La nota se hace mono al mandarla (`opus-mono.ts`).
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickMimeType();
      const recorder = new MediaRecorder(
        stream,
        mimeType === '' ? undefined : { mimeType },
      );

      chunksRef.current = [];
      eventsRef.current = 0;

      recorder.ondataavailable = (event) => {
        const chunk = (event as unknown as { data?: Blob }).data;

        eventsRef.current += 1;

        if (chunk && chunk.size > 0) chunksRef.current.push(chunk);
      };

      // Sin esto, un fallo del host —mime no soportado, la captura que se cae—
      // no dice absolutamente nada: el botón se queda rojo para siempre. Era el
      // hueco que hacía imposible diagnosticar desde fuera.
      recorder.onerror = (event) => {
        const error = (event as unknown as { error?: Error })?.error;

        clearWatchdog();
        setRecording(false);
        onRecordError(
          t('Recording failed: {reason}', {
            reason: error?.message ?? t('unknown error'),
          }),
        );
      };

      recorder.onstop = () => {
        clearWatchdog();

        // Soltar el micrófono en cuanto para. El host solo admite **una**
        // captura viva en toda la página, así que dejarlo abierto bloquearía la
        // siguiente grabación con un `NotReadableError`.
        for (const track of stream.getTracks()) track.stop();
        if (streamRef.current === stream) streamRef.current = null;

        // Tirada al cambiar de conversación: no se manda nada, a ninguna.
        if (discardedRef.current.has(recorder)) {
          chunksRef.current = [];

          return;
        }

        const type = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type });

        chunksRef.current = [];
        setRecording(false);

        if (blob.size === 0) {
          // El detalle no es ruido: sin él, «salió vacía» no distingue entre el
          // host que nunca entregó un trozo y el que entregó trozos de cero
          // bytes, y son dos fallos distintos.
          onRecordError(
            t(
              'The recording came out empty ({events} deliveries from the host, 0 bytes, type «{type}»).',
              { events: eventsRef.current, type },
            ),
          );

          return;
        }

        setUploading(true);
        // La extensión decide más de lo que parece: es de donde el reenvío saca
        // el content type que **declara** al subir, y Chatwoot tipa el adjunto
        // con ese, no con el del fichero. Un `.webm` servido tal cual llega como
        // vídeo y pierde la marca de nota de voz por el camino.
        void onVoiceNote(blob, type.includes('ogg') ? 'ogg' : 'webm', conversationId).finally(
          () => setUploading(false),
        );
      };

      // Con troceado de un segundo, y no en una sola entrega al parar.
      //
      // `start()` a secas deja **todo** el audio en un único `dataavailable` que
      // el host emite al cerrar; si esa última entrega se pierde en el puente,
      // la nota entera se pierde con ella y no queda nada que mandar. Troceando,
      // lo que llega ya está guardado antes de parar.
      recorder.start(1000);
      recorderRef.current = recorder;
      streamRef.current = stream;
      setRecording(true);
    } catch (caught) {
      const name = (caught as { name?: string })?.name;

      onRecordError(
        name === 'NotReadableError'
          ? t('There is already a recording going on in this tab.')
          : name === 'NotAllowedError'
            ? t('Recording needs microphone permission.')
            : name === 'NotFoundError'
              ? t('There is no microphone available in this browser.')
              : t('The microphone could not be opened.'),
      );
      setRecording(false);
    }
  };

  /**
   * Parar es lo que puede fallar en silencio, así que aquí no se calla nada.
   *
   * `stop()` del polyfill **lanza** si el grabador ya está inactivo —por ejemplo
   * si el host rechazó el arranque después de que la UI se pusiera en rojo—, y
   * una excepción dentro de un manejador del sandbox no llega a ninguna parte.
   * Sin el try, el clic no hacía nada visible.
   *
   * Y el guardián: si el evento `stop` no vuelve del host en cinco segundos, la
   * UI se desbloquea igual y lo dice. Un botón atascado en rojo sin explicación
   * es peor que un error.
   */
  const stopRecording = () => {
    const recorder = recorderRef.current;

    if (!recorder) {
      setRecording(false);
      onRecordError(t('There was no active recording.'));

      return;
    }

    watchdogRef.current = setTimeout(() => {
      watchdogRef.current = null;
      setRecording(false);
      onRecordError(
        t('The recording did not finish closing (state: {state}).', {
          state: recorder.state ?? '?',
        }),
      );
    }, 5000);

    try {
      recorder.stop();
      recorderRef.current = null;
    } catch (caught) {
      clearWatchdog();
      setRecording(false);
      recorderRef.current = null;
      onRecordError(
        `No se pudo parar la grabación: ${
          caught instanceof Error ? `${caught.name} — ${caught.message}` : String(caught)
        }`,
      );
    }
  };

  const maxLength = maxMessageLength(channelOf(conversation));
  const remaining = maxLength - draft.length;

  // La ventana de respuesta del canal: ver `reply-window.ts`. Con ella cerrada
  // no sale texto libre —el proveedor lo rechazaría después de que el agente lo
  // escribiera entero—: en WhatsApp quedan las plantillas del selector, y en el
  // resto, esperar. Una nota interna no sale al cliente y no la frena la
  // ventana; lo que sí la frena es que la conversación ya no exista en Chatwoot,
  // porque la nota también se guarda allí y daría el mismo 404 (#33).
  const blocked = replyWindow.closed && (!isNote || replyWindow.reason === 'gone');

  // Con la ventana cerrada el texto no saldría: el cuadro queda en solo
  // lectura, y lo que se puede mandar es una plantilla del selector.
  const readOnly = blocked;

  // Qué ofrece el botón que hay junto a «Enviar»: ver composer-menu.ts.
  const pickerMode = pickerModeOf({ isNote, replyWindow, templateCount: templates.length });

  // Si cambia lo que ofrece con el selector abierto —se pasa a nota, se cierra
  // la ventana—, se cierra en vez de seguir enseñando lo de antes.
  useEffect(() => {
    setPickerOpen(false);
  }, [pickerMode.kind]);

  const pick = (item: PickerItem) => {
    setPickerOpen(false);

    if (item.kind === 'canned') {
      const entry = cannedResponses.find((candidate) => candidate.id === item.id);

      if (!entry) return;

      setTemplateDraft(null);
      onDraft(withCanned(draft, entry.content));

      return;
    }

    // Apagada: el motivo ya está en la fila, y elegirla no llevaría a ninguna
    // parte.
    if (item.disabled) return;

    const chosen = templates.find((candidate) => candidate.id === item.id);

    if (!chosen) return;

    // La caja pasa a la plantilla. Lo que hubiera escrito se queda: vuelve al
    // quitarla.
    setTemplateDraft({ template: chosen, values: {} });

    if (chosen.variableNames.length === 0) return;

    fillRequestRef.current += 1;

    const request = fillRequestRef.current;

    void fillTemplate(chosen)
      .then((filled) => {
        if (fillRequestRef.current !== request) return;

        setTemplateDraft((current) =>
          current && current.template.id === chosen.id
            ? { ...current, values: mergeFilledValues(current.values, filled) }
            : current,
        );
      })
      .catch(() => undefined);
  };

  const template = templateDraft?.template ?? null;
  const templateValues = template
    ? template.variableNames.map((name) => templateDraft?.values[name] ?? '')
    : [];
  const templateMissing = template ? missingTemplateValues(template, templateValues) : [];

  // Por qué el botón no se enciende todavía. Lo mismo que el servidor comprobaría,
  // dicho antes de que haga falta preguntarle.
  const templateProblem = !template
    ? null
    : templateValues.some(hasLiquid)
      ? t('A value carries «{{» or «{%»: Chatwoot would read it as a variable and it would arrive empty.')
      : templateMissing.length > 0
        ? `Falta completar ${templateMissing.map((name) => `{{${name}}}`).join(', ')}.`
        : null;

  // Lo que va a leer el cliente, y el hueco que falte, como hueco.
  const templatePreview = template
    ? renderTemplate(
        template,
        template.variableNames.map((name, index) =>
          templateValues[index].trim() === '' ? `{{${name}}}` : templateValues[index],
        ),
      )
    : '';

  const submitTemplate = async () => {
    if (!templateDraft || templateProblem !== null || sending) return;

    const values = Object.fromEntries(
      templateDraft.template.variableNames.map((name) => [name, (templateDraft.values[name] ?? '').trim()]),
    );

    if (await onSendTemplate(templateDraft.template, values)) setTemplateDraft(null);
  };

  // Del teclado queda Esc: cierra el selector y, sin selector, quita la cita.
  // Los atajos se fueron el 2026-09-26, a petición del dueño: se envía con el
  // botón. Dentro del sandbox, además, las combinaciones con modificador no
  // llegaban (⌘Enter no hizo nunca nada).
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== 'Escape') return;

    if (pickerOpen) {
      event.preventDefault();
      setPickerOpen(false);
    } else if (replyTo) {
      event.preventDefault();
      onDropReply();
    }
  };

  const onTemplateKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== 'Escape') return;

    event.preventDefault();
    setTemplateDraft(null);
  };

  const notice = blocked ? windowNotice(replyWindow, templates.length, Date.now()) : null;

  // Una conversación que ya no está en Chatwoot va antes que nada: ahí no se
  // escribe ni respuesta ni nota, y los dos textos de abajo invitarían a lo
  // contrario —«Nota para el equipo…»— o darían otra causa —«Ventana cerrada»—.
  const placeholder = replyWindow.reason === 'gone'
    ? t('Read only: this conversation is no longer in Chatwoot')
    : isNote
      ? t('Note for the team…')
      : !blocked
        ? t('Write a message…')
        : pickerMode.kind === 'templates'
          ? t('Window closed: pick an approved template with the button next to Send')
          : t('Window closed: you cannot reply on this channel until they write');

  const pickerTitle = pickerMode.kind === 'none'
    ? pickerMode.reason
    : pickerMode.kind === 'templates'
      ? t('Approved templates: with the window closed, they are the only thing that goes out')
      : t('Canned responses');

  // El nombre de los dos botones de solo icono: el mismo texto que al pasar el
  // cursor, que dice además por qué están apagados (#239).
  const attachTitle = isNote
    ? t('Attachments go to the customer: they cannot go in an internal note')
    : blocked
      ? t('With the window closed, an attachment would not reach the customer')
      : t('Attach a file: it opens the conversation’s «Attachments» tab');
  const voiceTitle = recording
    ? t('Stop and send the voice note')
    : isNote
      ? t('Voice notes go to the customer: they cannot be recorded in an internal note')
      : blocked
        ? t('With the window closed, a voice note would not reach the customer')
        : t('Record a voice note');

  const showDropHint = (text: string) => {
    if (dropHintTimerRef.current) clearTimeout(dropHintTimerRef.current);
    setDropHint(text);
    dropHintTimerRef.current = setTimeout(() => setDropHint(null), 6000);
  };

  // ARRASTRAR UN FICHERO SOBRE EL COMPOSER (2026-09-26)
  //
  // El sandbox no deja coger el fichero: al soltar llegan solo coordenadas. Así
  // que arrastrarlo encima abre la pestaña «Adjuntos», cuya zona de soltar es la
  // nativa de Twenty, y soltarlo aquí dice que se suelte allí. El host previene
  // lo que haría el navegador —abrir el fichero y salir de Twenty— en cuanto el
  // elemento declara `onDragOver` y `onDrop` (`createDropTargetGuardProps` del
  // renderer), así que los dos van puestos aunque `onDragOver` no haga nada.
  const onDragEnter = () => {
    if (draggingRef.current) return;

    draggingRef.current = true;

    if (isNote || blocked) {
      showDropHint(attachTitle);

      return;
    }

    onAttach();
    showDropHint(t('Drop it in «Attachments», on the right: that is where it is sent from.'));
  };

  // El arrastre se da por terminado cuando deja de llegar `dragover` —sale del
  // composer o se suelta fuera— y no con `dragleave`, que salta al pasar por
  // encima de cada hijo y volvería a abrir la pestaña a cada paso.
  const onDragOver = () => {
    if (dragEndTimerRef.current) clearTimeout(dragEndTimerRef.current);
    dragEndTimerRef.current = setTimeout(() => {
      draggingRef.current = false;
    }, 1000);
  };

  const onDrop = () => {
    draggingRef.current = false;
    showDropHint(
      isNote || blocked ? attachTitle : t('Drop it in «Attachments», on the right: that is where it is sent from.'),
    );
  };

  useEffect(
    () => () => {
      if (dropHintTimerRef.current) clearTimeout(dropHintTimerRef.current);
      if (dragEndTimerRef.current) clearTimeout(dragEndTimerRef.current);
    },
    [],
  );

  const templateMeta = template
    ? [
        template.language,
        CATEGORY_LABELS[template.category.toUpperCase()]
          ? t(CATEGORY_LABELS[template.category.toUpperCase()])
          : template.category.toLowerCase(),
      ]
        .filter((part) => part !== '')
        .join(' · ')
    : '';

  return (
    <Wrapper onDragEnter={onDragEnter} onDragOver={onDragOver} onDrop={onDrop}>
      <ModeRow>
        <TabRow>
          <TabButton
            id="composer-respuesta"
            startIcon={<IconMessage />}
            active={!isNote}
            onClick={() => onNoteToggle(false)}
          >
            {t('Reply')}
          </TabButton>
          <TabButton
            id="composer-nota"
            startIcon={<IconLock />}
            active={isNote}
            onClick={() => onNoteToggle(true)}
          >
            {t('Internal note')}
          </TabButton>
        </TabRow>
        <Spacer />
        {remaining < 50 && !template ? (
          <Counter $over={remaining < 0}>{remaining} caracteres</Counter>
        ) : null}
      </ModeRow>

      {/* El aviso del composer es el del chat de IA de Twenty, copiado en
          ChatBanner: `Callout` recortaba el texto a una línea y el de la ventana
          de 24 h se quedaba en «solo se le puede escribir con una planti…». */}
      {notice ? (
        <Notice>
          <ChatBanner message={notice} variant="aviso" />
        </Notice>
      ) : null}

      {dropHint ? (
        <Notice>
          <ChatBanner message={dropHint} variant="aviso" />
        </Notice>
      ) : null}

      {pickerOpen && pickerMode.kind !== 'none' ? (
        <ComposerPicker
          mode={pickerMode}
          cannedResponses={cannedResponses}
          templates={templates}
          onPick={pick}
          onClose={() => setPickerOpen(false)}
        />
      ) : null}

      <InputBox $note={isNote}>
        {/* Una plantilla no lleva la cita: sale sola, como la aprobó el proveedor. */}
        {replyTo && !template ? (
          <QuoteHead>
            <QuoteBody>
              {replyTo.author ? <QuoteAuthor>{replyTo.author}</QuoteAuthor> : null}
              {replyTo.text}
              {!isNote && quoteIsInboxOnly(conversation) ? (
                <QuoteHint>{t('Twilio does not deliver the quote: the customer gets only the text, and the quote shows here.')}</QuoteHint>
              ) : !isNote && replyTo.isPrivate ? (
                <QuoteHint>{t('You are quoting an internal note: the customer does not see it, only your text.')}</QuoteHint>
              ) : null}
            </QuoteBody>
            <LightIconButton
              size="sm"
              onClick={onDropReply}
              title={t('Drop the quote (Esc)')}
              aria-label={t('Drop the quote (Esc)')}
            >
              <IconX />
            </LightIconButton>
          </QuoteHead>
        ) : null}

        {template ? (
          <TemplateForm>
            <TemplateHead>
              <TemplateName>{template.name}</TemplateName>
              <TemplateMeta>{templateMeta}</TemplateMeta>
              <Spacer />
              <LightIconButton
                size="sm"
                onClick={() => setTemplateDraft(null)}
                title={t('Drop the template and go back to plain text (Esc)')}
                aria-label={t('Drop the template and go back to plain text (Esc)')}
              >
                <IconX />
              </LightIconButton>
            </TemplateHead>

            <TemplatePreview>
              {templatePreview}
              {template.footerText ? <TemplateFooter>{template.footerText}</TemplateFooter> : null}
            </TemplatePreview>

            {template.variableNames.map((name, index) => (
              <VariableRow key={name}>
                <VariableLabel>{`{{${name}}}`}</VariableLabel>
                <VariableInput
                  type="text"
                  value={templateDraft?.values[name] ?? ''}
                  placeholder={
                    template.exampleValues[index]
                      ? t('e.g. {example}', { example: template.exampleValues[index] })
                      : t('Value')
                  }
                  // Chatwoot corta cada parámetro de Meta en mil caracteres; mejor
                  // que no deje escribir más que recortarlo en silencio.
                  maxLength={template.provider === 'TWILIO' ? undefined : 1000}
                  onChange={(event) => {
                    const value = event.target.value;

                    setTemplateDraft((current) =>
                      current ? { ...current, values: { ...current.values, [name]: value } } : current,
                    );
                  }}
                  onKeyDown={onTemplateKeyDown}
                />
              </VariableRow>
            ))}
          </TemplateForm>
        ) : (
          <Textarea
            rows={2}
            value={draft}
            readOnly={readOnly}
            onChange={(event) => onDraft(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
          />
        )}

        <Toolbar>
          <Tools>
            {template ? (
              <ToolHint>{templateProblem ?? t('It goes out as an approved template: the provider charges for it.')}</ToolHint>
            ) : (
              <>
                {/*
                  Clip y micrófono, apagados en una nota interna y con la ventana
                  cerrada: lo que adjuntan va al cliente por el canal, y ni una
                  nota le llega ni, con la ventana cerrada, le llegaría esto.

                  El clip abre la pestaña «Adjuntos» de la conversación, con el
                  selector nativo; el micrófono sí graba aquí mismo, porque la
                  captura de medios entrega un `Blob` de verdad al worker. El
                  micrófono se oculta si no se pudo resolver el campo de destino:
                  un botón que no puede terminar su trabajo confunde más que uno
                  que no está.
                */}
                <LightIconButton
                  size="sm"
                  onClick={onAttach}
                  disabled={isNote || blocked}
                  title={attachTitle}
                  aria-label={attachTitle}
                >
                  <IconPaperclip />
                </LightIconButton>

                {canRecord ? (
                  <Grabacion $recording={recording}>
                    {/* Grabando, `soft`: el botón de 2.42 ya no tiene `active`. */}
                    <LightIconButton
                      size="sm"
                      variant={recording ? 'soft' : 'ghost'}
                      aria-pressed={recording}
                      onClick={recording ? stopRecording : startRecording}
                      disabled={uploading || ((isNote || blocked) && !recording)}
                      title={voiceTitle}
                      aria-label={voiceTitle}
                    >
                      {recording ? <IconPlayerStop /> : <MicrophoneIcon />}
                    </LightIconButton>
                  </Grabacion>
                ) : null}

                {recording ? (
                  <ToolHint>{t('Recording… tap to send')}</ToolHint>
                ) : uploading ? (
                  <ToolHint>{t('Sending the voice note…')}</ToolHint>
                ) : null}
              </>
            )}
          </Tools>

          <SendGroup>
            {/* El selector de respuestas rápidas y plantillas (2026-09-26): ver
                composer-menu.ts. El icono dice qué abre. */}
            <LightIconButton
              size="sm"
              onClick={() => setPickerOpen((open) => !open)}
              disabled={pickerMode.kind === 'none'}
              title={pickerTitle}
              aria-label={pickerTitle}
            >
              {pickerMode.kind === 'templates' ? <IconFileCheck /> : <IconBolt />}
            </LightIconButton>

            <Envio
              $note={isNote}
              title={
                template
                  ? (templateProblem ?? t('Send the template'))
                  : isNote
                    ? t('Save note')
                    : blocked
                      ? t('The window is closed: free text would not reach the customer')
                      : t('Send')
              }
            >
              {/* El botón de enviar del chat de IA de Twenty (`SendMessageButton`):
                  redondo, sólido y de acento, a `sm` = 24 px. Hasta 2.41 era
                  `RoundedIconButton`, que 2.42 quitó. */}
              <IconButton
                variant="solid"
                color="accent"
                shape="round"
                size="sm"
                aria-label={t('Send')}
                onClick={template ? () => void submitTemplate() : onSend}
                disabled={
                  template
                    ? sending || templateProblem !== null
                    : sending || draft.trim() === '' || remaining < 0 || blocked
                }
              >
                <IconArrowUp />
              </IconButton>
            </Envio>
          </SendGroup>
        </Toolbar>
      </InputBox>
    </Wrapper>
  );
};
