// Никогда не выполняем команды 1С. Снаружи формы показываем пояснение к выбору.
const preview = document.querySelector('#preview')
const source = document.querySelector('#source').content.textContent
const outgoing = document.body.classList.contains('producer')
const view = new URLSearchParams(location.search).get('view')
const settingsCard = document.body.matches('.producer, .consumer, .broker')
const broker = document.body.classList.contains('broker')
const register = document.body.matches('.registration, .batch')
const el = (tag, cls = '', text = '') => {
  const node = document.createElement(tag)
  node.className = cls
  node.textContent = text
  return node
}
const command = (name, root = preview) => root.querySelector('[data-command="' + name + '"]')
const fieldByName = name => preview.querySelector('[data-field="' + name + '"] input')
const onCommand = {}
const post = values => parent.postMessage({ source: 'nakidka', ...values }, '*')
const tip = text => post({ tip: text })
// В синтаксисе «Накидки» / открывает страницу даже внутри URL.
// На время разбора подменяем только адреса в ячейках, затем возвращаем обычный текст.
const urls = new Map()
const input = source.replace(/^[ \t]*\|.*$/gm, line => line.replace(/https?:\/\/[^\s|]+/g, url => {
  const key = 'NakidkaURL' + urls.size
  urls.set(key, url)
  return key
}))
const warnings = Nakidka.renderPreview(preview, Nakidka.parseForm(input))
for (const cell of preview.querySelectorAll('td')) {
  if (urls.has(cell.textContent)) cell.textContent = urls.get(cell.textContent)
}
preview.dataset.warnings = JSON.stringify(warnings)
if (warnings.length) console.warn(...warnings)

const notes = {
  'Сериализация': 'Подготовка тела исходящего сообщения по правилу продюсера. Саму отправку запускает «Публикация».',
  'Публикация': 'В 1С команда запускает отправку уже обработанных записей в Kafka.',
  'Прочитать': 'В 1С команда запускает чтение сообщений в очередь входящих. Для обработки есть отдельная команда.',
  'Десериализация': 'В 1С эта команда запускает обработку записей входящей очереди.',
  'Записать': 'Изменения видны только в этом окне до сброса или перезагрузки. В базу они не попадут.',
  'Записать и закрыть': 'В 1С карточка сохранится и закроется. Здесь можно продолжить или сбросить пример.',
  'Добавить': 'В примере показано одно правило для существующего топика. В 1С можно добавить ещё одно правило.',
  'Вверх': 'Это единственная строка таблицы.',
  'Вниз': 'Это единственная строка таблицы.',
  'Еще': 'Состав этого меню зависит от формы и прав пользователя. В макете меню не раскрывается.',
  'Продюсер': 'Список типов зависит от правил выбранного продюсера.',
  'Диспетчер задач': 'Диспетчер задаёт число подпотоков обработки и транспорта.',
  'Брокер': 'Выберите в 1С карточку с адресами узлов и параметрами подключения к кластеру.',
  'Идемп. отправка': 'Адаптер сравнивает хэш тела с последней успешной выгрузкой по ключу записи.',
  'Откл. дедупликацию': 'При включении более ранние регистрации не отменяются автоматически.',
  'Идемп. обработка': 'Адаптер сравнивает хэш тела с последней успешной обработкой по ключу записи.',
  'Тайм-аут': 'Время ожидания сообщений от брокера в миллисекундах.',
  'Имя метода': 'Для произвольного обработчика укажите модуль и имя экспортного метода.',
  'Формат': 'Для конвертации данных укажите пространство имён формата обмена.',
  'Имя модуля': 'Общий модуль менеджера обмена КД 3.1.',
}
const statusNotes = {
  'Выгружено': 'Выгружено. Отправка завершена. Это ещё не подтверждает обработку у получателя.',
  'Ошибка выгрузки': 'Ошибка выгрузки. Тело уже подготовлено. Проверьте журнал, доступность брокера и результат у получателя до повтора.',
  'Ошибка обработки': 'Ошибка обработки. Тело ещё не готово. Проверьте правило сериализации и исходные данные.',
  'Обработано': 'Обработано. Тело готово к отправке. Если таких записей становится больше, проверьте потоки публикации.',
  'Новое': 'Новое. Данные зарегистрированы и ожидают сериализации.',
}
const title = element => element.textContent.trim().replace(/:$/, '')
const pages = [...preview.querySelectorAll('[role=tabpanel]')]
const tab = () => Math.max(0, pages.findIndex(page => !page.hidden))
let reference = settingsCard ? null : ''
const showSize = () => post({ height: Math.ceil(preview.getBoundingClientRect().height) +
  (document.documentElement.scrollWidth > document.documentElement.clientWidth ? 18 : 0), ref: reference ?? ['', '-params', '-extra'][tab()] })
