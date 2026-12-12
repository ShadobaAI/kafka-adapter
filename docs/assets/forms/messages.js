// Списки используют одинаковые команды 1С. Меняется только учебный набор строк.
const incoming = document.body.matches('.incoming')
const historyView = document.body.matches('.history')
if (incoming) document.body.classList.add('queue')
if (view === 'delete') document.body.classList.add('delete')
const list = preview.querySelector('table')
const body = list.tBodies[0]
const rows = () => [...body.rows].filter(row => !row.hidden)
const selected = () => rows().filter(row => row.classList.contains('selected'))
const empty = new URLSearchParams(location.search).has('empty')
const statusText = incoming ? {
  'Новое': 'Сообщение ожидает обработки. В этом статусе остаётся и запись с отложенным повтором.',
  'Обработано': 'Обработчик успешно завершил работу. Сверьте результат в 1С.',
  'Ошибка обработки': 'Проверьте журнал, правило топика и обработчик. После исправления верните запись в очередь.',
} : statusNotes
const again = 'Вернуть в очередь'
const processOne = 'Обработать сообщение'
const menu = preview.querySelector('.preview-menu')
const popup = menu.querySelector('.preview-popup')
const more = menu.firstElementChild
// Не забираем фокус у статьи при ленивой загрузке примера с раскрытым меню.
function reveal(trigger) {
  trigger.ariaExpanded = 'true'
  trigger.nextElementSibling.hidden = false
}
let filter = null
let current

function why(row) {
  return statusText[title(row.cells[3])] || ''
}
function update() {
  const count = selected().length
  for (const button of preview.querySelectorAll('[data-command="' + processOne + '"]')) button.disabled = count !== 1
  list.classList.toggle('empty-queue', !rows().length)
  if (historyView) return
  const find = command('Найти')
  const cell = current?.isConnected && !current.parentElement.hidden ? current : selected()[0]?.cells[0]
  find.disabled = !cell || !title(cell)
  find.textContent = find.disabled ? 'Найти' : 'Найти: ' + title(list.tHead.rows[0].cells[cell.cellIndex]) + ' – ' + title(cell)
  command('Отменить поиск').disabled = !filter
}
function change(row, status) {
  row.cells[3].textContent = status
  row.cells[3].title = status
  row.cells[3].dataset.hint = why(row)
}
function choose(row, event) {
  current = event.target.closest('td') || row.cells[0]
  selectRow(row, event.ctrlKey || event.metaKey)
  update()
  const items = selected()
  tip(items.length === 1 ? why(items[0]) : 'Выбрано строк — ' + items.length + '. Обработать можно одну запись.')
}
if (empty) body.replaceChildren()
for (const row of rows()) {
  row.cells[3].dataset.hint = why(row)
  row.onclick = event => choose(row, event)
  row.onkeydown = event => {
    const offset = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (offset) {
      event.preventDefault()
      const target = rows()[rows().indexOf(row) + offset]
      target?.cells[0].focus()
      target?.click()
    } else if ([' ', 'Enter'].includes(event.key)) {
      event.preventDefault()
      choose(row, event)
    }
  }
}
onCommand[again] = () => {
  const moves = { 'Ошибка выгрузки': 'Обработано', 'Ошибка обработки': 'Новое' }
  const changed = []
  for (const row of selected()) {
    const status = title(row.cells[3])
    if (!moves[status]) continue
    change(row, moves[status])
    changed.push(status + ' → ' + moves[status])
  }
  tip(changed.length ? changed.join('. ') + '. Перед повтором в 1С исключите дубль у получателя.'
    : 'Выберите строку с ошибкой обработки' + (incoming ? '.' : ' или выгрузки.') + ' У других записей статус не изменится.')
  refresh()
}
onCommand[processOne] = () => {
  const [row] = selected()
  if (!row || !['Новое', 'Ошибка обработки'].includes(title(row.cells[3]))) {
    return tip(incoming ? 'Запись уже обработана. В 1С ручной вызов обходит проверку хэша и может создать дубль. Для упражнения сбросьте пример.'
      : 'Для повтора отправки при ошибке выгрузки выберите «Вернуть в очередь». Ручная обработка заново формирует тело сообщения.')
  }
  change(row, 'Обработано')
  row.cells[6].textContent = '12.06.2026 10:14:00'
  row.cells[6].title = row.cells[6].textContent
  if (incoming) {
    row.cells[8].textContent = Number(row.cells[8].textContent) + 1
    row.cells[8].title = row.cells[8].textContent
  }
  tip(incoming ? 'Пример успешной десериализации. В 1С ручная обработка пропускает проверку хэша и ожидание. Данные макета не записаны в базу.'
    : 'Пример успешной сериализации. Статус изменился на «Обработано», отправка в Kafka ещё впереди.')
  refresh()
}
function refresh() {
  for (const row of body.rows) {
    row.hidden = !!filter && title(row.cells[filter.col]) !== filter.value
    if (row.hidden) row.classList.remove('selected')
  }
  if (!selected().length && rows().length) selectRow(rows()[0])
  update()
}

