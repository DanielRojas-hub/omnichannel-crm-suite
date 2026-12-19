#!/usr/bin/env node
//
// Validates the app's definitions **without a server**.
//
// `tsc --noEmit` checks types and `twenty plan` checks the manifest, but `plan`
// needs a running Twenty, so on a laptop without Docker — or in CI before the
// stack is up — nothing stands between writing a broken object and finding out
// at apply time.
//
// This fills that gap: every `define*` of the SDK returns
// `{ success, errors, warnings }`, so importing every definition and looking at
// the result is enough. On top it checks invariants the SDK cannot see:
//
//   1. No universal identifier repeated. Two entities with the same id are the
//      same entity for the instance, and the second overwrites the first.
//   2. No field name repeated inside the same object.
//   3. Every extracted string has a Spanish translation: the app is written in
//      English and ships `locales/es-ES.json`; an empty hole there is a label
//      that silently falls back to English for Spanish-speaking agents.
//   4. Every workflow variable the automation catalog writes resolves in
//      Twenty's workflow editor: none of them is a "Not Found" chip.
//
// Copied from apps/chat-app and adapted (that one also cross-checks its
// Chatwoot enums, which this app does not have).
//
// Usage: node scripts/validate-definitions.mjs

import { build } from 'esbuild';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const APP_ROOT = resolve(import.meta.dirname, '..');
const SRC = join(APP_ROOT, 'src');
const CATALOG = join(SRC, 'logic-functions', 'handlers', 'automations', 'catalog.ts');

// Directories validated by **importing them for real**, which runs the SDK's
// own validation. Walked recursively, because the CLI does too.
//
// `front-components` is absent on purpose: React with styled-components blows
// up outside a browser. The CLI reads them with the AST, without executing;
// the static pass below covers them.
const DEFINITION_DIRS = [
  'objects',
  'fields',
  'indexes',
  'views',
  'page-layouts',
  'navigation-menu-items',
  'command-menu-items',
  'timeline-activity-types',
  'logic-functions',
  'roles',
  'skills',
  'agents',
];

const SUPPORT_DIRS = new Set(['handlers', 'utils', 'ui']);

const listDefinitions = (dir) =>
  readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);

    if (statSync(full).isDirectory()) {
      return SUPPORT_DIRS.has(entry) ? [] : listDefinitions(full);
    }

    return /\.tsx?$/.test(full) && !/\.(test|spec)\.tsx?$/.test(full)
      ? [full]
      : [];
  });

const entryPoints = [
  join(SRC, 'application-config.ts'),
  join(SRC, 'default-role.ts'),
  ...DEFINITION_DIRS.flatMap((dir) => {
    try {
      return listDefinitions(join(SRC, dir));
    } catch {
      return [];
    }
  }),
];

// Compiled into a temp dir **inside the app**, not /tmp: the module is really
// imported so the SDK validation runs, and from /tmp Node would not find
// `twenty-sdk` when resolving node_modules upwards.
const outdir = mkdtempSync(join(APP_ROOT, '.definitions-check-'));

let failures = 0;
let warnings = 0;
let references = 0;
const seenIds = new Map();
// What each workflow action declares it returns, by function name.
const functionOutputs = new Map();

// The SDK's CLI turns a command's `conditionalAvailabilityExpression`, written
// as code with its variables, into Twenty's expression language before running
// the file (its `conditional-availability-transform` esbuild plugin, which the
// SDK does not export). Imported untransformed, those variables throw ("can
// only be used inside a command's conditionalAvailabilityExpression"), so the
// same transform runs here. Copied from twenty-sdk 2.39.0 (unchanged in 2.41.0); if the CLI's ever
// differs, `twenty plan` still shows the stored expression.
const EXPRESSION_REWRITES = [
  [/\bfavoriteRecordIds\.length\b/g, 'arrayLength(favoriteRecordIds)'],
  [/\bselectedRecords\.length\b/g, 'arrayLength(selectedRecords)'],
];
const toExpressionLanguage = (code) =>
  EXPRESSION_REWRITES.reduce(
    (text, [pattern, replacement]) => text.replace(pattern, replacement),
    code
      .replace(/!==/g, '!=')
      .replace(/===/g, '==')
      .replace(/&&/g, 'and')
      .replace(/\|\|/g, 'or')
      .replace(/!(?!=)/g, 'not ')
      .replace(/,(\s*\))/g, '$1'),
  );