new ResizeObserver(showSize).observe(preview)
window.addEventListener('message', event => {
  if (event.source !== parent || event.data?.source !== 'manual') return
  if (typeof event.data.slate === 'boolean') document.documentElement.dataset.theme = event.data.slate ? 'slate' : 'default'
  if (Number.isInteger(event.data.tab)) preview.querySelectorAll('[role=tab]')[event.data.tab]?.click()
  const factor = event.data.zoom
  if (Number.isFinite(factor) && factor >= 50 && factor <= 175) {
    preview.classList.toggle('expanded', !!event.data.full)
    preview.style.setProperty('--scale', factor / 100)
    preview.style.zoom = factor / 100
    showSize()
  }
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !event.defaultPrevented && !preview.querySelector(':modal')) post({ close: true })
})
preview.addEventListener('prototype-command', event => {
  if (Object.hasOwn(onCommand, event.detail)) return onCommand[event.detail](event.target)
  tip(notes[event.detail] || 'Команда показана для знакомства с формой. Данные не сохраняются и не передаются.')
})

for (const command of preview.querySelectorAll('.preview-button')) {
  const name = title(command)
  command.dataset.command = name
  if (name === 'Вверх' || name === 'Вниз') {
    command.ariaLabel = name
    command.title = 'Переместить строку ' + name.toLowerCase()
    command.textContent = ''
  }
}

for (const group of preview.querySelectorAll('details')) group.open = true
for (const control of preview.querySelectorAll('.preview-field,.preview-check')) {
  const name = title(control.querySelector('.preview-label') || control)
  control.dataset.field = name
  const field = control.querySelector('input')
  if (!field || field.type === 'radio') continue
  if (field.type === 'checkbox') {
    field.ariaLabel = name
    control.firstChild.textContent = name + ':'
  }
  const description = notes[name] || 'Настройка по умолчанию действует на строки без собственного типа преобразования.'
  if (name === 'Имя метода') field.placeholder = 'ИмяМодуля.' + (outgoing ? 'ИмяФункции' : 'ИмяПроцедуры')
  if (name === 'Формат') field.placeholder = 'http://v8.fsk.ru/kafka/**/*'
  if (name === 'Имя модуля') field.placeholder = 'МенеджерОбменаКафка'
  if (!settingsCard && !register) continue
  if (name === 'Тайм-аут') {
    const spin = control.querySelector('button')
    const format = () => {
      if (/^[\d ]+$/.test(field.value)) field.value = field.value.replaceAll(' ', '').replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
    }
    format()
    field.addEventListener('blur', format)
    spin.addEventListener('click', event => {
      event.stopImmediatePropagation()
      const delta = event.offsetY > spin.offsetHeight / 2 && event.detail ? -1 : 1
      field.value = String(Math.max(0, (Number(field.value.replaceAll(' ', '')) || 0) + delta))
      format()
      field.dispatchEvent(new Event('input', { bubbles: true }))
    }, true)
  } else {
    // В типовом просмотрщике открывается свободный ввод вместо справочника 1С.
    for (const button of control.querySelectorAll('.preview-adornment')) {
      button.addEventListener('click', event => {
        event.stopImmediatePropagation()
        control.querySelector('input,select').focus()
        tip(description)
      }, true)
    }
  }
  if (register || !control.closest('[role=tabpanel]') || name === 'Диспетчер задач') continue
  const help = document.createElement('button')
  help.type = 'button'
  help.className = 'help'
  help.textContent = '?'
  help.ariaLabel = 'О поле «' + name + '»'
  help.title = description
  help.onclick = event => {
    event.preventDefault()
    tip(description)
  }
  control.append(help)
}

// Демо-вопрос не передаёт значения полей за пределы макета.
function ask(caption, message, done, yes = 'Да', no = 'Нет') {
  const box = el('dialog', 'preview-dialog question')
  const actions = el('div', 'preview-commands')
  const accept = el('button', 'preview-button primary', yes)
  const cancel = el('button', 'preview-button', no)
  box.setAttribute('aria-label', caption)
  actions.append(accept, cancel)
  box.append(el('strong', '', caption), el('p', '', message), actions)
  preview.append(box)
  accept.onclick = () => box.close('yes')
  cancel.onclick = () => box.close()
  box.onclose = () => {
    box.remove()
    if (box.returnValue === 'yes') done()
  }
  box.showModal()
  cancel.focus()
}

