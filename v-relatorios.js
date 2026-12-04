// Relatórios com exportação para Excel e PDF.
import * as B from './backend.js';
import { S, produto, fornecedor, auditar } from './nucleo.js';
import { esc, ic, $, $$, num, brl, data, dataHora, isoDia, comoData, toast, situacaoEstoque, situacaoCertificado, sugestaoReposicao, STATUS_COMPRA, STATUS_SOLIC, cpfCnpj, descProduto } from './util.js';
import { dataCompra } from './v-painel.js';

const hoje = new Date();
const F = { rel: 'estoque', de: isoDia(new Date(hoje.getFullYear(), hoje.getMonth() - 2, 1)), ate: isoDia(), fornecedor: '', categoria: '', colaborador: '' };
const noPeriodo = d => { d = comoData(d); return d && d >= new Date(F.de + 'T00:00') && d <= new Date(F.ate + 'T23:59:59'); };
const catDe = i => i.categoria || (produto(i.produtoId) || {}).categoria || 'Outros materiais';
const recebidas = () => S.compras.filter(c => c.status === 'recebida' && noPeriodo(dataCompra(c)) && (!F.fornecedor || c.fornecedorId === F.fornecedor));

const REL = {
  estoque: { t: 'Posição atual do estoque', f: ['categoria'], gerar: () => { const ps = S.produtos.filter(p => p.ativo !== false && (!F.categoria || p.categoria === F.categoria)); return { colunas: [['Produto', 'nome'], ['Marca · tamanho · embalagem', 'desc'], ['Categoria', 'categoria'], ['Unidade', 'unidade'], ['Estoque atual', 'estoqueAtual', 'num'], ['Mínimo', 'estoqueMinimo', 'num'], ['Ideal', 'quantidadeIdeal', 'num'], ['Situação', 'sit'], ['Fornecedor', 'forn']], linhas: ps.map(p => ({ ...p, desc: descProduto(p), sit: situacaoEstoque(p).r, forn: (fornecedor(p.fornecedorId) || {}).nome || '' })) }; } },
  minimo: { t: 'Produtos abaixo do mínimo', f: ['categoria'], gerar: () => { const ps = S.produtos.filter(p => p.ativo !== false && situacaoEstoque(p).k === 'repor' && (!F.categoria || p.categoria === F.categoria)); return { colunas: [['Produto', 'nome'], ['Marca · tamanho · embalagem', 'desc'], ['Categoria', 'categoria'], ['Unidade', 'unidade'], ['Atual', 'estoqueAtual', 'num'], ['Mínimo', 'estoqueMinimo', 'num'], ['Ideal', 'quantidadeIdeal', 'num'], ['Sugerido comprar', 'sug', 'num'], ['Fornecedor', 'forn']], linhas: ps.map(p => ({ ...p, desc: descProduto(p), sug: sugestaoReposicao(p), forn: (fornecedor(p.fornecedorId) || {}).nome || '' })) }; } },
  solicitacoes: { t: 'Solicitações por colaborador', f: ['periodo', 'colaborador'], gerar: () => { const ss = S.solicitacoes.filter(s => noPeriodo(s.criadoEm) && (!F.colaborador || s.nome === F.colaborador)); const res = {}; ss.forEach(s => { res[s.nome] = (res[s.nome] || 0) + 1; }); return { resumo: Object.entries(res).sort((a, b) => b[1] - a[1]).map(([n, q]) => `${n}: ${q}`).join(' · '), colunas: [['Data e hora', 'criadoEm', 'datahora'], ['Colaborador', 'nome'], ['Setor', 'setor'], ['Produto', 'produtoNome'], ['Tipo', 'tp'], ['Tinha', 'qtdDisponivel', 'num'], ['Pediu', 'qtdNecessaria', 'num'], ['Unidade', 'unidade'], ['Situação', 'st'], ['Compra nº', 'compraNumero'], ['Observações', 'observacoes']], linhas: [...ss].sort((a, b) => a.nome.localeCompare(b.nome) || comoData(a.criadoEm) - comoData(b.criadoEm)).map(s => ({ ...s, tp: s.tipo === 'acabando' ? 'Está acabando' : 'Comprar', st: (STATUS_SOLIC[s.status] || {}).r || s.status })) }; } },
  periodo: { t: 'Compras por período', f: ['periodo', 'fornecedor'], gerar: () => { const cs = S.compras.filter(c => noPeriodo(dataCompra(c)) && (!F.fornecedor || c.fornecedorId === F.fornecedor)); return { colunas: [['Nº', 'numero'], ['Criada em', 'criadoEm', 'data'], ['Fornecedor', 'fornecedorNome'], ['Itens', 'itensTxt'], ['Status', 'st'], ['Responsável', 'responsavel'], ['Aprovada por', 'aprovadoPor'], ['Pedido', 'dataPedido', 'data'], ['Recebimento', 'dataRecebimento', 'data'], ['Recebido por', 'recebidoPor'], ['Valor orçado', 'valorOrcado', 'brl'], ['Valor comprado', 'valorComprado', 'brl']], linhas: cs.map(c => ({ ...c, itensTxt: c.itens.map(i => `${i.produtoNome} (${num(i.qtd)})`).join('; '), st: STATUS_COMPRA[c.status].r })), total: { valorOrcado: true, valorComprado: true } }; } },
  fornecedor: { t: 'Compras por fornecedor', f: ['periodo', 'fornecedor'], gerar: () => { const g = {}; recebidas().forEach(c => { const k = c.fornecedorNome || '— sem fornecedor —'; g[k] = g[k] || { nome: k, qtd: 0, valor: 0, ultima: null }; g[k].qtd++; g[k].valor += Number(c.valorComprado) || 0; const d = dataCompra(c); if (!g[k].ultima || d > g[k].ultima) g[k].ultima = d; }); const tot = Object.values(g).reduce((s, x) => s + x.valor, 0); return { colunas: [['Fornecedor', 'nome'], ['Compras recebidas', 'qtd', 'num'], ['Valor total', 'valor', 'brl'], ['% do total', 'pct'], ['Ticket médio', 'medio', 'brl'], ['Última compra', 'ultima', 'data']], linhas: Object.values(g).sort((a, b) => b.valor - a.valor).map(x => ({ ...x, pct: tot ? (x.valor / tot * 100).toFixed(1).replace('.', ',') + '%' : '', medio: x.valor / x.qtd })), total: { valor: true, qtd: true } }; } },
  categoria: { t: 'Gastos por categoria', f: ['periodo', 'fornecedor', 'categoria'], gerar: () => { const g = {}; recebidas().forEach(c => c.itens.forEach(i => { const k = catDe(i); if (F.categoria && k !== F.categoria) return; g[k] = g[k] || { cat: k, itens: 0, valor: 0 }; g[k].itens += Number(i.qtdRecebida) || 0; g[k].valor += (Number(i.valorUnitComprado) || 0) * (Number(i.qtdRecebida) || 0); })); const tot = Object.values(g).reduce((s, x) => s + x.valor, 0); return { colunas: [['Categoria', 'cat'], ['Quantidade recebida', 'itens', 'num'], ['Valor', 'valor', 'brl'], ['% do total', 'pct']], linhas: Object.values(g).sort((a, b) => b.valor - a.valor).map(x => ({ ...x, pct: tot ? (x.valor / tot * 100).toFixed(1).replace('.', ',') + '%' : '' })), total: { valor: true } }; } },
  movimentacao: { t: 'Histórico de movimentação', f: ['periodo', 'categoria'], async: true, gerar: async () => { const ms = await B.listar('movimentacoes', { where: [['em', '>=', new Date(F.de + 'T00:00')], ['em', '<=', new Date(F.ate + 'T23:59:59')]], orderBy: ['em', 'asc'] }); const T = { entrada: 'Entrada', saida: 'Saída', ajuste: 'Ajuste', inicial: 'Saldo inicial' }; return { colunas: [['Data e hora', 'em', 'datahora'], ['Tipo', 'tp'], ['Produto', 'produtoNome'], ['Categoria', 'categoria'], ['Quantidade', 'quantidade', 'num'], ['Saldo anterior', 'saldoAnterior', 'num'], ['Saldo novo', 'saldoNovo', 'num'], ['Motivo', 'motivo'], ['Responsável', 'responsavel']], linhas: ms.filter(m => !F.categoria || m.categoria === F.categoria).map(m => ({ ...m, tp: T[m.tipo] })) }; } },
  certificados: { t: 'Certificados e vencimentos', f: [], gerar: () => ({ colunas: [['Titular', 'titular'], ['CPF/CNPJ', 'doc'], ['Tipo', 'tipo'], ['Autoridade certificadora', 'autoridade'], ['Emissão', 'emissao', 'data'], ['Vencimento', 'vencimento', 'data'], ['Dias', 'dias', 'num'], ['Situação', 'sit'], ['Responsável', 'responsavel'], ['Observações', 'observacoes']], linhas: S.certificados.filter(c => c.situacao !== 'substituido').map(c => { const s = situacaoCertificado(c); return { ...c, doc: cpfCnpj(c.documento || ''), dias: s.d, sit: s.r }; }).sort((a, b) => (a.dias ?? 9e9) - (b.dias ?? 9e9)) }) }
};

