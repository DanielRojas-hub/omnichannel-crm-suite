# Twenty · Un tooltip de `twenty-ui` tira un front component dentro del sandbox

> **Nota (no forma parte del issue). No se publica: lo decidió el dueño el 2026-09-26.**
> Queda como documentación del fallo y de cómo lo rodeamos.
>
> Salió al subir a Twenty v2.42.6 en local, el 2026-09-26, con `twenty-ui@2.42.0` (npm no
> publica los parches). En la bandeja de Chat, el submenú de etiquetas de una
> conversación: la nota de cada etiqueta no cabe, y al pasar el puntero el componente
> entero se cae. Twenty enseña «FrontComponent error: Uncaught TypeError: Cannot use
> 'in' operator to search for 'composedPath' in undefined» y dos avisos de «Failed to
> load front component».
>
> - **Cuándo pasa:** con cualquier componente que monte un tooltip de base-ui y lo abra.
>   `OverflowingTextWithTooltip` lo abre solo si el texto no cabe, así que pasa con
>   textos largos: el texto de `MenuItem`, `Tag` sin `preventShrink`, la descripción de
>   `Section.Header` (la recorta a cinco líneas por defecto) y `IconButton` con
>   `tooltip`.
> - **Cuándo no:** con textos que caben. Por eso no sale en una prueba corta.
>
> **Lo que hacemos mientras tanto:**
> - la fila de menú es nuestra (`apps/chat-app/src/ui/menu-item.tsx`);
> - cada `Tag` lleva `preventShrink`;
> - `Section.Header` recibe la descripción como nodo (`src/ui/section-header.tsx`);
> - ningún botón lleva `tooltip`.
>
> Lo vigila `tests/unit/sin-tooltips-de-base-ui.test.ts` en las dos apps.

---

**Title:** A `twenty-ui` tooltip crashes a front component inside the sandbox: `event.nativeEvent` is undefined

## Describe the bug

In a front component (remote-dom sandbox), any `twenty-ui` 2.42 component that opens a base-ui tooltip crashes the whole component:

```
Uncaught TypeError: Cannot use 'in' operator to search for 'composedPath' in undefined
```

base-ui's `TooltipTrigger` handles `onMouseOver` with `handleNestedTriggerHover(event.nativeEvent)`, and `getTargetElement` then does `'composedPath' in event` (`@base-ui/react/tooltip/trigger/TooltipTrigger.js`). The events the sandbox forwards to the worker carry no `nativeEvent`, so the argument is `undefined`. floating-ui's `isEventTargetWithin` (`floating-ui-react/utils/element.js`) has the same check.

`OverflowingTextWithTooltip` wraps its text in `Tooltip.Root` and opens it only when the text overflows. Components that use it inherit the crash as soon as a text is long: `MenuItem` (text and contextual text), `Tag` (string children without `preventShrink`), `Section.Header` (string description, clamped to 5 lines by default). `IconButton` with a `tooltip` prop mounts one too.

## To reproduce (v2.42.6, `twenty-ui@2.42.0`)

1. In a front component, render a `MenuItem` whose `contextualText` is longer than the menu width.
2. Hover it.
3. The component crashes with the error above, and the host shows "Failed to load front component".

## Expected behavior

Tooltips should work in the sandbox, or degrade to no tooltip. Either the sandbox's event bridge could provide a `nativeEvent` (at least `target` and `composedPath`), or `twenty-ui` could render `OverflowingTextWithTooltip` without base-ui's tooltip inside front components.

## Impact

Any app that uses the documented `twenty-ui` components can crash as soon as a user hovers a long text. It shows up with real data rather than in short tests.
