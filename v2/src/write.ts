// esm-styles v2 — запись продуктов на диск.
//
// Два правила, оба выстраданы на v1 и оба про то, чтобы среда разработки
// вела себя предсказуемо:
//
// 1. Пишем атомарно (во временный файл рядом, затем rename). Обычная запись
//    для наблюдателя выглядит как «файл обрезан» + «файл дописан»: Vite
//    успевает прочитать пустоту и либо не реагирует, либо реагирует на
//    полуфабрикат. rename в пределах одной ФС атомарен — наблюдатель видит
//    одно событие и целый файл.
//
// 2. Не переписываем то, что не изменилось. Иначе каждый прогон watcher'а
//    дёргает HMR и tsserver впустую: содержимое то же, а mtime новый.

import fs from 'node:fs'
import path from 'node:path'

/** Пишет атомарно. Возвращает false, если содержимое совпало с прежним. */
export const writeIfChanged = (file: string, content: string): boolean => {
  const previous = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null
  if (previous === content) return false

  fs.mkdirSync(path.dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(temp, content)
  fs.renameSync(temp, file)
  return true
}
