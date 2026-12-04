// Central de Compras: quadro por etapa e lista com filtros.
import { S, pode, produto } from './nucleo.js';
import { manter, esc, ic, $, $$, num, brl, data, diasDesde, normalizar, comoData, STATUS_COMPRA, ORDEM_STATUS, tagStatus } from './util.js';
import { abrirNovaCompra, abrirCompra } from './compras-ui.js';

const F = { modo: 'quadro', busca: '', categoria: '', fornecedor: '', status: '', de: '', ate: '', verFinalizadas: false };

export function render(el, nav) {
  const re = () => manter(() => render(el, nav));
  nav.subtitulo('Da solicitação ao recebimento: aprovação, orçamento, pedido e entrada no estoque.');
  const filtra = c => {
    const its = c.itens || [];
    if (F.busca && !normalizar(`${c.numero} ${c.fornecedorNome} ${its.map(i => i.produtoNome).join(' ')} ${(c.itens || []).flatMap(i => i.solicitantes || []).join(' ')}`).includes(normalizar(F.busca))) return false;
    if (F.categoria && !its.some(i => (i.categoria || (produto(i.produtoId) || {}).categoria) === F.categoria)) return false;
    if (F.fornecedor && c.fornecedorId !== F.fornecedor) return false;
    if (F.status && c.status !== F.status) return false;
    const d = comoData(c.criadoEm);
    if (F.de && d < new Date(F.de + 'T00:00')) return false;
    if (F.ate && d > new Date(F.ate + 'T23:59')) return false;
    return true;
  };
  const lista = S.compras.filter(filtra);
  const novas = S.solicitacoes.filter(s => s.status === 'nova' && (!F.busca || normalizar(s.produtoNome + ' ' + s.nome).includes(normalizar(F.busca))));
  const ticket = c => { const dd = diasDesde(c.statusDesde); return `<div class="ticket" data-c="${esc(c.id)}"><div class="row between"><b>Nº ${c.numero}</b><span class="tiny muted">${dd !== null ? (dd === 0 ? 'hoje' : dd + 'd nesta etapa') : ''}</span></div>
    <div>${esc(c.fornecedorNome || 'Fornecedor a definir')}</div><div class="meta">${c.itens.slice(0, 3).map(i => esc(i.produtoNome) + ' (' + num(i.qtd) + ')').join(' · ')}${c.itens.length > 3 ? ` +${c.itens.length - 3}` : ''}</div>
    <div class="row between" style="margin-top:6px"><span class="tiny muted">${esc(c.responsavel || '')}</span><b class="small">${brl(c.valorComprado || c.valorOrcado || null)}</b></div></div>`; };
  const colunas = ORDEM_STATUS.filter(s => F.verFinalizadas || !['recebida', 'cancelada'].includes(s));
  el.innerHTML = `
  <div class="filters">
    <label class="f">Buscar<input class="inp" id="c-busca" value="${esc(F.busca)}" placeholder="Nº, produto, fornecedor, colaborador"></label>
    <label class="f">Categoria<select class="inp" id="c-cat"><option value="">Todas</option>${S.listas.categorias.map(c => `<option ${F.categoria === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <label class="f">Fornecedor<select class="inp" id="c-forn"><option value="">Todos</option>${S.fornecedores.map(f => `<option value="${esc(f.id)}" ${F.fornecedor === f.id ? 'selected' : ''}>${esc(f.nome)}</option>`).join('')}</select></label>
    ${F.modo === 'lista' ? `<label class="f">Status<select class="inp" id="c-st"><option value="">Todos</option>${ORDEM_STATUS.map(s => `<option value="${s}" ${F.status === s ? 'selected' : ''}>${STATUS_COMPRA[s].r}</option>`).join('')}</select></label>` : ''}
    <label class="f">Criada de<input type="date" class="inp" id="c-de" value="${F.de}"></label><label class="f">até<input type="date" class="inp" id="c-ate" value="${F.ate}"></label>
    <span class="grow"></span>
    <div class="chips"><button class="chip ${F.modo === 'quadro' ? 'on' : ''}" data-m="quadro">Quadro</button><button class="chip ${F.modo === 'lista' ? 'on' : ''}" data-m="lista">Lista</button></div>
    ${pode('compras') ? `<button class="btn primary" id="c-nova">${ic('plus')} Nova compra</button>` : ''}
  </div>
  ${F.modo === 'quadro' ? `
  <label class="check small" style="margin-bottom:10px"><input type="checkbox" id="c-fin" ${F.verFinalizadas ? 'checked' : ''}> Mostrar recebidas e canceladas</label>
  <div class="board">
    <div class="col"><h4><span>Nova solicitação</span><span>${novas.length}</span></h4>${novas.map(s => `<a class="ticket" href="#solicitacoes" style="display:block;text-decoration:none;color:inherit"><b>${esc(s.produtoNome)}</b><div>precisa ${num(s.qtdNecessaria)} ${esc(s.unidade || '')}</div><div class="meta">${esc(s.nome)} · ${data(s.criadoEm)}</div></a>`).join('') || '<div class="tiny muted" style="padding:6px">Nenhuma</div>'}</div>
    ${colunas.map(s => { const cs = lista.filter(c => c.status === s); return `<div class="col"><h4><span>${STATUS_COMPRA[s].r}</span><span>${cs.length}</span></h4>${cs.map(ticket).join('') || '<div class="tiny muted" style="padding:6px">Nenhuma</div>'}</div>`; }).join('')}
  </div>` : `
  <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Nº</th><th>Criada</th><th>Fornecedor</th><th>Itens</th><th>Solicitante(s)</th><th>Responsável</th><th>Status</th><th class="num">Orçado</th><th class="num">Comprado</th><th>Pedido</th><th>Recebido</th></tr></thead>
  <tbody>${lista.length ? lista.map(c => `<tr data-c="${esc(c.id)}" style="cursor:pointer"><td><b>${c.numero}</b></td><td class="small nowrap">${data(c.criadoEm)}</td><td>${esc(c.fornecedorNome || '—')}</td>
    <td class="small">${c.itens.map(i => esc(i.produtoNome) + ' (' + num(i.qtd) + ')').join(', ')}</td><td class="small">${esc([...new Set(c.itens.flatMap(i => i.solicitantes || []))].join(', ') || '—')}</td><td class="small">${esc(c.responsavel || '')}</td>
    <td>${tagStatus(STATUS_COMPRA, c.status)}</td><td class="num">${brl(c.valorOrcado || null)}</td><td class="num">${brl(c.valorComprado || null)}</td><td class="small">${data(c.dataPedido)}</td><td class="small">${data(c.dataRecebimento)}</td></tr>`).join('') : `<tr><td colspan="11" class="empty">Nenhuma compra encontrada.</td></tr>`}</tbody>
  <tfoot><tr><td colspan="7" class="right"><b>Totais (${lista.length})</b></td><td class="num"><b>${brl(lista.reduce((s, c) => s + (Number(c.valorOrcado) || 0), 0))}</b></td><td class="num"><b>${brl(lista.reduce((s, c) => s + (Number(c.valorComprado) || 0), 0))}</b></td><td colspan="2"></td></tr></tfoot></table></div>`}`;
  $('#c-busca').oninput = e => { F.busca = e.target.value; re(); };
  $('#c-cat').onchange = e => { F.categoria = e.target.value; re(); };
  $('#c-forn').onchange = e => { F.fornecedor = e.target.value; re(); };
  const cst = $('#c-st'); if (cst) cst.onchange = e => { F.status = e.target.value; re(); };
  $('#c-de').onchange = e => { F.de = e.target.value; re(); };
  $('#c-ate').onchange = e => { F.ate = e.target.value; re(); };
  const fin = $('#c-fin'); if (fin) fin.onchange = e => { F.verFinalizadas = e.target.checked; re(); };
  $$('[data-m]').forEach(b => (b.onclick = () => { F.modo = b.dataset.m; if (F.modo === 'quadro') F.status = ''; re(); }));
  const bn = $('#c-nova'); if (bn) bn.onclick = () => abrirNovaCompra();
  $$('[data-c]').forEach(t => (t.onclick = () => abrirCompra(t.dataset.c)));
  // link direto (#compras/ID) abre a compra uma vez
  const id = nav.params[0];
  if (id && S.compras.some(c => c.id === id)) { nav.params.length = 0; history.replaceState(null, '', '#compras'); abrirCompra(id); }
}
