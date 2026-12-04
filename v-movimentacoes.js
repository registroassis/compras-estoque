// Entradas e saídas de estoque (histórico de movimentações).
import * as B from './backend.js';
import { S, pode, produto } from './nucleo.js';
import { manter, esc, ic, $, $$, num, dataHora, normalizar, isoDia, comoData, modal, toast } from './util.js';
import { abrirMovimento } from './v-produtos.js';

const F = { de: isoDia(new Date(Date.now() - 30 * 86400000)), ate: '', tipo: '', busca: '', categoria: '' };
let cache = { chave: '', dados: null, carregando: false, parar: null };
// Escuta em tempo real as movimentações do período escolhido
function carregar(re) {
  const chave = F.de;
  if (cache.parar) cache.parar();
  cache = { chave, dados: null, carregando: true, parar: null };
  cache.parar = B.ouvir('movimentacoes', { where: [['em', '>=', new Date(F.de + 'T00:00')]], orderBy: ['em', 'desc'] },
    d => { cache.dados = d; cache.carregando = false; if ((location.hash || '').startsWith('#movimentacoes')) re(); },
    e => { cache.dados = []; cache.carregando = false; toast('Erro ao carregar movimentações: ' + e.message, 'bad'); });
}
export function recarregar() {}

export function render(el, nav) {
  const re = () => manter(() => render(el, nav));
  nav.subtitulo('Toda entrada e saída fica registrada com data, quantidade, responsável e motivo.');
  if (cache.chave !== F.de) carregar(re);
  const TIPO = { entrada: ['Entrada', 'ok'], saida: ['Saída', 'warn'], ajuste: ['Ajuste', 'info'], inicial: ['Saldo inicial', ''] };
  const lista = (cache.dados || []).filter(x => (!F.ate || comoData(x.em) <= new Date(F.ate + 'T23:59:59')) && (!F.tipo || x.tipo === F.tipo) && (!F.categoria || x.categoria === F.categoria) && (!F.busca || normalizar(`${x.produtoNome} ${x.motivo} ${x.responsavel}`).includes(normalizar(F.busca))));
  const pe = pode('estoque');
  el.innerHTML = `
  <div class="filters">
    <label class="f">De<input type="date" class="inp" id="m-de" value="${F.de}"></label><label class="f">Até<input type="date" class="inp" id="m-ate" value="${F.ate}"></label>
    <label class="f">Tipo<select class="inp" id="m-tipo"><option value="">Todos</option>${Object.entries(TIPO).map(([k, v]) => `<option value="${k}" ${F.tipo === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>
    <label class="f">Categoria<select class="inp" id="m-cat"><option value="">Todas</option>${S.listas.categorias.map(c => `<option ${F.categoria === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <label class="f">Buscar<input class="inp" id="m-busca" value="${esc(F.busca)}" placeholder="Produto, motivo, responsável"></label>
    <span class="grow"></span>
    ${pe ? `<button class="btn" data-novo="entrada">${ic('in')} Registrar entrada</button><button class="btn primary" data-novo="saida">${ic('out')} Registrar saída</button>` : ''}
  </div>
  ${!cache.dados ? '<div class="spinner"></div>' : `
  <div class="row small muted" style="margin-bottom:8px"><span>${lista.length} movimentação(ões)</span><span>·</span><span>Entradas: <b>${num(lista.filter(x => x.tipo === 'entrada').reduce((s, x) => s + x.quantidade, 0))}</b></span><span>Saídas: <b>${num(lista.filter(x => x.tipo === 'saida').reduce((s, x) => s + x.quantidade, 0))}</b></span></div>
  <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Data e hora</th><th>Tipo</th><th>Produto</th><th class="num">Quantidade</th><th class="num">Saldo</th><th>Motivo</th><th>Responsável</th></tr></thead>
  <tbody>${lista.length ? lista.map(x => `<tr><td class="small nowrap">${dataHora(x.em)}</td><td><span class="tag ${TIPO[x.tipo][1]}">${TIPO[x.tipo][0]}</span></td><td><b>${esc(x.produtoNome)}</b><div class="tiny muted">${esc(x.categoria || '')}</div></td>
    <td class="num"><b>${x.tipo === 'saida' ? '−' : x.quantidade >= 0 ? '+' : '−'}${num(Math.abs(x.quantidade))}</b> <span class="tiny muted">${esc(x.unidade || '')}</span></td><td class="num small">${num(x.saldoAnterior)} → <b>${num(x.saldoNovo)}</b></td>
    <td class="small">${esc(x.motivo || '')}${x.compraId ? ` <a href="#compras/${esc(x.compraId)}">(ver compra)</a>` : ''}</td><td class="small">${esc(x.responsavel)}</td></tr>`).join('') : '<tr><td colspan="7" class="empty">Nenhuma movimentação no período.</td></tr>'}</tbody></table></div>`}`;
  $('#m-de').onchange = e => { F.de = e.target.value; re(); };
  $('#m-ate').onchange = e => { F.ate = e.target.value; re(); };
  $('#m-tipo').onchange = e => { F.tipo = e.target.value; re(); };
  $('#m-cat').onchange = e => { F.categoria = e.target.value; re(); };
  $('#m-busca').oninput = e => { F.busca = e.target.value; re(); };
  $$('[data-novo]').forEach(b => (b.onclick = () => escolherProduto(b.dataset.novo, () => { recarregar(); re(); })));
}

function escolherProduto(tipo, depois) {
  const m = modal({
    titulo: tipo === 'saida' ? 'Registrar saída — escolha o produto' : 'Registrar entrada — escolha o produto',
    corpo: `<input class="inp" id="ep-b" placeholder="Buscar produto…" autofocus><div class="prod-list" id="ep-l" style="max-height:50vh"></div>`
  });
  const des = () => { const q = normalizar(m.$('#ep-b').value); m.$('#ep-l').innerHTML = S.produtos.filter(p => p.ativo !== false && (!q || normalizar(p.nome).includes(q))).map(p => `<button class="prod" data-p="${esc(p.id)}"><div><b>${esc(p.nome)}</b><div class="c">${esc(p.categoria || '')}</div></div><span class="small">estoque <b>${num(p.estoqueAtual)}</b> ${esc(p.unidade || '')}</span></button>`).join(''); m.$$('[data-p]').forEach(b => (b.onclick = () => { m.fechar(); abrirMovimento(b.dataset.p, tipo); const obs = new MutationObserver(() => { if (!document.querySelector('.modal-bg')) { obs.disconnect(); depois(); } }); obs.observe(document.body, { childList: true }); })); };
  m.$('#ep-b').oninput = des; des();
}
