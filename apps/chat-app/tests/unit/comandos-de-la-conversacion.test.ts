import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';

// EL PIE DE LA FICHA DE LA CONVERSACIÓN, SIN BOTONES DE CHAT (2026-09-26)
//
// El dueño pidió quitar de la ficha Asignármela, Abrir en la Bandeja y Resolver:
// se desfijaron, y siguen en «⋯», en ⌘K y como acciones en bloque de las tablas.
// Los de posponer se borraron: se pospone poniendo la fecha en «Pospuesto hasta».
// Un `isPinned: true` nuevo los devolvería al pie sin que nada avisara.
const COMMANDS = join(import.meta.dirname, '..', '..', 'src', 'command-menu-items');

// Se lee el código y no el módulo: los ayudantes de las condiciones
// (`targetObjectWritePermissions`, `selectedRecords`…) lanzan un error si se
// ejecutan fuera del empaquetado.
const commands = readdirSync(COMMANDS)
  .filter((name) => name.endsWith('.command-menu-item.ts'))
  .map((file) => {
    const source = readFileSync(join(COMMANDS, file), 'utf8');

    return {
      file,
      label: /^\s*label: '([^']*)',$/m.exec(source)?.[1] ?? '',
      isPinned: /^\s*isPinned: true,$/m.test(source),
      onConversations: /availabilityObjectUniversalIdentifier:\s*CHAT_CONVERSATION_OBJECT_UNIVERSAL_IDENTIFIER\b/.test(source),
    };
  });

const onConversations = commands.filter((command) => command.onConversations);

describe('los comandos de la conversación', () => {
  test('hay comandos de conversación que comprobar', () => {
    assert.ok(onConversations.length > 0, `ningún comando de ${COMMANDS} es de la conversación`);
  });

  test('todos tienen etiqueta: si no, la regla de posponer no vería nada', () => {
    assert.deepEqual(
      onConversations.filter((command) => command.label === '').map((command) => command.file),
      [],
    );
  });

  test('ninguno está fijado: el pie de la ficha se queda sin botones de Chat', () => {
    assert.deepEqual(
      onConversations.filter((command) => command.isPinned).map((command) => command.file),
      [],
    );
  });

  test('ninguno pospone: se pospone con la fecha de la ficha', () => {
    assert.deepEqual(
      onConversations.filter((command) => /snooze/i.test(command.label)).map((command) => command.file),
      [],
    );
  });
});
