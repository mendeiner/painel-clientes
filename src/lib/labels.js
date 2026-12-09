// The API sends codes; the app owns the PT-BR labels (Decision log 1.1).
export const POST_STATUS = {
  // short label for chips; `long` is used on the post detail page (Bruno, look review)
  gravacao: { label: 'A gravar', long: 'Aguardando gravação', cls: 'bg-navy/[0.06] text-navy/70' },
  em_producao: { label: 'Em produção', cls: 'bg-navy/10 text-navy' },
  para_aprovar: { label: 'Para aprovar', long: 'Esperando sua aprovação', cls: 'bg-signal text-paper' },
  // 2.2: "Para aprovar" in Notion, already answered by the client (Bruno moves the post on)
  aprovado: { label: 'Aprovado ✓', long: 'Aprovado por você ✓', cls: 'bg-navy/10 text-navy' },
  ajuste_pedido: { label: 'Ajuste pedido', long: 'Você pediu ajuste', cls: 'border border-signal text-signal' },
  agendado: { label: 'Agendado', cls: 'bg-navy text-paper' },
  publicado: { label: 'Publicado ✓', cls: 'border border-navy/30 text-navy' },
}
export const RECORDING_STATUS = {
  confirmada: { label: 'Confirmada', cls: 'bg-navy text-paper' },
  a_confirmar: { label: 'A confirmar', cls: 'border border-dashed border-navy/40 text-navy' },
  solicitada_cliente: { label: 'Solicitada', cls: 'border border-dashed border-navy/40 text-navy' },
  // 2.4: waits for Bruno, not for the client → no red (red = "needs your attention")
  pedido_remarcacao: { label: 'Remarcação pedida', cls: 'border border-dashed border-navy/40 text-navy/70' },
}
export const PLATFORM = { ig_reel: 'Reel', ig_feed: 'Feed', ig_story: 'Story', tiktok: 'TikTok' }
// 2.3 suggestions. Red stays reserved for "needs your attention" (Decision log 1.5): no status here is red.
export const SUGGESTION_TYPE = { reel: 'Reel', trend_audio: 'Trend/Áudio', estilo: 'Estilo', ideia: 'Ideia' }
export const SUGGESTION_STATUS = {
  recebida: { label: 'Recebida', cls: 'border border-navy/25 text-navy/70' },
  em_analise: { label: 'Em análise', cls: 'bg-navy/10 text-navy' },
  vai_virar_post: { label: 'Vai virar post ✓', cls: 'bg-navy text-paper' },
  nao_desta_vez: { label: 'Não desta vez', cls: 'bg-navy/[0.05] text-navy/50' },
}
