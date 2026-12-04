// Alertas exibidos na tela do app (sem notificações no celular).
// Calculados em tempo real a partir dos dados; o "já visto" fica gravado no usuário (vale em qualquer aparelho).
import * as B from './backend.js';
import { S, produtosParaRepor, emCompraAberta } from './nucleo.js';
import { num, brl, data, diasAte, diasDesde, comoData, situacaoCertificado, sugestaoReposicao } from './util.js';

export function calcularAlertas() {
  const a = S.alertas, P = [];
  const add = (tipo, k, ord, cor, i, t, d, h) => P.push({ tipo, k, ord, cor, i, t, d, h });
  S.solicitacoes.filter(s => s.status === 'nova').forEach(s => add('nova_solicitacao', 'sol:' + s.id, 1, 'bad', 'inbox', `${s.tipo === 'acabando' ? 'Está acabando' : 'Nova solicitação'}: ${s.produtoNome}`, `${s.nome} · tem ${num(s.qtdDisponivel)} · precisa ${num(s.qtdNecessaria)} ${s.unidade || ''} · ${data(s.criadoEm)}`, '#solicitacoes'));
  produtosParaRepor().forEach(p => { if (!emCompraAberta(p.id)) add('estoque_minimo', `rep:${p.id}:${p.ultimaMovId || ''}`, 2, 'bad', 'alert', `Reposição necessária: ${p.nome}`, `Estoque ${num(p.estoqueAtual)} · mínimo ${num(p.estoqueMinimo)} · sugerido comprar ${num(sugestaoReposicao(p))} ${p.unidade || ''}`, '#reposicao'); });
  S.compras.forEach(c => {
    const dd = diasDesde(c.statusDesde) || 0, rot = `Compra nº ${c.numero}${c.fornecedorNome ? ' — ' + c.fornecedorNome : ''}`, ks = `${c.id}:${c.status}`;
    if (c.status === 'aguardando_aprovacao') add('aguardando_aprovacao', 'apr:' + ks, 3, 'warn', 'clock', `Aguardando aprovação: ${rot}`, `${c.itens.length} item(ns) · há ${dd} dia(s)`, '#compras/' + c.id);
    if (c.status === 'aguardando_orcamento' && dd >= a.diasOrcamento) add('orcamento_pendente', 'orc:' + ks, 4, 'warn', 'wa', `Orçamento pendente: ${rot}`, `Aguardando há ${dd} dia(s)`, '#compras/' + c.id);
    if (c.status === 'orcamento_recebido') add('orcamento_pendente', 'orr:' + ks, 4, 'info', 'file', `Orçamento recebido para análise: ${rot}`, `Valor orçado ${brl(c.valorOrcado)}`, '#compras/' + c.id);
    if (c.status === 'aprovada' && dd >= a.diasCompraAprovada) add('compra_nao_realizada', 'nr:' + ks, 5, 'warn', 'cart', `Compra aprovada ainda não realizada: ${rot}`, `Aprovada há ${dd} dia(s)`, '#compras/' + c.id);
    if (c.status === 'pedido_realizado') { const prev = diasAte(c.previsaoEntrega); const atras = prev !== null ? prev < 0 : dd >= a.diasRecebimento; if (atras) add('aguardando_recebimento', 'rec:' + ks, 5, 'bad', 'truck', `Pedido aguardando recebimento: ${rot}`, prev !== null ? `Previsão de entrega era ${data(c.previsaoEntrega)}` : `Pedido feito há ${dd} dia(s)`, '#compras/' + c.id); }
  });
  const limites = [...(a.diasCertificado || [90, 60, 30, 15, 7, 0])].sort((x, y) => x - y);
  S.certificados.forEach(c => {
    const x = situacaoCertificado(c); if (x.k === 'subst' || x.d === null) return;
    if (x.d < 0) return add('certificado_vencido', `cv:${c.id}:${Math.floor(-x.d / 7)}`, 2, 'bad', 'cert', `Certificado VENCIDO: ${c.titular}`, `${c.tipo || ''} · venceu em ${data(c.vencimento)} (há ${-x.d} dia(s))`, '#certificados');
    const faixa = limites.find(t => t >= x.d); if (faixa === undefined) return;
    add('certificado_vencendo', `cf:${c.id}:${faixa}`, x.d <= 30 ? 2 : 6, x.d <= 30 ? 'bad' : 'warn', 'cert', x.d === 0 ? `Certificado vence HOJE: ${c.titular}` : `Certificado vence em ${x.d} dia(s): ${c.titular}`, `${c.tipo || ''} · vencimento ${data(c.vencimento)} · responsável ${c.responsavel || '—'}`, '#certificados');
  });
  const umaHora = Date.now() - 3600000;
  const recentes = S.solicitacoes.filter(s => (comoData(s.criadoEm) || 0) >= umaHora).length;
  if (recentes > (a.limiteSolicitacoesHora || 25)) add('uso_indevido', 'uso:' + new Date().toISOString().slice(0, 13), 0, 'bad', 'shield', 'Volume anormal de solicitações', `${recentes} solicitações na última hora. Confira e, se necessário, gere um novo QR Code em Configurações.`, '#solicitacoes');
  return P.sort((x, y) => x.ord - y.ord);
}

// Preferências: quais tipos de alerta cada usuário acompanha (padrão: todos)
export const quer = (u, tipo) => { const v = ((u && u.notificacoes) || {})[tipo]; return v === undefined ? true : !!v; };
export const meusAlertas = () => calcularAlertas().filter(x => quer(S.eu, x.tipo) && (x.tipo !== 'aguardando_aprovacao' || S.eu.papel === 'admin' || (S.eu.permissoes || {}).aprovar));
export const visto = x => !!((S.eu && S.eu.alertasVistos) || {})[x.k];
export const naoVistos = () => meusAlertas().filter(x => !visto(x));

export async function marcarVistos(lista) {
  if (!lista.length) return;
  const atuais = { ...((S.eu && S.eu.alertasVistos) || {}) };
  const agora = new Date().toISOString();
  lista.forEach(x => (atuais[x.k] = agora));
  // mantém só os registros dos alertas que ainda existem (o mapa não cresce para sempre)
  const existentes = new Set(calcularAlertas().map(x => x.k));
  Object.keys(atuais).forEach(k => { if (!existentes.has(k)) delete atuais[k]; });
  const l = B.lote(); l.update('usuarios/' + S.uid, { alertasVistos: atuais }); await l.commit();
}
