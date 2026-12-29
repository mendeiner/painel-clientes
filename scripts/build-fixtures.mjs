// npm run fixtures → (re)writes src/fixtures/** from scripts/fixtures-data.mjs.
// The fixtures are the reference output the PHP must match (step 1.4).
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MOCK_VAPID_PUBLIC, buildAdmin, buildAdminAnswer, buildAdminClients, buildAdminBoard, buildAdminHoje, buildAdminItem, buildAdminPause, buildAdminStatus, buildAdminDatas, buildAdminData, buildAdminDatasSalvar, buildAdminTarefas, buildAdminDesempenho, buildAdminTarefa, buildAdminRetomar, buildAdminMeta, buildAdminCalendario, buildAdminPlanejamento, buildAdminPlano, buildAdminMemes, buildAdminMemesBuscar, buildAdminMemeVoto, buildAdminPesquisa, buildAdminPesquisaBuscar, buildAdminPautaVoto, buildAdminFluxos, buildAdminReceitas, buildAdminReceita, buildAdminNumeros, buildResultados, NUMEROS,
  CLIENTS, POSTS, RECORDINGS, ERRORS, MOCK_ICS_TOKEN,
  buildWeek, buildMonth, buildItem, buildSession, buildIcs, buildApprove, buildSuggestions, buildSuggest,
  buildRequests, buildRequest, buildReschedule, buildBoard, buildAvisos,
} from './fixtures-data.mjs'
import { buildAdminGravar, buildAdminItemFull } from './gravar-data.mjs'
import { VIDEOS, buildAdminBanco, buildAdminIdeias, buildAdminIdeiasWrite } from './ideias-data.mjs'
import { buildAdminCliente } from './cliente-data.mjs'
import { buildAdminNovo, buildAdminRevisao, buildCombinar, buildCombinarResposta } from './combinar-data.mjs'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'fixtures')
const T = CLIENTS.find((c) => c.name === 'Teste').id
const TB = CLIENTS.find((c) => c.name === 'Teste B').id

// Files are overwritten in place and stale ones removed at the end. Deleting the whole folder
// fails on Windows while a dev server is watching it (folders get stuck "delete pending").
const files = []
function write(rel, data) {
  const p = join(OUT, rel)
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, typeof data === 'string' ? data : JSON.stringify(data, null, 2) + '\n')
  files.push(rel)
}

write('session.json', buildSession(T))
write('logout.json', { ok: true })

// Teste: the test week, the old post's week, next month's week
for (const w of ['2026-12-07', '2026-12-14', '2026-06-08', '2027-01-11']) write(`week/${w}.json`, buildWeek(T, w))
for (const m of ['2026-12', '2026-06', '2027-01']) write(`month/${m}.json`, buildMonth(T, m))

// Every Teste item that is visible (the original set; the heavy-day items are covered by the week). A recording
// request with no date yet (2.4) has no detail page.
for (const x of [...POSTS, ...RECORDINGS].filter((x) => x.client === T && (x.date || x.start) && !x.title.includes(' do dia') && !x.title.endsWith(': stories')))
  write(`item/${x.id}.json`, buildItem(T, x.id))
// One item of another brand of the same account (Teste Loja: post do dia) is visible to Teste, and one stories row
write(`item/${POSTS.find((p) => p.title === 'Teste Loja: stories').id}.json`, buildItem(T, POSTS.find((p) => p.title === 'Teste Loja: stories').id))
write(`item/${POSTS.find((p) => p.title === 'Teste Loja: post do dia').id}.json`, buildItem(T, POSTS.find((p) => p.title === 'Teste Loja: post do dia').id))

// Teste B (isolation): its week only shows its own post
write('teste-b/session.json', buildSession(TB))
write('teste-b/week/2026-12-07.json', buildWeek(TB, '2026-12-07'))

// Teste Café has its own login too: it sees only itself
const CAFE = CLIENTS.find((c) => c.name === 'Teste Café')
write('teste-cafe/session.json', buildSession(CAFE.id))
write('teste-cafe/week/2026-12-07.json', buildWeek(CAFE.id, '2026-12-07'))

