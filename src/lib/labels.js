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
  pedido_remarcacao: { label: 'Remarcação pedida', cls: 'border border-dashed border-signal text-signal' },
}
export const PLATFORM = { ig_reel: 'Reel', ig_feed: 'Feed', ig_story: 'Story', tiktok: 'TikTok' }
