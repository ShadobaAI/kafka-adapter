// Страницы кфкПанельАдминистрирования открываются в одном окне и используют
// состояние владельца формы. В примере это локальные флаги, общие для пяти страниц.
const all = (root, selector) => [...root.querySelectorAll(selector)]
// Для вертикальных групп без соседей промежуточный горизонтальный ряд
// не нужен. Он мешает сопоставить группы со страницами управляемой формы.
for (const row of all(preview, '.preview-row:has(> .preview-group:only-child)')) {
  row.replaceWith(row.firstElementChild)
}
const inputs = root => all(root, 'input,textarea,select,button')
function available(root, enabled) {
  root.classList.toggle('inactive', !enabled)
  for (const control of inputs(root)) control.disabled = !enabled
}
function helpFor(input, description) {
  const box = input.closest('.preview-field')
  box.dataset.hint = description
  const help = el('button', 'help', '?')
  help.ariaLabel = 'О поле «' + box.dataset.field + '»'
  help.onclick = event => {
    event.preventDefault()
    tip(description)
  }
  box.append(help)
}

// Половины регулятора и стрелки клавиатуры дают одинаковое изменение на единицу.
function spin(input, min = 0) {
  const button = input.parentElement.querySelector('.preview-adornment')
  input.inputMode = 'numeric'
  input.min = min
  let previous = input.value
  input.addEventListener('change', () => {
    const n = Number(input.value)
    input.value = input.value && Number.isSafeInteger(n) ? Math.max(min, n) : previous
    previous = input.value
  })
  function step(delta) {
    input.value = Math.max(min, (Number(input.value) || 0) + delta)
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }
  button.addEventListener('click', event => {
    event.stopImmediatePropagation()
    step(event.detail && event.offsetY > button.offsetHeight / 2 ? -1 : 1)
  }, true)
  input.onkeydown = event => {
    if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault()
      step(event.key === 'ArrowUp' ? 1 : -1)
    }
  }
}

function routes(root) {
  const destinations = {
    'Брокеры': 'broker', 'Продюсеры': 'producer', 'Консьюмеры': 'consumer',
    'Администрирование': 'admin', 'Исходящие сообщения': 'queue', 'Входящие сообщения': 'incoming',
    'Регистрация изменений': 'register', 'Пакетная регистрация изменений': 'batch',
    'Очередь потоков': 'threads', 'Позиции операций': 'positions', 'Хэш суммы сообщений': 'hashes',
  }
  for (const button of all(root, '[data-command]')) {
    const name = button.dataset.command
    const key = name.replace(' (Kafka)', '')
    const route = destinations[key]
    if (!route) continue
    button.textContent = name.replace('Хэш суммы', 'Хэш-суммы')
    button.dataset.route = route
    onCommand[name] = () => post({ route })
  }
}

