import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { pressable } from 'src/ui/pressable';

// #239: con el teclado no se podía abrir una conversación en la bandeja. Filas,
// pestañas, chips y la franja de avisos eran `div` con `onClick`.

const tecla = (key: string, propia = true) => {
  const target = {};
  let prevenida = false;

  return {
    event: { key, target, currentTarget: propia ? target : {}, preventDefault: () => (prevenida = true) },
    prevenida: () => prevenida,
  };
};

describe('pressable', () => {
  test('Tab llega, y un lector sabe que es un botón', () => {
    const props = pressable(() => {});

    assert.equal(props.role, 'button');
    assert.equal(props.tabIndex, 0);
    assert.equal('aria-pressed' in props, false);
  });

  test('Intro y Espacio pulsan; otra tecla no', () => {
    let pulsado = 0;
    const { onKeyDown } = pressable(() => (pulsado += 1));
    const intro = tecla('Enter');

    onKeyDown(intro.event as never);
    onKeyDown(tecla(' ').event as never);
    onKeyDown(tecla('a').event as never);

    assert.equal(pulsado, 2);
    assert.equal(intro.prevenida(), true);
  });

  test('solo cuando la tecla es suya: el Intro de un chip no abre su fila', () => {
    let pulsado = 0;
    const { onKeyDown } = pressable(() => (pulsado += 1));

    onKeyDown(tecla('Enter', false).event as never);

    assert.equal(pulsado, 0);
  });

  test('la pestaña dice si está elegida, como texto: el sandbox deja vacío un booleano', () => {
    assert.equal(pressable(() => {}, { pressed: true })['aria-pressed' as never], 'true');
    assert.equal(pressable(() => {}, { pressed: false })['aria-pressed' as never], 'false');
  });
});
