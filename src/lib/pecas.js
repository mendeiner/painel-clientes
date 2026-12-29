// 6.9.9 The pieces Bruno builds a flow with, in words. The server has the same list (lib/receitas.php) and refuses anything else.
//   ic = the icon (components/FluxoIcones.jsx). texto = the one field a piece asks for.
export const DIAS = [[1, 'seg'], [2, 'ter'], [3, 'qua'], [4, 'qui'], [5, 'sex'], [6, 'sáb'], [7, 'dom']]

export const QUANDO = {
  hora: { nome: 'Num dia e hora', ic: 'relogio', sobre: 'Começa sozinho nos dias que você marcar.' },
  aprovar: { nome: 'Cliente aprovou um post', ic: 'cliente', sobre: 'Começa cerca de 1 minuto depois do sim dele.' },
  ajuste: { nome: 'Cliente pediu ajuste', ic: 'cliente', sobre: 'O pedido já vira tarefa sozinho pelo n8n. Use para algo a mais.' },
  sugestao: { nome: 'Cliente mandou sugestão', ic: 'cliente', sobre: 'Começa quando ele manda uma ideia pelo painel.' },
  gravacao: { nome: 'Cliente pediu gravação', ic: 'cliente', sobre: 'Vale para gravação nova e para mudar a data.' },
  mao: { nome: 'Só quando eu tocar', ic: 'voce', sobre: 'Vira um botão seu. Nunca começa sozinho.' },
}

export const PECAS = {
  se_pc: { grupo: 'se', nome: 'O computador está ligado?', ic: 'pc', usa: [], sobre: 'Memes e pesquisa rodam nele. Se estiver desligado, o fluxo para aqui.' },
  se_livre: { grupo: 'se', nome: 'Nada esperando você?', ic: 'decisao', usa: [], sobre: 'Só continua se não houver meme ou pauta sem resposta. Evita juntar ideias.' },
  se_falta: { grupo: 'se', nome: 'Falta peça na próxima semana?', ic: 'plano', usa: ['notion'], sobre: 'Olha Reel, Meme e Feed no plano e no Notion. Se já estiver completa, para aqui.' },
  memes: { grupo: 'faz', nome: 'Buscar memes', ic: 'memes', usa: ['youtube', 'tiktok', 'claude'], texto: ['Tema', 'Ex.: pizzaria', 80], sobre: 'O computador acha vídeos, o Claude entende a piada e escreve ideias. Elas chegam no Planejamento.' },
  pesquisa: { grupo: 'faz', nome: 'Fazer pesquisa', ic: 'lupa', usa: ['youtube', 'google', 'claude'], texto: ['Tema', 'Ex.: pizza caseira', 80], sobre: 'Lê o que as pessoas perguntam e digitam, e escreve 5 pautas no Planejamento.' },
  plano: { grupo: 'faz', nome: 'Pôr ideias no plano', ic: 'encher', usa: [], sobre: 'Coloca as ideias com Gostei nas vagas da próxima semana, em rascunho. O cliente não vê.' },
  tarefa: { grupo: 'faz', nome: 'Criar tarefa para mim', ic: 'tarefa', usa: [], texto: ['O que fazer', 'Ex.: conferir capa e legenda', 120], sobre: 'Aparece em Hoje, em Suas tarefas. Se veio de um post, já leva o post junto.' },
  avisar: { grupo: 'faz', nome: 'Avisar meu celular', ic: 'celular', usa: [], texto: ['Mensagem', 'Ex.: hora de gravar', 120], sobre: 'Manda um aviso só para você.' },
  resumo: { grupo: 'faz', nome: 'Mandar resumo no celular', ic: 'celular', usa: [], sobre: 'Quantas ideias esperam você e quantas peças faltam na próxima semana.' },
}
export const MAX_PECAS = 8

const p = (peca, texto = PECAS[peca].texto ? '' : null) => ({ peca, texto })
const hora = (dias, h) => ({ tipo: 'hora', dias, hora: h })
const quando = (tipo) => ({ tipo, dias: [], hora: null })
export const MODELOS = [
  { id: 'memes', nome: 'Memes da semana', sobre: 'Toda segunda, se você já respondeu os de antes.', quando: hora([1], '08:00'), passos: [p('se_pc'), p('se_livre'), p('memes'), p('avisar', 'Pedi memes novos. Daqui a pouco chegam.')] },
  { id: 'pesquisa', nome: 'Pautas para a semana', sobre: 'Toda quarta, se faltar peça na próxima semana.', quando: hora([3], '08:00'), passos: [p('se_falta'), p('pesquisa')] },
  { id: 'plano', nome: 'Encher a próxima semana', sobre: 'Toda sexta, usa as ideias de que você gostou.', quando: hora([5], '09:00'), passos: [p('se_falta'), p('plano'), p('resumo')] },
  { id: 'aprovou', nome: 'Cliente aprovou', sobre: 'Cria a tarefa de preparar o post e avisa você.', quando: quando('aprovar'), passos: [p('tarefa', 'Conferir capa, legenda e horário'), p('avisar', 'O cliente aprovou um post.')] },
  { id: 'resumo', nome: 'Resumo da manhã', sobre: 'De segunda a sexta, no seu celular.', quando: hora([1, 2, 3, 4, 5], '08:30'), passos: [p('resumo')] },
  { id: 'botao', nome: 'Memes e pesquisa num toque', sobre: 'Um botão que pede os dois de uma vez.', quando: quando('mao'), passos: [p('memes'), p('pesquisa')] },
]
export const novaPeca = (peca) => p(peca)

/** "seg, qua às 08:00", "Cliente aprovou um post" … */
export function quandoTexto(q) {
  if (q.tipo !== 'hora') return QUANDO[q.tipo].nome
  const d = q.dias.join()
  const dias = d === '1,2,3,4,5,6,7' ? 'Todo dia' : d === '1,2,3,4,5' ? 'Segunda a sexta' : DIAS.filter(([n]) => q.dias.includes(n)).map(([, l]) => l).join(', ')
  return `${dias || 'Escolha o dia'} às ${q.hora}`
}

/** What still has to be filled in before a flow can be saved. '' = nothing. */
export function falta(r) {
  if (!r.nome.trim()) return 'Dê um nome ao fluxo.'
  if (r.quando.tipo === 'hora' && !r.quando.dias.length) return 'Escolha pelo menos um dia.'
  if (r.quando.tipo === 'hora' && !/^\d\d:\d\d$/.test(r.quando.hora ?? '')) return 'Escolha a hora.'
  if (!r.passos.some((x) => PECAS[x.peca].grupo === 'faz')) return 'Falta uma peça que faça algo.'
  const vazia = r.passos.find((x) => PECAS[x.peca].texto && (x.texto ?? '').trim().length < 3)
  return vazia ? `Escreva em "${PECAS[vazia.peca].nome}".` : ''
}
