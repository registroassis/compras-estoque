// Núcleo do painel: estado em tempo real, permissões e operações de negócio (sempre com auditoria).
import * as B from './backend.js';
import { ALERTAS_PADRAO, CATEGORIAS_INICIAIS, SETORES_INICIAIS, UNIDADES_INICIAIS, STATUS_COMPRA, situacaoEstoque } from './util.js';

export const S = {
  eu: null, uid: null, principalUid: null,
  produtos: [], fornecedores: [], compras: [], solicitacoes: [], certificados: [], colaboradores: [], usuarios: [], notificacoes: [],
  listas: { categorias: CATEGORIAS_INICIAIS, setores: SETORES_INICIAIS, unidades: UNIDADES_INICIAIS },
  alertas: { ...ALERTAS_PADRAO },
  carregado: {}
};
const ouvintes = new Set();
export const aoMudar = fn => (ouvintes.add(fn), () => ouvintes.delete(fn));
let agendado = null;
function avisar(chave) { S.carregado[chave] = true; clearTimeout(agendado); agendado = setTimeout(() => ouvintes.forEach(f => f()), 60); }

export const pode = p => !!(S.eu && S.eu.ativo && (S.eu.papel === 'admin' || (S.eu.permissoes || {})[p]));
export const ehAdmin = () => !!(S.eu && S.eu.ativo && S.eu.papel === 'admin');
export const produto = id => S.produtos.find(p => p.id === id);
export const fornecedor = id => S.fornecedores.find(f => f.id === id);
export const compra = id => S.compras.find(c => c.id === id);
export const nomeEu = () => (S.eu && S.eu.nome) || 'Usuário';

