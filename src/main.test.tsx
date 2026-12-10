const registerSW = vi.fn()
const render = vi.fn()

vi.mock('virtual:pwa-register', () => ({ registerSW }))
vi.mock('react-dom/client', () => ({ createRoot: () => ({ render }) }))

describe('entry point', () => {
  it('registers the service worker and renders the app into #root', async () => {
    document.body.innerHTML = '<div id="root"></div>'
    await import('./main')
    expect(registerSW).toHaveBeenCalledWith({ immediate: true })
    expect(render).toHaveBeenCalledTimes(1)
  })
})