function deletion() {
  const submenu = command('Удалить сообщения')
  const setFilter = (col, value) => {
    filter = value ? { col, value } : null
    refresh()
    tip((value ? 'Отбор по значению «' + value + '». ' : 'Отбор снят. ') + 'Строк в списке — ' + rows().length + '.')
  }
  onCommand['Найти'] = () => {
    const cell = current || selected()[0]?.cells[0]
    if (cell) setFilter(cell.cellIndex, title(cell))
  }
  onCommand['Расширенный поиск'] = () => {
    const box = el('dialog', 'preview-dialog question')
    box.ariaLabel = 'Расширенный поиск'
    const options = ['', ...new Set([...body.rows].map(row => title(row.cells[3])))]
    const status = dropdown('Статус', options, filter?.col === 3 ? filter.value : '')
    const apply = el('button', 'preview-button primary', 'Найти')
    const cancel = el('button', 'preview-button', 'Отмена')
    box.append(el('strong', '', 'Расширенный поиск'), el('p', '', 'Статус'), status, apply, cancel)
    preview.append(box)
    apply.onclick = () => { box.close(); setFilter(3, status.value) }
    cancel.onclick = () => box.close()
    box.onclose = () => box.remove()
    box.showModal()
  }
  onCommand['Отменить поиск'] = () => setFilter(0, '')
  onCommand['Обновить'] = () => { refresh(); tip('Строк по текущему отбору — ' + rows().length + '.') }
  onCommand['Открыть'] = () => tip(selected().length ? why(selected()[0]) : 'Сначала выберите запись.')
  for (const name of ['Выделенные', 'Отфильтрованные', 'Очистить регистр']) {
    onCommand[name] = () => {
      const byFilter = name === 'Отфильтрованные'
      if (byFilter && !filter) return tip('Не установлены фильтры для удаления сообщений. Выберите «Еще → Расширенный поиск» и задайте статус.')
      const items = name === 'Выделенные' ? selected() : byFilter ? rows() : [...body.rows]
      if (!items.length) return tip(name === 'Выделенные' ? 'Не выбрано ни одного сообщения.' : 'Нет сообщений для удаления.')
      const message = name === 'Очистить регистр' ? 'Очистить все сообщения?' :
        items.length === 1 ? (byFilter ? 'Удалить 1 сообщение?' : 'Удалить 1 выделенное сообщение?') :
        'Удалить ' + items.length + (byFilter ? '' : ' выделенных') + (items.length < 5 ? ' сообщения?' : ' сообщений?')
      ask('Удаление сообщений', message, () => {
        for (const item of items) item.remove()
        current = undefined
        refresh()
        tip('Из примера удалено строк — ' + items.length + '. Осталось в регистре — ' + body.rows.length + '. Вернуть исходный список можно кнопкой «Сбросить».')
      })
    }
  }
  function position() {
    const open = !popup.hidden
    preview.classList.toggle('menu-open', open)
    reference = !submenu.nextElementSibling.hidden && open && !incoming ? '-delete' : ''
    showSize()
  }
  const observer = new MutationObserver(position)
  observer.observe(popup, { attributes: true, attributeFilter: ['hidden'], subtree: true })
  if (view === 'delete') {
    reveal(more)
    reveal(submenu)
    position()
  }
}

function objectHistory() {
  const table = list.closest('.preview-table-frame')
  const toolbar = table.previousElementSibling
  const label = toolbar.previousElementSibling
  const header = el('div', 'preview-title')
  const back = el('button', 'close-result', '×')
  back.ariaLabel = 'Закрыть историю выгрузки'
  header.append(label.textContent, back)
  label.replaceWith(header)
  const open = value => {
    menu.parentElement.hidden = value
    table.hidden = toolbar.hidden = header.hidden = !value
    preview.classList.toggle('result', value)
    reference = value ? '-result' : ''
    if (value) {
      selectRow(rows()[1])
      tip('Отбор по ключам записей объекта. У обеих строк один ключ и статус «Выгружено».')
    } else {
      tip('')
      if (popup.hidden) reveal(more)
    }
    showSize()
  }
  back.onclick = () => open(false)
  command('Пометить на удаление, снять пометку').textContent = 'Пометить на удаление / Снять пометку'
  const item = command('История выгрузки (Kafka)')
  item.classList.add('target-command')
  onCommand['История выгрузки (Kafka)'] = () => open(true)
  document.addEventListener('keydown', event => {
    if (event.ctrlKey && event.code === 'KeyH') { event.preventDefault(); open(true) }
    if (event.key === 'Escape' && !table.hidden) { event.preventDefault(); open(false) }
  }, true)
  open(false)
}

if (historyView) objectHistory()
else deletion()
update()
showSize()