function administration() {
  const [main, jobs, schedule, retention, logging] = pages
  const tabs = all(preview, '[role=tab]')
  const views = ['main', 'jobs', 'scheduled', 'queues', 'logging']
  const top = preview.querySelector('.preview-tabs')
  const heading = el('div', 'page-caption')
  top.before(heading)
  const power = command('Включить подсистему').parentElement
  top.after(power)
  power.classList.add('power')
  pages.forEach((page, i) => page.classList.add(views[i]))
  const state = {
    enabled: view !== 'off', blocked: !view || view === 'off',
    running: view === 'jobs', scheduled: ['jobs', 'scheduled', 'logging'].includes(view),
    stream: true, auto: true,
  }
  routes(main)
  for (const [i, button] of tabs.entries()) {
    if (i) onCommand[title(button)] = () => tabs[i].click()
  }
  for (const bar of all(main, '.preview-commands')) {
    // Собираем пару «команда + расширенная подсказка» в колонку.
    if (bar.children.length !== 2 || bar.closest('details') === main.querySelectorAll('details')[1]) continue
    const labels = [bar.nextElementSibling, bar.nextElementSibling?.nextElementSibling]
    if (!labels.every(item => item?.matches('.preview-label-text'))) continue
    bar.classList.add('command-pair')
    bar.append(...labels)
  }
  for (const field of all(main, '.preview-field')) {
    field.querySelector('input').readOnly = true
  }
  const go = () => {
    const i = tab()
    reference = !state.enabled ? '-off' : i ? '-' + views[i] : ''
    heading.textContent = title(tabs[i])
    power.hidden = i !== 0
    tip('')
    showSize()
  }
  top.addEventListener('click', go)
  top.addEventListener('keydown', () => requestAnimationFrame(go))
  const marked = (name, value, root) => { command(name, root).ariaPressed = String(value) }
  function update() {
    command('Включить подсистему').hidden = state.enabled
    command('Выключить подсистему').hidden = !state.enabled
    available(top, state.enabled)
    available(main, state.enabled)
    for (const group of all(main, 'details')) group.inert = !state.enabled
    preview.classList.toggle('blocked', state.blocked)
    preview.classList.toggle('scheduled-on', state.scheduled)
    command('Запустить').disabled = state.blocked || state.running
    command('Перезапустить').disabled = state.blocked || !state.running
    command('Заблокировать').hidden = state.blocked
    command('Разблокировать').hidden = !state.blocked
    command('Потоковый режим').disabled = state.blocked
    command('Обновить').disabled = state.auto
    fieldByName('Интервал автообновления').parentElement.querySelectorAll('input,button')
      .forEach(control => { control.disabled = !state.auto })
    marked('Потоковый режим', state.stream)
    marked('Автообновление', state.auto)
    marked('Использовать', state.scheduled, schedule)
    for (const group of all(schedule, ':scope > :not(.preview-commands:first-child)')) {
      available(group, state.scheduled)
    }
    go()
  }
  onCommand['Включить подсистему'] = () => {
    state.enabled = true
    update()
    tip('Команды доступны. После отключения общая блокировка осталась. Откройте «Фоновые задания» и нажмите «Разблокировать».')
  }
  onCommand['Выключить подсистему'] = () => ask('Полная остановка обмена с Kafka и регистрации данных',
    'Вы отключаете обработку сообщений Kafka и регистрацию данных в системе. Это может привести к рассинхронизации данных при последующей интеграции. Продолжить выполнение?', () => {
      state.enabled = false
      state.blocked = true
      update()
      showRunning(false)
    }, 'Продолжить', 'Отмена')

  const rows = all(jobs, 'tbody tr')
  const active = rows.filter(row => title(row.cells[3]) === 'Активно')
  function showRunning(running, restarted = false) {
    state.running = running
    for (const row of active) {
      const [, start, end, status] = row.cells
      const group = row.classList.contains('job-group')
      row.classList.toggle('finished', !running)
      if (!group && restarted) start.textContent = '15.03.2026 15:23:00'
      end.textContent = running || group ? '' :
        start.textContent.endsWith('15:23:00') ? '15.03.2026 15:23:10' : '15.03.2026 15:22:55'
      status.textContent = running ? 'Активно' : 'Завершено'
    }
    update()
  }
  for (const [index, row] of rows.entries()) {
    const [label, start] = row.cells
    const name = title(label)
    const group = !title(start)
    row.classList.toggle('finished', !active.includes(row))
    row.classList.toggle('job-group', group)
    const children = rows.slice(index + 1).filter(item => title(item.cells[0]).startsWith(name + ' ('))
    const level = name.includes('(') ? (name.includes(',') ? 2 : 1) : 0
    label.style.setProperty('--level', level)
    const nested = group ? children : level === 1 ? rows.filter(item => title(item.cells[0]).startsWith(name.slice(0, -1) + ',')) : []
    if (nested.length) {
      const toggle = el('button', 'disclosure', '−')
      toggle.ariaLabel = name
      toggle.ariaExpanded = 'true'
      toggle.onclick = () => {
        const hide = toggle.ariaExpanded === 'true'
        toggle.ariaExpanded = String(!hide)
        toggle.textContent = hide ? '+' : '−'
        for (const child of nested) {
          child.hidden = hide || (group && child.cells[0].style.getPropertyValue('--level') === '2' &&
            nested[0].querySelector('button')?.ariaExpanded === 'false')
        }
      }
      label.prepend(toggle)
    }
    row.onclick = () => {
      selectRow(row)
      tip(name + '. ' + (row.classList.contains('finished') ? 'Завершение потока само по себе не означает ошибку. Проверьте столбец «Текст ошибки».'
        : 'Задание выполняется. Доставку отдельного сообщения проверяйте в очереди.'))
    }
    label.onkeydown = e => { if (e.key === 'Enter' && e.target === label) row.click() }
  }
  const interval = fieldByName('Интервал автообновления')
  command('Автообновление').parentElement.append(interval.closest('.preview-field'))
  helpFor(interval, 'Интервал автоматического обновления списка заданий в секундах. Сеть и таймер сервера в макете не используются.')
  spin(interval, 1)
  onCommand['Заблокировать'] = () => {
    state.blocked = true
    showRunning(false)
    tip('В примере текущая порция завершена. Новые задания при блокировке не запускаются.')
  }
  onCommand['Разблокировать'] = () => {
    state.blocked = false
    update()
    tip('Теперь потоки можно запустить вручную или дождаться запуска по расписанию.')
  }
  for (const name of ['Запустить', 'Перезапустить']) onCommand[name] = () => {
    showRunning(true, true)
    tip('Показан пример активных заданий после запуска. Сверьте время в колонке «Начало».')
  }
  onCommand['Потоковый режим'] = () => {
    state.stream = !state.stream
    update()
    tip(state.stream ? 'Потоки могут ждать следующую порцию данных.' : 'После обработки очередной порции задания могут завершиться.')
  }
  onCommand['Автообновление'] = () => { state.auto = !state.auto; update() }
  onCommand['Обновить'] = () => tip('Показано текущее состояние учебного списка. Опрос кластера не выполняется.')

  const last = schedule.querySelector('details:last-child')
  for (const control of inputs(last)) control.readOnly = true
  for (const name of ['Кол-во повторов при аварии', 'Интервал повторов при аварии']) spin(fieldByName(name))
  const plan = command('Расписание')
  plan.before(el('span', 'plan-label', 'Расписание:'))
  plan.textContent = 'каждый день; каждые 600 секунд'
  onCommand['Расписание'] = () => tip('В 1С здесь открывается системный редактор расписания. В примере задание запускается каждые 10 минут.')
  for (const button of all(schedule, '[data-field="Пользователь"] button')) {
    button.addEventListener('click', e => {
      e.stopImmediatePropagation()
      tip('Укажите пользователя с ролью кфкПолныеПрава, правами на запуск заданий и доступом к данным обмена.')
    }, true)
  }

  const [storage, control] = all(retention, 'details')
  const policy = el('div', 'policy')
  storage.querySelector('summary').after(policy)
  policy.append(...all(storage, ':scope > .preview-label-text'))
  policy.lastElementChild.textContent = title(policy.lastElementChild).replace('От 1', '1+')
  const rules = all(storage, 'input')
  const historyFields = rules.filter(input => /Отправленные|Обработанные|Ошибки/.test(input.closest('.preview-field').dataset.field))
  const hasHistory = () => historyFields.every(input => Number(input.value) > 0)
  let alerts = true
  function syncControl() {
    if (!hasHistory()) alerts = false
    const use = command('Использовать', control)
    use.disabled = !hasHistory()
    use.ariaPressed = String(alerts)
    for (const section of all(control, 'section')) available(section, alerts)
    control.classList.toggle('inactive', !hasHistory())
  }
  for (const input of rules) {
    spin(input, -2)
    let old = Number(input.value)
    const field = input.closest('.preview-field')
    const name = field.dataset.field
    input.ariaLabel = title(input.closest('section').querySelector('h2')) + '. ' + name
    input.addEventListener('change', () => {
      if (name === 'Незавершенные' && Number(input.value) === 0) input.value = old > 0 ? -1 : 1
      old = Number(input.value)
      syncControl()
      tip(!hasHistory() ? 'Контроль интеграции отключён. Для отправленных, обработанных и трёх видов ошибок требуются положительные сроки.'
        : name === 'Идемпотентность' ? 'Для хэшей 0 и −1 отключают очистку. Для удаления по возрасту задайте положительное число дней.'
        : old === -1 ? 'Записи остаются в хранилище.' : old === -2 || (!old && external)
          ? 'Очистка ждёт продвижения позиции внешнего журнала. Проверьте, что выгрузка включена и URL заполнен.' : old === 0 ? 'Очистка при ближайшей проверке.' : 'Срок хранения в днях — ' + old + '.')
    })
  }
  for (const field of ['SLA исходящих', 'SLA входящих']) spin(fieldByName(field))
  const token = fieldByName('Токен бота')
  token.placeholder = 'Не вводите настоящий токен'
  token.readOnly = true
  token.autocomplete = 'off'
  fieldByName('ИД чата').placeholder = 'Учебный пример'
  syncControl()

  const [component, outside] = logging.children
  const path = fieldByName('Каталог')
  const files = fieldByName('Файлы')
  const url = fieldByName('URL сервиса')
  path.value = 'C:\\logs-kafka'
  url.value = 'http://localhost:8082'
  files.placeholder = '%Y%m%d'
  helpFor(path, 'Каталог находится на сервере 1С. Проверьте права на запись. В пути нельзя использовать кириллицу.')
  helpFor(files, 'Шаблон %Y%m%d добавляет год, месяц и день в имя файла. В полночь начинается новый файл.')
  path.oninput = () => {
    const invalid = /[а-яё]/i.test(path.value)
    path.setAttribute('aria-invalid', String(invalid))
    tip(invalid ? 'Каталог логирования не может содержать кириллицу!' : '')
  }
  for (const button of all(component, '.preview-adornment')) {
    button.addEventListener('click', event => {
      event.stopImmediatePropagation()
      if (button.ariaLabel?.includes('Очист')) { path.value = ''; path.oninput() }
      else tip('Укажите путь сервера вручную. Файловая система компьютера недоступна макету.')
    }, true)
  }
  let external = true
  function syncLog() {
    marked('Использовать', external, outside)
    url.disabled = !external
    const details = external && !!url.value.trim()
    fieldByName('Префикс').disabled = !details
    for (const section of all(outside, 'section')) available(section, details)
  }
  url.oninput = () => {
    syncLog()
    tip(url.value.trim() ? '' : 'Укажите URL сервиса, чтобы выбрать префикс и состав выгружаемых данных.')
  }
  for (const item of all(outside, '.preview-check')) {
    const name = title(item.closest('section').querySelector('h2')) + '. ' + item.dataset.field
    item.querySelector('input').ariaLabel = name
    item.onchange = () => tip(name + (item.querySelector('input').checked ? ' включены в выгрузку. Проверьте состав данных перед включением в рабочей базе.' : ' исключены из выгрузки.'))
    const help = el('button', 'help', '?')
    help.ariaLabel = name
    help.onclick = e => { e.preventDefault(); tip(name + '. Определяет, какие данные попадут во внешний журнал.') }
    item.append(help)
  }
  syncLog()
  onCommand['Использовать'] = () => {
    if (tab() === 2) {
      state.scheduled = !state.scheduled
      update()
      tip(state.scheduled ? 'Проверьте пользователя и расписание. Для запуска также нужно снять блокировку обмена.' : 'Расписание отключено. Уже запущенные задания могут продолжать работу.')
    } else if (tab() === 3) {
      alerts = !alerts
      syncControl()
      tip(alerts ? 'Доступны пороги SLA и параметры уведомлений. Макет ничего не отправляет.' : 'Контроль интеграции выключен.')
    } else {
      external = !external
      syncLog()
      tip(external ? 'Укажите адрес сервиса и выберите, какие данные отправлять.' : 'Внешняя выгрузка отключена. Файлы компоненты настраиваются отдельно.')
    }
  }
  if (state.enabled && views.includes(view)) tabs[views.indexOf(view)].click()
  if (!state.running) showRunning(false)
  else update()
}

