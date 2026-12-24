// npm run test:combinar-ui — 6.9.2.2/6.9.2.7 (guardados, perfis), 6.9.3 (Editar, tarefa de Bruno, Precisa halves, Como funciona),
// 6.10 (Revisão semanal) and 6.11 (perguntar ao cliente) in a browser, client and admin on the same mock server. Order matters:
// what the client answers here is what Bruno finds next.
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { startAdminTestServer } from './admin-test-server.mjs'
import { MOCK_LINK_TOKEN, MOCK_PIN } from './fixtures-data.mjs'

const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
const T = '0000000000000000000000000000d101'
const POST = (n) => `0000000000000000000000000000${n}`
let fails = 0
const ok = (cond, name, extra = '') => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}${!cond && extra ? `  [${extra}]` : ''}`) }
const shot = async (page, dir, name, fullPage = true) => {
  const out = join('docs', 'screens', dir)
  mkdirSync(out, { recursive: true })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(250)
  await page.screenshot({ path: join(out, `${name}.png`), fullPage })
}
/** Side scroll, cut buttons, text under 12 px, touch targets under 40 px (what a closed <details> holds is measured when it opens). */
const broken = (page) => page.evaluate(() => {
  const out = []
  const root = document.querySelector('[role="dialog"]') ?? document.querySelector('main') ?? document.body
  const seen = (e) => e.offsetParent && e.checkVisibility()
  if (document.scrollingElement.scrollWidth > document.scrollingElement.clientWidth + 1) out.push('rola para o lado')
  for (const b of root.querySelectorAll('button, a, input, select, summary')) {
    if (!seen(b)) continue
    const r = (b.matches('input[type=checkbox]') ? b.closest('label') ?? b : b).getBoundingClientRect()
    if (r.height < 39.5) out.push(`"${(b.innerText || b.getAttribute('aria-label') || b.tagName).slice(0, 30)}" ${Math.round(r.height)}px`)
    if (b.tagName === 'BUTTON' && b.scrollWidth > b.clientWidth + 1) out.push(`"${b.innerText.slice(0, 30)}" cortado`)
  }
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const e = n.parentElement
    if (n.textContent.trim() && seen(e) && !e.closest('[data-logo]') && parseFloat(getComputedStyle(e).fontSize) < 12) out.push(`"${n.textContent.trim().slice(0, 20)}" menor que 12px`)
  }
  return out
})
const whole = async (page, name) => { const b = await broken(page); ok(!b.length, `${name}: nada cortado, pequeno ou rolando de lado`, b.join(', ')) }

let base
async function login(browser, path, width, height) {
  const phone = width < 1024
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, locale: 'pt-BR', serviceWorkers: 'block' })
  await ctx.clock.setFixedTime(new Date('2026-12-08T10:05:00-03:00'))
  await ctx.route('https://drive.google.com/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 5"><path fill="#8AA0C0" d="M0 0h4v5H0z"/></svg>' }))
  const page = await ctx.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
  const posts = []
  ctx.on('request', (r) => { if (/\/api\/(admin|combinar)\.php/.test(r.url()) && r.method() === 'POST') posts.push(JSON.parse(r.postData())) })
  await page.goto(`${base}${path}`, { timeout: 40000 })
  for (const d of MOCK_PIN) await page.getByRole('button', { name: d, exact: true }).click()
  await page.waitForURL(path.startsWith('/a/') ? '**/admin' : '**/semana')
  return { ctx, page, posts }
}
const admin = (b, w = 390, h = 844) => login(b, '/a/MockAdminTokenBruno0000000000000', w, h)
const client = (b, w = 390, h = 844) => login(b, `/c/${MOCK_LINK_TOKEN}`, w, h)

let server
let browser
try {
  server = await startAdminTestServer()
  base = server.base
  browser = await chromium.launch({ executablePath: CHROME, headless: true })

  console.log('6.11 O cliente responde')
  for (const [w, h] of [[320, 640], [1440, 900]]) {
    const o = await client(browser, w, h)
    await o.page.getByRole('region', { name: 'O Bruno quer saber' }).waitFor()
    await whole(o.page.getByRole('region', { name: 'O Bruno quer saber' }).page(), `${w} Andamento com perguntas`)
    await shot(o.page, '6.11', `${w}-cliente-perguntas`)
    await o.ctx.close()
  }
  const c = await client(browser)
  const quer = c.page.getByRole('region', { name: 'O Bruno quer saber' })
  await quer.waitFor()
  await shot(c.page, '6.11', '390-cliente-perguntas', false)
  ok(await quer.locator('[data-opcao]').count() === 3 && await quer.getByText('Um dia com a costureira').isVisible(), '3 horários e 1 ideia na primeira tela')
  await quer.getByRole('button', { name: 'Mudar algo' }).click()
  ok(await quer.getByRole('button', { name: 'Enviar' }).isDisabled(), 'pedir mudança sem dizer qual não envia')
  await quer.getByRole('textbox').fill('Prefiro na loja nova')
  await quer.getByRole('button', { name: 'Enviar' }).click()
  await quer.getByRole('status').getByText('Pedido enviado').waitFor()
  ok(c.posts.at(-1).resposta === 'ajuste' && c.posts.at(-1).comentario === 'Prefiro na loja nova', 'pedido de mudança com o texto')
  await quer.getByRole('button', { name: 'Mudar resposta' }).click()
  await quer.getByRole('button', { name: 'Gostei, pode fazer' }).click()
  await quer.getByText('Você aprovou ✓').waitFor()
  ok(true, 'mudou de ideia: aprovou')
  await quer.locator('[data-opcao="1"]').click()
  await quer.getByText('Você escolheu').waitFor()
  ok(c.posts.at(-1).opcao === 1 && await quer.getByText('O Bruno ainda vai confirmar.').isVisible(), 'escolheu o 2º horário; nada foi marcado ainda')
  await whole(c.page, '390 respondido')
  await shot(c.page, '6.11', '390-cliente-respondido', false)

  console.log('6.11 Bruno recebe')
  const { ctx, page, posts } = await admin(browser)
  await page.goto(`${base}/admin/precisa`)
  await page.locator('[data-kind="enquete"]').waitFor()
  ok(await page.getByRole('heading', { name: /^Clientes e posts · \d+$/ }).count() === 1 && await page.getByRole('heading', { name: /^Sistema · \d+$/ }).count() === 1, 'Precisa de você: clientes e posts primeiro, sistema depois')
  const topo = async (sel) => (await page.locator(sel).first().boundingBox()).y
  ok(await topo('[data-kind="enquete"]') < await topo('[data-kind="saude"]'), 'a resposta do cliente vem antes dos avisos do sistema')
  await whole(page, '390 Precisa')
  await shot(page, '6.9.3', '390-precisa')
  await page.locator('[data-kind="enquete"] a').click()
  const enq = page.getByRole('region', { name: 'Horário da gravação' })
  await enq.waitFor()
  ok((await enq.locator('[data-escolhido]').innerText()).includes('22/12'), 'abre o Planejamento da marca com o horário escolhido')
  await whole(page, '390 Planejamento com resposta')
  await shot(page, '6.11', '390-horario-escolhido')
  await enq.getByRole('button', { name: 'Marcar gravação' }).click()
  await page.getByRole('status').getByText('Gravação marcada').waitFor()
  ok(posts.at(-1).action === 'enquete_marcar' && await enq.getAttribute('data-enquete') === 'nenhuma', 'só o toque de Bruno marca a gravação')
  await c.page.reload()
  await c.page.getByRole('region', { name: 'Próximos 7 dias' }).waitFor()
  ok(await c.page.locator('[data-opcao]').count() === 0, 'a pergunta sai do painel do cliente')

  await enq.getByRole('button', { name: 'Perguntar o horário' }).click()
  const eform = page.getByRole('dialog', { name: 'Perguntar o horário' })
  ok(await eform.getByRole('button', { name: 'Perguntar ao cliente' }).isDisabled(), 'sem 2 horários não pergunta')
  await eform.getByLabel('Dia da opção 1').fill('2026-12-22')
  await eform.getByLabel('Horário da opção 1').fill('14:30')
  await eform.getByLabel('Dia da opção 2').fill('2026-12-28')
  await eform.getByLabel('Horário da opção 2').fill('09:00')
  await whole(page, '390 formulário de horários')
  await shot(page, '6.11', '390-horario-form', false)
  await eform.getByRole('button', { name: 'Perguntar ao cliente' }).click()
  ok((await eform.getByRole('alert').innerText()).includes('choca com "Gravação de janeiro"'), 'horário já ocupado: diz com o quê')
  await eform.getByLabel('Dia da opção 1').fill('2026-12-29')
  await eform.getByRole('button', { name: 'Perguntar ao cliente' }).click()
  await page.getByRole('status').getByText('Pergunta enviada').waitFor()
  ok(await enq.getAttribute('data-enquete') === 'aberta' && await enq.getByRole('button', { name: 'Copiar mensagem para o WhatsApp' }).count() === 1, 'pergunta aberta, com a mensagem pronta para o grupo')
  await enq.getByRole('button', { name: 'Cancelar pergunta' }).click()
  await page.getByRole('status').getByText('Pergunta retirada').waitFor()

  await page.goto(`${base}/admin/planejamento?marca=${T}&mes=2027-01`)
  await page.locator('[data-piece="00000000000000a4"]').getByText('Cliente aprovou').waitFor()
  ok(true, 'o rascunho mostra "Cliente aprovou"')
  await page.locator('[data-piece="00000000000000a1"]').click()
  const ask = page.getByRole('region', { name: 'Perguntar ao cliente' })
  await ask.getByRole('button', { name: 'Perguntar ao cliente' }).click()
  await ask.getByRole('textbox').fill('Gravamos no balcão. Fica bom?')
  await shot(page, '6.11', '390-perguntar-ideia', false)
  await ask.getByRole('button', { name: 'Enviar' }).click()
  await ask.getByRole('heading', { name: 'Com o cliente' }).waitFor()
  ok(posts.at(-1).action === 'plano_cliente' && posts.at(-1).on === true, 'só com o toque a ideia vai para o cliente')
  await whole(page, '390 ideia com o cliente')
  await page.getByRole('button', { name: 'Fechar' }).click()
  await c.page.reload()
  await c.page.getByText('Gravamos no balcão. Fica bom?').waitFor()
  ok(true, 'o cliente lê o que Bruno escreveu')

  console.log('6.9.2 Links guardados e perfis')
  const gua = page.getByRole('region', { name: 'Links guardados' })
  await gua.getByLabel('Link', { exact: true }).fill('https://exemplo.com/x')
  await gua.getByRole('button', { name: 'Guardar' }).click()
  ok((await gua.getByRole('alert').innerText()).startsWith('Use um link do Instagram'), 'link de outro site: diz o que serve')
  await gua.getByLabel('Link', { exact: true }).fill('instagram.com/reel/NOVO1/?igsh=abc')
  await gua.getByLabel('Nota').fill('Transição com a porta')
  await gua.getByRole('button', { name: 'Guardar' }).click()
  await gua.getByText('Transição com a porta').waitFor()
  ok(await gua.locator('[data-guardado]').count() === 3, 'colado sem https e com rastreio: guardado')
  await gua.locator('[data-guardado]').first().getByRole('button', { name: 'Usar numa semana' }).click()
  const nova = page.getByRole('dialog', { name: 'Nova peça' })
  ok(await nova.getByLabel('Ideia', { exact: true }).inputValue() === 'Transição com a porta' && (await nova.getByLabel('Link de referência').inputValue()).includes('/reel/NOVO1'), '"Usar numa semana" abre a peça já com o link')
  await page.keyboard.press('Escape')
  await gua.locator('[data-guardado]').first().getByRole('button', { name: /^Apagar o link/ }).click()
  await gua.getByText('Transição com a porta').waitFor({ state: 'detached' })
  await page.locator('[data-perfis] summary').click()
  const per = page.locator('[data-perfis]')
  ok(await per.locator('[data-perfil]').count() === 3 && await per.getByText('O Instagram não respondeu sem login.').isVisible(), '3 perfis, com o motivo quando não deu para ler')
  await per.getByLabel('Link do perfil').fill('https://www.instagram.com/reel/abc/')
  await per.getByRole('button', { name: 'Adicionar' }).click()
  ok((await per.getByRole('alert').innerText()).includes('não o de um vídeo'), 'link de vídeo não vira perfil')
  await per.getByLabel('Link do perfil').fill('youtube.com/@novocanal')
  await per.getByRole('button', { name: 'Adicionar' }).click()
  await per.getByText('@novocanal').waitFor()
  await per.getByRole('button', { name: 'Pausar @novocanal' }).click()
  await per.getByRole('button', { name: 'Voltar a ler @novocanal' }).waitFor()
  await whole(page, '390 guardados e perfis')
  await shot(page, '6.9.2', '390-guardados-perfis')
  await per.getByRole('button', { name: 'Remover @novocanal' }).click()
  await per.getByText('@novocanal').waitFor({ state: 'detached' })
  ok(true, 'adicionar, pausar e remover um perfil')

  console.log('6.9.3 Editar post')
  await page.goto(`${base}/admin/item/${POST('a107')}`)
  await page.getByRole('button', { name: 'Editar', exact: true }).click()
  const ed = page.getByRole('dialog', { name: 'Editar post' })
  ok(await ed.getByRole('button', { name: 'Nada mudou' }).isDisabled(), 'sem mudança não salva')
  await ed.getByLabel('Legenda').fill('Legenda nova')
  ok(await ed.locator('[data-muda]').count() === 1 && await ed.locator('[data-volta]').count() === 0, 'mudar a legenda não derruba a aprovação')
  await ed.getByLabel('Dia').fill('2026-12-15')
  ok(await ed.locator('[data-muda="date"]').count() === 1 && await ed.locator('[data-volta]').count() === 1, 'mudar o dia avisa que volta para o cliente aprovar')
  await whole(page, '390 editar')
  await ed.locator('[data-volta]').scrollIntoViewIfNeeded()
  await shot(page, '6.9.3', '390-editar', false)
  await ed.getByRole('button', { name: 'Salvar no Notion' }).click()
  await page.getByRole('status').getByText('voltou para aprovação').waitFor()
  const e1 = posts.at(-1)
  ok(e1.action === 'editar' && Object.keys(e1.novo).sort().join() === 'caption,date' && 'date' in e1.antes, 'manda só o que mudou, com o que havia antes', JSON.stringify(e1))
  ok(await page.getByText('Legenda nova').isVisible(), 'a página já mostra o texto novo')
  await page.route('**/admin.php', (r) => r.request().method() === 'POST' ? r.fulfill({ status: 409, contentType: 'application/json', body: '{"error":"conflito","message":"Alguém mudou este post no Notion. Mostrei a versão nova: confira e edite de novo."}' }) : r.fallback())
  await page.getByRole('button', { name: 'Editar', exact: true }).click()
  await ed.getByLabel('Título').fill('Outro título')
  await ed.getByRole('button', { name: 'Salvar no Notion' }).click()
  await page.getByText('Alguém mudou este post no Notion').waitFor()
  ok(await ed.count() === 0 && await page.getByRole('heading', { level: 1 }).innerText() !== 'Outro título', 'alguém mudou no Notion: nada é escrito, mostra a versão nova')
  await page.unroute('**/admin.php')
  await page.goto(`${base}/admin/item/${POST('a103')}`)
  await page.getByRole('button', { name: 'Editar', exact: true }).click()
  ok(await ed.getByLabel('Dia').isDisabled() && await ed.getByLabel('Link do vídeo no Drive').isDisabled() && await ed.getByLabel('Legenda').isEnabled(), 'post no ar: data e vídeo travados')

  console.log('6.9.3 Tarefa sua')
  await page.goto(`${base}/admin/tarefas`)
  const minha = page.getByRole('region', { name: 'Para você fazer' })
  await minha.waitFor()
  await whole(page, '390 Tarefas')
  await shot(page, '6.9.3', '390-tarefas')
  await minha.getByRole('button', { name: 'Feito' }).click()
  await page.locator('[data-n="msg"]', { hasText: 'feita ✓' }).waitFor()
  ok(posts.at(-1).action === 'tarefa_feito' && await minha.count() === 0, '"Feito" fecha a tarefa')
  await page.getByRole('button', { name: '+ Nova tarefa' }).click()
  const nt = page.getByRole('dialog', { name: 'Nova tarefa' })
  await nt.getByLabel('Título').fill('Teste: comprar tecido')
  await whole(page, '390 nova tarefa sua')
  await nt.getByRole('button', { name: 'Criar tarefa' }).click()
  await minha.getByText('Teste: comprar tecido').first().waitFor()
  ok(posts.at(-1).manual === true && posts.at(-1).passos.length === 1, 'tarefa sua só com o título')

  console.log('6.10 Revisão semanal')
  await page.goto(`${base}/admin/revisao`)
  await page.locator('[data-semana="2026-12-14"]').waitFor()
  ok(await page.locator('[data-n="feitas"]').innerText() === '0 de 5 marcas revisadas', 'abre na semana que vem, 0 de 5')
  await shot(page, '6.10', '390-semana-vazia')
  await page.getByRole('button', { name: 'Semana anterior' }).click()
  await page.locator('[data-semana="2026-12-07"]').waitFor()
  await page.locator('[data-peca]').first().waitFor()
  ok(await page.locator(`[data-peca="${POST('a102')}"] [data-falta]`).innerText() === 'Falta: aprovação' && await page.locator(`[data-peca="${POST('a103')}"] [data-falta]`).innerText() === 'No ar ✓', 'cada peça diz o que falta')
  ok(await page.getByRole('region', { name: 'Para resolver' }).count() + await page.getByRole('region', { name: 'Conflitos' }).count() === 1 && await page.getByRole('region', { name: 'Semana passada' }).getByText('12.400').isVisible(), 'conflitos e o resultado da semana passada no topo')
  await whole(page, '390 Revisão')
  await shot(page, '6.10', '390-revisao')
  await page.getByRole('button', { name: 'Aprovar Teste: para aprovar' }).click()
  ok((await page.getByRole('dialog').innerText()).includes('→ Aprovado'), 'aprovar pergunta antes')
  await page.getByRole('dialog').getByRole('button', { name: 'Mudar status' }).click()
  await page.waitForFunction((id) => document.querySelector(`[data-peca="${id}"] [data-falta]`)?.innerText === 'Pronto ✓', POST('a102'))
  ok(true, 'aprovada → "Pronto ✓"')
  await page.getByRole('button', { name: 'Remarcar Teste: em produção' }).click()
  const rm = page.getByRole('dialog', { name: 'Remarcar post' })
  await rm.getByLabel('Dia').fill('2026-12-16')
  await whole(page, '390 remarcar')
  await rm.getByRole('button', { name: 'Salvar no Notion' }).click()
  await page.locator(`[data-peca="${POST('a101')}"]`).waitFor({ state: 'detached' })
  ok(Object.keys(posts.at(-1).novo).join() === 'date', 'remarcada para outra semana: sai desta')
  await page.getByRole('button', { name: 'Criar tarefa para Teste: reel do dia' }).click()
  ok(await nt.getByLabel('Título').inputValue() === 'Teste: reel do dia', 'criar tarefa já vem com o post')
  await nt.getByRole('button', { name: 'Criar tarefa' }).click()
  await page.getByRole('status').getByText('Tarefa criada').waitFor()
  ok(posts.at(-1).post === POST('e112') && posts.at(-1).brand === T, 'a tarefa fica ligada ao post e à marca')
  await page.getByRole('button', { name: /^Revisada, ir para / }).click()
  await page.locator('[data-n="feitas"]', { hasText: '1 de 5' }).waitFor()
  ok(await page.locator(`[data-marca="${T}"]`).getAttribute('aria-pressed') === 'false' && await page.locator(`[data-marca="${T}"]`).getByLabel('revisada').count() === 1, 'revisada → próxima marca, com ✓ na anterior')
  await page.getByText('Mudar a ordem das marcas').click()
  const keys = () => page.locator('[data-ordem]').evaluateAll((l) => l.map((x) => x.dataset.ordem))
  const was = await keys()
  await whole(page, '390 ordem das marcas')
  await page.locator('[data-ordem]').nth(1).getByRole('button', { name: /^Subir/ }).click()
  await page.waitForFunction((k) => document.querySelector('[data-ordem]')?.dataset.ordem === k, was[1])
  await page.reload()
  await page.locator('[data-marca]').first().waitFor()
  ok(await page.locator('[data-marca]').first().getAttribute('data-marca') === was[1], 'a ordem fica guardada')
  for (let n = 0; n < 4; n++) {
    await page.getByRole('button', { name: /^(Revisada, ir para|Marcar como revisada)/ }).click()
    await page.locator('[data-n="feitas"]', { hasText: `${n + 2} de 5` }).waitFor()
  }
  ok(await page.getByText('Semana revisada em todas as marcas ✓').isVisible(), 'a última marca fecha a semana')

  console.log('6.9.3 Como funciona')
  await page.goto(`${base}/admin/ajuda`)
  await page.getByRole('list', { name: 'Caminho de um post' }).waitFor()
  ok(await page.getByRole('list', { name: 'Caminho de um post' }).getByRole('listitem').count() === 7, '7 passos, da ideia aos números')
  await whole(page, '390 Como funciona')
  await shot(page, '6.9.3', '390-como-funciona')
  await ctx.close()
  await c.ctx.close()

  for (const [w, h] of [[320, 640], [1440, 900]]) {
    console.log(`${w} px`)
    const o = await admin(browser, w, h)
    for (const [path, wait, dir, name] of [['revisao?semana=2026-12-07', '[data-marca]', '6.10', 'revisao'], ['ajuda', 'main ol', '6.9.3', 'como-funciona'], ['precisa', '[data-kind]', '6.9.3', 'precisa'],
      ['tarefas', '[data-task]', '6.9.3', 'tarefas'], [`planejamento?marca=${T}`, '[data-guardado]', '6.11', 'planejamento']]) {
      await o.page.goto(`${base}/admin/${path}`)
      await o.page.locator(wait).first().waitFor()
      await whole(o.page, `${w} ${name}`)
      await shot(o.page, dir, `${w}-${name}`)
    }
    await o.page.goto(`${base}/admin/item/${POST('a104')}`)
    await o.page.getByRole('button', { name: 'Editar', exact: true }).click()
    await o.page.getByRole('dialog', { name: 'Editar post' }).getByLabel('Horário').fill('18:00')
    await whole(o.page, `${w} editar`)
    await shot(o.page, '6.9.3', `${w}-editar`, false)
    await o.ctx.close()
  }
} catch (e) {
  fails++
  console.error(e)
} finally {
  await browser?.close()
  await server?.close?.()
}
console.log(fails ? `\n✗ ${fails} falha(s).` : '\n✓ Combinar, revisão, editar e tarefas (tela): tudo passou.')
process.exit(fails ? 1 : 0)
