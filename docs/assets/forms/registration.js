// Срез демонстрационной базы. Порядок соответствует типам в registration.md и batch.md.
// У подчинённого регистра один регистратор на 1 000 записей.
const examples = [
  { producer: 'ТестовыйСправочник', ref: '-catalog', rows: 1010 },
  { producer: 'ТестовыйДокумент', ref: '-document', rows: 1 },
  { producer: 'Тестовый РС', ref: '-information', rows: 10010 },
  { producer: 'Тестовый РС (ПР)', ref: '-dependent', rows: 1000, recorders: 1 },
  { producer: 'Тестовый РН', ref: '-accumulation', rows: 0, recorders: 0 },
]
const producer = replaceField('Продюсер', ['', ...examples.map(item => 'Продюсер: ' + item.producer)])
const number = value => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
const countCommand = 'Заполнить количество к регистрации'
const registerCommand = 'Зарегистрировать'
const tables = [...preview.querySelectorAll('.preview-table-frame')]
const asIcon = name => {
  const button = command(name)
  button.ariaLabel = button.title = name
  button.textContent = ''
  button.classList.add('icon')
}
const producerField = producer.closest('.preview-field')

function registration() {
  const [tree, filter, ...lists] = tables
  const heading = preview.querySelector('h1')
  const original = title(heading)
  const left = el('div', 'object-list')
  const right = el('div', 'selection')
  const line = el('div', 'object-header')
  const footer = el('div', 'registration-footer')
  const mode = preview.querySelector('fieldset')
  const count = preview.querySelector('.preview-field:not([data-field="Продюсер"])')
  const value = count.querySelector('input')
  value.readOnly = true
  const actions = command(countCommand).parentNode
  const open = command('Открыть')
  const add = command('Добавить новый элемент')
  asIcon('Открыть')
  asIcon(countCommand)
  line.append(producerField, open.parentNode)
  left.append(line, tree)
  const rows = [...tree.querySelectorAll('tbody tr')]
  const search = searchBox(left, tree.querySelector('table'), populate)
  line.after(search)
  const results = el('div', 'results')
  const pager = el('div', 'pager')
  const steps = ['В начало', 'Предыдущая строка', 'Следующая строка', 'В конец']
  const visibleRows = () => [...results.querySelectorAll('tbody tr')].filter(row => row.getClientRects().length > 0)
  function updatePager() {
    const rows = visibleRows()
    const pos = rows.findIndex(row => row.classList.contains('selected'))
    for (const [i, button] of [...pager.children].entries()) button.disabled = i < 2 ? pos < 1 : pos === rows.length - 1
  }
  for (const [i, name] of steps.entries()) {
    const button = el('button', '', ['⤒', '▲', '▼', '⤓'][i])
    button.ariaLabel = button.title = name
    button.onclick = () => {
      const rows = visibleRows()
      const pos = rows.findIndex(row => row.classList.contains('selected'))
      const target = rows[[0, pos - 1, pos + 1, rows.length - 1][i]]
      if (target) { target.click(); target.scrollIntoView({ block: 'nearest' }) }
    }
    pager.append(button)
  }
  results.append(...lists, pager)
  footer.append(mode, count, actions)
  right.append(add.parentNode, filter, results, footer)
  preview.append(left, right)
  const filterBody = filter.querySelector('tbody')
  let selected = -1
  let condition
  let enabled
  function match() {
    return !condition || !enabled.checked || condition.value === 'Да'
  }
  function refresh() {
    value.value = '0'
    if (selected === 1) lists[selected].querySelector('tbody').hidden = !match()
    updatePager()
  }
  function activate(row) {
    if (row) selectRow(row)
    selected = row?.dataset.index === undefined ? -1 : Number(row.dataset.index)
    const item = examples[selected]
    heading.textContent = item ? 'Регистрация в Kafka: ' + title(row.cells[1]).split(', ')[1] : original
    reference = item?.ref || ''
    right.classList.toggle('inactive', !item)
    for (const button of right.querySelectorAll('button')) button.disabled = !item
    mode.disabled = !item || selected > 1
    results.hidden = !item
    lists.forEach((list, i) => { list.hidden = i !== selected })
    if (filterBody.rows.length > 1) filterBody.deleteRow(1)
    selectRow(filterBody.rows[0])
    condition = undefined
    refresh()
    tip(item ? (item.rows > 3 ? 'В списке показаны первые три строки примера. Для полного количества нажмите ↻.'
      : 'Нажмите ↻, чтобы пересчитать строки с учётом отбора.') : 'Выберите тип объекта под заголовком группы.')
    showSize()
  }
  const groups = new Map()
  let group
  let index = 0
  for (const row of rows) {
    const cell = row.cells[1]
    cell.tabIndex = 0
    if (title(row.cells[2])) {
      row.dataset.index = index++
      row.cells[3].textContent = '…'
      groups.get(group).push(row)
    } else {
      row.classList.add('group')
      group = row
      groups.set(row, [])
      const toggle = el('button', 'disclosure', '−')
      toggle.ariaLabel = title(cell)
      toggle.ariaExpanded = 'true'
      toggle.onclick = () => {
        toggle.ariaExpanded = String(toggle.ariaExpanded !== 'true')
        toggle.textContent = toggle.ariaExpanded === 'true' ? '−' : '+'
        populate(search.querySelector('input').value.toLowerCase())
      }
      cell.prepend(toggle)
    }
    row.onclick = () => { if (!row.classList.contains('selected')) activate(row) }
    row.onkeydown = event => {
      if (event.target !== cell) return
      if ([' ', 'Enter'].includes(event.key)) { event.preventDefault(); row.click() }
      const offset = { ArrowDown: 1, ArrowUp: -1 }[event.key]
      if (!offset) return
      event.preventDefault()
      const visible = rows.filter(r => !r.hidden)
      const next = visible[visible.indexOf(row) + offset]
      next?.cells[1].focus()
      next?.click()
    }
  }
  function populate(query) {
    const index = producer.selectedIndex - 1
    for (const [group, items] of groups) {
      let matches = 0
      for (const row of items) {
        const match = (index < 0 || Number(row.dataset.index) === index) && row.textContent.toLowerCase().includes(query)
        if (match) matches++
        row.hidden = !match || (!query && group.querySelector('button').ariaExpanded === 'false')
      }
      group.hidden = !matches
    }
    const visible = rows.filter(row => !row.hidden)
    activate(query && visible.length > 1 ? visible[1] : visible[0])
    if (!visible.length) tip('Совпадений нет. Очистите поиск или смените продюсера.')
  }
  producer.onchange = () => {
    search.querySelector('input').value = ''
    for (const group of groups.keys()) {
      group.querySelector('button').ariaExpanded = 'true'
      group.querySelector('button').textContent = '−'
    }
    populate('')
  }
  for (const list of lists) {
    for (const input of list.querySelectorAll('input')) input.disabled = true
    for (const row of list.querySelectorAll('tbody tr')) row.onclick = () => { selectRow(row); updatePager() }
  }
  onCommand['Открыть'] = () => tip('В 1С команда открывает ещё одну форму регистрации.')
  onCommand['Добавить новый элемент'] = () => {
    if (selected !== 1) return tip('Для упражнения с отбором выберите «Тестовый документ». Здесь доступно условие по полю «Проведен».')
    if (!condition) {
      const row = filterBody.insertRow()
      enabled = el('input')
      enabled.type = 'checkbox'
      enabled.checked = true
      enabled.ariaLabel = 'Использовать отбор'
      enabled.onchange = refresh
      row.insertCell().append(enabled)
      condition = dropdown('Проведен', ['Да', 'Нет'], 'Да')
      condition.onchange = refresh
      row.insertCell().append('Проведен Равно ', condition)
      selectRow(row)
      refresh()
    }
    condition.focus()
    tip('Единственный документ проведён. Смените «Да» на «Нет» и повторите подсчёт. Флажок отключает условие.')
  }
  const total = () => match() ? examples[selected].rows : 0
  onCommand[countCommand] = () => {
    value.value = number(total())
    tip(selected === 3 ? '1 000 строк относятся к одному регистратору. В пакетной форме получится 1.'
      : 'Строк по текущему отбору — ' + value.value + '. Подсчёт не создаёт сообщений.')
  }
  onCommand[registerCommand] = () => {
    if (!examples[selected]) return tip('Выберите тип объекта под заголовком группы.')
    const target = producer.value || 'Подбор по типу. В 1С для него могут быть настроены несколько продюсеров'
    const amount = examples[selected].recorders ?? total()
    tip('Предпросмотр. ' + target + '. К регистрации — ' + number(amount) +
      (selected < 2 ? (mode.querySelector('input').checked ? ' (объект).' : ' (ссылка).') : '.') + ' Очередь не менялась.')
  }
  mode.onchange = () => tip(mode.querySelector('input').checked ? 'При регистрации 1С получит объект по ссылке.'
    : 'В этом режиме 1С передаёт ссылку без получения объекта.')
  activate(rows[0])
  tip('')
}

