// Doorloopt de hele workflow in demo-modus op een iPhone-formaat:
// medewerker declareert → FC keurt goed/af → loonexport → AM keurt goed + doorbelasten → gefactureerd.
// Navigeert alleen via de knoppen, zodat dezelfde test werkt voor de gewone build en de artifact-build.
//
//   npm run build && npx vite preview --port 4173 &   npm run test:e2e
//   E2E_BASE=http://localhost:8000/demo.html E2E_ARTIFACT=1 npm run test:e2e   (artifact-build)
//
// Met E2E_ARTIFACT=1 wordt de downloads-functie van de Claude-viewer nagebootst.
const { chromium, devices } = require('playwright')
const fs = require('fs')
const path = require('path')

const OUT = process.env.E2E_OUT || require('os').tmpdir()
const BASE = process.env.E2E_BASE || 'http://localhost:4173/'
const ARTIFACT = !!process.env.E2E_ARTIFACT

// Kleine JPEG als "bon"
const jpg = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==',
  'base64',
)
const bon = path.join(OUT, 'bon.jpg')
fs.writeFileSync(bon, jpg)

;(async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 })
  if (ARTIFACT) {
    // Nabootsing van de viewer: alleen `downloads` is beschikbaar, opgeslagen bestanden komen in window.__saved
    await ctx.addInitScript(() => {
      window.__saved = []
      window.claude = {
        use: async (name) =>
          name === 'downloads'
            ? {
                save: async ({ filename, data }) => {
                  window.__saved.push({ filename, text: data.type.includes('csv') ? await data.text() : '', size: data.size })
                  return { status: 'saved' }
                },
              }
            : null,
      }
    })
  }
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  const external = []
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (!['localhost', '127.0.0.1'].includes(u.hostname) && !u.protocol.startsWith('data') && !u.protocol.startsWith('blob')) external.push(r.url())
  })
  const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` })
  const nav = (label) => page.locator('nav:visible').getByRole('link', { name: new RegExp(`^\\S*\\s*${label}`) }).first().click()
  const as = async (name) => {
    await page.getByRole('link', { name: 'Account' }).click()
    await page.getByRole('button', { name: new RegExp(name) }).click()
    await page.getByText('Mijn declaraties').waitFor()
  }

  await page.goto(BASE)
  await page.evaluate(() => localStorage.clear())
  await page.goto(BASE)
  await shot('01-login')
  await page.getByRole('button', { name: /Emma de Boer/ }).click()
  await page.getByText('Mijn declaraties').waitFor()
  await shot('02-mijn-declaraties')

  // Kilometers met project
  await page.getByRole('link', { name: /Nieuwe declaratie/ }).click()
  await page.getByRole('link', { name: /Kilometervergoeding/ }).click()
  await page.locator('input[placeholder="Straat, plaats"]').first().waitFor()
  const [from, to] = await page.locator('input[placeholder="Straat, plaats"]').all()
  // Startadres met één tik op het kantoor
  await page.getByRole('button', { name: /Start bij kantoor/ }).click()
  if ((await from.inputValue()) !== 'De Tienden 22, 5674 TB Nuenen') throw new Error('Kantooradres niet ingevuld')
  if ((await page.getByRole('button', { name: /Start bij kantoor/ }).getAttribute('aria-pressed')) !== 'true') throw new Error('Kantoorknop niet gemarkeerd')
  await to.fill('Zwolle')
  await page.getByRole('button', { name: 'Stationsplein 10, Zwolle' }).click()
  await page.getByText(/Kortste route:/).waitFor()
  await page.getByText('Retour (heen en terug)').click()
  await page.getByPlaceholder(/Doel van de rit/).fill('Klantbezoek Zwolle')
  await page.getByText('Kosten gemaakt voor een project').click()
  await page.getByPlaceholder(/Zoek op projectnummer/).fill('014')
  await page.getByRole('button', { name: /P-2026-014/ }).click()
  if (!(await page.locator('select').inputValue())) throw new Error('Accountmanager niet automatisch gekozen')
  await shot('03-kilometers')
  const kmText = await page.locator('text=Kortste route:').innerText()
  await page.getByRole('button', { name: 'Indienen' }).click()
  await page.getByText('Geschiedenis').waitFor()

  // Maaltijd: eerst zonder bon (moet geweigerd worden), dan met bon
  await nav('Declaraties')
  await page.getByRole('link', { name: /Nieuwe declaratie/ }).click()
  await page.getByRole('link', { name: /Maaltijdvergoeding/ }).click()
  await page.locator('input[type=number]').fill('23.40')
  await page.getByPlaceholder(/Waarvoor/).fill('Diner na avondsessie')
  await page.getByRole('button', { name: 'Indienen' }).click()
  await page.getByText('Voeg een foto van het bonnetje toe').waitFor()
  await page.locator('input[type=file]').setInputFiles(bon)
  await page.locator('img[alt=Bon]').first().waitFor()
  await page.getByRole('button', { name: 'Indienen' }).click()
  await page.getByText('Geschiedenis').waitFor()

  // Concept verwijderen via de bevestiging in de pagina
  await nav('Declaraties')
  await page.getByRole('link', { name: /Nieuwe declaratie/ }).click()
  await page.getByRole('link', { name: /Intermediaire kosten/ }).click()
  await page.getByPlaceholder(/Waarvoor/).fill('Tijdelijk concept')
  await page.getByRole('button', { name: 'Opslaan als concept' }).click()
  await page.getByText('Mijn declaraties').waitFor()
  await page.getByText('Tijdelijk concept').click()
  await page.getByRole('link', { name: 'Aanpassen' }).click()
  await page.getByRole('button', { name: 'Verwijderen' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Verwijderen' }).click()
  await page.getByText('Mijn declaraties').waitFor()
  await page.getByText('Tijdelijk concept').waitFor({ state: 'detached', timeout: 5000 })

  // Financial controller
  await as('Fien Visser')
  await nav('Beoordelen')
  await page.getByText('Alles selecteren').waitFor()
  await shot('04-fc-beoordelen')
  const count = await page.locator('input[aria-label=Selecteren]').count()
  await page.getByText('Diner na avondsessie').click()
  await page.getByRole('button', { name: 'Afkeuren' }).first().click()
  await page.getByRole('dialog').locator('textarea').fill('Graag bon met btw-specificatie')
  await page.getByRole('dialog').getByRole('button', { name: 'Afkeuren' }).click()
  await page.getByText('Alles selecteren').click()
  await page.getByRole('button', { name: /^Goedkeuren \(/ }).click()
  await page.getByText(/geen declaraties om te beoordelen/).waitFor()

  await nav('Loon')
  await page.getByText('Totaal uit te betalen').waitFor()
  await page.getByText('Emma de Boer').first().waitFor()
  await shot('05-loonadministratie')
  let csv
  if (ARTIFACT) {
    if (await page.getByRole('button', { name: /PDF/ }).count()) throw new Error('Printknop hoort niet in de artifact-versie')
    await page.getByRole('button', { name: 'CSV voor Loket' }).click()
    await page.getByRole('button', { name: 'Excel' }).click()
    await page.waitForFunction(() => window.__saved.length === 2)
    const saved = await page.evaluate(() => window.__saved)
    csv = saved.find((s) => s.filename.endsWith('.csv')).text
    const xlsx = saved.find((s) => s.filename.endsWith('.xlsx'))
    if (!xlsx || xlsx.size < 5000) throw new Error('Excel niet aangeboden')
  } else {
    const dl = page.waitForEvent('download')
    await page.getByRole('button', { name: 'CSV voor Loket' }).click()
    await (await dl).saveAs(path.join(OUT, 'loket.csv'))
    csv = fs.readFileSync(path.join(OUT, 'loket.csv'), 'utf8')
    const dl2 = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Excel' }).click()
    await (await dl2).saveAs(path.join(OUT, 'loon.xlsx'))
  }
  // Maand afsluiten via bevestiging en weer heropenen
  await page.getByRole('button', { name: 'Maand afsluiten' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Maand afsluiten' }).click()
  await page.getByText('Afgesloten').waitFor()
  await page.getByRole('button', { name: 'Heropenen' }).click()
  await page.getByText('Open', { exact: true }).waitFor()

  // Accountmanager
  await as('Arie Jansen')
  await nav('Projectkosten')
  await page.getByText('P-2026-014').first().waitFor()
  await shot('06-am-beoordelen')
  await page.locator('input[aria-label="Project selecteren"]').first().check()
  await page.getByRole('button', { name: /Akkoord · doorbelasten/ }).last().click()
  await page.waitForTimeout(400)

  await nav('Facturatie')
  await page.getByPlaceholder(/Zoek op projectnummer/).fill('014')
  await page.getByRole('button', { name: /P-2026-014/ }).click()
  await page.getByText('Door te belasten').waitFor()
  await shot('07-facturatie')
  await page.getByRole('button', { name: /markeren als gefactureerd/ }).click()
  await page.getByRole('dialog').locator('input').fill('F2026-0101')
  await page.getByRole('button', { name: 'Bevestigen' }).click()
  await page.getByText('Gefactureerd aan klant').first().waitFor()

  // Medewerker ziet de afkeuring
  await as('Emma de Boer')
  await page.getByRole('button', { name: 'Actie nodig' }).click()
  await page.getByText('Diner na avondsessie').waitFor()
  await shot('08-emma-actie-nodig')

  if (errors.length) throw new Error('Fouten in de browser: ' + errors.join('; '))
  if (ARTIFACT && external.length) throw new Error('Externe verzoeken: ' + external.join(', '))
  if (!csv.includes('Emma de Boer;;Kilometervergoeding')) throw new Error('Loket-CSV mist regels')
  console.log('E2E geslaagd', { count, kmText, artifact: ARTIFACT })
  await browser.close()
})().catch((e) => {
  console.error('FOUT', e)
  process.exit(1)
})
