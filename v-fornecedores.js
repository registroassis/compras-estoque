// Fornecedores com contato direto pelo WhatsApp.
import { S, pode, salvarSimples, produtosParaRepor } from './nucleo.js';
import { manter, esc, ic, $, $$, num, brl, data, normalizar, modal, toast, erroAmigavel, lerForm, telefone, cpfCnpj, soDigitos, sugestaoReposicao, STATUS_COMPRA, tagStatus } from './util.js';
import { abrirWhatsApp, itemDeProduto, abrirCompra } from './compras-ui.js';

const F = { busca: '', categoria: '', inativos: false };
export function render(el, nav) {
  const re = () => manter(() => render(el, nav));
  nav.subtitulo('Toque no ícone do WhatsApp para pedir orçamento ou enviar pedido com a mensagem já preenchida.');
  const lista = S.fornecedores.filter(f => (F.inativos || f.ativo !== false) && (!F.categoria || (f.categorias || []).includes(F.categoria)) && (!F.busca || normalizar(`${f.nome} ${f.contato} ${f.cnpj}`).includes(normalizar(F.busca))));
  el.innerHTML = `
  <div class="filters"><label class="f">Buscar<input class="inp" id="fo-b" value="${esc(F.busca)}" placeholder="Empresa, contato, CNPJ"></label>
    <label class="f">Categoria fornecida<select class="inp" id="fo-c"><option value="">Todas</option>${S.listas.categorias.map(c => `<option ${F.categoria === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <label class="check small"><input type="checkbox" id="fo-i" ${F.inativos ? 'checked' : ''}> Mostrar inativos</label><span class="grow"></span>
    ${pode('fornecedores') ? `<button class="btn primary" id="fo-novo">${ic('plus')} Novo fornecedor</button>` : ''}</div>
  <div class="grid g3">${lista.length ? lista.map(f => { const cs = S.compras.filter(c => c.fornecedorId === f.id); const gasto = cs.filter(c => c.status === 'recebida').reduce((s, c) => s + (Number(c.valorComprado) || 0), 0); return `
    <div class="card" style="${f.ativo === false ? 'opacity:.6' : ''}"><div class="row between" style="align-items:flex-start"><div><h3>${esc(f.nome)}</h3><div class="small muted">${esc(f.contato || '')}${f.cnpj ? ' · ' + esc(cpfCnpj(f.cnpj)) : ''}</div></div>
      ${f.whatsapp || f.telefone ? `<button class="btn wa sm" data-wa="${esc(f.id)}" title="WhatsApp">${ic('wa')}</button>` : ''}</div>
      <div class="small" style="margin-top:10px;display:grid;gap:3px">${f.whatsapp ? `<div>${ic('wa')} ${esc(telefone(f.whatsapp))}</div>` : ''}${f.telefone ? `<div>${ic('phone')} ${esc(telefone(f.telefone))}</div>` : ''}${f.email ? `<div>✉ <a href="mailto:${esc(f.email)}">${esc(f.email)}</a></div>` : ''}</div>
      <div class="chips" style="margin-top:10px">${(f.categorias || []).map(c => `<span class="tag">${esc(c)}</span>`).join('')}</div>
      ${f.condicoes ? `<div class="tiny muted" style="margin-top:8px">Condições: ${esc(f.condicoes)}</div>` : ''}
      <div class="row between" style="margin-top:12px;border-top:1px solid var(--line);padding-top:10px"><span class="small muted">${cs.length} compra(s) · ${brl(gasto)}</span>
        <span><button class="btn sm" data-ver="${esc(f.id)}">Compras</button>${pode('fornecedores') ? ` <button class="btn sm" data-ed="${esc(f.id)}">${ic('edit')}</button>` : ''}</span></div></div>`; }).join('') : '<div class="card empty" style="grid-column:1/-1">Nenhum fornecedor cadastrado.</div>'}</div>`;
  $('#fo-b').oninput = e => { F.busca = e.target.value; re(); };
  $('#fo-c').onchange = e => { F.categoria = e.target.value; re(); };
  $('#fo-i').onchange = e => { F.inativos = e.target.checked; re(); };
  const n = $('#fo-novo'); if (n) n.onclick = () => abrirFornecedor();
  $$('[data-ed]').forEach(b => (b.onclick = () => abrirFornecedor(b.dataset.ed)));
  $$('[data-wa]').forEach(b => (b.onclick = () => whatsFornecedor(b.dataset.wa)));
  $$('[data-ver]').forEach(b => (b.onclick = () => comprasDoFornecedor(b.dataset.ver)));
}

function abrirFornecedor(id) {
  const f = id ? S.fornecedores.find(x => x.id === id) : { ativo: true, categorias: [] };
  const m = modal({
    titulo: id ? 'Editar fornecedor' : 'Novo fornecedor', largo: true,
    corpo: `<form id="ff" class="grid g3">
      <label class="f" style="grid-column:span 2">Nome da empresa <span class="req">*</span><input class="inp" name="nome" value="${esc(f.nome || '')}" required></label>
      <label class="f">CNPJ<input class="inp" name="cnpj" value="${esc(cpfCnpj(f.cnpj || ''))}"></label>
      <label class="f">Nome do contato<input class="inp" name="contato" value="${esc(f.contato || '')}"></label>
      <label class="f">WhatsApp (com DDD)<input class="inp" name="whatsapp" value="${esc(telefone(f.whatsapp || ''))}" placeholder="(18) 99999-9999" inputmode="tel"></label>
      <label class="f">Telefone<input class="inp" name="telefone" value="${esc(telefone(f.telefone || ''))}" inputmode="tel"></label>
      <label class="f" style="grid-column:span 2">E-mail<input class="inp" type="email" name="email" value="${esc(f.email || '')}"></label>
      <div></div>
      <fieldset style="grid-column:1/-1"><legend>Categorias fornecidas</legend><div class="grid g3">${S.listas.categorias.map(c => `<label class="check"><input type="checkbox" name="categorias" data-lista value="${esc(c)}" ${(f.categorias || []).includes(c) ? 'checked' : ''}> ${esc(c)}</label>`).join('')}</div></fieldset>
      <label class="f" style="grid-column:1/-1">Condições comerciais<input class="inp" name="condicoes" value="${esc(f.condicoes || '')}" placeholder="Prazo de pagamento, frete, pedido mínimo…"></label>
      <label class="f" style="grid-column:1/-1">Observações<textarea class="inp" name="observacoes">${esc(f.observacoes || '')}</textarea></label>
      <label class="check"><input type="checkbox" name="ativo" ${f.ativo !== false ? 'checked' : ''}> Fornecedor ativo</label></form>`,
    rodape: `<button class="btn" data-fechar>Cancelar</button><button class="btn primary" id="ff-ok">${ic('check')} Salvar</button>`
  });
  m.$('#ff-ok').onclick = async () => {
    const d = lerForm(m.$('#ff'));
    if (!d.nome) return toast('Informe o nome da empresa.', 'bad');
    d.cnpj = soDigitos(d.cnpj); d.whatsapp = soDigitos(d.whatsapp); d.telefone = soDigitos(d.telefone);
    if (d.whatsapp && ![10, 11, 12, 13].includes(d.whatsapp.length)) return toast('WhatsApp inválido: informe DDD + número.', 'bad');
    try { await salvarSimples('fornecedores', 'fornecedor', id, d, d.nome); toast('Fornecedor salvo.', 'ok'); m.fechar(); } catch (e) { toast(erroAmigavel(e), 'bad'); }
  };
}

function whatsFornecedor(fid) {
  const abertas = S.compras.filter(c => c.fornecedorId === fid && !['recebida', 'cancelada'].includes(c.status));
  const repor = produtosParaRepor().filter(p => p.fornecedorId === fid);
  if (!abertas.length && !repor.length) return abrirWhatsApp({ fornecedorId: fid, itens: [], tipo: 'orcamento' });
  const m = modal({
    titulo: 'Quais itens incluir na mensagem?',
    corpo: `${abertas.map(c => `<label class="check" style="padding:10px;border:1px solid var(--line);border-radius:10px;margin-bottom:6px"><input type="radio" name="o" value="c:${esc(c.id)}"> <span><b>Compra nº ${c.numero}</b> ${tagStatus(STATUS_COMPRA, c.status)}<div class="tiny muted">${c.itens.map(i => esc(i.produtoNome)).join(', ')}</div></span></label>`).join('')}
      ${repor.length ? `<label class="check" style="padding:10px;border:1px solid var(--line);border-radius:10px;margin-bottom:6px"><input type="radio" name="o" value="r"> <span><b>Produtos em reposição deste fornecedor</b><div class="tiny muted">${repor.map(p => esc(p.nome)).join(', ')}</div></span></label>` : ''}
      <label class="check" style="padding:10px"><input type="radio" name="o" value="v"> Mensagem sem itens (escrever livremente)</label>`,
    rodape: `<button class="btn" data-fechar>Cancelar</button><button class="btn wa" id="wf-ok">${ic('wa')} Continuar</button>`
  });
  m.$('#wf-ok').onclick = () => {
    const r = m.el.querySelector('input[name=o]:checked'); if (!r) return toast('Escolha uma opção.', 'bad');
    m.fechar();
    if (r.value.startsWith('c:')) { const c = S.compras.find(x => x.id === r.value.slice(2)); abrirWhatsApp({ fornecedorId: fid, itens: c.itens, tipo: ['aprovada', 'pedido_realizado'].includes(c.status) ? 'pedido' : 'orcamento', compraId: c.id }); }
    else if (r.value === 'r') abrirWhatsApp({ fornecedorId: fid, itens: repor.map(p => itemDeProduto(p, sugestaoReposicao(p))), tipo: 'orcamento' });
    else abrirWhatsApp({ fornecedorId: fid, itens: [], tipo: 'orcamento' });
  };
}

function comprasDoFornecedor(fid) {
  const f = S.fornecedores.find(x => x.id === fid);
  const cs = S.compras.filter(c => c.fornecedorId === fid);
  const m = modal({ titulo: `Compras — ${esc(f.nome)}`, largo: true, corpo: `${f.observacoes ? `<div class="alert-box info" style="margin-bottom:10px">${esc(f.observacoes)}</div>` : ''}<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Nº</th><th>Data</th><th>Itens</th><th>Status</th><th class="num">Valor</th></tr></thead><tbody>${cs.map(c => `<tr data-c="${esc(c.id)}" style="cursor:pointer"><td>${c.numero}</td><td class="small">${data(c.dataPedido || c.criadoEm)}</td><td class="small">${c.itens.map(i => esc(i.produtoNome) + ' (' + num(i.qtd) + ')').join(', ')}</td><td>${tagStatus(STATUS_COMPRA, c.status)}</td><td class="num">${brl(c.valorComprado || c.valorOrcado || null)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Nenhuma compra com este fornecedor.</td></tr>'}</tbody></table></div>` });
  m.$$('[data-c]').forEach(t => (t.onclick = () => { m.fechar(); abrirCompra(t.dataset.c); }));
}
