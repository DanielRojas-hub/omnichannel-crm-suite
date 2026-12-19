// El modelo con el que corren los agentes de la app.
//
// POR QUÉ SE FIJA
// Un agente sin `modelId` sigue el nivel de agentes del workspace
// (`workspace-default-model`), y desde Twenty 2.40 ese nivel es `fast` por
// defecto (twentyhq/twenty#25721). Así, al subir, los cuatro agentes pasaron a
// un modelo más barato sin que nadie lo decidiera (#138). Resumir, etiquetar,
// escribir FAQ y enriquecer contactos corren sin nadie mirando, y se decidió
// que usen el nivel `smart`.
//
// QUÉ ES ESTE VALOR
// No es un modelo concreto sino el nivel: Twenty lo resuelve con el modelo que
// el workspace tenga fijado para `smart` o, si no hay ninguno, con el suyo por
// defecto (`ai-model-registry.service.ts`, `resolveAutoSelectModel`). La
// constante vive en `twenty-shared` (`AUTO_SELECT_MODEL_ID_BY_TIER.smart`),
// que las apps no importan; el valor es el mismo desde antes de los niveles.
export const AGENT_MODEL_ID = 'default-smart-model';
