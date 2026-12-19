import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { type ComposerDrafts, type Quote, draftOf, restored, sent, withNote, withReplyTo, withText } from 'src/ui/composer-drafts';

// #219: lo escrito para un cliente acababa en el composer de otro. La bandeja
// cambia de conversación por cuatro caminos —la fila, el aviso, «volver a la
// lista» y «marcar como no leída»—, y todos se reducen a cambiar el id abierto.
// Lo que se prueba es que el composer de cada id enseña solo lo suyo.

const A = 'conv-a';
const B = 'conv-b';

describe('el borrador de cada conversación', () => {
  test('lo escrito en A no aparece en B, se abra B por donde se abra', () => {
    const drafts = withText({}, A, 'Hola Ana, tu plan vence mañana');

    // La fila, el aviso: se abre B.
    assert.deepEqual(draftOf(drafts, B), { text: '', isNote: false });
    // Volver a la lista, marcar como no leída: no hay ninguna abierta.
    assert.deepEqual(draftOf(drafts, null), { text: '', isNote: false });
  });

  test('y sigue en A al volver, también al pulsar otra vez la fila abierta', () => {
    const drafts = withText({}, A, 'Hola Ana');

    assert.equal(draftOf(drafts, A).text, 'Hola Ana');
  });

  test('el modo es de cada conversación: una nota en A no pone a B en nota', () => {
    const drafts = withNote({}, A, true);

    assert.equal(draftOf(drafts, A).isNote, true);
    assert.equal(draftOf(drafts, B).isNote, false);
  });

  test('lo enviado sale del composer, y el modo se queda para escribir otra nota', () => {
    const drafts = sent(withText(withNote({}, A, true), A, 'nota interna'), A);

    assert.deepEqual(draftOf(drafts, A), { text: '', isNote: true });
  });
});

describe('un envío que no salió', () => {
  test('vuelve a su conversación, aunque el agente ya esté en otra', () => {
    const written = { text: 'Para Ana', isNote: false };
    // Se envió desde A y, mientras la petición iba, se abrió B y se escribió allí.
    const whileWaiting = withText(sent(withText({}, A, written.text), A), B, 'Para Bruno');

    const after = restored(whileWaiting, A, written);

    assert.equal(draftOf(after, A).text, 'Para Ana');
    assert.equal(draftOf(after, B).text, 'Para Bruno', 'el de B no se toca');
  });

  test('una nota vuelve como nota, aunque A esté ahora en respuesta', () => {
    const note = { text: 'Solo para el equipo', isNote: true };
    const whileWaiting = withNote(sent(withText(withNote({}, A, true), A, note.text), A), A, false);

    assert.deepEqual(draftOf(restored(whileWaiting, A, note), A), note);
  });

  test('no pisa lo que el agente ya volvió a escribir en su conversación', () => {
    const whileWaiting = withText({}, A, 'Otro texto');

    assert.equal(draftOf(restored(whileWaiting, A, { text: 'El que falló', isNote: false }), A).text, 'Otro texto');
  });
});

describe('el mapa', () => {
  test('un borrador vacío en respuesta no se guarda', () => {
    const drafts: ComposerDrafts = withText(withText({}, A, 'algo'), A, '');

    assert.deepEqual(drafts, {});

    const empty: ComposerDrafts = {};

    assert.equal(withText(empty, B, ''), empty, 'sin nada que guardar, el mismo mapa: React no repinta');
  });
});

// #293: la cita vive en el borrador de su conversación, como el texto.
describe('la cita de «Responder»', () => {
  const cita: Quote = { chatwootMessageId: 41, author: 'Cliente', text: '¿Cuánto cuesta?', isPrivate: false };

  test('se queda en su conversación, y la otra no la ve', () => {
    const drafts = withReplyTo({}, A, cita);

    assert.deepEqual(draftOf(drafts, A).replyTo, cita);
    assert.equal(draftOf(drafts, B).replyTo, undefined);
  });

  test('un borrador con solo la cita se guarda; al quitarla vuelve a no haber nada', () => {
    const conCita = withReplyTo({}, A, cita);

    assert.ok(A in conCita);
    assert.deepEqual(withReplyTo(conCita, A, null), {});
  });

  test('quitar la cita deja el texto y el modo como estaban, sin la clave', () => {
    const drafts = withReplyTo(withText(withNote({}, A, true), A, 'hola'), A, cita);

    assert.deepEqual(withReplyTo(drafts, A, null)[A], { text: 'hola', isNote: true });
  });

  test('al enviar se van el texto y la cita; el modo se queda', () => {
    const drafts = withReplyTo(withText(withNote({}, A, true), A, 'hola'), A, cita);

    assert.deepEqual(sent(drafts, A)[A], { text: '', isNote: true });
  });

  test('un envío fallido devuelve la cita con el texto', () => {
    const escrito = { text: 'hola', isNote: false, replyTo: cita };
    const drafts = restored(sent(withReplyTo(withText({}, A, 'hola'), A, cita), A), A, escrito);

    assert.deepEqual(draftOf(drafts, A), escrito);
  });
});