function searchBox(panel, table, apply) {
  const input = document.createElement('input')
  input.type = 'search'
  input.ariaLabel = 'Поиск по таблице'
  input.placeholder = 'Поиск (Ctrl+F)'
  const reset = document.createElement('button')
  reset.type = 'button'
  reset.ariaLabel = 'Очистить поиск'
  reset.textContent = '×'
  const wrap = document.createElement('div')
  wrap.className = 'table-search'
  wrap.append(input, reset)
  panel.querySelector('.preview-commands')?.lastElementChild.before(wrap)
  const filter = () => {
    const query = input.value.trim().toLowerCase()
    const rows = [...table.tBodies[0].rows]
    if (apply) return apply(query)
    for (const row of rows) {
      const values = [...row.cells].filter(cell => !cell.hidden).map(cell => cell.querySelector('input,select')?.value || cell.textContent)
      row.hidden = !values.join(' ').toLowerCase().includes(query)
    }
    tip(rows.every(row => row.hidden) ? 'Совпадений нет. Очистите поиск, чтобы снова увидеть строку.' : '')
  }
  input.oninput = filter
  reset.onclick = () => { input.value = ''; filter(); input.focus() }
  panel.addEventListener('keydown', event => {
    if (event.ctrlKey && event.code === 'KeyF') { event.preventDefault(); input.select() }
  })
  return wrap
}

function dropdown(name, options, value) {
  const select = el('select')
  select.ariaLabel = name
  for (const item of options) select.add(new Option(item, item))
  select.value = value
  return select
}

function replaceField(name, options) {
  const input = fieldByName(name)
  const select = dropdown(name, options, input.value)
  input.parentElement.querySelector('.preview-adornment')?.remove()
  input.replaceWith(select)
  return select
}

function selectRow(row, multi = false) {
  for (const item of row.parentNode.rows) {
    if (!multi || item === row) item.classList.toggle('selected', item === row && !(multi && item.classList.contains('selected')))
  }
}

// Общее для трёх карточек. Флаги относятся к разным этапам обмена.
function locks() {
  const labels = {
    'Регистрации': 'Регистрация при записи отключена.',
    'Сериализации': 'Подготовка данных к отправке приостановлена.',
    'Публикации': 'Отправка сообщений в Kafka приостановлена.',
    'Чтения': 'Чтение сообщений из Kafka приостановлено.',
    'Десериализации': 'Обработка получаемых данных приостановлена.',
  }
  const header = preview.querySelector('.preview-title')
  const bar = el('div', 'lock-status')
  header.nextElementSibling.after(bar)
  const marker = document.createTextNode(' *')
  const dirty = () => {
    if (!marker.parentNode) header.append(marker)
    header.classList.add('modified')
  }
  preview.addEventListener('input', event => {
    if (!event.target.closest('.table-search')) dirty()
  })
  for (const item of preview.querySelectorAll('.preview-popup button')) {
    const key = title(item)
    if (!labels[key]) continue
    const label = el('div', '', labels[key])
    label.dataset.stage = key
    label.hidden = true
    bar.append(label)
    item.setAttribute('role', 'menuitemcheckbox')
    item.ariaChecked = 'false'
    onCommand[key] = () => {
      label.hidden = !label.hidden
      item.ariaChecked = String(!label.hidden)
      tip(label.hidden ? 'Блокировка снята в макете.' : label.textContent + ' Повторный выбор снимет блокировку.')
      dirty()
    }
  }
  for (const name of ['Записать', 'Записать и закрыть']) {
    onCommand[name] = () => {
      marker.remove()
      header.classList.remove('modified')
      tip(notes[name])
    }
  }
  if (!broker) {
    const stages = outgoing ? ['Сериализация', 'Публикация'] : ['Прочитать', 'Десериализация']
    for (const name of stages) {
      onCommand[name] = () => {
        if (marker.parentNode) return tip('Сначала нажмите «Записать». Звёздочка означает, что есть несохранённые изменения.')
        tip(notes[name] + ' В 1С проверьте общую блокировку и все маршруты карточки. В макете обмен не запускается.')
      }
    }
  }
  return dirty
}

