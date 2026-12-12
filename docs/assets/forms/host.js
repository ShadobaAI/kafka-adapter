// Интерактивный пример в изолированном iframe. Переходы разрешены только по списку.
(() => {
  for (const box of document.querySelectorAll('.form-example:not([data-bound])')) {
    box.dataset.bound = ''
    const find = name => box.querySelector(name)
    const panel = find('dialog')
    const frame = find('iframe')
    const choice = find('select')
    const picture = find('a')
    const toggle = find('.form-expand')
    const tip = find('.form-tip')
    const [less, more] = box.querySelectorAll('.form-zoom button')
    const original = frame.getAttribute('src')
    const initialRef = picture.getAttribute('href')
    const inlineScale = () => box.closest('.portal-demo') ? 80 : 100
    let zoom = inlineScale()
    let height = Number(frame.height)
    const name = () => choice?.value.endsWith('-kd') ? frame.dataset.key + '-kd' : frame.dataset.key
    const full = () => panel.matches(':modal')
    const send = options => frame.contentWindow.postMessage({ source: 'manual', ...options }, '*')

    const updateTheme = () => send({ slate: document.body.dataset.mdColorScheme === 'slate' })
    new MutationObserver(updateTheme).observe(document.body, { attributeFilter: ['data-md-color-scheme'] })

    function resize() {
      frame.style.height = full() ? '' : height + 'px'
    }

    function scale(value) {
      zoom = Math.min(175, Math.max(50, value))
      less.disabled = zoom === 50
      more.disabled = zoom === 175
      find('output').value = zoom + '%'
      send({ zoom, full: full() })
    }

    function expand(open) {
      if (open) {
        box.style.minHeight = box.offsetHeight + 'px'
        panel.close()
        panel.showModal()
      } else {
        panel.close()
        panel.show()
        box.style.minHeight = ''
      }
      toggle.textContent = open ? 'Закрыть' : 'Увеличить'
      toggle.title = open ? 'Вернуться к тексту статьи без сброса формы' : 'Открыть форму с управлением масштабом'
      scale(!open ? inlineScale() : window.innerWidth > 1300 && !['registration', 'batch', 'admin'].includes(frame.dataset.key) ? 125 : 100)
      resize()
      toggle.focus({ preventScroll: true })
    }

    function reset() {
      tip.textContent = ''
      picture.href = initialRef
      frame.src = choice ? frame.dataset.root + name() + '.html' + (choice.value === 'queue-empty' ? '?empty' : '') : original
    }

    function anchor() {
      if (!choice || !['producer', 'consumer'].includes(frame.dataset.key)) return
      const hash = location.hash
      if (hash === '#dopolnitelno') send({ tab: 2 })
      if (['#konvertatsiya-dannykh', '#proizvolnyy-obrabotchik'].includes(hash)) {
        const target = frame.dataset.key + (hash === '#konvertatsiya-dannykh' ? '-kd' : '')
        if (choice.value !== target) { choice.value = target; reset() }
        else send({ tab: 0 })
      }
    }
    let initial = true
    window.addEventListener('hashchange', anchor)
    choice?.addEventListener('change', reset)
    find('.form-reset').addEventListener('click', reset)
    more.addEventListener('click', () => scale(zoom + 25))
    less.addEventListener('click', () => scale(zoom - 25))
    toggle.addEventListener('click', () => expand(!full()))
    panel.addEventListener('cancel', event => {
      event.preventDefault()
      if (full()) expand(false)
    })
    frame.addEventListener('load', () => {
      scale(zoom)
      updateTheme()
      if (initial) { initial = false; anchor() }
    })
    updateTheme()
    window.addEventListener('message', event => {
      const data = event.data
      if (event.source !== frame.contentWindow || data?.source !== 'nakidka') return
      if (data.close && full()) expand(false)
      if (data.route && ['menu', 'admin'].includes(frame.dataset.key)) {
        // Макет передаёт только код команды. Адрес задаёт документация.
        const routes = {
          admin: 'configuration/#demo-admin', broker: 'configuration/brokers/#demo-broker',
          producer: 'configuration/producers/#demo-producer', consumer: 'configuration/consumers/#demo-consumer',
          queue: 'operations/monitoring/#demo-queue', incoming: 'operations/statuses/#demo-incoming',
          register: 'operations/registration/#selection', batch: 'operations/batch-registration/#types',
          threads: 'operations/performance/#measurements', positions: 'operations/monitoring/#what-to-monitor',
          hashes: 'configuration/producers/#idempotent-send',
        }
        if (typeof data.route === 'string' && Object.hasOwn(routes, data.route)) {
          if (full()) expand(false)
          location.assign(frame.dataset.root + '../../user/' + routes[data.route])
        }
      }
      if (typeof data.tip === 'string') tip.textContent = data.tip
      if (Number.isFinite(data.height)) {
        height = Math.min(940, Math.max(128, data.height))
        resize()
      }
      if (typeof data.ref === 'string' && /^(-[a-z]+)?$/.test(data.ref)) {
        const suffix = data.ref
        picture.href = frame.dataset.root + 'references/' + name() + suffix + '.png'
      }
    })
  }
})()
