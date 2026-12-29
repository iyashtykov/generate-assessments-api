// Examples for the assessments API: https://codio.github.io/client/codioIDE.guides.assessments.html
// Everything is inside one function, so nothing leaks into the global scope of the IDE.
(function (codioIDE) {
  const { guides, files } = codioIDE
  const { assessments, structure } = guides
  // Not all assessment types can be generated, see also assessments.ASSESSMENT_TYPES.
  const { GENERATE_ALLOWED_TYPES, ASSESSMENT_TYPES } = assessments

  const PANEL_ID = 'generate-assessments-api-example'
  const TYPE_NAMES = {
    [GENERATE_ALLOWED_TYPES.MULTIPLE_CHOICE]: 'Multiple choice',
    [GENERATE_ALLOWED_TYPES.FILL_IN_THE_BLANKS]: 'Fill in the blanks',
    [GENERATE_ALLOWED_TYPES.FREE_TEXT]: 'Free text',
    [GENERATE_ALLOWED_TYPES.PARSONS_PUZZLE]: 'Parsons puzzle',
    [GENERATE_ALLOWED_TYPES.STANDARD_CODE_TEST]: 'Standard code test'
  }

  // ---------- helpers ----------

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

  // add(), update() and delete() work only while the guide editor is open.
  // In a project without a guide openEditor() creates one with an empty page.
  const openGuideEditor = async () => {
    if (guides.isEditorOpen()) {
      return
    }
    // In preview openEditor() is not reliable: the editor can close at once or open next to the preview.
    // getGuidesPageInfo() may not answer while the preview is loading, so do not wait for it forever.
    const page = await Promise.race([guides.getGuidesPageInfo(), sleep(2000)])
    if (!page || page.name) {
      throw new Error('the guide is in preview, press Edit in the guide and try again')
    }
    guides.openEditor()
    for (let i = 0; i < 50; i++) {
      await sleep(200)
      if (guides.isEditorOpen() && (await isGuideLoaded())) {
        return
      }
    }
    throw new Error('the guide editor did not open')
  }

  // getStructure() throws "metadata not found" until the guide is opened for the first time.
  const isGuideLoaded = () => structure.getStructure().then(() => true, () => false)

  // Chapters, sections and pages are nested in `children`: make a flat list with the depth.
  const flatten = (items = [], depth = 0) =>
    items.flatMap((item) => [{ ...item, depth }, ...flatten(item.children, depth + 1)])

  const describe = ({ assessment, files: newFiles }) =>
    [
      `${assessment.source.name} (${assessment.taskId})`,
      assessment.source.instructions,
      ...newFiles.map(({ path, content }) => `--- ${path} ---\n${content}`)
    ].join('\n\n')

  // ---------- 1. generate: the page text and the files of the page are the context ----------

  // The files that the page opens, as [{ path, content }].
  const getPageFiles = async ({ actions }) => {
    const { FILE, HIGHLIGHT } = structure.ACTION_TYPE
    const paths = actions.filter(({ type }) => type === FILE || type === HIGHLIGHT).map(({ fileName }) => fileName)
    const contents = await Promise.allSettled([...new Set(paths)].map(async (path) => ({
      path,
      content: await files.getContent(path) // throws if the page opens a missing file
    })))
    return contents.filter(({ status }) => status === 'fulfilled').map(({ value }) => value)
  }

  // Returns { assessment, files }. Nothing is saved in the project yet.
  const generate = async (assessmentType) => {
    const { settings } = await structure.get(pageSelect.value)
    return assessments.generate({
      assessmentType,
      guidesContent: settings.content,
      filesList: await getPageFiles(settings),
      userIntro: promptInput.value
    })
  }

  // ---------- 2. save, then put the assessment on the page ----------

  // save() writes .guides/assessments/<taskId>.json and the generated files.
  // It overwrites a project file with the same path, so ask first.
  const save = async ({ assessment, files: newFiles }) => {
    for (const { path } of newFiles) {
      const exists = await files.getContent(path).then(() => true, () => false)
      if (exists && !window.confirm(`${path} already exists. Replace it with the generated file?`)) {
        throw new Error('cancelled, nothing is saved')
      }
    }
    await assessments.save(assessment, newFiles)
  }

  // Students see an assessment only when the page has a button for it.
  const addToPage = async (saved) => {
    const { settings } = await structure.get(pageSelect.value)
    const buttons = saved.map(({ assessment: { type, taskId } }) => {
      const text = type === ASSESSMENT_TYPES.FREE_TEXT ? 'Submit Answer!' : 'Check It!'
      return `{${text}|assessment}(${taskId})`
    })
    await structure.update(pageSelect.value, { content: [settings.content, ...buttons].join('\n\n') })
    guides.goToSection({ sectionId: pageSelect.value })
  }

  // ---------- 3. several requests at once ----------

  const generateAll = async () => {
    const types = Object.values(GENERATE_ALLOWED_TYPES)
    const results = await Promise.allSettled(types.map(generate))
    const generated = results.filter(({ status }) => status === 'fulfilled').map(({ value }) => value)
    for (const item of generated) {
      await save(item)
    }
    if (generated.length) {
      await addToPage(generated)
    }
    return results
      .map(({ value, reason }, i) => `${TYPE_NAMES[types[i]]}: ${value ? value.assessment.taskId : `Error: ${reason.message}`}`)
      .join('\n')
  }

  // ---------- 4. list, findIds: which assessments are on which page ----------

  const listAssessments = async () => {
    const pages = flatten((await structure.getStructure()).children).filter(({ pageId }) => pageId)
    const pagesById = {}
    for (const { id, title } of pages) {
      const { settings } = await structure.get(id)
      assessments.findIds(settings.content, 'markdown').forEach((taskId) => {
        pagesById[taskId] = [...(pagesById[taskId] || []), title]
      })
    }
    const all = await assessments.list()
    return (
      all
        .map(({ taskId, source }) => `${source.name}\n  ${taskId}\n  ${pagesById[taskId]?.join(', ') || 'not on a page'}`)
        .join('\n') || 'No assessments in the project'
    )
  }

  // ---------- panel: only the user interface, nothing about the API ----------

  // The panel lives in a shadow root, so the styles of the IDE and of the panel do not mix.
  const createPanel = (title, left) => {
    const host = document.createElement('div')
    host.id = PANEL_ID
    host.style = `position: fixed; left: ${left}px; bottom: 40px; z-index: 10000`
    const root = host.attachShadow({ mode: 'open' })
    root.innerHTML = `
      <style>
        section { width: 300px; background: #fff; color: #222; border: 1px solid #999; border-radius: 6px;
          font: 13px/1.4 sans-serif; box-shadow: 0 2px 10px rgba(0, 0, 0, .3) }
        header { display: flex; justify-content: space-between; padding: 6px 10px; background: #2b4a6f;
          color: #fff; border-radius: 5px; cursor: move; user-select: none }
        header button { width: auto; margin: 0; padding: 0 6px }
        main { padding: 8px 10px }
        main[hidden] { display: none }
        button, select, textarea { box-sizing: border-box; width: 100%; margin: 0 0 5px; font: inherit }
        button { padding: 3px 6px; cursor: pointer }
        pre { max-height: 180px; margin: 5px 0 0; padding: 6px; overflow: auto; background: #f3f3f3;
          font: 11px/1.4 monospace; white-space: pre-wrap; overflow-wrap: anywhere }
      </style>
      <section>
        <header><span></span><button type="button" aria-label="Collapse">–</button></header>
        <main><div></div><pre role="status">Ready</pre></main>
      </section>`
    const header = root.querySelector('header')
    const main = root.querySelector('main')
    const controls = root.querySelector('main div')
    const output = root.querySelector('pre')
    header.querySelector('span').textContent = title

    const toggle = header.querySelector('button')
    toggle.onclick = () => {
      main.hidden = !main.hidden
      toggle.textContent = main.hidden ? '+' : '–'
      toggle.setAttribute('aria-label', main.hidden ? 'Expand' : 'Collapse')
    }

    // Pointer capture keeps the drag alive when the pointer is over an iframe of the IDE.
    header.onpointerdown = (event) => {
      if (event.target === toggle) {
        return
      }
      const { left: x, top: y } = host.getBoundingClientRect()
      const [dx, dy] = [event.clientX - x, event.clientY - y]
      header.setPointerCapture(event.pointerId)
      header.onpointermove = (move) => {
        host.style.left = `${move.clientX - dx}px`
        host.style.top = `${move.clientY - dy}px`
        host.style.bottom = 'auto'
      }
      header.onpointerup = () => {
        header.onpointermove = null
      }
    }

    // Without this the IDE treats typing in the panel as its keyboard shortcuts.
    ;['keydown', 'keypress', 'keyup'].forEach((type) =>
      host.addEventListener(type, (event) => event.stopPropagation())
    )

    const print = (value) => {
      output.textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
    }

    // Runs a callback, prints what it returns or its error. One action at a time.
    const run = async (name, callback) => {
      const buttons = [...controls.querySelectorAll('button')]
      buttons.forEach((button) => (button.disabled = true))
      print(`${name}...`)
      try {
        const result = await callback()
        if (result !== undefined) {
          print(result)
        }
      } catch (error) {
        console.error(name, error)
        print(`Error: ${error?.message || error}`)
      } finally {
        buttons.forEach((button) => (button.disabled = false))
      }
    }

    const add = (tag, properties) => controls.appendChild(Object.assign(document.createElement(tag), properties))
    const addButton = (name, callback) =>
      add('button', { type: 'button', textContent: name, onclick: () => run(name, callback) })

    document.getElementById(PANEL_ID)?.remove()
    document.body.append(host)
    return { add, addButton, run }
  }

  const panel = createPanel('Generate assessments API', 340)
  let result = null // the last generated assessment that is not saved

  const refreshPages = async () => {
    const pages = flatten((await structure.getStructure()).children).filter(({ pageId }) => pageId)
    const selected = pageSelect.value
    pageSelect.replaceChildren(...pages.map(({ id, title }) => new Option(title, id)))
    pageSelect.value = pages.some(({ id }) => id === selected) ? selected : pages[0]?.id
    if (!pageSelect.value) {
      throw new Error('the guide has no pages')
    }
  }

  const addAction = (name, callback, { needsEditor = true } = {}) =>
    panel.addButton(name, async () => {
      if (needsEditor || !(await isGuideLoaded())) {
        await openGuideEditor()
      }
      await refreshPages()
      return callback()
    })

  const lastResult = () => {
    if (!result) {
      throw new Error('press Generate first')
    }
    return result
  }

  const pageSelect = panel.add('select', { ariaLabel: 'Page' })
  const typeSelect = panel.add('select', { ariaLabel: 'Assessment type' })
  typeSelect.append(...Object.values(GENERATE_ALLOWED_TYPES).map((type) => new Option(TYPE_NAMES[type] || type, type)))
  const promptInput = panel.add('textarea', {
    ariaLabel: 'Prompt',
    rows: 3,
    value: 'Check that the student understands the main idea of this page.'
  })

  addAction('Generate', async () => {
    result = await generate(typeSelect.value)
    console.log('generated', result) // the full JSON
    return describe(result)
  })
  addAction('Save and add to the page', async () => {
    const generated = lastResult()
    await save(generated)
    await addToPage([generated])
    result = null
    return `Saved and added: ${generated.assessment.taskId}`
  })
  addAction('Save and open in the editor', async () => {
    const generated = lastResult()
    await save(generated)
    result = null
    // The argument is an object with the `assessment` field, not the assessment itself.
    assessments.openEditor({ assessment: generated.assessment })
    return `Saved: ${generated.assessment.taskId}`
  })
  addAction('Generate all types and add to the page', generateAll)
  addAction('List assessments', listAssessments, { needsEditor: false })

  refreshPages().catch(() => {}) // no guide in the project yet
})(window.codioIDE)
