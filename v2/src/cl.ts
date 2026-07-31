// esm-styles — сборка className из пропов.
//
// Экстрактор скелетов читает аргументы `cl` синтаксически, поэтому форма
// записи решает, увидит ли компилятор классы элемента:
//
//   cl('Story', { urgent, archive })   → знает Story, urgent, archive;
//                                        ключи автодополняются, опечатка красная
//   cl('Island', route)                → значение route статически неизвестно,
//                                        узел открывается по классам (см. NOTATION.md)
//
// Это не магия и не исключение в компиляторе: имена классов в объектной форме
// — обычные ключи объекта, их видно в исходнике.
//
// Ключи объекта приводятся к kebab-case — ровно так же, как компилятор
// приводит их в селекторе. Иначе `cl({ isNavigating })` поставил бы в DOM
// `isNavigating`, а CSS ждал бы `.is-navigating`, и правило не совпало бы
// ни с чем. PascalCase сохраняется: это граница компонента, а не класс.

/** То же преобразование, что и в компиляторе (compile-css.ts): camelCase →
 *  kebab-case, PascalCase — как есть. Одно имя, две формы: в коде и в CSS. */
const kebab = (name: string): string =>
  /^[A-Z]/.test(name)
    ? name
    : name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)

type ofClassObject = {
  [key: string]: boolean | string | number | undefined | null
}

type ofClassValue =
  | string
  | number
  | boolean
  | undefined
  | null
  | ofClassObject
  | ofClassValue[]

/**
 * ```ts
 * const a = true, b = false, d = 'value'
 * cl({ a, b, d })  // 'a value'
 * cl({ b })        // undefined
 * cl('Story', compact && 'compact')
 * ```
 */
export function cl(...args: ofClassValue[]): string | undefined {
  const res = classList(args)
  return res && res.join(' ')
}

function classList(args: ofClassValue[]): string[] | undefined {
  const processedClasses: (string | number)[] = []

  for (const arg of args) {
    if (!arg) continue

    if (typeof arg === 'object' && !Array.isArray(arg)) {
      // Handle object case
      for (const [key, value] of Object.entries(arg)) {
        if (value === true) {
          processedClasses.push(kebab(key))
        } else if (value && typeof value !== 'boolean') {
          processedClasses.push(value)
        }
      }
    } else if (Array.isArray(arg)) {
      // Handle array case recursively
      const nestedResult = classList(arg)
      if (nestedResult) {
        processedClasses.push(...nestedResult)
      }
    } else {
      // Handle primitive values (string, number, boolean)
      if (typeof arg === 'boolean') {
        if (arg) processedClasses.push('true')
      } else {
        processedClasses.push(arg as string | number)
      }
    }
  }

  return processedClasses.length > 0 ? processedClasses.map(String) : undefined
}
