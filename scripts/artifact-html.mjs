// Zet de enkel-bestand-build (dist-artifact/index.html) om naar een artifact-pagina:
// de publicatie voegt zelf doctype/html/head/body toe, dus die halen we eruit.
import { readFileSync, writeFileSync } from 'node:fs'

const [input = 'dist-artifact/index.html', output = 'dist-artifact/declaraties-demo.html'] = process.argv.slice(2)
const html = readFileSync(input, 'utf8')

const rootIdx = html.lastIndexOf('<div id="root">')
const bodyOpen = html.lastIndexOf('<body', rootIdx)
const headClose = html.lastIndexOf('</head>', bodyOpen)
const headOpen = html.indexOf('<head>')
const bodyEnd = html.lastIndexOf('</body>')
if ([rootIdx, bodyOpen, headClose, headOpen, bodyEnd].some((i) => i < 0)) throw new Error('Onverwachte opbouw van index.html')

let head = html.slice(headOpen + '<head>'.length, headClose)
// Alles vóór de eerste script/style (meta, link, titel) vervalt; de pagina krijgt een eigen titel.
const firstCode = Math.min(...['<script', '<style'].map((t) => head.indexOf(t)).filter((i) => i >= 0))
head = head.slice(firstCode)

const body = html.slice(html.indexOf('>', bodyOpen) + 1, bodyEnd).trim()
// Gebundelde bibliotheken bevatten het teken U+FFFD letterlijk in tekstwaarden; de publicatie
// weigert dat teken, dus schrijven we het als de gelijkwaardige JavaScript-escape.
const code = head.trim().replaceAll('\uFFFD', '\\uFFFD')
const page = `<title>Declaraties demo</title>\n${code}\n${body}\n`
writeFileSync(output, page)
console.log(`${output}: ${(page.length / 1024 / 1024).toFixed(2)} MB`)
