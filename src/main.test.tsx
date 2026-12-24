const registerSW = vi.fn()
const render = vi.fn()
const createRoot = vi.fn(() => ({ render }))

vi.mock('virtual:pwa-register', () => ({ registerSW }))
vi.mock('react-dom/client', () => ({ createRoot }))

describe('entry point', () => {
  it('registers the service worker and renders the app into #root', async () => {
    document.body.innerHTML = '<div id="root"></div>'
    await import('./main')
    expect(registerSW).toHaveBeenCalledWith({ immediate: true })
    expect(createRoot).toHaveBeenCalledWith(document.querySelector('#root'))
    expect(render).toHaveBeenCalledTimes(1)
  })
})
