// npm run test:detail → the text rules of the detail pages (step 1.6), with the fixtures' items.
import { readFileSync } from 'node:fs'
import { answerText, commentLeft, duration, mapsUrl, postWhen, recordingWhen, whatsappText } from '../src/lib/detail.js'
import { checkSuggestion, linkSource, normalizeLink, noteExtra, noteLeft, sentLabel } from '../src/lib/suggest.js'
import { canReschedule, checkRequest, optionsToSend, requestWhen, serverError, textLeft, todaySp } from '../src/lib/requests.js'
import { cleanOptions, optionsShort, suggestionTitle } from './fixtures-data.mjs'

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

// 2.3 suggestions
const sg = JSON.parse(readFileSync(new URL('../src/fixtures/suggestions.json', import.meta.url), 'utf8')).items
const S = (n) => sg.find((x) => x.id.endsWith(n))
eq(normalizeLink('  instagram.com/reel/abc  '), 'https://instagram.com/reel/abc', 'link colado sem https → https://')
eq(normalizeLink('https://www.tiktok.com/@x'), 'https://www.tiktok.com/@x', 'link com https fica igual')
eq(normalizeLink('javascript:alert(1)'), 'javascript:alert(1)', 'javascript: não vira https')
eq(linkSource('https://www.instagram.com/reel/x/'), 'Instagram', 'fonte: Instagram')
eq(linkSource('https://vm.tiktok.com/x'), 'TikTok', 'fonte: TikTok (subdomínio)')
eq(linkSource('https://youtu.be/x'), 'YouTube', 'fonte: youtu.be → YouTube')
eq(linkSource('https://pin.it/x'), 'Pinterest', 'fonte: pin.it → Pinterest')
eq(linkSource('https://drive.google.com/file/d/x'), 'Google Drive', 'fonte: Google Drive')
eq(linkSource('https://instagram.com.evil.com/x'), null, 'instagram.com.evil.com → recusado')
eq(linkSource('https://evil.com\\.instagram.com/x'), null, 'barra invertida → recusado')
eq(linkSource('https://instagram.com:8443/x'), null, 'porta → recusado')
eq(linkSource('javascript:alert(1)'), null, 'javascript: → recusado')
eq(checkSuggestion({ type: null, link: '', note: '' })?.field, 'type', 'sem tipo → erro no tipo')
eq(checkSuggestion({ type: 'reel', link: ' ', note: '  ' })?.message, 'Cole um link ou escreva sua ideia.', 'sem link e sem ideia')
eq(checkSuggestion({ type: 'reel', link: 'evil.com/x', note: '' })?.field, 'link', 'link de outro site → erro no link')
eq(checkSuggestion({ type: 'ideia', link: '', note: 'a'.repeat(1001) })?.field, 'note', '1001 letras → erro no texto')
eq(checkSuggestion({ type: 'reel', link: 'instagram.com/p/x', note: '' }), null, 'só link (sem https) → ok')
eq(checkSuggestion({ type: 'ideia', link: '', note: 'só a ideia' }), null, 'só ideia → ok')
eq(noteLeft('😀'.repeat(1000)), 0, 'contador da ideia conta emoji como 1')
eq(noteExtra(S('5102')), 'Com aquela música calma do último reel.', 'cartão: título = 1ª linha → mostra só o resto')
eq(noteExtra(S('5103')), null, 'cartão: nota = título → nada repetido')
eq(noteExtra(S('5101')), null, 'cartão: sem nota → nada')
eq(noteExtra({ title: 'Reel da costura', note: 'gostei disso' }), 'gostei disso', 'título renomeado pelo Bruno → nota inteira')
eq(noteExtra({ title: 'a'.repeat(79) + '…', note: 'a'.repeat(100) }), 'a'.repeat(100), 'título cortado → nota inteira')
eq(sentLabel('2026-12-08T09:40:00-03:00', 2026), 'Enviada em 08/12', '"Enviada em 08/12"')
eq(sentLabel('2025-11-20T18:30:00-03:00', 2026), 'Enviada em 20/11/2025', 'outro ano → com o ano')
// The title rule is shared with the PHP (suggestions.php); tools/test_suggest.py checks the PHP side with the same cases.
eq(suggestionTitle('\n  Vídeo  mostrando   a costura\ncom música', null), 'Vídeo mostrando a costura', 'título: 1ª linha, espaços juntados')
eq(suggestionTitle(null, 'https://vm.tiktok.com/x'), 'Link do TikTok', 'título: só link → "Link do TikTok"')
eq(suggestionTitle(null, 'https://drive.google.com/file/d/x'), 'Arquivo do Google Drive', 'título: Drive')
eq(suggestionTitle('😀'.repeat(1000), null), '😀'.repeat(79) + '…', 'título: 79 letras + …')
const longa = 'Uma ideia bem comprida '.repeat(6).trim()
eq(suggestionTitle(longa, null), longa.slice(0, 79).trimEnd() + '…', 'título: corte sem espaço antes do …')

