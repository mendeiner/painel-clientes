// npm run test:detail → the text rules of the detail pages (step 1.6), with the fixtures' items.
import { readFileSync } from 'node:fs'
import { answerText, commentLeft, duration, mapsUrl, postWhen, recordingWhen, whatsappText } from '../src/lib/detail.js'

let fails = 0
const eq = (got, want, name) => {
  const ok = got === want
  if (!ok) fails++
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${ok ? '' : `\n      veio:     ${JSON.stringify(got)}\n      esperado: ${JSON.stringify(want)}`}`)
}
const fx = (id) => JSON.parse(readFileSync(new URL(`../src/fixtures/item/${id.padStart(32, '0')}.json`, import.meta.url), 'utf8')).item

const paraAprovar = fx('a102')
const gravSemana = fx('c101')
const virada = fx('c102')
const soDia = fx('a104')

eq(duration(180), '3 h', 'duração 180 → "3 h"')
eq(duration(90), '1 h 30 min', 'duração 90 → "1 h 30 min"')
eq(duration(45), '45 min', 'duração 45 → "45 min"')
eq(postWhen(paraAprovar), 'Sexta, 11 de dezembro · 12:00', 'post com hora')
eq(postWhen(soDia), `${postWhen(soDia).split(' · ')[0]} · horário a definir`, 'post sem hora → "horário a definir"')
eq(soDia.allDay, true, '(a104 é mesmo o post sem hora)')
eq(recordingWhen(gravSemana), 'Quarta, 9 de dezembro · 14:00–17:00', 'gravação no mesmo dia')
eq(recordingWhen(virada), 'Sexta, 11 de dezembro, 22:00 → sábado, 12 de dezembro, 01:00', 'gravação que vira o dia')
eq(recordingWhen({ ...gravSemana, end: null }), 'Quarta, 9 de dezembro · 14:00', 'gravação sem fim')
eq(recordingWhen({ ...gravSemana, allDay: true, start: '2026-12-09', end: null }), 'Quarta, 9 de dezembro · dia todo', 'gravação dia todo')
eq(whatsappText(paraAprovar), 'Oi Bruno, sobre Teste: para aprovar (11/12): ', 'texto do WhatsApp')
eq(mapsUrl('Rua Exemplo, 123 - Centro'), 'https://www.google.com/maps/search/?api=1&query=Rua%20Exemplo%2C%20123%20-%20Centro', 'link do Google Maps')

// 2.2 approvals
const aprovado = fx('a107')
const ajuste = fx('a108')
eq(aprovado.status, 'aprovado', '(a107 é o post aprovado)')
eq(answerText(aprovado.status, aprovado.answer), 'Você aprovou em 08/12 às 09:12', 'resposta: aprovado com hora')
eq(answerText(ajuste.status, ajuste.answer), 'Você pediu ajuste em 08/12 às 09:30', 'resposta: ajuste com hora')
eq(ajuste.answer.comment, 'Trocar a música do começo, por favor.', 'ajuste traz o comentário')
eq(answerText('aprovado', { comment: null, at: null }), 'Você aprovou', 'resposta sem hora')
eq(paraAprovar.answer, null, 'post ainda para aprovar → answer null')
eq(commentLeft('  ' + 'a'.repeat(998) + '  '), 2, 'contador ignora espaços nas pontas')
eq(commentLeft('😀'.repeat(1000)), 0, 'contador conta emoji como 1 (igual ao mb_strlen do PHP)')

console.log(fails ? `\n${fails} falha(s).` : '\n✓ Textos dos detalhes ok.')
process.exit(fails ? 1 : 0)
