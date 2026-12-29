// Fake data and answers of step 6.9.2.9 Ideias. Same rules as public/api/lib/ideias.php. In the mock server each GET moves an open search on.
import { CLIENTS, ERRORS, GUARDADOS, MEMES, MOCK_TODAY, PAUTAS, PLANO, SUGGESTIONS, accountBrands } from './fixtures-data.mjs'

const NOW = `${MOCK_TODAY}T10:05:00-03:00`
const ok = (body) => ({ status: 200, body: { result: 'ok', ...body } })
const e422 = (field) => ({ status: 422, body: { ...ERRORS[422], field } })
const bad = { status: 400, body: ERRORS[400] }
const gone = { status: 404, body: ERRORS[404] }
const brands = () => CLIENTS.filter((c) => c.conta === null && c.icsToken && c.active).flatMap((c) => accountBrands(c.id)).map(({ key, name, color }) => ({ key, name, color }))
const TIPOS = [['tema', 'Tema', 'Um assunto ou situação', 'Ex.: garçom e cliente'], ['alta', 'Em alta', 'O que está bombando no TikTok agora', null], ['criador', 'Criador', 'Os vídeos mais fortes de um perfil', '@nome ou link do perfil'],
  ['parecidos', 'Parecidos', 'Mais vídeos como este', 'Link de um vídeo do TikTok'], ['hashtag', 'Hashtag', 'Os vídeos de uma hashtag', '#humorpizzaria'], ['som', 'Som', 'Outros vídeos com o mesmo som', 'Link de um vídeo do TikTok'],
  ['youtube', 'YouTube', 'Shorts sobre um assunto', 'Ex.: garçom e cliente']].map(([id, nome, sobre, campo]) => ({ id, nome, sobre, campo }))
const CATS = [['comedia', 'Comédia'], ['relacionamento', 'Casal'], ['comida', 'Comida'], ['familia', 'Família'], ['vida', 'Dia a dia'], ['animais', 'Animais'], ['beleza', 'Beleza'], ['roupa', 'Roupa'], ['carros', 'Carros']].map(([id, nome]) => ({ id, nome }))
const rotulo = (tipo, alvo) => ({ alta: `Em alta: ${CATS.find((c) => c.id === alvo)?.nome}`, hashtag: `#${alvo}`, criador: `@${alvo.split(' ')[1]?.replace(/^@/, '')}`, parecidos: `Parecidos com @${alvo.split(' ')[0]}`, som: `Som de @${alvo.split(' ')[0]}`, youtube: `YouTube: ${alvo}` })[tipo] ?? alvo
const vd = (n, o = {}) => ({ id: `000000000000ab${String(n).padStart(2, '0')}`, de: 'video', brand: null, texto: null, link: `https://www.tiktok.com/@teste${n}/video/20000000${String(n).padStart(2, '0')}`, rede: 'tiktok', autor: `teste${n}`, titulo: `Quando o cliente pede desconto pela ${n}ª vez #humor`,
  duracao: 14, publicado: 1796000000, views: 681000, envios: 22800, vezes: 14.5, normal: 47000, capa: true, veio: 'garçom e cliente humor', voto: null, nota: null,
  top: [{ texto: 'pra mim eles são esses dois', curtidas: 32000 }, { texto: 'eu na segunda-feira', curtidas: 5925 }, { texto: 'esse atendente merece um aumento', curtidas: 540 }, { texto: 'kkkkkkk', curtidas: 520 }, { texto: 'achei que ia dar certo', curtidas: 140 }], ...o })
export const VIDEOS = [
  vd(1), vd(2, { vezes: 196.4, views: 2200000, titulo: 'A bicicleta do entregador', veio: 'Em alta: Comédia' }),
  vd(3, { vezes: null, normal: null, top: null, capa: false, titulo: 'O provador da loja às seis da tarde' }), vd(4, { vezes: 5.1, titulo: '' }),
  vd(5, { link: 'https://www.youtube.com/shorts/EXEMPLO0009', rede: 'youtube', vezes: null, normal: null, envios: null, top: null, titulo: 'O garçom que decorou tudo', veio: 'YouTube: garçom' }),
  vd(6, { voto: true, vezes: 9.1, titulo: 'Oito caixas e nenhuma mão livre #humor', nota: 'Entregador equilibrando as caixas' }), vd(7, { voto: true, vezes: 3.2, titulo: 'O cliente que volta para trocar' }),
]
const PRONTAS = [['alta', 'comedia', true], ['tema', 'garçom e cliente humor', true], ['tema', 'atendente e cliente engraçado', true], ['alta', 'relacionamento', false], ['tema', 'humor pizzaria', false], ['tema', 'humor loja de roupa', false]]
  .map(([tipo, alvo, auto], n) => ({ id: `000000000000bc0${n}`, tipo, alvo, nome: rotulo(tipo, alvo), auto }))
