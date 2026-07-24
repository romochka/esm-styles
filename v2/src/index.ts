// esm-styles v2 — программный API ('esm-styles/api', среда Node).
// Чистые типы для стилей и конфига живут в корневом экспорте пакета
// ('esm-styles' → types.ts) — потребительскому tsc не нужны node-типы.

export type {
  CssValue,
  CssProperties,
  Style,
  SpecialKeys,
  Boundary,
  StyleOf,
  GlobalStyle,
  Keyframes,
  PropertyRule,
  ModeActivation,
  Mode,
  TokenValues,
  Collection,
  FloorConfig,
  EsmStylesConfig,
} from './types.ts'

export { loadConfig, type ResolvedConfig } from './config.ts'
export { buildOnce, type BuildResult } from './run.ts'
export { loadProject, type Project } from './pipeline.ts'
export type { Warning } from './lint-core.ts'