// 2.4 recording requests (the server checks the same rules: tools/test_requests.py)
const at = (iso) => new Date(iso).getTime()
eq(todaySp(at('2026-12-09T02:30:00Z')), '2026-12-08', 'hoje em São Paulo: 02:30 UTC ainda é o dia anterior')
eq(todaySp(at('2026-12-09T03:00:00Z')), '2026-12-09', 'hoje em São Paulo: 03:00 UTC = meia-noite')
const conf = { status: 'confirmada', start: '2026-12-09T14:00:00-03:00', allDay: false }
eq(canReschedule(conf, at('2026-12-09T13:59:00-03:00')), true, 'remarcar: confirmada, 1 min antes → pode')
eq(canReschedule(conf, at('2026-12-09T14:00:00-03:00')), false, 'remarcar: já começou → não pode')
eq(canReschedule({ ...conf, status: 'a_confirmar' }, at('2026-12-08T10:00:00-03:00')), true, 'remarcar: a confirmar → pode')
eq(canReschedule({ ...conf, status: 'pedido_remarcacao' }, at('2026-12-08T10:00:00-03:00')), false, 'remarcar: já pedida → não')
eq(canReschedule({ ...conf, status: 'solicitada_cliente', start: null }, at('2026-12-08T10:00:00-03:00')), false, 'remarcar: pedido sem data → não')
eq(canReschedule({ ...conf, status: null }, at('2026-12-08T10:00:00-03:00')), false, 'remarcar: sem status → não')
const diaTodo = { status: 'confirmada', start: '2026-12-15', allDay: true }
eq(canReschedule(diaTodo, at('2026-12-15T23:00:00-03:00')), true, 'remarcar: dia inteiro, no próprio dia → ainda pode (como o PHP)')
eq(canReschedule(diaTodo, at('2026-12-16T00:00:00-03:00')), false, 'remarcar: dia inteiro, no dia seguinte → não')
const vazio = 'Conte o motivo.'
const opt = (date, period = null) => ({ date, period })
eq(checkRequest({ text: '  ', options: [opt('2026-12-10')], today: '2026-12-08', emptyText: vazio })?.message, vazio, 'pedido: sem texto → a pergunta do formulário')
eq(checkRequest({ text: 'a'.repeat(1001), options: [opt('2026-12-10')], today: '2026-12-08', emptyText: vazio })?.field, 'text', 'pedido: 1001 letras → texto')
eq(checkRequest({ text: '😀'.repeat(1000), options: [opt('2026-12-10')], today: '2026-12-08', emptyText: vazio }), null, 'pedido: 1000 emojis = 1000 letras → ok')
eq(checkRequest({ text: 'x', options: [opt('')], today: '2026-12-08', emptyText: vazio })?.message, 'Escolha pelo menos uma data.', 'pedido: nenhuma data')
eq(checkRequest({ text: 'x', options: [opt('2026-12-07')], today: '2026-12-08', emptyText: vazio })?.field, 'date', 'pedido: ontem → recusado')
eq(checkRequest({ text: 'x', options: [opt('2027-12-10')], today: '2026-12-08', emptyText: vazio })?.field, 'date', 'pedido: 367 dias → recusado')
eq(checkRequest({ text: 'x', options: [opt('2026-12-08'), opt('2027-12-09')], today: '2026-12-08', emptyText: vazio }), null, 'pedido: hoje e 366 dias → ok')
eq(JSON.stringify(optionsToSend([opt('2026-12-10', 'tarde'), opt(''), opt('2026-12-10', 'tarde'), opt('2026-12-10')])),
  JSON.stringify([opt('2026-12-10', 'tarde'), opt('2026-12-10')]), 'enviar: sem as vazias, repetida 1 vez, mesmo dia com outro horário fica')
eq(textLeft('  abc  '), 997, 'letras restantes contam depois de tirar os espaços')
eq(serverError({ code: 'entrada_invalida', field: 'date' }, vazio).field, 'date', 'erro 422 date → nas datas')
eq(serverError({ code: 'entrada_invalida', field: 'text' }, vazio).message, 'Conte o motivo (até 1000 letras).', 'erro 422 text → no texto, com o limite')
eq(serverError({ code: 'sem_permissao', message: 'x' }, vazio).field, 'form', 'erro 403 → aviso geral')
eq(requestWhen({ start: '2026-12-17T09:00:00-03:00', allDay: false }), 'Data marcada: quinta, 17 de dezembro · 09:00', 'pendente com data')
eq(requestWhen({ start: '2026-12-15', allDay: true }), 'Data marcada: terça, 15 de dezembro · dia todo', 'pendente dia inteiro')
eq(requestWhen({ start: null, allDay: false }), 'Ainda sem data: o Bruno vai confirmar', 'pendente sem data')
// The title of a new request is shared with the PHP (lib/requests.php painel_options_short)
eq(optionsShort([opt('2026-12-18', 'tarde'), opt('2026-12-21')]), 'sex 18/12 (tarde) ou seg 21/12', 'título: 2 datas')
eq(optionsShort([opt('2026-12-19', 'noite')]), 'sáb 19/12 (noite)', 'título: sábado (acento)')
eq(JSON.stringify(cleanOptions([{ date: '2026-12-10', period: '' }, { date: '2026-12-10' }], '2026-12-08')), JSON.stringify([opt('2026-12-10')]),
  'servidor (mock): período "" = qualquer horário, repetida 1 vez')
eq(cleanOptions([{ date: '2027-02-29' }], '2026-12-08'), false, 'servidor (mock): 29/02 de ano não bissexto → recusado')
eq(cleanOptions([{ date: '2026-12-10', period: 'toString' }], '2026-12-08'), false, 'servidor (mock): período que não existe → recusado')

console.log(fails ? `\n${fails} falha(s).` : '\n✓ Textos dos detalhes ok.')
process.exit(fails ? 1 : 0)