const CONDITION = /(conditionalAvailabilityExpression\s*:\s*)(?!['"`])((?:[^,}()]|\([^()]*\))+)/g;
const conditionalAvailabilityTransform = {
  name: 'conditional-availability-transform',
  setup: (pluginBuild) => {
    pluginBuild.onLoad({ filter: /\.tsx?$/ }, (args) => {
      const source = readFileSync(args.path, 'utf8');

      if (!source.includes('conditionalAvailabilityExpression')) return null;

      const contents = source.replace(CONDITION, (_, key, code) => key + JSON.stringify(toExpressionLanguage(code.trim())));

      return contents === source ? null : { contents, loader: args.path.endsWith('.tsx') ? 'tsx' : 'ts' };
    });
  },
};

try {
  await build({
    entryPoints: [...entryPoints, CATALOG],
    outdir,
    outbase: SRC,
    bundle: true,
    platform: 'node',
    format: 'esm',
    packages: 'external',
    logLevel: 'silent',
    outExtension: { '.js': '.mjs' },
    alias: { src: SRC },
    plugins: [conditionalAvailabilityTransform],
  });

  const compiled = (entry) => pathToFileURL(join(outdir, relative(SRC, entry).replace(/\.tsx?$/, '.mjs'))).href;

  for (const entry of entryPoints) {
    const mod = await import(compiled(entry));
    const result = mod.default;
    const label = relative(APP_ROOT, entry);

    if (!result || typeof result !== 'object' || !('success' in result)) {
      console.error(`✗ ${label}: the default export is not a define*()`);
      failures += 1;
      continue;
    }

    for (const error of result.errors ?? []) {
      console.error(`✗ ${label}: ${error}`);
      failures += 1;
    }
    for (const warning of result.warnings ?? []) {
      console.warn(`! ${label}: ${warning}`);
      warnings += 1;
    }

    const config = result.config ?? {};
    const ids = [
      [config.universalIdentifier, label],
      ...(config.fields ?? []).map((field) => [
        field.universalIdentifier,
        `${label} · field ${field.name ?? field.fieldMetadataUniversalIdentifier}`,
      ]),
    ].filter(([id]) => typeof id === 'string');

    for (const [id, where] of ids) {
      const previous = seenIds.get(id);
      if (previous) {
        console.error(`✗ repeated identifier ${id}\n    ${previous}\n    ${where}`);
        failures += 1;
      } else {
        seenIds.set(id, where);
      }
    }

    // Objects only: a view also carries `fields`, but those are references to
    // other objects' fields and have no `name`.
    if (typeof config.nameSingular === 'string') {
      const names = new Set();
      for (const field of config.fields ?? []) {
        if (names.has(field.name)) {
          console.error(`✗ ${label}: duplicated field "${field.name}"`);
          failures += 1;
        }
        names.add(field.name);
      }
    }

    const declared = config.workflowActionTriggerSettings?.outputSchema?.[0];
    if (typeof config.name === 'string' && declared) {
      functionOutputs.set(config.name, declared);
    }
  }

  // ── Fourth pass: every variable of the catalog resolves in the editor ─────
  //
  // The installer writes `{{<step>.<path>}}` references. The run resolves them
  // against real values and never complains; the editor resolves them against
  // output schemas, and when it cannot it paints a "Not Found" chip or a blank
  // "Select a field" (`VariableChip.tsx`, `WorkflowStepFilterFieldSelect.tsx`).
  // The rules are those of the pinned Twenty (`search-variable-in-output-schema.ts`,
  // `generateFormOutputSchema.ts`, `generateRecordEventOutputSchema.ts`):
  //
  //   - an action: a declared output, through nested objects, with a label;
  //     never into an array;
  //   - a form: one of its fields, and a RECORD field only down to `.id`;
  //   - a loop: `currentItem.id`, and only over a Search Records' `all`,
  //     which knows its object; the items of an action's list have no fields
  //     (`input-schema-to-output-schema.ts` keeps only "an array");
  //   - a Search Records: `all`, `totalCount` or `first.<field>`;
  //   - a database-event trigger: `properties.after.<field>`; an update has no
  //     `before` in the editor, so the one condition that needs it is listed
  //     in KNOWN_BLANKS and stays blank on purpose;
  //   - a manual trigger: `payload.<field>`, and only when it runs on a record.
  const KNOWN_BLANKS = new Set([
    // Welcome fires when the first paid day is written, and only `before` says
    // it was empty: a later edit by hand must not welcome them again.
    'welcome · trigger · {{trigger.properties.before.customerSince}}',
  ]);
  const CONTEXTS = {
    'without Chat': { chat: null },
    'with Chat and text': { chat: { inboxId: 'inbox', paymentTemplate: null, reminderTemplate: null } },
    'with Chat and templates': {
      chat: {
        inboxId: 'inbox',
        paymentTemplate: { id: 'tpl-pay', variableNames: ['1', '2', '3', '4'] },
        reminderTemplate: { id: 'tpl-remind', variableNames: ['1', '2', '3', '4'] },
      },
    },
  };
  const TOKEN = /\{\{([^{}]+)\}\}/g;
  const tokensOf = (value) => [...JSON.stringify(value ?? null).matchAll(TOKEN)].map((match) => match[1]);

  const walkDeclared = (root, path) => {
    let node = root;
    for (const [index, segment] of path.entries()) {
      if (node.type === 'array') return `"${path.slice(0, index).join('.')}" is an array: its items have no chip`;
      node = node.properties?.[segment];
      if (!node) return `"${segment}" is not declared`;
    }
    return node.label ? null : `"${path.join('.')}" is declared without a label`;
  };

  const checkTrigger = (trigger, path, where) => {
    if (trigger.type === 'DATABASE_EVENT') {
      if (path[0] === 'properties' && path[1] === 'after' && path.length > 2) return null;
      return KNOWN_BLANKS.has(where) ? null : 'a database-event trigger offers only properties.after.<field>';
    }
    if (trigger.type === 'MANUAL') {
      if (trigger.availability.type !== 'SINGLE_RECORD') return 'a manual trigger without a record has no payload';
      return path[0] === 'payload' && path.length > 1 ? null : 'a manual trigger offers payload.<field>';
    }
    return `a ${trigger.type} trigger has no output`;
  };

  const checkStep = (step, path, steps) => {
    switch (step.kind) {
      case 'function': {
        const declared = functionOutputs.get(step.functionName);
        return declared ? walkDeclared(declared, path) : `${step.functionName} declares no outputSchema in this app`;
      }
      case 'form': {
        const field = step.fields.find((entry) => entry.name === path[0]);
        if (!field) return `the form has no field "${path[0]}"`;
        if (field.type === 'RECORD') return path.length === 2 && path[1] === 'id' ? null : 'a form record resolves only down to .id';
        return path.length === 1 ? null : `"${path[0]}" is a plain field`;
      }
      case 'iterator': {
        if (path[0] === 'currentItemIndex' || path[0] === 'hasProcessedAllItems') return null;
        if (path[0] !== 'currentItem') return `a loop offers currentItem, not "${path[0]}"`;

        const [sourceId, ...listPath] = (tokensOf(step.items)[0] ?? '').split('.');
        if (steps.get(sourceId)?.kind !== 'search' || listPath.join('.') !== 'all') {
          return "the list it walks is not a Search Records' `all`: its items have no fields";
        }
        // The other fields are the object's, which this script cannot see.
        return path.length === 2 && path[1] === 'id' ? null : `only currentItem.id is checked, not "${path.join('.')}"`;
      }
      case 'search':
        if (path.length === 1 && (path[0] === 'all' || path[0] === 'totalCount')) return null;
        return path[0] === 'first' && path.length > 1 ? null : `a Search Records offers all, totalCount or first.<field>, not "${path.join('.')}"`;
      default:
        return `a ${step.kind} step has no output`;
    }
  };

  const { buildCatalog, stableId } = await import(compiled(CATALOG));

  for (const [label, context] of Object.entries(CONTEXTS)) {
    for (const spec of buildCatalog(context)) {
      const steps = new Map();
      const index = (list) => {
        for (const step of list) {
          steps.set(stableId(step.key), step);
          if (step.kind === 'iterator') index(step.loop);
        }
      };
      index(spec.steps);

      const check = (token, where, upstream) => {
        references += 1;
        const [head, ...path] = token.split('.');
        const reason =
          head === 'trigger'
            ? checkTrigger(spec.trigger, path, `${spec.key} · ${where} · {{${token}}}`)
            : !steps.has(head)
              ? 'no such step'
              : !upstream.has(head)
                ? `"${steps.get(head).name}" does not run before it`
                : checkStep(steps.get(head), path, steps);

        if (reason) {
          console.error(`✗ catalog (${label}) · ${spec.name} · ${where}: {{${token}}} — ${reason}`);
          failures += 1;
        }
      };

      for (const filter of spec.trigger.filter ?? []) {
        for (const token of tokensOf(filter.path)) check(token, 'trigger', new Set());
      }

      const walk = (list, upstream) => {
        const before = new Set(upstream);
        for (const step of list) {
          const values =
            step.kind === 'function'
              ? step.input
              : step.kind === 'filter'
                ? step.filters.map((filter) => filter.path)
                : step.kind === 'iterator'
                  ? step.items
                  : step.kind === 'search'
                    ? step.ids
                    : null;

          for (const token of tokensOf(values)) check(token, step.name, before);
          if (step.kind === 'iterator') walk(step.loop, new Set([...before, stableId(step.key)]));
          before.add(stableId(step.key));
        }
      };
      walk(spec.steps, new Set());
    }
  }
} finally {
  rmSync(outdir, { recursive: true, force: true });
}

// ── Second pass: repeated identifiers across the WHOLE tree ─────────────────
//
// The pass above only sees what it can import. An identifier repeated between a
// front component and an object would go unnoticed and the CLI would deploy it
// anyway, leaving two entities fighting over the same UUID.
//
// This pass executes nothing: it looks for `universalIdentifier: '...'`
// literals in the text. It is crude and does not understand constants, but the
// ids of this app are literals by convention, so it covers exactly what matters.
const walk = (dir) =>
  readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);

    return statSync(full).isDirectory()
      ? walk(full)
      : /\.tsx?$/.test(full) && !/\.(test|spec)\.tsx?$/.test(full)
        ? [full]
        : [];
  });