function editable(cell, name) {
  const input = el('input', 'cell-editor')
  input.ariaLabel = name
  input.value = cell.textContent
  input.title = input.value
  input.autocomplete = 'off'
  input.oninput = () => { cell.title = input.title = input.value }
  cell.removeAttribute('contenteditable')
  cell.tabIndex = -1
  cell.replaceChildren(input)
  return input
}

function mapping() {
  const types = ['', 'Произвольный обработчик', 'Конвертация данных']
  const defaults = replaceField(outgoing ? 'Тип сериализации' : 'Тип десериализации', types)
  const table = pages[0].querySelector('table')
  const cells = table.tBodies[0].rows[0].cells
  const headers = [...table.querySelectorAll('th[scope=col]')]
  const cols = table.querySelectorAll('col')
  const offset = outgoing ? 4 : 2
  const type = dropdown('Тип', types, title(cells[offset]))
  type.className = 'cell-editor'
  const fallback = el('span', 'fallback-type')
  fallback.ariaHidden = 'true'
  type.options[0].ariaLabel = 'Очистить тип'
  cells[offset].replaceChildren(type, fallback)
  type.onkeydown = event => {
    if (!['Delete', 'Backspace'].includes(event.key)) return
    event.preventDefault()
    type.value = ''
    type.dispatchEvent(new Event('input', { bubbles: true }))
    type.dispatchEvent(new Event('change'))
  }
  const fields = ['Формат', 'Имя модуля', 'Имя ПОД', 'Имя метода']
  const editors = fields.map((name, i) => editable(cells[offset + i + 1], name))
  const refresh = () => {
    const active = type.value || defaults.value
    const kd = active === types[2]
    document.body.classList.toggle('kd', kd)
    fallback.textContent = type.value ? '' : defaults.value
    type.title = cells[offset].title = active || 'Тип задаётся на вкладке «Дополнительно»'
    table.querySelector('th[scope=colgroup]').colSpan = kd ? 4 : active ? 2 : 1
    fields.forEach((name, i) => {
      const n = offset + i + 1
      const hidden = i === 3 ? active !== types[1] : !kd
      cols[n].hidden = headers[n].hidden = cells[n].hidden = hidden
      editors[i].placeholder = fieldByName(name)?.value || ''
    })
  }
  for (const field of [defaults, type]) field.onchange = () => {
    refresh()
    tip(type.value ? 'Тип в строке имеет приоритет. Чтобы применить общий тип, очистите значение в строке.'
      : 'Строка берёт тип с вкладки «Дополнительно». Серым показаны подставленные значения.')
  }
  pages[2].addEventListener('input', refresh)
  refresh()
}

// Учебная выборка из кфкСвойстваLibrdKafka. Для каждого ключа здесь заданы
// раздел, начальное значение и строка вариантов либо границы числа.
const properties = {
  'client.id': ['*', 'rdkafka', null],
  'security.protocol': ['*', 'plaintext', 'plaintext,ssl,sasl_plaintext,sasl_ssl'],
  'sasl.mechanism': ['*', 'GSSAPI', 'GSSAPI,PLAIN,SCRAM-SHA-256,SCRAM-SHA-512,OAUTHBEARER'],
  'socket.timeout.ms': ['*', '60000', 10, 300000],
  'socket.connection.setup.timeout.ms': ['*', '30000', 1000, 2147483647],
  'reconnect.backoff.ms': ['*', '100', 0, 3600000],
  'retry.backoff.ms': ['*', '100', 1, 300000],
  'max.in.flight.requests.per.connection': ['*', '1000000', 1, 1000000],
  'message.max.bytes': ['*', '1000000', 1000, 1000000000],
  'retry.backoff.max.ms': ['*', '1000', 1, 300000],
  'reconnect.backoff.max.ms': ['*', '10000', 0, 3600000],
  'enable.ssl.certificate.verification': ['*', 'true', 'true,false'],
  'ssl.endpoint.identification.algorithm': ['*', 'https', 'none,https'],
  'sasl.mechanisms': ['*', 'GSSAPI', 'GSSAPI,PLAIN,SCRAM-SHA-256,SCRAM-SHA-512,OAUTHBEARER'],
  'message.timeout.ms': ['P', '300000', 0, 2147483647],
  'delivery.timeout.ms': ['P', '300000', 0, 2147483647],
  'linger.ms': ['P', '5', 0, 900000, 'any'],
  'retries': ['P', '2147483647', 0, 2147483647],
  'acks': ['P', '-1', -1, 1000],
  'compression.type': ['P', 'none', 'none,gzip,snappy,lz4,zstd'],
  'batch.size': ['P', '1000000', 1, 2147483647],
  'enable.idempotence': ['P', 'false', 'true,false'],
  'request.required.acks': ['P', '-1', -1, 1000],
  'request.timeout.ms': ['P', '30000', 1, 900000],
  'message.send.max.retries': ['P', '2147483647', 0, 2147483647],
  'queue.buffering.max.ms': ['P', '5', 0, 900000, 'any'],
  'auto.offset.reset': ['C', 'largest', 'smallest,earliest,beginning,largest,latest,end,error'],
  'fetch.wait.max.ms': ['C', '500', 0, 300000],
  'fetch.min.bytes': ['C', '1', 1, 100000000],
  'max.poll.interval.ms': ['C', '300000', 1, 86400000],
  'session.timeout.ms': ['C', '45000', 1, 3600000],
  'group.protocol': ['C', 'classic', 'classic,consumer'],
  'heartbeat.interval.ms': ['C', '3000', 1, 3600000],
  'enable.auto.offset.store': ['C', 'true', 'true,false'],
  'auto.commit.interval.ms': ['C', '5000', 0, 86400000],
  'fetch.max.bytes': ['C', '52428800', 0, 2147483135],
  'max.partition.fetch.bytes': ['C', '1048576', 1, 1000000000],
  'fetch.message.max.bytes': ['C', '1048576', 1, 1000000000],
  'isolation.level': ['C', 'read_committed', 'read_uncommitted,read_committed'],
}

