// Los avisos vistos desde la bandeja (#12): cuántos quedan y cuál es el
// siguiente. Las fechas de posponer están en `snooze.ts`.

/** Lo que la bandeja necesita para el botón «Siguiente aviso». */
import { t } from 'twenty-sdk/front-component';

export type NextNotice = {
  /** Avisos sin leer y sin posponer de quien mira, con conversación. */
  total: number;
  /** El primero de «Mis avisos», en su mismo orden. */
  next: { id: string; conversationId: string } | null;
};

/** El texto del botón de la bandeja. */
export const noticesLabel = (total: number): string =>
  total === 1
    ? t('1 unread notice · open it')
    : t('{total} unread notices · open the next one', { total });