const LITERAL_ID = /universalIdentifier:\s*'([0-9a-f-]{36})'/g;
const literalIds = new Map();

for (const file of walk(SRC)) {
  const label = relative(APP_ROOT, file);
  const text = readFileSync(file, 'utf8');

  for (const [, id] of text.matchAll(LITERAL_ID)) {
    // The constants file declares them all: that is not a use.
    if (label.endsWith('universal-identifiers.ts')) continue;

    // A view lists its own fields' ids as literals; the first pass already saw
    // them under `<file> · field …`, which is the same file, not a repeat.
    const previous = literalIds.get(id) ?? seenIds.get(id);
    const previousFile = previous?.split(' · ')[0];

    if (previous && previousFile !== label) {
      console.error(`✗ repeated identifier ${id}\n    ${previous}\n    ${label}`);
      failures += 1;
    } else {
      literalIds.set(id, label);
    }
  }
}

// ── Third pass: the Spanish catalog has no holes ────────────────────────────
//
// `yarn translations:extract` writes every translatable string of the manifest
// into `locales/en.json` and mirrors the keys into `locales/es-ES.json`, with
// `''` where a translation is missing. An empty value is not an error for the
// SDK — the label just shows in English — so it is one here.
const localesDir = join(APP_ROOT, 'locales');
const catalogPath = join(localesDir, 'es-ES.json');

if (existsSync(catalogPath)) {
  const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
  const holes = [];

  for (const [key, value] of Object.entries(catalog)) {
    if (typeof value === 'string') {
      if (value === '') holes.push(key);
      continue;
    }
    for (const [message, translation] of Object.entries(value ?? {})) {
      if (translation === '') holes.push(`${key} · ${message}`);
    }
  }

  for (const hole of holes) {
    console.error(`✗ locales/es-ES.json: no Spanish for "${hole}"`);
  }
  failures += holes.length;
} else {
  console.warn('! locales/es-ES.json does not exist yet; run `yarn translations:extract`');
  warnings += 1;
}

const total = entryPoints.length + literalIds.size;
if (failures > 0) {
  console.error(`\n${failures} error(s) in ${total} definitions.`);
  process.exit(1);
}
console.log(
  `✓ ${total} definitions valid, ${references} workflow variables resolve${warnings > 0 ? ` (${warnings} warning(s))` : ''}.`,
);