let nextList = 0
function suggestions(input, values) {
  const list = el('datalist')
  list.id = 'choices-' + ++nextList
  for (const value of values) list.append(new Option(value, value))
  input.after(list)
  input.setAttribute('list', list.id)
  return list
}

function parameter(row) {
  const key = editable(row.cells[1], 'Ключ')
  const value = editable(row.cells[2], 'Значение')
  const section = broker ? '*' : outgoing ? 'P' : 'C'
  const keys = Object.keys(properties).filter(k => properties[k][0] === section)
  suggestions(key, keys)
  function apply(reset) {
    value.type = 'text'
    value.removeAttribute('list')
    row.cells[2].querySelector('datalist')?.remove()
    if (!keys.includes(key.value)) {
      if (reset) tip('В примере подстановка предусмотрена для основных ключей. Другие значения можно ввести вручную.')
      return
    }
    const [, initial, options, max, step = 1] = properties[key.value]
    if (reset) {
      value.value = value.title = row.cells[2].title = initial
      tip('Для ' + key.value + ' форма подставила ' + initial + ' из общего макета. Проверьте значение для своего подключения.')
    }
    if (typeof options === 'string') suggestions(value, options.split(','))
    else if (typeof options === 'number') {
      value.min = options
      value.max = max
      value.step = step
      format()
    }
  }
  function format() {
    value.type = 'text'
    if (/^\d+$/.test(value.value)) value.value = value.value.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
  }
  value.onfocus = () => {
    if (!keys.includes(key.value) || typeof properties[key.value][2] !== 'number') return
    value.value = value.value.replaceAll(' ', '')
    value.type = 'number'
  }
  value.onblur = () => {
    if (value.type !== 'number') return
    if (!value.validity.valid) tip('Допустимый диапазон — от ' + value.min + ' до ' + value.max + '.')
    format()
  }
  key.onchange = () => apply(true)
  apply(false)
}

function topics() {
  const brokerField = fieldByName('Брокер')
  const topic = pages[0].querySelector('[aria-label="Имя топика"],[aria-label="Топик"]')
  const names = ['1c.test-catalogs', '1c.test-documents', '1c.test-information-registers',
    '1c.test-information-registers-pr', '1c.test-accumulation-registers']
  const list = suggestions(topic, names)
  brokerField.addEventListener('input', () => {
    const known = brokerField.value === 'Брокер по умолчанию'
    if (known) topic.setAttribute('list', list.id)
    else topic.removeAttribute('list')
    tip(known ? 'Снова доступны топики тестового брокера.' : 'Список топиков есть только у «Брокера по умолчанию».')
  })
}

