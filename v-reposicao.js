// Lista automática de reposição: produtos no estoque mínimo ou abaixo.
import { S, pode, fornecedor, produtosParaRepor, emCompraAberta, criarCompra } from './nucleo.js';
import { esc, ic, $, $$, num, brl, data, toast, erroAmigavel, confirmar, sugestaoReposicao, situacaoEstoque } from './util.js';
import { abrirNovaCompra, itemDeProduto, abrirWhatsApp } from './compras-ui.js';

let sel = new Set();
export function render(el, nav) {
  nav.subtitulo('Produtos que atingiram o estoque mínimo entram aqui automaticamente.');
  const repor = produtosParaRepor();
  const atencao = S.produtos.filter(p => p.ativo !== false && situacaoEstoque(p).k === 'atencao');
  sel = new Set([...sel].filter(id => repor.some(p => p.id === id)));
  const pend = repor.filter(p => !emCompraAberta(p.id));
  const linha = (p, marcar) => { const c = emCompraAberta(p.id); const f = fornecedor(p.fornecedorId); return `<tr class="${marcar && !c ? 'alert' : ''}">
    ${marcar ? `<td><input type="checkbox" data-sel="${esc(p.id)}" ${sel.has(p.id) ? 'checked' : ''} ${c ? 'disabled' : ''}></td>` : ''}
    <td><b>${esc(p.nome)}</b><div class="tiny muted">${esc(p.categoria || '')}</div></td><td><span class="tag ${situacaoEstoque(p).c}">${situacaoEstoque(p).r}</span></td>
    <td class="num"><b>${num(p.estoqueAtual)}</b> ${esc(p.unidade || '')}</td><td class="num">${num(p.estoqueMinimo)}</td><td class="num">${num(p.quantidadeIdeal)}</td>
    <td class="num"><b style="color:var(--navy-800)">${num(sugestaoReposicao(p))}</b></td><td class="small">${esc(f ? f.nome : '—')}</td>
    <td>${c ? `<a class="tag info" href="#compras/${esc(c.id)}">em compra nº ${c.numero}</a>` : '<span class="tag bad">sem compra</span>'}</td></tr>`; };
  const cab = m => `<tr>${m ? '<th><input type="checkbox" id="sel-todos"></th>' : ''}<th>Produto</th><th>Situação</th><th class="num">Atual</th><th class="num">Mínimo</th><th class="num">Ideal</th><th class="num">Sugerido comprar</th><th>Fornecedor principal</th><th>Compra</th></tr>`;
  const pc = pode('compras');
  el.innerHTML = `
  <div class="row between" style="margin-bottom:12px"><div class="row"><span class="tag bad">${repor.length} produto(s) em reposição</span><span class="tag">${pend.length} sem compra aberta</span></div>
    ${pc ? `<div class="row"><button class="btn" id="b-forn" ${pend.length ? '' : 'disabled'}>${ic('layers')} Gerar compras por fornecedor</button><button class="btn primary" id="b-sel" ${sel.size ? '' : 'disabled'}>${ic('cart')} Criar compra com selecionados (${sel.size})</button></div>` : ''}</div>
  <div class="tbl-wrap"><table class="tbl"><thead>${cab(pc)}</thead><tbody>${repor.length ? repor.map(p => linha(p, pc)).join('') : `<tr><td colspan="9" class="empty">${ic('check')} Nenhum produto abaixo do estoque mínimo.</td></tr>`}</tbody></table></div>
  <p class="tiny muted">Quantidade sugerida = quantidade ideal − estoque atual. A sugestão pode ser alterada ao criar a compra.</p>
  ${atencao.length ? `<h2 style="margin:22px 0 10px">Próximos do mínimo (atenção)</h2><div class="tbl-wrap"><table class="tbl"><thead>${cab(false)}</thead><tbody>${atencao.map(p => linha(p, false)).join('')}</tbody></table></div>` : ''}`;
  $$('[data-sel]').forEach(c => (c.onchange = () => { c.checked ? sel.add(c.dataset.sel) : sel.delete(c.dataset.sel); render(el, nav); }));
  const st = $('#sel-todos'); if (st) { st.checked = pend.length && pend.every(p => sel.has(p.id)); st.onchange = () => { sel = new Set(st.checked ? pend.map(p => p.id) : []); render(el, nav); }; }
  const bs = $('#b-sel'); if (bs) bs.onclick = () => abrirNovaCompra({ itens: [...sel].map(id => { const p = S.produtos.find(x => x.id === id); return itemDeProduto(p, sugestaoReposicao(p)); }), aoSalvar: () => sel.clear() });
  const bf = $('#b-forn'); if (bf) bf.onclick = async () => {
    const grupos = {}; pend.forEach(p => { const k = p.fornecedorId || ''; (grupos[k] = grupos[k] || []).push(p); });
    const desc = Object.entries(grupos).map(([k, ps]) => `<li><b>${esc(k ? (fornecedor(k) || {}).nome || 'Fornecedor' : 'Sem fornecedor definido')}</b>: ${ps.map(p => esc(p.nome)).join(', ')}</li>`).join('');
    if (!(await confirmar('Gerar compras por fornecedor', `Serão criadas ${Object.keys(grupos).length} compra(s), uma por fornecedor principal:<ul>${desc}</ul>`, { ok: 'Criar compras' }))) return;
    try {
      for (const [k, ps] of Object.entries(grupos)) await criarCompra({ fornecedorId: k || null, itens: ps.map(p => itemDeProduto(p, sugestaoReposicao(p))), status: pode('aprovar') ? 'aguardando_orcamento' : 'aguardando_aprovacao', observacoes: 'Gerada pela lista de reposição (estoque mínimo).' });
      toast('Compras criadas. Veja na Central de Compras.', 'ok'); location.hash = '#compras';
    } catch (e) { toast(erroAmigavel(e), 'bad'); }
  };
}