function batch() {
  const table = tables[0].querySelector('table')
  const rows = [...table.tBodies[0].rows]
  const current = () => rows[producer.selectedIndex - 1]
  const flag = row => row.querySelector('input')
  const search = searchBox(preview, table)
  const input = search.querySelector('input')
  command(countCommand).textContent = 'Заполнить "Кол-во к регистрации"'
  asIcon('Установить флажки')
  asIcon('Снять флажки')
  for (const row of rows) {
    row.onclick = () => selectRow(row)
    row.hidden = true
  }
  producer.onchange = () => {
    input.value = ''
    for (const row of rows) {
      flag(row).checked = false
      row.cells[2].textContent = ''
      row.hidden = row !== current()
      row.classList.toggle('selected', !row.hidden)
    }
    reference = producer.selectedIndex > 0 ? '-selected' : ''
    showSize()
    tip(producer.value ? 'Тип выделен. Чтобы включить его в регистрацию, установите флажок в первой колонке.' : '')
  }
  const filter = input.oninput
  input.oninput = () => {
    filter()
    for (const row of rows) if (row !== current()) row.hidden = true
    if (current()?.hidden) tip('Нет совпадений у текущего продюсера.')
  }
  search.querySelector('button').onclick = () => { input.value = ''; input.oninput(); input.focus() }
  function mark(checked) {
    const row = current()
    if (!row || row.hidden) return tip('Выберите продюсера и выделите строки в таблице.')
    flag(row).checked = checked
    tip(checked ? 'Тип отмечен для регистрации.' : 'Флажок снят. Выделение строки сохраняется.')
  }
  onCommand['Установить флажки'] = () => mark(true)
  onCommand['Снять флажки'] = () => mark(false)
  const ask = el('dialog', 'preview-dialog')
  ask.append(el('p', '', 'Заполнить только выбранные строки?'))
  for (const name of ['Да', 'Нет']) {
    const button = el('button', 'preview-button', name)
    button.onclick = () => { ask.close(); fill(name === 'Да') }
    ask.append(button)
  }
  preview.append(ask)
  function fill(onlyChecked) {
    const row = current()
    if (!row) return tip('Сначала выберите продюсера.')
    if (onlyChecked && !flag(row).checked) return
    const item = examples[producer.selectedIndex - 1]
    row.cells[2].textContent = number(item.recorders ?? item.rows)
    tip(item.ref === '-dependent' ? 'Один регистратор на 1 000 записей. В обычной форме счётчик показывает число строк.'
      : 'У этого продюсера один тип. Сравните счётчик с обычной регистрацией без отбора.')
  }
  onCommand[countCommand] = () => current() && flag(current()).checked ? ask.showModal() : fill(false)
  onCommand[registerCommand] = () => {
    const row = current()
    if (!row || !flag(row).checked) return tip('Нет отмеченных типов. Выберите продюсера и установите флажок в первой колонке.')
    const item = examples[producer.selectedIndex - 1]
    const byObject = preview.querySelector('.preview-check input').checked
    tip('Предпросмотр. ' + title(row.cells[1]) + ' — ' + number(item.recorders ?? item.rows) +
      (producer.selectedIndex <= 2 ? (byObject ? ' (объект).' : ' (ссылка).') : '.') + ' Задание не запущено.')
  }
}
if (document.body.classList.contains('batch')) batch()
else registration()
showSize()