for (const [k, v] of Object.entries(ERRORS)) write(`errors/${k}.json`, v)
// 2.2 approve.php answers (on copies: POSTS is not changed)
const pid = (title) => POSTS.find((p) => p.title === title).id
write('approve/ok-aprovar.json', buildApprove(T, pid('Teste: para aprovar'), 'aprovar', ''))
write('approve/ok-ajuste.json', buildApprove(T, pid('Teste: para aprovar'), 'ajuste', 'Pode cortar os 2 primeiros segundos?'))
write('approve/ja-respondido.json', buildApprove(T, pid('Teste: aprovado'), 'aprovar', ''))
write('approve/prazo-encerrado.json', buildApprove(T, pid('Teste: aprovado'), 'desfazer', ''))
write('approve/fora-de-aprovacao.json', buildApprove(T, pid('Teste: em produção'), 'aprovar', ''))
// 2.3 suggestions: Teste's list (its brands included), Teste B's (isolation), a POST answer (on a copy)
write('suggestions.json', buildSuggestions(T))
// 4.1 the Andamento board and the bell
write('board.json', buildBoard(T))
write('avisos.json', buildAvisos(T))
write('teste-b/avisos.json', buildAvisos(TB))
write('teste-b/suggestions.json', buildSuggestions(TB))
write('suggestions/created.json', buildSuggest(T, { type: 'reel', link: 'https://www.instagram.com/reel/EXEMPLO-NOVO/' }).body)
write('suggestions/created-ideia.json', buildSuggest(T, { brand: CLIENTS.find((c) => c.name === 'Teste Loja').id, type: 'ideia',
  note: 'Mostrar a vitrine sendo montada\nem timelapse, com a música do último reel.' }).body)
// 2.4 recording requests: Teste's pending list, Teste B's (isolation), POST answers (on copies: RECORDINGS is not changed)
write('requests.json', buildRequests(T))
write('teste-b/requests.json', buildRequests(TB))
write('requests/created.json', buildRequest(T, { note: 'Lançamento da coleção de verão',
  options: [{ date: '2026-12-18', period: 'tarde' }, { date: '2026-12-21', period: 'manha' }, { date: '2026-12-22' }] }).body)
write('requests/created-loja.json', buildRequest(T, { brand: CLIENTS.find((c) => c.name === 'Teste Loja').id,
  note: 'Vitrine de Natal', options: [{ date: '2026-12-16' }] }).body)
const rid = (title) => RECORDINGS.find((r) => r.title === title).id
const motivo = { reason: 'Viagem de última hora.', options: [{ date: '2026-12-14', period: 'tarde' }, { date: '2026-12-15' }] }
write('reschedule/ok.json', buildReschedule(T, { id: rid('Teste: gravação da semana'), ...motivo }).body)
write('reschedule/ok-dia-todo.json', buildReschedule(T, { id: rid('Gravação na loja'), ...motivo }).body)
write('reschedule/ja-pedido.json', buildReschedule(T, { id: rid('Teste: estúdio'), ...motivo }).body)
write('reschedule/nao-remarcavel.json', buildReschedule(T, { id: rid('Pedido de gravação · sex 18/12 (tarde) ou seg 21/12'), ...motivo }).body)
// 3.3 push.php: status (on / off), subscribe / unsubscribe, test
write('push/status.json', { enabled: true, publicKey: MOCK_VAPID_PUBLIC })
write('push/off.json', { enabled: false, publicKey: null })
write('push/subscribe.json', { ok: true })
write('push/unsubscribe.json', { ok: true })
write('push/test.json', { sent: 1 })