function settings() {
  const dirty = locks()
  const params = pages[1].querySelector('table')
  const body = params.tBodies[0]
  const standard = body.cloneNode(true)
  function bind(row) {
    parameter(row)
    row.onclick = () => {
      selectRow(row)
      if (broker) {
        command('Вверх', pages[1]).disabled = !row.previousElementSibling
        command('Вниз', pages[1]).disabled = !row.nextElementSibling
      }
    }
    row.addEventListener('focusin', row.onclick)
  }
  for (const row of body.rows) bind(row)
  function addRow(table, node) {
    const row = table.tBodies[0].insertRow()
    row.insertCell().textContent = node ? '' : row.rowIndex
    if (node) {
      const use = el('input')
      use.type = 'checkbox'
      use.ariaLabel = 'Использование'
      use.checked = true
      row.cells[0].append(use)
    }
    row.insertCell()
    if (!node) row.insertCell()
    if (node) bindNode(row)
    else bind(row)
    table.closest('[role=tabpanel]').querySelector('.table-search button').click()
    row.onclick()
    row.cells[1].querySelector('input').focus()
    tip(node ? 'Укажите учебный адрес в формате host:port.' : 'Используйте учебные значения. Не вводите пароли и секреты.')
    dirty()
  }
  onCommand['Добавить'] = () => {
    if (tab() === 1) addRow(params, false)
    else if (broker) addRow(pages[0].querySelector('table'), true)
    else tip(notes['Добавить'])
  }
  onCommand['Стандартные параметры'] = () => {
    body.replaceChildren(...standard.cloneNode(true).children)
    bind(body.rows[0])
    pages[1].querySelector('.table-search button').click()
    dirty()
    tip('Таблица заменена стандартной строкой ' + (outgoing ? 'message.timeout.ms = 5 000.' : 'auto.offset.reset = earliest.'))
  }
  function move(delta) {
    const table = pages[tab()].querySelector('table')
    const row = table.querySelector('tr.selected')
    const other = delta > 0 ? row?.nextElementSibling : row?.previousElementSibling
    if (!other) return tip('В этом направлении больше нет строк.')
    if (delta > 0) other.after(row)
    else other.before(row)
    if (tab() === 1) {
      for (const item of body.rows) item.cells[0].textContent = item.rowIndex
      row.onclick()
    }
    dirty()
  }
  onCommand['Вверх'] = () => move(-1)
  onCommand['Вниз'] = () => move(1)
  if (!broker) {
    topics()
    return mapping()
  }

  function bindNode(row) {
    const input = editable(row.cells[1], 'Адрес')
    const box = row.querySelector('[type=checkbox]')
    const enable = () => { input.disabled = !box.checked }
    row.onclick = () => selectRow(row)
    row.addEventListener('focusin', row.onclick)
    box.onchange = enable
    enable()
  }
  for (const panel of pages) panel.addEventListener('input', () => tip(''))
  const nodes = pages[0].querySelector('tbody')
  for (const row of nodes.rows) bindNode(row)
  onCommand['Проверить подключение'] = () => {
    const addresses = [...nodes.querySelectorAll('.cell-editor:enabled')].map(e => e.value.trim()).filter(Boolean)
    tip(addresses.length ? 'Выбраны узлы ' + addresses.join(', ') + '. Сетевых запросов нет. В 1С результат смотрите в журнале проверки.'
      : 'Отметьте хотя бы один заполненный адрес в таблице узлов.')
  }
}

for (const table of preview.querySelectorAll('table')) {
  const panel = table.closest('[role=tabpanel]')
  const index = pages.indexOf(panel)
  const columns = el('colgroup')
  const headers = [...table.querySelectorAll('th[scope=col]')]
  for (const header of headers) {
    const col = el('col')
    col.dataset.column = title(header)
    columns.append(col)
  }
  table.prepend(columns)
  if (panel && settingsCard) {
    panel.classList.add(index ? 'params' : 'mapping')
    searchBox(panel, table)
  }
  for (const [i, row] of [...table.tBodies[0].rows].entries()) {
    row.classList.toggle('selected', i === 0)
    for (const [j, cell] of [...row.cells].entries()) {
      cell.removeAttribute('contenteditable')
      cell.title = cell.textContent
      cell.tabIndex = j === 0 && !register ? 0 : -1
      if (index === 0 && !broker && ['Имя топика', 'Топик'].includes(title(headers[j]))) {
        editable(cell, title(headers[j]))
      }
    }
  }
}
if (settingsCard) settings()
preview.querySelector('.preview-tabs')?.addEventListener('click', () => { tip(''); showSize() })
preview.querySelector('.preview-tabs')?.addEventListener('keydown', () => requestAnimationFrame(showSize))
showSize()