const BUSCAS = []
let seq = 0

const pautaLink = (p) => p.fontes.find((f) => f.link)?.link ?? null
const rede = (l) => (!l ? null : ['instagram', 'tiktok', 'youtube', 'pinterest'].find((r) => l.includes(r)) ?? (l.includes('youtu.be') ? 'youtube' : l.includes('pin.it') ? 'pinterest' : l.includes('google') ? 'drive' : 'outro'))
const pautaCard = (p) => ({ id: p.id, de: 'pauta', brand: p.brand, texto: p.gancho, link: pautaLink(p), rede: rede(pautaLink(p)), autor: null, titulo: p.titulo, duracao: null, publicado: null, views: null, envios: null, vezes: null, normal: null, top: null, capa: false,
  veio: 'Pesquisa da semana', voto: null, nota: null })

export function buildAdminIdeias({ apply = false, pcLigado = true, vazio = false } = {}) {
  const v = vazio ? [] : VIDEOS.filter((x) => x.voto === null)
  const p = vazio ? [] : PAUTAS.filter((x) => x.voto === null).map(pautaCard)
  const baralho = []
  for (let i = 0, j = 0; i < v.length || j < p.length;) { baralho.push(...v.slice(i, i += 5)); if (j < p.length) baralho.push(p[j++]) }
  const open = BUSCAS.filter((b) => ['fila', 'rodando'].includes(b.estado))
  const pub = ({ id, estado, nome, erro, resultado, at }) => ({ id, estado, nome, erro, resultado, at })
  const body = { baralho, esperando: baralho.length, gostou: VIDEOS.filter((x) => x.voto).length, pcLigado, brands: brands(), prontas: PRONTAS.map((x) => ({ ...x })), buscas: (open.length ? open : BUSCAS.slice(-1)).map(pub), tipos: TIPOS, categorias: CATS }
  if (apply && pcLigado && open[0]) {
    if (open[0].estado === 'fila') open[0].estado = 'rodando'
    else { Object.assign(open[0], { estado: 'feito', resultado: '1 vídeo novo para escolher.' }); VIDEOS.push(vd(20 + seq, { titulo: `Vídeo novo: ${open[0].nome}`, veio: open[0].nome })) }
  }
  return { status: 200, body }
}