const fmt = (v, t) => t === 'num' ? num(v) : t === 'brl' ? brl(v) : t === 'data' ? data(v) : t === 'datahora' ? dataHora(v) : (v ?? '');
let ultimo = null;

export async function render(el, nav) {
  nav.subtitulo('Escolha o relatório, ajuste os filtros e exporte em Excel ou PDF.');
  const r = REL[F.rel];
  const colabs = [...new Set(S.solicitacoes.map(s => s.nome))].sort();
  el.innerHTML = `
  <div class="grid" style="grid-template-columns:260px minmax(0,1fr)" id="rel-g">
    <div class="card pad0" style="padding:8px">${Object.entries(REL).map(([k, x]) => `<button class="btn ghost block" style="justify-content:flex-start;${F.rel === k ? 'background:var(--gold-100);color:var(--navy-900)' : ''}" data-r="${k}">${ic('file')} ${x.t}</button>`).join('')}</div>
    <div class="stack">
      <div class="card"><div class="card-h"><h2>${r.t}</h2><div class="row"><button class="btn" id="x-xls">${ic('xls')} Excel</button><button class="btn primary" id="x-pdf">${ic('pdf')} PDF</button></div></div>
        <div class="filters" style="margin:0">
          ${r.f.includes('periodo') ? `<label class="f">De<input type="date" class="inp" id="r-de" value="${F.de}"></label><label class="f">Até<input type="date" class="inp" id="r-ate" value="${F.ate}"></label>` : ''}
          ${r.f.includes('fornecedor') ? `<label class="f">Fornecedor<select class="inp" id="r-forn"><option value="">Todos</option>${S.fornecedores.map(f => `<option value="${esc(f.id)}" ${F.fornecedor === f.id ? 'selected' : ''}>${esc(f.nome)}</option>`).join('')}</select></label>` : ''}
          ${r.f.includes('categoria') ? `<label class="f">Categoria<select class="inp" id="r-cat"><option value="">Todas</option>${S.listas.categorias.map(c => `<option ${F.categoria === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>` : ''}
          ${r.f.includes('colaborador') ? `<label class="f">Colaborador<select class="inp" id="r-col"><option value="">Todos</option>${colabs.map(c => `<option ${F.colaborador === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>` : ''}
        </div></div>
      <div id="r-prev"><div class="spinner"></div></div>
    </div></div>`;
  if (window.innerWidth < 900) $('#rel-g').style.gridTemplateColumns = '1fr';
  $$('[data-r]').forEach(b => (b.onclick = () => { F.rel = b.dataset.r; render(el, nav); }));
  [['#r-de', 'de'], ['#r-ate', 'ate'], ['#r-forn', 'fornecedor'], ['#r-cat', 'categoria'], ['#r-col', 'colaborador']].forEach(([s, k]) => { const i = $(s); if (i) i.onchange = () => { F[k] = i.value; render(el, nav); }; });
  $('#x-xls').onclick = () => exportar('xlsx');
  $('#x-pdf').onclick = () => exportar('pdf');
  try {
    const d = await r.gerar(); ultimo = { ...d, titulo: r.t, rel: F.rel };
    if (!$('#r-prev')) return;
    const tot = d.total ? d.colunas.map(([, k, t]) => (d.total[k] ? fmt(d.linhas.reduce((s, l) => s + (Number(l[k]) || 0), 0), t) : '')) : null;
    $('#r-prev').innerHTML = `${d.resumo ? `<div class="alert-box info" style="margin-bottom:10px">${esc(d.resumo)}</div>` : ''}<div class="small muted" style="margin-bottom:6px">${d.linhas.length} linha(s)</div>
      <div class="tbl-wrap" style="max-height:62vh"><table class="tbl"><thead><tr>${d.colunas.map(([t, , tp]) => `<th class="${tp === 'num' || tp === 'brl' ? 'num' : ''}">${t}</th>`).join('')}</tr></thead>
      <tbody>${d.linhas.map(l => `<tr>${d.colunas.map(([, k, tp]) => `<td class="${tp === 'num' || tp === 'brl' ? 'num' : 'small'}">${esc(fmt(l[k], tp))}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${d.colunas.length}" class="empty">Sem dados para os filtros escolhidos.</td></tr>`}</tbody>
      ${tot ? `<tfoot><tr>${tot.map((v, i) => `<td class="num"><b>${i === 0 ? 'Total' : esc(v)}</b></td>`).join('')}</tr></tfoot>` : ''}</table></div>`;
  } catch (e) { $('#r-prev').innerHTML = `<div class="alert-box bad">Erro ao gerar: ${esc(e.message)}</div>`; }
}

function filtrosTexto() {
  const r = REL[ultimo.rel], p = [];
  if (r.f.includes('periodo')) p.push(`Período: ${data(F.de)} a ${data(F.ate)}`);
  if (F.fornecedor && r.f.includes('fornecedor')) p.push('Fornecedor: ' + ((fornecedor(F.fornecedor) || {}).nome || ''));
  if (F.categoria && r.f.includes('categoria')) p.push('Categoria: ' + F.categoria);
  if (F.colaborador && r.f.includes('colaborador')) p.push('Colaborador: ' + F.colaborador);
  return p.join(' · ');
}
async function exportar(tipo) {
  if (!ultimo) return;
  const { XLSX, jsPDF, autoTable } = await import('./rel.js');
  const nomeArq = `${ultimo.titulo} - ${new Date().toLocaleDateString('pt-BR').replace(/\//g, '-')}`;
  const valor = (v, t) => (t === 'num' || t === 'brl') ? (v === null || v === undefined || v === '' ? '' : Number(v)) : t === 'data' || t === 'datahora' ? fmt(v, t) : (v ?? '');
  if (tipo === 'xlsx') {
    const aoa = [[ultimo.titulo + ' — Registro Assis'], [filtrosTexto() || 'Sem filtros'], [`Gerado em ${new Date().toLocaleString('pt-BR')} por ${S.eu.nome}`], [], ultimo.colunas.map(c => c[0]), ...ultimo.linhas.map(l => ultimo.colunas.map(([, k, t]) => valor(l[k], t)))];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = ultimo.colunas.map(([t, k]) => ({ wch: Math.min(50, Math.max(t.length, ...ultimo.linhas.slice(0, 200).map(l => String(l[k] ?? '').length)) + 2) }));
    const range = XLSX.utils.decode_range(ws['!ref']);
    for (let R = 5; R <= range.e.r; R++) ultimo.colunas.forEach(([, , t], C) => { const c = ws[XLSX.utils.encode_cell({ r: R, c: C })]; if (c && t === 'brl' && typeof c.v === 'number') c.z = '"R$" #,##0.00'; });
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Relatório'); XLSX.writeFile(wb, nomeArq + '.xlsx');
  } else {
    const doc = new jsPDF({ orientation: ultimo.colunas.length > 6 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
    const W = doc.internal.pageSize.getWidth();
    const cab = () => { doc.setFillColor(14, 39, 71); doc.rect(0, 0, W, 58, 'F'); doc.setFillColor(196, 160, 82); doc.rect(0, 58, W, 3, 'F'); doc.setTextColor(255); doc.setFont('times', 'bold'); doc.setFontSize(15); doc.text(ultimo.titulo, 36, 27); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(214, 184, 116); doc.text('REGISTRO ASSIS · GESTÃO DE COMPRAS E ESTOQUE', 36, 44); };
    cab();
    doc.setTextColor(74, 85, 104); doc.setFontSize(9); doc.text(filtrosTexto() || ' ', 36, 80);
    if (ultimo.resumo) doc.text(doc.splitTextToSize(ultimo.resumo, W - 72), 36, 94);
    const corpo = ultimo.linhas.map(l => ultimo.colunas.map(([, k, t]) => String(fmt(l[k], t))));
    const foot = ultimo.total ? [ultimo.colunas.map(([, k, t], i) => i === 0 ? 'Total' : ultimo.total[k] ? fmt(ultimo.linhas.reduce((s, l) => s + (Number(l[k]) || 0), 0), t) : '')] : undefined;
    autoTable(doc, { head: [ultimo.colunas.map(c => c[0])], body: corpo, foot, startY: ultimo.resumo ? 108 : 92, margin: { left: 36, right: 36, top: 74 }, styles: { fontSize: 8, cellPadding: 4, lineColor: [227, 232, 239], lineWidth: 0.5 }, headStyles: { fillColor: [22, 54, 95], textColor: 255, fontStyle: 'bold' }, footStyles: { fillColor: [246, 239, 221], textColor: [14, 39, 71], fontStyle: 'bold' }, alternateRowStyles: { fillColor: [247, 249, 252] },
      columnStyles: Object.fromEntries(ultimo.colunas.map(([, , t], i) => [i, t === 'num' || t === 'brl' ? { halign: 'right' } : {}])),
      didDrawPage: () => { cab(); const H = doc.internal.pageSize.getHeight(); doc.setFontSize(7.5); doc.setTextColor(122, 133, 151); doc.text(`Gerado em ${new Date().toLocaleString('pt-BR')} por ${S.eu.nome}`, 36, H - 18); doc.text(`Página ${doc.internal.getNumberOfPages()}`, W - 36, H - 18, { align: 'right' }); } });
    doc.save(nomeArq + '.pdf');
  }
  try { const l = B.lote(); auditar(l, 'relatorio', 'relatorio', ultimo.rel, `Relatório exportado (${tipo.toUpperCase()}): ${ultimo.titulo}${filtrosTexto() ? ' — ' + filtrosTexto() : ''}`); await l.commit(); } catch {}
  toast('Arquivo gerado.', 'ok');
}
export const pausar = () => true; // relatórios não se redesenham sozinhos enquanto você trabalha