// 3.6 admin.php (Bruno's "Pedidos" page): every open request; answers computed on copies (RECORDINGS is not changed)
const adm = buildAdmin()
write('admin/admin.json', adm)
const novo1 = adm.requests.find((r) => r.kind === 'nova')
const remarc = adm.requests.find((r) => r.kind === 'remarcacao')
write('admin/confirmar.json', buildAdminAnswer({ action: 'confirmar', id: novo1.id, date: '2026-12-18', time: '14:00', minutes: 120, address: 'Rua Exemplo, 9' }).body)
write('admin/manter.json', buildAdminAnswer({ action: 'manter', id: remarc.id }).body)
write('admin/recusar.json', buildAdminAnswer({ action: 'recusar', id: novo1.id }).body)
// 6.2 the admin's client list, board and a status change (on a copy: POSTS is not changed)
write('admin/clientes.json', buildAdminClients())
write('admin/numeros.json', buildAdminNumeros({ action: 'numeros', brand: T, on: true }).body)
// 6.9.5.5 the client's own numbers, with Teste switched on just for this file
NUMEROS.add(T)
write('resultados.json', buildResultados(T).body)
NUMEROS.delete(T)
write('admin/meta.json', buildAdminMeta({ brand: '0000000000000000000000000000d101', perWeek: 4 }).body)
write('admin/quadro.json', buildAdminBoard())
write('admin/hoje.json', buildAdminHoje())
write('admin/item-post.json', buildAdminItem('0000000000000000000000000000a102'))
write('admin/item-gravacao.json', buildAdminItemFull('0000000000000000000000000000c101'))
// 6.9.2.10 Dia de gravação
write('admin/gravar-escolher.json', buildAdminGravar({ action: 'gravar_escolher', id: '0000000000000000000000000000c101', por: ['00000000000000a3'], tirar: ['00000000000000a4'] }).body)
write('admin/gravado.json', buildAdminGravar({ action: 'gravado', gravacao: '0000000000000000000000000000c101', id: '00000000000000a2', on: true }).body)
write('admin/pausar.json', buildAdminPause({ id: '0000000000000000000000000000a104', on: true }).body)
write('admin/hoje-todos.json', buildAdminHoje({ full: true }))
// 6.5 Datas do ano: the review (a few answers, on a copy) and one answer
{
  const ans = new Map()
  const b = buildAdminDatas().brands.map((x) => x.key)
  buildAdminData({ id: 'natal', decision: 'manter', brands: b }, { apply: true, answers: ans })
  buildAdminData({ id: 'finados', decision: 'pular', brands: [] }, { apply: true, answers: ans })
  write('admin/datas.json', buildAdminDatas(ans))
  write('admin/datas-salvar.json', buildAdminDatasSalvar({ answers: ans, saved: new Map() }).body)
  write('admin/calendario.json', buildAdminCalendario({ answers: ans }))
  write('admin/planejamento.json', buildAdminPlanejamento({ answers: new Map([['ano-novo', { decision: 'manter', brands: [b[0]] }], ['dia-da-pizza', { decision: 'pular', brands: [] }]]) }).body)
  write('admin/data.json', buildAdminData({ id: 'dia-da-pizza', decision: 'manter', brands: [b[0]] }, { answers: ans }).body)
}
// 6.6 Tarefas
write('admin/plano.json', buildAdminPlano({ action: 'plano', id: '00000000000000b1', brand: T, formato: 'feed', ideia: 'Vitrine de janeiro', dia: '2027-01-13', hora: '12:00', material: true }).body)
write('admin/plano-apagar.json', buildAdminPlano({ action: 'plano_apagar', id: '00000000000000a1' }).body)
write('admin/plano-enviar.json', buildAdminPlano({ action: 'plano_enviar', ids: ['00000000000000a1', '00000000000000a2'] }).body)
// 6.9.2 / 6.9.3 / 6.10 / 6.11 (scripts/combinar-data.mjs)
write('admin/guardar.json', buildAdminNovo({ action: 'guardar', brand: T, link: 'https://www.instagram.com/reel/EXEMPLO-NOVO/?igsh=x', nota: 'Mesmo começo.' }).body)
write('admin/perfil.json', buildAdminNovo({ action: 'perfil', brand: T, link: 'https://www.youtube.com/@testenovo' }).body)
write('admin/plano-cliente.json', buildAdminNovo({ action: 'plano_cliente', id: '00000000000000a1', on: true, texto: 'Topam mostrar os bastidores?' }).body)
write('admin/enquete.json', buildAdminNovo({ action: 'enquete', brand: T, titulo: 'Gravação de janeiro', minutos: 120, opcoes: ['2026-12-28T09:00', '2026-12-29T14:00'] }).body)
write('admin/enquete-marcar.json', { result: 'ok', message: 'Gravação marcada. O cliente já vê a data no painel.', id: '0000000000000000000000000000ce01' })
write('admin/editar.json', buildAdminNovo({ action: 'editar', id: pid('Teste: em produção'), antes: { title: 'Teste: em produção' }, novo: { title: 'Teste: outro título' } }).body)
write('admin/agendar.json', buildAdminNovo({ action: 'agendar', id: pid('Teste: aprovado'), antes: '2026-12-13T10:00:00-03:00', date: '2026-12-14T18:30' }).body)
write('admin/revisao.json', buildAdminRevisao().body)
write('admin/cliente-marca.json', buildAdminCliente(T).body)
write('admin/cliente-vazio.json', buildAdminCliente('0000000000000000000000000000d104').body)
write('combinar/combinar.json', buildCombinar(T))
write('combinar/resposta.json', buildCombinarResposta(T, { tipo: 'enquete', id: '00000000000000f9', opcao: 1 }).body)
// 6.9.6 Pesquisa, 6.9.7 Fluxograma
write('admin/pesquisa.json', buildAdminPesquisa({ brand: T }).body)
write('admin/pauta-voto.json', buildAdminPautaVoto({ id: '00000000000000e1', voto: true, motivo: 'Simples de gravar.' }).body)
write('admin/pesquisa-buscar.json', buildAdminPesquisaBuscar({ brand: T, tema: 'loja de roupa', semanal: true }).body)
write('admin/fluxos.json', buildAdminFluxos())
write('admin/receitas.json', buildAdminReceitas())
write('admin/receita.json', buildAdminReceita({ action: 'receita_rodar', id: buildAdminReceitas().receitas[0].id, vez: '0'.repeat(16) }).body)
write('admin/fluxos-desligado.json', buildAdminFluxos({ off: true }))
// 6.9.2 Memes
write('admin/memes.json', buildAdminMemes({ brand: T }).body)
write('admin/meme-voto.json', buildAdminMemeVoto({ id: '00000000000000d1', voto: true, motivo: 'A última fala.' }).body)
// 6.9.2.9 Ideias
write('admin/ideias.json', buildAdminIdeias().body)
write('admin/banco.json', buildAdminBanco().body)
write('admin/video-voto.json', buildAdminIdeiasWrite({ action: 'video_voto', id: VIDEOS[0].id, voto: true, nota: 'Fazer com o entregador' }).body)
write('admin/busca-pronta.json', buildAdminIdeiasWrite({ action: 'busca_pronta', tipo: 'tema', alvo: 'humor academia', auto: false }).body)
write('admin/videos-buscar.json', buildAdminIdeiasWrite({ action: 'videos_buscar', tipo: 'hashtag', alvo: '#humorpizzaria' }).body)
write('admin/tarefas.json', buildAdminTarefas())
write('admin/desempenho.json', buildAdminDesempenho().body)
write('admin/desempenho-sem-acesso.json', buildAdminDesempenho({ access: false }).body)
write('admin/tarefa.json', buildAdminTarefa({ tipo: 'outro', title: 'Teste: render', passos: ['Abrir', 'Renderizar'] }).body)
write('admin/memes-buscar.json', buildAdminMemesBuscar({ brand: T, tema: 'loja de roupa, provador', buscadores: ['yt-dlp', 'tiktok-pagina'] }).body)
write('admin/retomar.json', buildAdminRetomar({ id: '0000000000000002' }).body)
write('admin/status.json', buildAdminStatus({ id: POSTS[0].id, status: 'Para aprovar' }).body)
write('admin/ja-respondido.json', buildAdminAnswer({ action: 'manter', id: novo1.id }).body)
write('ics/teste.ics', buildIcs(MOCK_ICS_TOKEN))
write('ics/teste-cafe.ics', buildIcs(CLIENTS.find((c) => c.name === 'Teste Café').icsToken)) // own login, 1 brand, no recordings

const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]))
for (const f of walk(OUT)) if (!files.includes(relative(OUT, f).split(sep).join('/'))) rmSync(f)
console.log(`✓ ${files.length} fixtures em src/fixtures`)
