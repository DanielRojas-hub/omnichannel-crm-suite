import styled, { createGlobalStyle } from 'styled-components';

// POR QUÉ STYLED-COMPONENTS Y NO `style={{ … }}`
//
// El sandbox **descarta los valores `var(...)` de los estilos inline**. Se
// comprobó midiendo el DOM ya pintado: un
// `style={{ padding: T.space(2), border: '1px solid ' + T.border.light }}`
// llega al host como `border: 1px solid;` —sin color— y sin padding ninguno.
// Como todos los tokens del sistema de diseño son variables CSS, con estilos
// inline el diseño entero se cae, y se cae **en silencio**: compila, despliega,
// y solo se ve al mirar la pantalla.
//
// Lo que sí cruza es el CSS de una hoja de estilos: el host tiene un puente
// (`installStyleBridge`) que reenvía el contenido de un `<style>` creado por el
// invitado. Por eso aquí se usa `styled-components`, que es además la vía que la
// propia demostración de Twenty enseña
// (`twenty-front-component-renderer/src/__stories__/showcase/styled-components-example.front-component.tsx`).
//
// Comprobado en el navegador: la hoja llega al host como
// `<style data-remote-style="data-styled=active;…">` y las variables resuelven.
//
// Lo de `twenty-ui` va por otro lado: sus componentes no llevan estilos dentro,
// pintan clases de módulo CSS —`_button_w7pwa_1`— y las reglas salen de la hoja
// que el host ya carga. Por eso la app va clavada a la versión de Twenty, y por
// eso no publica hoja ninguna (`tests/unit/twenty-ui-del-host.test.ts`).
//
// `createGlobalStyle` viaja por el mismo camino —styled-components escribe las
// reglas globales en la misma hoja que las de los componentes—, pero con una
// diferencia que hay que tener presente: esa hoja se copia **al `head` del
// host**, así que una regla global no se queda dentro del componente, alcanza
// a todo Twenty mientras el componente esté montado. Solo se usa con selectores
// acotados a nuestro propio marcado (un `data-*` nuestro dentro de `:has()`), y
// el host borra la hoja al desmontar, así que no sobrevive a la página.

// UNA TRAMPA DE ESCRITURA, QUE CUESTA UN RATO CADA VEZ
//
// Dentro de una plantilla de `styled` **no puede haber acentos graves**, ni
// siquiera dentro de un comentario CSS: cierran el template literal y el
// fichero deja de compilar con errores que señalan una línea cualquiera («',' 
// expected»). Ha pasado tres veces en el repaso visual. En los comentarios de
// dentro de una hoja, los nombres de propiedades y de clases van sin comillas.
export { createGlobalStyle, styled };