const desligar = [];
export function iniciarOuvintes() {
  pararOuvintes();
  const umAnoAtras = new Date(Date.now() - 400 * 86400000);
  desligar.push(
    B.ouvir('produtos', {}, d => { S.produtos = d.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')); avisar('produtos'); }, () => avisar('produtos')),
    B.ouvir('fornecedores', {}, d => { S.fornecedores = d.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')); avisar('fornecedores'); }, () => avisar('fornecedores')),
    B.ouvir('compras', {}, d => { S.compras = d.sort((a, b) => (b.numero || 0) - (a.numero || 0)); avisar('compras'); }, () => avisar('compras')),
    B.ouvir('solicitacoes', { where: [['criadoEm', '>=', umAnoAtras]], orderBy: ['criadoEm', 'desc'] }, d => { S.solicitacoes = d; avisar('solicitacoes'); }, () => avisar('solicitacoes')),
    B.ouvir('certificados', {}, d => { S.certificados = d; avisar('certificados'); }, () => avisar('certificados')),
    B.ouvir('colaboradores', {}, d => { S.colaboradores = d.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')); avisar('colaboradores'); }, () => avisar('colaboradores')),
    B.ouvir('usuarios', {}, d => { S.usuarios = d.sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR')); avisar('usuarios'); }, () => avisar('usuarios')),
    B.ouvirDoc('config/listas', d => { if (d) S.listas = { categorias: d.categorias || CATEGORIAS_INICIAIS, setores: d.setores || SETORES_INICIAIS, unidades: d.unidades || UNIDADES_INICIAIS }; avisar('listas'); }, () => avisar('listas')),
    B.ouvirDoc('config/alertas', d => { S.alertas = { ...ALERTAS_PADRAO, ...(d || {}) }; avisar('alertas'); }, () => avisar('alertas')),
    B.ouvirDoc('usuarios/' + S.uid, d => { if (d) S.eu = d; avisar('eu'); }, () => avisar('eu'))
  );
}
export function pararOuvintes() { S.carregado = {}; while (desligar.length) { try { desligar.pop()(); } catch {} } }

// ---------- Auditoria ----------
export function auditar(w, acao, entidade, entidadeId, descricao, dados = null) {
  const reg = { acao, entidade, entidadeId: entidadeId || '', descricao, uid: S.uid, nome: nomeEu(), em: B.agora() };
  if (dados) reg.dados = JSON.parse(JSON.stringify(dados, (k, v) => (v === undefined ? null : v)));
  w.set('auditoria/' + B.novoId('auditoria'), reg);
}
function diferencas(antes, depois, campos) {
  const d = {};
  campos.forEach(c => { const a = antes ? antes[c] : undefined, b = depois[c]; if (JSON.stringify(a ?? null) !== JSON.stringify(b ?? null)) d[c] = { de: a ?? null, para: b ?? null }; });
  return d;
}

// ---------- Instalação ----------
export async function instalar({ nome, email }) {
  const l = B.lote();
  l.set('usuarios/' + S.uid, { nome, email, papel: 'admin', principal: true, ativo: true, permissoes: {}, notificacoes: {}, criadoEm: B.agora() });
  l.set('config/instalacao', { adminUid: S.uid, em: B.agora() });
  await l.commit();
  const l2 = B.lote();
  const token = gerarToken();
  l2.set('config/publico', { token, geradoEm: B.agora(), geradoPor: nome });
  l2.set('config/listas', { categorias: CATEGORIAS_INICIAIS, setores: SETORES_INICIAIS, unidades: UNIDADES_INICIAIS });
  l2.set('config/alertas', { ...ALERTAS_PADRAO });
  l2.set('config/contadores', { compras: 0 });
  auditar(l2, 'instalacao', 'sistema', '', `Sistema instalado. Administradora principal: ${nome}`);
  await l2.commit();
  await carregarDadosIniciais();
}

// Cadastro inicial (arquivo dados-iniciais.json, preparado a partir das notas fiscais e da lista de colaboradores)
export async function carregarDadosIniciais() {
  let d; try { const r = await fetch('dados-iniciais.json', { cache: 'no-store' }); if (!r.ok) return 0; d = await r.json(); } catch { return 0; }
  const fornIds = {};
  if (d.categorias || d.setores || d.unidades) {
    const l = B.lote(); l.set('config/listas', { categorias: [...new Set([...(S.listas.categorias || []), ...(d.categorias || [])])], setores: [...new Set([...(S.listas.setores || []), ...(d.setores || [])])], unidades: [...new Set([...(S.listas.unidades || []), ...(d.unidades || [])])] }, true); await l.commit();
  }
  for (let i = 0; i < (d.fornecedores || []).length; i += 400) {
    const l = B.lote();
    d.fornecedores.slice(i, i + 400).forEach(f => { const id = B.novoId('fornecedores'); fornIds[f.nome] = id; l.set('fornecedores/' + id, { ativo: true, categorias: [], ...f, criadoEm: B.agora(), criadoPor: nomeEu() }); });
    auditar(l, 'criar', 'fornecedor', '', `Cadastro inicial: ${Math.min(400, d.fornecedores.length - i)} fornecedor(es)`); await l.commit();
  }
  for (let i = 0; i < (d.colaboradores || []).length; i += 400) {
    const l = B.lote();
    d.colaboradores.slice(i, i + 400).forEach(c => l.set('colaboradores/' + B.novoId('colaboradores'), { nome: typeof c === 'string' ? c : c.nome, ativo: true, criadoEm: B.agora(), criadoPor: nomeEu() }));
    auditar(l, 'criar', 'colaborador', '', `Cadastro inicial: ${Math.min(400, d.colaboradores.length - i)} colaborador(es)`); await l.commit();
  }
  for (const p of d.produtos || []) {
    const ini = Number(p.estoqueAtual) || 0;
    await salvarProduto(null, { nome: p.nome, marca: p.marca || '', tamanho: p.tamanho || '', embalagem: p.embalagem || '', imagem: p.imagem || '', categoria: p.categoria || 'Outros materiais', unidade: p.unidade || 'unidade', estoqueMinimo: p.estoqueMinimo ?? null, quantidadeIdeal: p.quantidadeIdeal ?? null, fornecedorId: p.fornecedor ? fornIds[p.fornecedor] || null : null, observacoes: p.observacoes || '', ativo: true }, ini);
  }
  return (d.produtos || []).length;
}
export function gerarToken() { const a = new Uint8Array(12); crypto.getRandomValues(a); return [...a].map(b => b.toString(36).padStart(2, '0')).join('').slice(0, 20); }

// ---------- Produtos ----------
const CAMPOS_PROD = ['nome', 'marca', 'tamanho', 'embalagem', 'imagem', 'categoria', 'unidade', 'estoqueMinimo', 'quantidadeIdeal', 'fornecedorId', 'observacoes', 'ativo'];
const catalogoDe = d => ({ nome: d.nome, marca: d.marca || '', tamanho: d.tamanho || '', embalagem: d.embalagem || '', imagem: d.imagem || '', categoria: d.categoria || '', unidade: d.unidade || '', ativo: d.ativo });
export async function salvarProduto(id, dados, estoqueInicial = 0) {
  const antes = id ? produto(id) : null;
  const novo = !id; id = id || B.novoId('produtos');
  const doc = {}; CAMPOS_PROD.forEach(c => (doc[c] = dados[c] ?? null));
  doc.ativo = dados.ativo !== false; doc.atualizadoEm = B.agora(); doc.atualizadoPor = nomeEu();
  if (novo) {
    return B.transacao(async t => {
      const movId = B.novoId('movimentacoes');
      t.set('produtos/' + id, { ...doc, estoqueAtual: Number(estoqueInicial) || 0, ultimaMovId: movId, criadoEm: B.agora(), criadoPor: nomeEu() });
      t.set('movimentacoes/' + movId, { produtoId: id, produtoNome: doc.nome, categoria: doc.categoria || '', tipo: 'inicial', quantidade: Number(estoqueInicial) || 0, saldoAnterior: 0, saldoNovo: Number(estoqueInicial) || 0, motivo: 'Cadastro do produto (saldo inicial)', unidade: doc.unidade || '', uid: S.uid, responsavel: nomeEu(), em: B.agora() });
      t.set('catalogo/' + id, catalogoDe(doc));
      auditar(t, 'criar', 'produto', id, `Produto cadastrado: ${doc.nome} (saldo inicial ${Number(estoqueInicial) || 0})`, { produto: { ...doc, imagem: doc.imagem ? 'foto' : null } });
      return id;
    });
  }
  const l = B.lote();
  l.update('produtos/' + id, doc);
  l.set('catalogo/' + id, catalogoDe(doc));
  const dif = diferencas(antes, doc, CAMPOS_PROD); if (dif.imagem) dif.imagem = { de: dif.imagem.de ? 'foto' : null, para: dif.imagem.para ? 'nova foto' : null };
  auditar(l, 'editar', 'produto', id, `Produto alterado: ${doc.nome}`, dif);
  await l.commit();
  return id;
}

// tipo: entrada | saida | ajuste (quantidade = novo saldo no ajuste)
export async function movimentar({ produtoId, tipo, quantidade, motivo, compraId = null, atualizarPreco = null }) {
  quantidade = Number(quantidade);
  if (!(quantidade >= 0) || (tipo !== 'ajuste' && quantidade <= 0)) throw new Error('Quantidade inválida.');
  return B.transacao(async t => {
    const p = await t.get('produtos/' + produtoId);
    if (!p) throw new Error('Produto não encontrado.');
    const ant = Number(p.estoqueAtual || 0);
    const novo = tipo === 'entrada' ? ant + quantidade : tipo === 'saida' ? ant - quantidade : quantidade;
    if (novo < 0) throw new Error(`Saldo insuficiente: há ${ant} ${p.unidade || ''} em estoque.`);
    const movId = B.novoId('movimentacoes');
    const mov = { produtoId, produtoNome: p.nome, categoria: p.categoria || '', unidade: p.unidade || '', tipo, quantidade: tipo === 'ajuste' ? novo - ant : quantidade, saldoAnterior: ant, saldoNovo: novo, motivo: motivo || '', compraId, uid: S.uid, responsavel: nomeEu(), em: B.agora() };
    t.set('movimentacoes/' + movId, mov);
    const upd = { estoqueAtual: novo, ultimaMovId: movId, atualizadoEm: B.agora(), atualizadoPor: nomeEu() };
    if (atualizarPreco !== null) upd.precoReferencia = atualizarPreco;
    t.update('produtos/' + produtoId, upd);
    const rot = { entrada: 'Entrada', saida: 'Saída', ajuste: 'Ajuste de inventário' }[tipo];
    auditar(t, tipo, 'estoque', produtoId, `${rot} de ${Math.abs(mov.quantidade)} ${p.unidade || ''} — ${p.nome} (saldo ${ant} → ${novo})${motivo ? ' · ' + motivo : ''}`);
  });
}

// ---------- Solicitações dos colaboradores ----------
export async function atualizarSolicitacoes(ids, campos, descricao) {
  const l = B.lote();
  ids.forEach(id => l.update('solicitacoes/' + id, { ...campos, tratadoEm: B.agora(), tratadoPor: nomeEu() }));
  auditar(l, 'solicitacao', 'solicitacao', ids.join(','), descricao);
  await l.commit();
}

// ---------- Compras ----------
export const totalCompra = (c, campo) => (c.itens || []).reduce((s, i) => s + (Number(i[campo]) || 0) * (Number(i.qtd) || 0), 0);
function hist(c, status, nota) { return [...(c ? c.historico || [] : []), { status, em: new Date(), por: nomeEu(), uid: S.uid, nota: nota || '' }]; }

export async function criarCompra({ fornecedorId, itens, status, observacoes, responsavel, solicitacaoIds = [] }) {
  if (!itens.length) throw new Error('Inclua pelo menos um item.');
  if (status !== 'aguardando_aprovacao' && !pode('aprovar')) status = 'aguardando_aprovacao';
  const f = fornecedorId ? fornecedor(fornecedorId) : null;
  return B.transacao(async t => {
    const cont = await t.get('config/contadores');
    const numero = (cont && cont.compras ? cont.compras : 0) + 1;
    const id = B.novoId('compras');
    const nota = status === 'aguardando_aprovacao' ? 'Compra criada' : `Compra criada e aprovada por ${nomeEu()}`;
    const c = {
      numero, status, fornecedorId: fornecedorId || null, fornecedorNome: f ? f.nome : '', itens, observacoes: observacoes || '', responsavel: responsavel || nomeEu(),
      solicitacaoIds, valorOrcado: 0, valorComprado: 0, dataPedido: null, previsaoEntrega: null, dataRecebimento: null,
      criadoEm: B.agora(), criadoPor: nomeEu(), atualizadoEm: B.agora(), statusDesde: B.agora(), historico: hist(null, status, nota)
    };
    if (status !== 'aguardando_aprovacao') { c.aprovadoPor = nomeEu(); c.aprovadoEm = B.agora(); }
    t.set('config/contadores', { compras: numero }, true);
    t.set('compras/' + id, c);
    solicitacaoIds.forEach(sid => t.update('solicitacoes/' + sid, { status: 'em_compra', compraId: id, compraNumero: numero, tratadoEm: B.agora(), tratadoPor: nomeEu() }));
    auditar(t, 'criar', 'compra', id, `Compra nº ${numero} criada (${itens.length} item(ns))${f ? ' — ' + f.nome : ''} · ${STATUS_COMPRA[status].r}`, { itens });
    return id;
  });
}

// Junta várias compras abertas numa só: soma itens iguais, leva as solicitações junto
// e marca as outras como canceladas ("unificada na compra nº X"), sem rejeitar as solicitações.
export const STATUS_ABERTOS = ['aguardando_aprovacao', 'aguardando_orcamento', 'orcamento_recebido', 'aprovada'];
export async function juntarCompras(destinoId, outrasIds) {
  return B.transacao(async t => {
    const dest = await t.get('compras/' + destinoId);
    const outras = [];
    for (const id of outrasIds) outras.push(await t.get('compras/' + id));
    if (!dest || !STATUS_ABERTOS.includes(dest.status)) throw new Error('A compra principal precisa estar aberta (antes do pedido ao fornecedor).');
    if (outras.some(o => !o || !STATUS_ABERTOS.includes(o.status))) throw new Error('Só é possível juntar compras que ainda não foram pedidas ao fornecedor.');
    const itens = (dest.itens || []).map(i => ({ ...i }));
    for (const o of outras) for (const n of o.itens || []) {
      const ex = n.produtoId ? itens.find(i => i.produtoId === n.produtoId) : itens.find(i => !i.produtoId && i.produtoNome.toLowerCase() === n.produtoNome.toLowerCase());
      if (ex) { ex.qtd = Number(ex.qtd) + Number(n.qtd); ex.solicitacaoIds = [...(ex.solicitacaoIds || []), ...(n.solicitacaoIds || [])]; ex.solicitantes = [...new Set([...(ex.solicitantes || []), ...(n.solicitantes || [])])]; }
      else itens.push({ ...n });
    }
    const nums = outras.map(o => o.numero).join(', ');
    const solic = [...(dest.solicitacaoIds || [])];
    const obs = [dest.observacoes, ...outras.map(o => o.observacoes)].filter(Boolean).join(' | ');
    for (const o of outras) {
      (o.solicitacaoIds || []).forEach(sid => { solic.push(sid); t.update('solicitacoes/' + sid, { compraId: destinoId, compraNumero: dest.numero, tratadoEm: B.agora(), tratadoPor: nomeEu() }); });
      t.update('compras/' + o.id, { status: 'cancelada', statusDesde: B.agora(), atualizadoEm: B.agora(), unificadaEm: destinoId, solicitacaoIds: [], historico: hist(o, 'cancelada', `Unificada na compra nº ${dest.numero}`) });
    }
    const upd = { itens, solicitacaoIds: solic, observacoes: obs, atualizadoEm: B.agora(), historico: hist(dest, dest.status, `Compra(s) nº ${nums} unificada(s) nesta`) };
    upd.valorOrcado = totalCompra(upd, 'valorUnitOrcado'); upd.valorComprado = totalCompra(upd, 'valorUnitComprado');
    t.update('compras/' + destinoId, upd);
    auditar(t, 'editar', 'compra', destinoId, `Compras nº ${nums} unificadas na compra nº ${dest.numero} (${itens.length} item(ns))`);
  });
}

export async function adicionarACompra(compraId, novosItens, solicitacaoIds = []) {
  const c = compra(compraId);
  const itens = [...c.itens];
  novosItens.forEach(n => {
    const ex = n.produtoId && itens.find(i => i.produtoId === n.produtoId);
    if (ex) { ex.qtd = Number(ex.qtd) + Number(n.qtd); ex.solicitacaoIds = [...(ex.solicitacaoIds || []), ...(n.solicitacaoIds || [])]; ex.solicitantes = [...(ex.solicitantes || []), ...(n.solicitantes || [])]; }
    else itens.push(n);
  });
  const l = B.lote();
  l.update('compras/' + compraId, { itens, solicitacaoIds: [...(c.solicitacaoIds || []), ...solicitacaoIds], atualizadoEm: B.agora(), historico: hist(c, c.status, `${novosItens.length} item(ns) incluído(s)`) });
  solicitacaoIds.forEach(sid => l.update('solicitacoes/' + sid, { status: 'em_compra', compraId, compraNumero: c.numero, tratadoEm: B.agora(), tratadoPor: nomeEu() }));
  auditar(l, 'editar', 'compra', compraId, `Compra nº ${c.numero}: ${novosItens.length} item(ns) incluído(s)`, { itens: novosItens });
  await l.commit();
}

export async function atualizarCompra(compraId, campos, { novoStatus = null, nota = '', descricao = '' } = {}) {
  const c = compra(compraId);
  const upd = { ...campos, atualizadoEm: B.agora() };
  if (novoStatus && novoStatus !== c.status) {
    upd.status = novoStatus; upd.statusDesde = B.agora();
    if (novoStatus === 'aprovada' || (c.status === 'aguardando_aprovacao' && novoStatus !== 'cancelada')) { upd.aprovadoPor = nomeEu(); upd.aprovadoEm = B.agora(); }
    if (novoStatus === 'pedido_realizado') { upd.compradoPor = nomeEu(); }
  }
  upd.historico = hist(c, novoStatus || c.status, nota || descricao);
  if (upd.itens) { upd.valorOrcado = totalCompra(upd, 'valorUnitOrcado'); upd.valorComprado = totalCompra(upd, 'valorUnitComprado'); }
  const l = B.lote();
  l.update('compras/' + compraId, upd);
  if (novoStatus === 'cancelada') (c.solicitacaoIds || []).forEach(sid => l.update('solicitacoes/' + sid, { status: 'rejeitada', motivo: 'Compra cancelada: ' + nota, tratadoEm: B.agora(), tratadoPor: nomeEu() }));
  auditar(l, novoStatus ? 'status' : 'editar', 'compra', compraId, `Compra nº ${c.numero}: ${descricao || (novoStatus ? STATUS_COMPRA[c.status].r + ' → ' + STATUS_COMPRA[novoStatus].r : 'dados alterados')}${nota ? ' · ' + nota : ''}`);
  await l.commit();
}

// Recebimento: atualiza o estoque de cada produto e a compra na mesma transação.
// Compras com muitos produtos são gravadas em etapas de até 8 produtos (limite das regras de segurança).
export async function registrarRecebimento(compraId, recebidos, opts) {
  const validos = recebidos.filter(r => r.qtd > 0);
  const porProduto = [...new Set(validos.filter(r => r.produtoId).map(r => r.produtoId))];
  const etapas = [];
  for (let i = 0; i < porProduto.length; i += 8) etapas.push(porProduto.slice(i, i + 8));
  if (!etapas.length) etapas.push([]);
  let completo = false;
  for (let k = 0; k < etapas.length; k++) {
    const ids = new Set(etapas[k]);
    const parte = validos.filter(r => (r.produtoId ? ids.has(r.produtoId) : k === 0));
    completo = await receberEtapa(compraId, parte, opts, etapas.length > 1 ? ` (etapa ${k + 1}/${etapas.length})` : '');
  }
  return completo;
}
async function receberEtapa(compraId, recebidos, { dataRecebimento, atualizarPrecos, nota }, sufixo) {
  return B.transacao(async t => {
    const c = await t.get('compras/' + compraId);
    if (!c) throw new Error('Compra não encontrada.');
    const prods = {};
    for (const r of recebidos) if (r.produtoId && !prods[r.produtoId]) prods[r.produtoId] = await t.get('produtos/' + r.produtoId);
    const itens = c.itens.map(i => ({ ...i }));
    const somas = {}, linhas = [];
    for (const r of recebidos) {
      const it = itens[r.indice];
      it.qtdRecebida = (Number(it.qtdRecebida) || 0) + r.qtd;
      if (r.valorUnit !== null && r.valorUnit !== undefined) it.valorUnitComprado = r.valorUnit;
      if (!r.produtoId) { linhas.push(`${it.produtoNome}: ${r.qtd} (sem controle de estoque)`); continue; }
      somas[r.produtoId] = somas[r.produtoId] || { qtd: 0, valor: null };
      somas[r.produtoId].qtd += r.qtd;
      if (r.valorUnit) somas[r.produtoId].valor = r.valorUnit;
    }
    for (const [pid, sm] of Object.entries(somas)) {
      const p = prods[pid];
      if (!p) throw new Error('Produto da compra não encontrado no cadastro.');
      const ant = Number(p.estoqueAtual || 0), novo = ant + sm.qtd;
      const movId = B.novoId('movimentacoes');
      t.set('movimentacoes/' + movId, { produtoId: pid, produtoNome: p.nome, categoria: p.categoria || '', unidade: p.unidade || '', tipo: 'entrada', quantidade: sm.qtd, saldoAnterior: ant, saldoNovo: novo, motivo: `Recebimento da compra nº ${c.numero}${c.fornecedorNome ? ' — ' + c.fornecedorNome : ''}`, compraId, valorUnit: sm.valor, uid: S.uid, responsavel: nomeEu(), em: B.agora() });
      const upd = { estoqueAtual: novo, ultimaMovId: movId, ultimaCompra: dataRecebimento, atualizadoEm: B.agora(), atualizadoPor: nomeEu() };
      if (atualizarPrecos && sm.valor) upd.precoReferencia = sm.valor;
      t.update('produtos/' + pid, upd);
      linhas.push(`${p.nome}: +${sm.qtd} (saldo ${ant} → ${novo})`);
    }
    const completo = itens.every(i => (Number(i.qtdRecebida) || 0) >= Number(i.qtd));
    const status = completo ? 'recebida' : c.status;
    const upd = { itens, valorComprado: totalCompra({ itens }, 'valorUnitComprado'), recebidoPor: nomeEu(), dataRecebimento, atualizadoEm: B.agora(), historico: hist(c, status, (completo ? 'Recebimento concluído' : 'Recebimento parcial') + sufixo + (nota ? ' · ' + nota : '')) };
    if (status !== c.status) { upd.status = status; upd.statusDesde = B.agora(); }
    t.update('compras/' + compraId, upd);
    if (completo) (c.solicitacaoIds || []).forEach(sid => t.update('solicitacoes/' + sid, { status: 'atendida', tratadoEm: B.agora(), tratadoPor: nomeEu() }));
    auditar(t, 'recebimento', 'compra', compraId, `Compra nº ${c.numero}: ${completo ? 'recebimento concluído' : 'recebimento parcial'}${sufixo} — ${linhas.join('; ')}`);
    return completo;
  });
}

// ---------- Fornecedores / certificados / colaboradores ----------
export async function salvarSimples(colecao, entidade, id, dados, rotulo) {
  const antes = id ? (S[colecao] || []).find(x => x.id === id) : null;
  const novo = !id; id = id || B.novoId(colecao);
  const l = B.lote();
  const doc = { ...dados, atualizadoEm: B.agora(), atualizadoPor: nomeEu() };
  if (novo) { doc.criadoEm = B.agora(); doc.criadoPor = nomeEu(); l.set(`${colecao}/${id}`, doc); }
  else l.update(`${colecao}/${id}`, doc);
  auditar(l, novo ? 'criar' : 'editar', entidade, id, `${novo ? 'Cadastro' : 'Alteração'}: ${rotulo}`, novo ? dados : diferencas(antes, dados, Object.keys(dados)));
  await l.commit();
  return id;
}

export function produtosParaRepor() {
  return S.produtos.filter(p => p.ativo !== false && situacaoEstoque(p).k === 'repor');
}
// Produtos com reposição já em andamento (em compra aberta)
export function emCompraAberta(produtoId) {
  return S.compras.find(c => !['recebida', 'cancelada'].includes(c.status) && (c.itens || []).some(i => i.produtoId === produtoId && (Number(i.qtdRecebida) || 0) < Number(i.qtd)));
}