export function buildAdminBanco() {
  const keys = new Set(brands().map((b) => b.key))
  const usos = (o) => PLANO.filter((r) => r.origem === o).map((r) => ({ brand: r.brand, semana: r.semana }))
  const it = (de, origem, brand, titulo, nota, link, capa, at, d = {}) => ({ origem, de, brand, titulo: titulo.slice(0, 120), nota, link, rede: rede(link), capa, autor: d.autor ?? null, views: d.views ?? null, vezes: d.vezes ?? null, top: d.top ?? null, at, usos: usos(origem) })
  const itens = [
    ...VIDEOS.filter((v) => v.voto).map((v) => it('video', `video:${v.id}`, null, v.titulo.replace(/[#@]\S+/g, '').trim() || `Vídeo de @${v.autor}`, v.nota, v.link, v.capa, NOW, v)),
    ...GUARDADOS.map((g) => it('link', `link:${g.id}`, g.brand, g.nota ?? 'Referência do TikTok', g.nota, g.link, rede(g.link) === 'tiktok', g.at)),
    ...PAUTAS.filter((p) => p.voto).map((p) => it('pauta', `pauta:${p.id}`, p.brand, p.titulo, `Gancho: ${p.gancho}`, pautaLink(p), false, NOW)),
    ...MEMES.filter((m) => m.voto).map((m) => it('meme', `ideia:${m.id}`, m.brand, m.gancho, `Virada: ${m.virada}`, m.refs[0].link, true, NOW, { views: m.refs[0].views })),
    ...SUGGESTIONS.filter((s) => keys.has(s.client) && !s.post && ['Recebida', 'Em análise', 'Vai virar post'].includes(s.status)).map((s) => it('cliente', `cliente:${s.id}`, s.client, s.title, s.note, s.link, false, null)),
  ]
  return { status: 200, body: { brands: brands(), itens: itens.sort((a, b) => (a.usos.length > 0) - (b.usos.length > 0)) } }
}

function alvoOf(tipo, alvo) { // → string, or an error answer
  const v = typeof alvo === 'string' ? alvo.trim() : ''
  if (!TIPOS.some((t) => t.id === tipo)) return bad
  if (tipo === 'alta') return CATS.some((c) => c.id === v) ? v : bad
  if (tipo === 'tema' || tipo === 'youtube') return v.length >= 3 && v.length <= 80 ? v : e422('text')
  if (tipo === 'hashtag') { const h = v.replace(/[#\s]/g, '').toLowerCase(); return /^[\p{L}\p{N}_]{2,60}$/u.test(h) ? h : e422('text') }
  if (tipo === 'criador') { const m = /^(?:https?:\/\/)?(?:www\.)?(?:tiktok\.com\/)?@?([\w.]{2,24})$/.exec(v); return m ? `tiktok ${m[1].toLowerCase()}` : e422('link') }
  const m = /tiktok\.com\/@([\w.]+)\/video\/(\d{10,30})/.exec(v)
  return m ? `${m[1]} ${m[2]}` : e422('link')
}

/** POST videos_buscar / video_voto / busca_pronta / busca_pronta_apagar. null = not one of these. */
export function buildAdminIdeiasWrite(body, { apply = false } = {}) {
  const a = body?.action
  if (a === 'videos_buscar') {
    const alvo = alvoOf(body.tipo, body.alvo)
    if (typeof alvo !== 'string') return alvo
    const nome = rotulo(body.tipo, alvo)
    let b = BUSCAS.find((x) => x.nome === nome && ['fila', 'rodando'].includes(x.estado))
    if (!b) { b = { id: `000000000000cd${String(seq++).padStart(2, '0')}`, nome, estado: 'fila', erro: null, resultado: null, at: NOW, material: [body.tipo, alvo] }; if (apply) BUSCAS.push(b) }
    return ok({ task: { id: b.id, tipo: 'videos', manual: false, title: `Buscar vídeos: ${nome}`, post: null, brand: null, material: b.material, passos: ['Procurar e medir os vídeos'], esperado: 'Vídeos para escolher em Ideias.', estado: b.estado, tentativa: 0,
      execucao: 0, maxTentativas: 3, passo: 0, erro: null, resultado: null, log: [{ at: NOW, passo: 0, texto: 'Criada.' }], ate: null, espera: null, criado: NOW, at: NOW } })
  }
  if (a === 'video_voto') {
    if (![true, false, null].includes(body.voto)) return bad
    const v = VIDEOS.find((x) => x.id === body.id)
    if (!v) return gone
    const next = { ...v, voto: body.voto, nota: body.voto ? body.nota || null : null }
    if (apply) Object.assign(v, next)
    return ok({ item: next })
  }
  if (a === 'busca_pronta') {
    const alvo = alvoOf(body.tipo, /^(tiktok|youtube) /.test(body.alvo) ? body.alvo.split(' ')[1] : body.alvo)
    if (typeof alvo !== 'string') return alvo
    if (typeof body.auto !== 'boolean') return bad
    const next = PRONTAS.map((p) => (p.tipo === body.tipo && p.alvo === alvo ? { ...p, auto: body.auto } : p))
    if (!next.some((p) => p.tipo === body.tipo && p.alvo === alvo)) next.push({ id: `000000000000be${String(next.length).padStart(2, '0')}`, tipo: body.tipo, alvo, nome: rotulo(body.tipo, alvo), auto: body.auto })
    if (apply) PRONTAS.splice(0, PRONTAS.length, ...next)
    return ok({ prontas: next })
  }
  if (a === 'busca_pronta_apagar') {
    const next = PRONTAS.filter((p) => p.id !== body.id)
    if (apply) PRONTAS.splice(0, PRONTAS.length, ...next)
    return ok({ prontas: next })
  }
  return null
}