function dispatcher() {
  const name = fieldByName('Наименование')
  const read = view === 'consumer'
  const process = fieldByName('Обработка')
  const transport = fieldByName('Транспорт')
  if (view === 'start') {
    name.value = 'Тест'
    process.value = transport.value = '1'
  }
  helpFor(process, read ? 'Число подпотоков десериализации входящих сообщений.' : 'Число подпотоков сериализации исходящих сообщений.')
  helpFor(transport, read ? 'Число подпотоков чтения из Kafka.' : 'Число подпотоков отправки в Kafka.')
  for (const input of [process, transport]) {
    spin(input)
    input.addEventListener('change', () => tip('Обработка — ' + process.value + ', транспорт — ' + transport.value + '. В 1С примените настройки при следующем запуске потоков.'))
  }
  preview.oninput = () => { preview.querySelector('h1').textContent = (name.value || 'Диспетчер задач') + ' *' }
}

function registrationFilter() {
  const body = preview.querySelector('tbody')
  const [root, row] = body.rows
  const check = row.querySelector('input')
  const [flag, cell] = row.cells
  check.disabled = false
  check.ariaLabel = 'Использовать отбор'
  const compare = dropdown('Вид сравнения', ['Равно', 'Не равно'], 'Равно')
  const value = dropdown('Проведен', ['Да', 'Нет'], 'Да')
  const fold = el('button', 'disclosure', '−')
  fold.ariaLabel = 'Группа «Отбор»'
  fold.ariaExpanded = 'true'
  root.cells[1].prepend(fold)
  const content = el('div', 'condition')
  content.append('Проведен', compare, value)
  cell.replaceChildren(content)
  let saved = [true, 'Равно', 'Да']
  const result = () => !check.checked || !row.isConnected ? 'Условий нет. Регистрируются все документы типа.'
    : (compare.value === 'Равно') === (value.value === 'Да') ? 'Регистрируются только проведённые документы.' : 'Регистрируются только непроведённые документы.'
  const show = () => {
    row.classList.toggle('inactive-rule', !check.checked)
    tip(result())
  }
  const expand = open => {
    row.hidden = !open
    fold.ariaExpanded = String(open)
    fold.textContent = open ? '−' : '+'
  }
  root.onclick = e => { selectRow(root); if (e.target === fold) expand(row.hidden) }
  row.onclick = () => selectRow(row)
  row.onchange = show
  flag.onkeydown = e => {
    if (e.key === 'Delete') {
      row.remove()
      tip(result())
    }
  }
  onCommand['Добавить новый элемент'] = () => {
    if (!row.isConnected) body.append(row)
    expand(true)
    check.checked = true
    selectRow(row)
    value.focus()
    show()
  }
  onCommand['Установить отбор'] = () => {
    saved = [row.isConnected && check.checked, compare.value, value.value]
    tip('Отбор принят в примере. ' + result() + ' В 1С запишите продюсер.')
  }
  onCommand['Отмена'] = () => {
    if (!row.isConnected) body.append(row)
    check.checked = saved[0]
    compare.value = saved[1]
    value.value = saved[2]
    expand(true)
    show()
  }
}

if (document.body.matches('.admin')) administration()
else if (document.body.matches('.dispatcher')) dispatcher()
else if (document.body.matches('.filter')) registrationFilter()
else routes(preview)
showSize()
