// Doorloopt de hele workflow in demo-modus op een iPhone-formaat:
// medewerker declareert → FC keurt goed/af → loonexport → AM keurt goed + doorbelasten → gefactureerd.
// Gebruik: npm run build && npx vite preview --port 4173 & npm run test:e2e
const { chromium, devices } = require('playwright');
const fs = require('fs');
const OUT = process.env.E2E_OUT || require('os').tmpdir();
const BASE = process.env.E2E_BASE || 'http://localhost:4173';
// Kleine JPEG als "bon"
const jpg = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==', 'base64');
fs.writeFileSync(OUT + '/bon.jpg', jpg);

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png`, fullPage: true });
  const as = async (name) => {
    await page.goto(BASE + '/account');
    await page.getByRole('button', { name: new RegExp(name) }).click();
    await page.waitForURL(BASE + '/');
  };

  await page.goto(BASE);
  await page.evaluate(() => localStorage.clear());
  await page.goto(BASE);
  await shot('01-login');
  await page.getByRole('button', { name: /Emma de Boer/ }).click();
  await page.getByText('Mijn declaraties').waitFor();
  await shot('02-mijn-declaraties');

  // Kilometers
  await page.getByRole('link', { name: /Nieuwe declaratie/ }).click();
  await shot('03-kies-soort');
  await page.getByRole('link', { name: /Kilometervergoeding/ }).click();
  await page.locator('input[placeholder="Straat, plaats"]').first().waitFor();
  const [from, to] = await page.locator('input[placeholder="Straat, plaats"]').all();
  await from.fill('Jaarbeurs');
  await page.getByRole('button', { name: 'Jaarbeursplein 6, Utrecht' }).click();
  await to.fill('Zwolle');
  await page.getByRole('button', { name: 'Stationsplein 10, Zwolle' }).click();
  await page.getByText(/Kortste route:/).waitFor();
  await page.getByText('Retour (heen en terug)').click();
  await page.getByPlaceholder(/Doel van de rit/).fill('Klantbezoek Zwolle');
  await page.getByText('Kosten gemaakt voor een project').click();
  await page.getByPlaceholder(/Zoek op projectnummer/).fill('014');
  await page.getByRole('button', { name: /P-2026-014/ }).click();
  const amSel = await page.locator('select').inputValue();
  if (!amSel) throw new Error('AM niet automatisch gekozen');
  await shot('04-kilometers');
  const kmText = await page.locator('text=Kortste route:').innerText();
  await page.getByRole('button', { name: 'Indienen' }).click();
  await page.waitForURL(/\/declaratie\/[^/]+$/);
  await page.getByText('Ingediend', { exact: true }).first().waitFor();
  await shot('05-km-ingediend');

  // Maaltijd zonder bon -> fout, dan met bon
  await page.goto(BASE + '/nieuw/maaltijd');
  await page.locator('input[type=number]').fill('23.40');
  await page.getByPlaceholder(/Waarvoor/).fill('Diner na avondsessie');
  await page.getByRole('button', { name: 'Indienen' }).click();

  await page.getByText('Voeg een foto van het bonnetje toe').waitFor();
  await page.locator('input[type=file]').setInputFiles(OUT + '/bon.jpg');
  await page.locator('img[alt=Bon]').first().waitFor();
  await shot('06-maaltijd-met-bon');
  await page.getByRole('button', { name: 'Indienen' }).click();
  await page.waitForURL(/\/declaratie\/[^/]+$/);

  // FC
  await as('Fien Visser');
  await page.goto(BASE + '/beoordelen');
  await page.getByText('Alles selecteren').waitFor();
  await shot('07-fc-beoordelen');
  const count = await page.locator('input[aria-label=Selecteren]').count();
  // Afkeuren van één met reden
  await page.getByText('Diner na avondsessie').click();
  await page.getByRole('button', { name: 'Afkeuren' }).first().click();
  await page.getByRole('dialog').locator('textarea').fill('Graag bon met btw-specificatie');
  await page.getByRole('dialog').getByRole('button', { name: 'Afkeuren' }).click();
  await page.getByText('Alles selecteren').click();
  await page.getByRole('button', { name: /^Goedkeuren \(/ }).click();
  await page.getByText(/geen declaraties om te beoordelen/).waitFor();

  await page.goto(BASE + '/loonadministratie');
  await page.getByText('Totaal uit te betalen').waitFor();
  await shot('08-loonadministratie');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'CSV voor Loket' }).click();
  const csvPath = OUT + '/loket.csv';
  await (await dl).saveAs(csvPath);
  const dl2 = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Excel' }).click();
  await (await dl2).saveAs(OUT + '/loon.xlsx');

  // AM
  await as('Arie Jansen');
  await page.goto(BASE + '/accountmanager');
  await page.getByText('P-2026-014').first().waitFor();
  await shot('09-am-beoordelen');
  await page.locator('input[aria-label="Project selecteren"]').first().check();
  await page.getByRole('button', { name: /Akkoord · doorbelasten/ }).last().click();
  await page.waitForTimeout(400);

  await page.goto(BASE + '/projecten');
  await page.getByPlaceholder(/Zoek op projectnummer/).fill('014');
  await page.getByRole('button', { name: /P-2026-014/ }).click();
  await page.getByText('Door te belasten').waitFor();
  await shot('10-facturatie');
  await page.getByRole('button', { name: /markeren als gefactureerd/ }).click();
  await page.getByRole('dialog').locator('input').fill('F2026-0101');
  await page.getByRole('button', { name: 'Bevestigen' }).click();
  await page.getByText('Gefactureerd aan klant').first().waitFor();

  // Emma ziet afkeuring
  await as('Emma de Boer');
  await page.getByRole('button', { name: 'Actie nodig' }).click();
  await shot('11-emma-actie-nodig');

  // Desktop-weergave beheer
  await as('Fien Visser');
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(BASE + '/beheer');
  await page.getByRole('button', { name: 'instellingen' }).click();
  await shot('12-beheer-instellingen');

  if (errors.length) throw new Error('Fouten in de browser: ' + errors.join('; '));
  if (!fs.readFileSync(csvPath, 'utf8').includes('Emma de Boer;;Kilometervergoeding')) throw new Error('Loket-CSV mist regels');
  console.log('E2E geslaagd', { count, kmText });
  await browser.close();
})().catch((e) => { console.error('FOUT', e); process.exit(1); });
