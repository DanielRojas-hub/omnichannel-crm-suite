// Stub de `monaco-editor` para la build de los front components.
//
// POR QUÉ EXISTE
// `twenty-ui` trae un editor de código (`CodeEditor`) en el mismo bundle que el
// botón: `twenty-ui/primitives/input` importa `@monaco-editor/react` y, dentro
// de una función perezosa, hace `import('monaco-editor')`. `monaco-editor` es
// una dependencia de pares que nadie instala, así que la build de la app muere
// con «Could not resolve "monaco-editor"» aunque no usemos ese componente.
//
// Monaco son varios megas y va a un bundle que se sube en cada apply, así que
// no se instala de verdad: este módulo vacío deja que esbuild resuelva el
// import. Si algún día se usa `CodeEditor`, esto hay que quitarlo y depender
// del paquete real.
export default {};
