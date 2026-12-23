// Janelas compartilhadas da gestão de compras: nova compra, detalhe/fluxo, WhatsApp e recebimento.
import { S, pode, produto, fornecedor, compra, criarCompra, adicionarACompra, atualizarCompra, registrarRecebimento, totalCompra, juntarCompras, STATUS_ABERTOS } from './nucleo.js';
import { descProduto, cpfCnpj, esc, ic, num, brl, data, dataHora, isoDia, modal, confirmar, toast, erroAmigavel, paraNumero, linkWhatsApp, saudacao, STATUS_COMPRA, ORDEM_STATUS, tagStatus, telefone, sugestaoReposicao } from './util.js';

export function itemDeProduto(p, qtd, extra = {}) {
  return { produtoId: p ? p.id : null, produtoNome: p ? p.nome : extra.produtoNome || '', categoria: p ? p.categoria || '' : extra.categoria || '', unidade: p ? p.unidade || '' : extra.unidade || '', qtd: Number(qtd) || 1, detalhe: p ? descProduto(p) : '', valorUnitOrcado: null, valorUnitComprado: null, qtdRecebida: 0, solicitacaoIds: extra.solicitacaoIds || [], solicitantes: extra.solicitantes || [] };
}
const optsFornecedor = sel => `<option value="">— a definir —</option>` + S.fornecedores.filter(f => f.ativo !== false).map(f => `<option value="${esc(f.id)}" ${sel === f.id ? 'selected' : ''}>${esc(f.nome)}</option>`).join('');
const optsProdutos = () => S.produtos.filter(p => p.ativo !== false).map(p => `<option value="${esc(p.id)}">${esc(p.nome)}</option>`).join('');
const optsResp = sel => S.usuarios.filter(u => u.ativo !== false).map(u => `<option ${sel === u.nome ? 'selected' : ''}>${esc(u.nome)}</option>`).join('');
export const comprasAbertas = () => S.compras.filter(c => ['aguardando_aprovacao', 'aguardando_orcamento', 'orcamento_recebido', 'aprovada'].includes(c.status));

// ---------- Nova compra ----------
export function abrirNovaCompra({ itens = [], solicitacaoIds = [], fornecedorId = null, aoSalvar } = {}) {
  let lista = itens.map(i => ({ ...i }));
  if (!fornecedorId) { const fs = [...new Set(lista.map(i => i.produtoId && (produto(i.produtoId) || {}).fornecedorId).filter(Boolean))]; if (fs.length === 1) fornecedorId = fs[0]; }
  const m = modal({
    titulo: 'Nova compra', largo: true,
    corpo: `<div class="grid g3">
      <label class="f">Fornecedor<select class="inp" id="nc-forn">${optsFornecedor(fornecedorId)}</select></label>
      <label class="f">Responsável pela compra<select class="inp" id="nc-resp">${optsResp(S.eu.nome)}</select></label>
      <label class="f">Situação inicial<select class="inp" id="nc-status">
        ${pode('aprovar') ? `<option value="aguardando_orcamento">Aprovada — aguardando orçamento</option><option value="aprovada">Aprovada para compra (sem orçamento)</option>` : ''}
        <option value="aguardando_aprovacao">Enviar para aprovação</option></select></label></div>
      <h3 style="margin:16px 0 8px">Itens</h3>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Produto</th><th class="num">Quantidade</th><th>Unid.</th><th>Solicitante(s)</th><th></th></tr></thead><tbody id="nc-itens"></tbody></table></div>
      <div class="row" style="margin-top:10px"><select class="inp" id="nc-add" style="max-width:340px"><option value="">+ Adicionar produto cadastrado…</option>${optsProdutos()}</select>
        <button class="btn sm" id="nc-livre">${ic('plus')} Item não cadastrado</button></div>
      <label class="f" style="margin-top:14px">Observações<textarea class="inp" id="nc-obs" placeholder="Urgência, condições, prazo…"></textarea></label>`,
    rodape: `<button class="btn" data-fechar>Cancelar</button><button class="btn primary" id="nc-ok">${ic('check')} Criar compra</button>`
  });
  const desenhar = () => {
    m.$('#nc-itens').innerHTML = lista.length ? lista.map((i, k) => `<tr><td>${i.produtoId ? `<b>${esc(i.produtoNome)}</b><div class="tiny muted">${esc(i.detalhe || i.categoria)}</div>` : `<input class="inp" data-nome="${k}" value="${esc(i.produtoNome)}" placeholder="Descrição do item">`}</td>
      <td class="num"><input class="inp" data-q="${k}" value="${i.qtd}" inputmode="decimal" style="width:90px;text-align:right"></td><td>${esc(i.unidade || '')}</td>
      <td class="small">${esc((i.solicitantes || []).join(', ')) || '—'}</td><td><button class="icon-btn" data-rm="${k}">${ic('x')}</button></td></tr>`).join('') : `<tr><td colspan="5" class="empty">Adicione os itens da compra.</td></tr>`;
    m.$$('[data-q]').forEach(x => (x.oninput = () => (lista[x.dataset.q].qtd = paraNumero(x.value) || 0)));
    m.$$('[data-nome]').forEach(x => (x.oninput = () => (lista[x.dataset.nome].produtoNome = x.value)));
    m.$$('[data-rm]').forEach(x => (x.onclick = () => { lista.splice(+x.dataset.rm, 1); desenhar(); }));
  };
  desenhar();
  m.$('#nc-add').onchange = e => { const p = produto(e.target.value); if (p) { lista.push(itemDeProduto(p, sugestaoReposicao(p))); if (!m.$('#nc-forn').value && p.fornecedorId) m.$('#nc-forn').value = p.fornecedorId; } e.target.value = ''; desenhar(); };
  m.$('#nc-livre').onclick = () => { lista.push(itemDeProduto(null, 1, { produtoNome: '' })); desenhar(); };
  m.$('#nc-ok').onclick = async () => {
    const validos = lista.filter(i => i.produtoNome && i.qtd > 0);
    if (!validos.length) return toast('Inclua pelo menos um item com quantidade.', 'bad');
    const b = m.$('#nc-ok'); b.disabled = true;
    try {
      const id = await criarCompra({ fornecedorId: m.$('#nc-forn').value || null, itens: validos, status: m.$('#nc-status').value, observacoes: m.$('#nc-obs').value.trim(), responsavel: m.$('#nc-resp').value, solicitacaoIds });
      toast('Compra criada.', 'ok'); m.fechar(); aoSalvar && aoSalvar(id); location.hash = '#compras/' + id;
    } catch (e) { toast(erroAmigavel(e), 'bad'); b.disabled = false; }
  };
}

export function abrirIncluirEmCompra({ itens, solicitacaoIds }) {
  const abertas = comprasAbertas();
  if (!abertas.length) return abrirNovaCompra({ itens, solicitacaoIds });
  const m = modal({
    titulo: 'Incluir em compra existente',
    corpo: `<p class="muted" style="margin-top:0">Agrupe estes ${itens.length} item(ns) em uma compra que ainda não foi pedida ao fornecedor.</p>
      ${abertas.map(c => `<label class="check" style="padding:10px;border:1px solid var(--line);border-radius:10px;margin-bottom:6px"><input type="radio" name="cx" value="${esc(c.id)}"> <span><b>Nº ${c.numero}</b> ${esc(c.fornecedorNome || 'fornecedor a definir')} · ${c.itens.length} item(ns) · ${tagStatus(STATUS_COMPRA, c.status)}</span></label>`).join('')}`,
    rodape: `<button class="btn" id="ic-nova">Criar nova compra</button><button class="btn primary" id="ic-ok">Incluir</button>`
  });
  m.$('#ic-nova').onclick = () => { m.fechar(); abrirNovaCompra({ itens, solicitacaoIds }); };
  m.$('#ic-ok').onclick = async () => {
    const r = m.el.querySelector('input[name=cx]:checked'); if (!r) return toast('Escolha a compra.', 'bad');
    try { await adicionarACompra(r.value, itens, solicitacaoIds); toast('Itens incluídos na compra.', 'ok'); m.fechar(); location.hash = '#compras/' + r.value; } catch (e) { toast(erroAmigavel(e), 'bad'); }
  };
}

// ---------- WhatsApp ----------
const COMPRADOR = 'VINICIUS ROCHA PINHEIRO MACHADO 70.514.746';
const CNPJ_TECNICO = '70.514.746/0001-07';
const ENDERECO = `${COMPRADOR}\nCNPJ: ${CNPJ_TECNICO}\nAv. Rui Barbosa, 890 – Centro – Assis/SP – CEP 19814-000\nTelefone: (18) 3302-1530`;
export const MODELOS_PADRAO = {
  orcamento: `Olá, {saudacao}! Gostaria de solicitar um orçamento dos seguintes materiais:\n\n{itens}\n\nPoderia encaminhar os valores e as condições de pagamento?\n\n${ENDERECO}`,
  pedido: `Olá! Segue nosso pedido de compra:\n\n{itens}\n\nPor gentileza, confirmar o recebimento e a previsão de entrega.\n\nNota fiscal em nome de (e endereço de entrega):\n${ENDERECO}\n\nEnviar nota fiscal e boleto para: financeiro@registroassis.com.br`
};
export function mensagemWhatsApp(tipo, itens) {
  const linhas = itens.map(i => { const d = i.detalhe || (i.produtoId ? descProduto(produto(i.produtoId)) : ''); return `• ${i.produtoNome}${d ? ' (' + d + ')' : ''} — ${num(i.qtd)} ${i.unidade || ''}`.trim(); }).join('\n');
  const modelo = (tipo === 'orcamento' ? S.alertas.msgOrcamento : S.alertas.msgPedido) || MODELOS_PADRAO[tipo];
  return modelo.replace(/\{saudacao\}/g, saudacao()).replace(/\{itens\}/g, linhas);
}
export function abrirWhatsApp({ fornecedorId, itens, tipo = 'orcamento', compraId = null }) {
  const comNumero = S.fornecedores.filter(f => f.ativo !== false && (f.whatsapp || f.telefone));
  if (!comNumero.length) return toast('Nenhum fornecedor tem WhatsApp/telefone cadastrado.', 'bad');
  let fid = comNumero.some(f => f.id === fornecedorId) ? fornecedorId : comNumero[0].id;
  const enviados = new Set();
  const m = modal({
    titulo: `${ic('wa')} Mensagem pelo WhatsApp`,
    corpo: `<div class="seg" style="margin-bottom:12px"><button data-t="orcamento" class="${tipo === 'orcamento' ? 'on' : ''}">Solicitar orçamento</button><button data-t="pedido" class="${tipo === 'pedido' ? 'on' : ''}">Enviar pedido de compra</button></div>
      <label class="f">Fornecedor<select class="inp" id="wa-forn">${comNumero.map(f => `<option value="${esc(f.id)}" ${f.id === fid ? 'selected' : ''}>${esc(f.nome)} — ${esc(telefone(f.whatsapp || f.telefone))}</option>`).join('')}</select></label>
      <div class="tiny muted" style="margin:4px 0 10px">Para pedir orçamento em mais de uma papelaria: envie, troque o fornecedor aqui e envie de novo.</div>
      <div id="wa-env" class="small" style="margin-bottom:8px"></div>
      <label class="f">Revise e edite a mensagem antes de abrir o WhatsApp<textarea class="inp" id="wa-txt" style="min-height:230px;font-family:inherit"></textarea></label>`,
    rodape: `<button class="btn" data-fechar>Fechar</button><button class="btn" id="wa-copiar">${ic('copy')} Copiar</button><button class="btn wa" id="wa-abrir">${ic('wa')} Abrir WhatsApp</button>`
  });
  const set = t => { tipo = t; m.$$('[data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === t)); m.$('#wa-txt').value = mensagemWhatsApp(t, itens); };
  set(tipo);
  m.$$('[data-t]').forEach(b => (b.onclick = () => set(b.dataset.t)));
  m.$('#wa-forn').onchange = e => (fid = e.target.value);
  m.$('#wa-copiar').onclick = async () => { try { await navigator.clipboard.writeText(m.$('#wa-txt').value); toast('Mensagem copiada.', 'ok'); } catch { toast('Não foi possível copiar.', 'bad'); } };
  m.$('#wa-abrir').onclick = async () => {
    const f = fornecedor(fid);
    window.open(linkWhatsApp(f.whatsapp || f.telefone, m.$('#wa-txt').value), '_blank', 'noopener');
    enviados.add(f.nome);
    m.$('#wa-env').innerHTML = `<span class="tag ok">${ic('check')} Aberto para: ${esc([...enviados].join(', '))}</span>`;
    const c = compraId && compra(compraId);
    if (!c) return;
    try {
      if (tipo === 'orcamento' && c.status === 'aguardando_orcamento') await atualizarCompra(c.id, { orcamentoSolicitadoEm: new Date() }, { descricao: `Orçamento solicitado pelo WhatsApp — ${f.nome}` });
      else if (tipo === 'pedido' && c.status === 'aprovada' && await confirmar('Pedido enviado?', `Deseja marcar a compra como <b>Pedido realizado</b> com ${esc(f.nome)}?`, { ok: 'Marcar pedido realizado' })) { await atualizarCompra(c.id, { dataPedido: isoDia(), compradoPor: S.eu.nome, fornecedorId: f.id, fornecedorNome: f.nome }, { novoStatus: 'pedido_realizado', nota: `Pedido enviado pelo WhatsApp — ${f.nome}` }); m.fechar(); }
    } catch (e) { toast(erroAmigavel(e), 'bad'); }
  };
}

// ---------- Impressão do pedido (conferência no recebimento) ----------
export function imprimirPedido(c) {
  const f = fornecedor(c.fornecedorId) || {};
  const dt = v => data(v);
  const linhas = c.itens.map((i, k) => { const p = i.produtoId ? produto(i.produtoId) : null; const d = i.detalhe || (p ? descProduto(p) : ''); return `<tr><td class="c">${k + 1}</td><td><b>${esc(i.produtoNome)}</b>${d ? `<div class="d">${esc(d)}</div>` : ''}</td><td class="n">${num(i.qtd)}</td><td>${esc(i.unidade || '')}</td><td class="box"></td><td class="box"></td></tr>`; }).join('');
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Pedido nº ${c.numero} — Compras e Estoque | Registro Assis</title><style>
    @page{size:A4;margin:14mm}*{box-sizing:border-box}body{font:12px/1.4 Arial,Helvetica,sans-serif;color:#111;margin:0}
    .top{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #0e2747;padding-bottom:8px;margin-bottom:4px}
    .top h1{font:700 20px Georgia,serif;color:#0e2747;margin:0}.top .s{color:#a98634;font-weight:700;font-size:11px;letter-spacing:.08em}
    .gold{height:3px;background:#c4a052;margin-bottom:12px}
    .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px 16px;margin-bottom:12px}.grid div span{display:block;font-size:10px;color:#666;text-transform:uppercase}
    table{width:100%;border-collapse:collapse}th{background:#0e2747;color:#fff;font-size:10.5px;text-transform:uppercase;padding:6px;text-align:left}
    td{border-bottom:1px solid #ccc;padding:7px 6px;vertical-align:top}.d{font-size:10.5px;color:#555}.n{text-align:right;font-weight:700}.c{text-align:center;width:28px}
    .box{width:90px;border:1px solid #999}th.box{border:0}
    .obs{border:1px solid #999;height:70px;margin-top:14px;padding:6px;font-size:10px;color:#666}
    .ass{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:40px}.ass div{border-top:1px solid #111;padding-top:4px;text-align:center;font-size:11px}
    .rod{margin-top:18px;font-size:9.5px;color:#777}
  </style></head><body>
    <div class="top"><div><div class="s">REGISTRO ASSIS · COMPRAS E ESTOQUE</div><h1>Pedido de compra nº ${c.numero}</h1></div><div style="text-align:right;font-size:11px">Conferência de recebimento<br><b>${COMPRADOR}</b><br>CNPJ ${CNPJ_TECNICO}</div></div><div class="gold"></div>
    <div class="grid"><div><span>Fornecedor</span><b>${esc(c.fornecedorNome || '—')}</b></div><div><span>Telefone</span>${esc(telefone(f.whatsapp || f.telefone || '') || '—')}</div><div><span>CNPJ</span>${esc(cpfCnpj(f.cnpj || '') || '—')}</div>
      <div><span>Data do pedido</span>${dt(c.dataPedido)}</div><div><span>Previsão de entrega</span>${dt(c.previsaoEntrega)}</div><div><span>Responsável pela compra</span>${esc(c.responsavel || '—')}</div></div>
    <table><thead><tr><th class="c">#</th><th>Produto</th><th style="text-align:right">Qtd. pedida</th><th>Unid.</th><th class="box">Qtd. recebida</th><th class="box">Conferido ✓</th></tr></thead><tbody>${linhas}</tbody></table>
    ${c.observacoes ? `<p style="margin-top:10px"><b>Observações da compra:</b> ${esc(c.observacoes)}</p>` : ''}
    <div class="obs">Divergências / observações do recebimento (faltas, avarias, itens trocados):</div>
    <div class="ass"><div>Recebido por (nome e assinatura)</div><div>Data do recebimento: ____/____/______</div></div>
    <div class="rod">Após a conferência, registre o recebimento no sistema (Central de Compras → compra nº ${c.numero} → Registrar recebimento) para atualizar o estoque. Impresso em ${new Date().toLocaleString('pt-BR')} por ${esc(S.eu.nome)}.</div>
  </body></html>`;
  const fr = document.createElement('iframe');
  fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(fr);
  fr.contentDocument.open(); fr.contentDocument.write(html); fr.contentDocument.close();
  setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch { toast('Não foi possível abrir a impressão neste navegador.', 'bad'); } setTimeout(() => fr.remove(), 60000); }, 300);
}

// ---------- Detalhe da compra ----------
export function abrirCompra(id) {
  const c = compra(id);
  if (!c) return toast('Compra não encontrada.', 'bad');
  const fin = ['recebida', 'cancelada'].includes(c.status);
  const passos = ORDEM_STATUS.filter(s => s !== 'cancelada');
  const ix = passos.indexOf(c.status);
  const f = fornecedor(c.fornecedorId);
  const editavelItens = ['aguardando_aprovacao', 'aguardando_orcamento', 'orcamento_recebido', 'aprovada'].includes(c.status) && pode('compras');
  const acoes = [];
  const pc = pode('compras'), pa = pode('aprovar');
  if (c.status === 'aguardando_aprovacao' && pa) acoes.push(`<button class="btn ok" data-a="aprovar_orc">${ic('check')} Aprovar e pedir orçamento</button>`, `<button class="btn ok" data-a="aprovar_direto">${ic('check')} Aprovar para compra</button>`);
  if (c.status === 'aguardando_orcamento' && pc) acoes.push(`<button class="btn wa" data-a="wa_orc">${ic('wa')} Solicitar orçamento</button>`, `<button class="btn primary" data-a="orcamento">${ic('file')} Registrar orçamento</button>`);
  if (c.status === 'aguardando_orcamento' && pa) acoes.push(`<button class="btn" data-a="sem_orc">Aprovar sem orçamento</button>`);
  if (c.status === 'orcamento_recebido' && pa) acoes.push(`<button class="btn ok" data-a="aprovar">${ic('check')} Aprovar para compra</button>`);
  if (c.status === 'orcamento_recebido' && pc) acoes.push(`<button class="btn" data-a="orcamento">${ic('edit')} Editar orçamento</button>`, `<button class="btn" data-a="novo_orc">Pedir novo orçamento</button>`);
  if (c.status === 'aprovada' && pc) acoes.push(`<button class="btn wa" data-a="wa_ped">${ic('wa')} Enviar pedido</button>`, `<button class="btn primary" data-a="pedido">${ic('cart')} Registrar pedido realizado</button>`);
  if (c.status === 'pedido_realizado' && pc) acoes.push(`<button class="btn gold" data-a="receber">${ic('in')} Registrar recebimento</button>`, `<button class="btn wa" data-a="wa_ped">${ic('wa')} WhatsApp</button>`);
  if (['aprovada', 'pedido_realizado', 'recebida'].includes(c.status)) acoes.unshift(`<button class="btn" data-a="imprimir">${ic('print')} Imprimir pedido</button>`);
  if (pc && STATUS_ABERTOS.includes(c.status) && S.compras.some(o => o.id !== c.id && STATUS_ABERTOS.includes(o.status))) acoes.push(`<button class="btn" data-a="juntar">${ic('layers')} Juntar com outras compras</button>`);
  if (!fin && pc) acoes.push(`<button class="btn" data-a="editar">${ic('edit')} Editar dados</button>`);
  if (!fin && (pc || pa)) acoes.push(`<button class="btn danger" data-a="cancelar">${ic('x')} Cancelar compra</button>`);

  const m = modal({
    titulo: `Compra nº ${c.numero} ${tagStatus(STATUS_COMPRA, c.status)}`, largo: true,
    corpo: `
    ${c.status !== 'cancelada' ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(90px,1fr));gap:4px;margin-bottom:16px">${passos.map((s, k) => `<div><div style="height:5px;border-radius:5px;background:${k <= ix ? 'var(--gold-500)' : 'var(--line)'}"></div><div class="tiny" style="margin-top:5px;color:${k === ix ? 'var(--navy-800)' : 'var(--ink-3)'};font-weight:${k === ix ? 800 : 500}">${STATUS_COMPRA[s].r}</div></div>`).join('')}</div>` : ''}
    <div class="grid g4 small">
      <div><div class="muted tiny">Fornecedor</div><b>${esc(c.fornecedorNome || '— a definir —')}</b>${f && (f.whatsapp || f.telefone) ? `<div class="muted">${esc(telefone(f.whatsapp || f.telefone))}</div>` : ''}</div>
      <div><div class="muted tiny">Responsável</div><b>${esc(c.responsavel || '—')}</b></div>
      <div><div class="muted tiny">Valor orçado</div><b>${brl(c.valorOrcado)}</b></div>
      <div><div class="muted tiny">Valor comprado</div><b>${brl(c.valorComprado)}</b></div>
      <div><div class="muted tiny">Criada em</div>${dataHora(c.criadoEm)}<div class="muted">por ${esc(c.criadoPor || '')}</div></div>
      <div><div class="muted tiny">Aprovada por</div>${esc(c.aprovadoPor || '—')}</div>
      <div><div class="muted tiny">Data do pedido</div>${data(c.dataPedido)}${c.previsaoEntrega ? `<div class="muted">previsão ${data(c.previsaoEntrega)}</div>` : ''}</div>
      <div><div class="muted tiny">Recebimento</div>${data(c.dataRecebimento)}${c.recebidoPor ? `<div class="muted">por ${esc(c.recebidoPor)}</div>` : ''}</div>
    </div>
    ${c.observacoes ? `<div class="alert-box info" style="margin-top:12px">${esc(c.observacoes)}</div>` : ''}
    <h3 style="margin:16px 0 8px">Itens</h3>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Produto</th><th class="num">Qtd.</th><th class="num">Unit. orçado</th><th class="num">Unit. comprado</th><th class="num">Recebido</th><th>Solicitante(s)</th></tr></thead>
    <tbody>${c.itens.map(i => `<tr><td><b>${esc(i.produtoNome)}</b><div class="tiny muted">${esc(i.categoria || '')}${!i.produtoId ? ' · item não cadastrado' : ''}</div></td><td class="num">${num(i.qtd)} ${esc(i.unidade || '')}</td><td class="num">${brl(i.valorUnitOrcado)}</td><td class="num">${brl(i.valorUnitComprado)}</td><td class="num">${num(i.qtdRecebida || 0)}</td><td class="small">${esc((i.solicitantes || []).join(', ')) || '—'}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td><b>Total</b></td><td></td><td class="num"><b>${brl(totalCompra(c, 'valorUnitOrcado'))}</b></td><td class="num"><b>${brl(totalCompra(c, 'valorUnitComprado'))}</b></td><td colspan="2"></td></tr></tfoot></table></div>
    ${editavelItens ? `<button class="btn sm" style="margin-top:8px" data-a="itens">${ic('edit')} Alterar itens e quantidades</button>` : ''}
    <h3 style="margin:18px 0 8px">Histórico desta compra</h3>
    <div class="small">${[...(c.historico || [])].reverse().map(h => `<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line);align-items:flex-start"><span class="muted nowrap" style="width:120px">${dataHora(h.em)}</span><span class="grow"><b>${esc(STATUS_COMPRA[h.status] ? STATUS_COMPRA[h.status].r : h.status)}</b> · ${esc(h.por)}${h.nota ? ` — <span class="muted">${esc(h.nota)}</span>` : ''}</span></div>`).join('')}</div>`,
    rodape: acoes.join('') || '<span class="muted small">Sem ações disponíveis para esta etapa.</span>'
  });
  const run = async (fn, okMsg) => { try { await fn(); toast(okMsg, 'ok'); m.fechar(); } catch (e) { toast(erroAmigavel(e), 'bad'); } };
  m.$$('[data-a]').forEach(b => (b.onclick = async () => {
    const a = b.dataset.a;
    if (a === 'aprovar_orc') run(() => atualizarCompra(c.id, {}, { novoStatus: 'aguardando_orcamento', nota: 'Aprovada — aguardando orçamento' }), 'Compra aprovada. Agora aguarde/solicite o orçamento.');
    if (a === 'aprovar_direto' || a === 'aprovar' || a === 'sem_orc') run(() => atualizarCompra(c.id, {}, { novoStatus: 'aprovada', nota: a === 'sem_orc' ? 'Aprovada sem orçamento' : 'Aprovada para compra' }), 'Compra aprovada para compra.');
    if (a === 'novo_orc') run(() => atualizarCompra(c.id, {}, { novoStatus: 'aguardando_orcamento', nota: 'Novo orçamento solicitado' }), 'Status alterado.');
    if (a === 'wa_orc') { m.fechar(); abrirWhatsApp({ fornecedorId: c.fornecedorId, itens: c.itens, tipo: 'orcamento', compraId: c.id }); }
    if (a === 'wa_ped') { m.fechar(); abrirWhatsApp({ fornecedorId: c.fornecedorId, itens: c.itens, tipo: 'pedido', compraId: c.id }); }
    if (a === 'orcamento') { m.fechar(); janelaValores(c, 'orcamento'); }
    if (a === 'pedido') { m.fechar(); janelaValores(c, 'pedido'); }
    if (a === 'receber') { m.fechar(); janelaRecebimento(c); }
    if (a === 'imprimir') imprimirPedido(c);
    if (a === 'editar') { m.fechar(); janelaEditar(c); }
    if (a === 'itens') { m.fechar(); janelaItens(c); }
    if (a === 'juntar') { m.fechar(); janelaJuntar(c); }
    if (a === 'cancelar') { const mot = await confirmar('Cancelar compra', `Cancelar a compra nº ${c.numero}? O registro e o histórico serão mantidos. As solicitações vinculadas serão marcadas como rejeitadas.`, { ok: 'Cancelar compra', perigo: true, campo: 'Motivo do cancelamento *' }); if (mot) run(() => atualizarCompra(c.id, {}, { novoStatus: 'cancelada', nota: mot }), 'Compra cancelada.'); }
  }));
}

function janelaJuntar(c) {
  const outras = S.compras.filter(o => o.id !== c.id && STATUS_ABERTOS.includes(o.status)).sort((a, b) => (b.fornecedorId === c.fornecedorId) - (a.fornecedorId === c.fornecedorId) || b.numero - a.numero);
  const m = modal({
    titulo: `Juntar na compra nº ${c.numero}`, largo: true,
    corpo: `<p style="margin-top:0">Marque as compras que devem entrar na <b>compra nº ${c.numero}</b>${c.fornecedorNome ? ` (${esc(c.fornecedorNome)})` : ''}. Os itens iguais são somados, as solicitações dos colaboradores vêm junto e as compras marcadas ficam como <b>canceladas — unificadas</b> (o histórico é mantido).</p>
      ${outras.map(o => `<label class="check" style="padding:10px 12px;border:1px solid var(--line);border-radius:10px;margin-bottom:6px;align-items:flex-start"><input type="checkbox" data-j="${esc(o.id)}" ${o.fornecedorId && o.fornecedorId === c.fornecedorId ? 'checked' : ''}> <span><b>Nº ${o.numero}</b> · ${esc(o.fornecedorNome || 'fornecedor a definir')} ${tagStatus(STATUS_COMPRA, o.status)}<div class="small muted">${o.itens.map(i => esc(i.produtoNome) + ' (' + num(i.qtd) + ')').join(' · ')}</div></span></label>`).join('')}`,
    rodape: `<button class="btn" data-fechar>Cancelar</button><button class="btn primary" id="j-ok">${ic('layers')} Juntar compras</button>`
  });
  m.$('#j-ok').onclick = async () => {
    const ids = m.$$('[data-j]').filter(x => x.checked).map(x => x.dataset.j);
    if (!ids.length) return toast('Marque pelo menos uma compra.', 'bad');
    const b = m.$('#j-ok'); b.disabled = true;
    try { await juntarCompras(c.id, ids); toast(`${ids.length} compra(s) unificada(s) na nº ${c.numero}.`, 'ok'); m.fechar(); setTimeout(() => abrirCompra(c.id), 400); }
    catch (e) { toast(e.message && !e.code ? e.message : erroAmigavel(e), 'bad'); b.disabled = false; }
  };
}

function janelaValores(c, modo) {
  const ped = modo === 'pedido';
  const m = modal({
    titulo: ped ? `Registrar pedido — compra nº ${c.numero}` : `Registrar orçamento — compra nº ${c.numero}`, largo: true,
    corpo: `${!c.fornecedorId || ped ? `<div class="grid g3" style="margin-bottom:12px">
        <label class="f">Fornecedor<select class="inp" id="v-forn">${optsFornecedor(c.fornecedorId)}</select></label>
        ${ped ? `<label class="f">Data do pedido<input class="inp" type="date" id="v-data" value="${isoDia()}"></label><label class="f">Previsão de entrega<input class="inp" type="date" id="v-prev"></label>` : ''}</div>` : ''}
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Produto</th><th class="num">Qtd.</th><th class="num">${ped ? 'Valor unitário comprado' : 'Valor unitário orçado'}</th><th class="num">Subtotal</th></tr></thead>
      <tbody>${c.itens.map((i, k) => `<tr><td>${esc(i.produtoNome)}</td><td class="num"><input class="inp" data-q="${k}" value="${i.qtd}" style="width:80px;text-align:right" inputmode="decimal"></td><td class="num"><input class="inp" data-v="${k}" value="${(ped ? i.valorUnitComprado ?? i.valorUnitOrcado : i.valorUnitOrcado) ?? ''}" placeholder="0,00" inputmode="decimal" style="width:120px;text-align:right"></td><td class="num" data-s="${k}"></td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="3" class="right"><b>Total</b></td><td class="num"><b id="v-tot"></b></td></tr></tfoot></table></div>
      <label class="f" style="margin-top:12px">${ped ? 'Observações do pedido' : 'Condições de pagamento / observações do orçamento'}<textarea class="inp" id="v-obs"></textarea></label>`,
    rodape: `<button class="btn" data-fechar>Cancelar</button><button class="btn primary" id="v-ok">${ic('check')} ${ped ? 'Salvar — pedido realizado' : 'Salvar — orçamento recebido'}</button>`
  });
  const recalcular = () => { let t = 0; c.itens.forEach((_, k) => { const s = (paraNumero(m.$(`[data-q="${k}"]`).value) || 0) * (paraNumero(m.$(`[data-v="${k}"]`).value) || 0); t += s; m.$(`[data-s="${k}"]`).textContent = brl(s); }); m.$('#v-tot').textContent = brl(t); };
  m.$$('input').forEach(i => (i.oninput = recalcular)); recalcular();
  m.$('#v-ok').onclick = async () => {
    const itens = c.itens.map((i, k) => ({ ...i, qtd: paraNumero(m.$(`[data-q="${k}"]`).value) || i.qtd, [ped ? 'valorUnitComprado' : 'valorUnitOrcado']: paraNumero(m.$(`[data-v="${k}"]`).value) }));
    const campos = { itens };
    const fsel = m.$('#v-forn'); if (fsel && fsel.value) { campos.fornecedorId = fsel.value; campos.fornecedorNome = fornecedor(fsel.value).nome; }
    if (ped) { campos.dataPedido = m.$('#v-data').value || isoDia(); campos.previsaoEntrega = m.$('#v-prev').value || null; if (!campos.fornecedorId && !c.fornecedorId) return toast('Informe o fornecedor do pedido.', 'bad'); }
    const obs = m.$('#v-obs').value.trim(); if (obs) campos[ped ? 'obsPedido' : 'condicoesOrcamento'] = obs;
    try { await atualizarCompra(c.id, campos, { novoStatus: ped ? 'pedido_realizado' : 'orcamento_recebido', nota: obs || (ped ? 'Pedido realizado' : 'Orçamento registrado') }); toast(ped ? 'Pedido registrado. Aguardando recebimento.' : 'Orçamento registrado.', 'ok'); m.fechar(); if (ped && await confirmar('Imprimir o pedido?', 'Deseja imprimir o pedido agora para entregar a quem vai receber e conferir o material?', { ok: 'Imprimir pedido' })) imprimirPedido(compra(c.id)); } catch (e) { toast(erroAmigavel(e), 'bad'); }
  };
}

function janelaRecebimento(c) {
  const m = modal({
    titulo: `Registrar recebimento — compra nº ${c.numero}`, largo: true,
    corpo: `<div class="alert-box info" style="margin-bottom:12px">Informe a quantidade <b>efetivamente recebida</b>. O estoque oficial só é atualizado agora, com o registro desta entrada.</div>
      <div class="grid g3" style="margin-bottom:12px"><label class="f">Data do recebimento<input class="inp" type="date" id="r-data" value="${isoDia()}"></label></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Produto</th><th class="num">Pedido</th><th class="num">Já recebido</th><th class="num">Recebido agora</th><th class="num">Valor unit. pago</th></tr></thead>
      <tbody>${c.itens.map((i, k) => { const falta = Math.max(0, Number(i.qtd) - (Number(i.qtdRecebida) || 0)); return `<tr><td><b>${esc(i.produtoNome)}</b>${!i.produtoId ? '<div class="tiny muted">não cadastrado — não altera estoque</div>' : `<div class="tiny muted">estoque atual: ${num((produto(i.produtoId) || {}).estoqueAtual)}</div>`}</td><td class="num">${num(i.qtd)} ${esc(i.unidade || '')}</td><td class="num">${num(i.qtdRecebida || 0)}</td>
        <td class="num"><input class="inp" data-r="${k}" value="${falta}" inputmode="decimal" style="width:90px;text-align:right"></td><td class="num"><input class="inp" data-v="${k}" value="${i.valorUnitComprado ?? i.valorUnitOrcado ?? ''}" inputmode="decimal" style="width:110px;text-align:right"></td></tr>`; }).join('')}</tbody></table></div>
      <label class="f" style="margin-top:10px">Observação (nota fiscal, divergências…)<input class="inp" id="r-obs"></label>`,
    rodape: `<button class="btn" data-fechar>Cancelar</button><button class="btn gold" id="r-ok">${ic('in')} Confirmar entrada no estoque</button>`
  });
  m.$('#r-ok').onclick = async () => {
    const rec = c.itens.map((i, k) => ({ indice: k, produtoId: i.produtoId, qtd: paraNumero(m.$(`[data-r="${k}"]`).value) || 0, valorUnit: paraNumero(m.$(`[data-v="${k}"]`).value) }));
    if (!rec.some(r => r.qtd > 0)) return toast('Informe ao menos uma quantidade recebida.', 'bad');
    const b = m.$('#r-ok'); b.disabled = true;
    try { const completo = await registrarRecebimento(c.id, rec, { dataRecebimento: m.$('#r-data').value || isoDia(), atualizarPrecos: false, nota: m.$('#r-obs').value.trim() }); toast(completo ? 'Recebimento concluído. Estoque atualizado.' : 'Recebimento parcial registrado. Estoque atualizado.', 'ok'); m.fechar(); }
    catch (e) { toast(erroAmigavel(e), 'bad'); b.disabled = false; }
  };
}

function janelaEditar(c) {
  const m = modal({
    titulo: `Editar compra nº ${c.numero}`,
    corpo: `<div class="grid g2"><label class="f">Fornecedor<select class="inp" id="e-forn">${optsFornecedor(c.fornecedorId)}</select></label>
      <label class="f">Responsável<select class="inp" id="e-resp">${optsResp(c.responsavel)}</select></label>
      ${['pedido_realizado'].includes(c.status) ? `<label class="f">Data do pedido<input type="date" class="inp" id="e-ped" value="${esc(c.dataPedido || '')}"></label><label class="f">Previsão de entrega<input type="date" class="inp" id="e-prev" value="${esc(c.previsaoEntrega || '')}"></label>` : ''}</div>
      <label class="f" style="margin-top:12px">Observações<textarea class="inp" id="e-obs">${esc(c.observacoes || '')}</textarea></label>`,
    rodape: `<button class="btn" data-fechar>Cancelar</button><button class="btn primary" id="e-ok">Salvar</button>`
  });
  m.$('#e-ok').onclick = async () => {
    const fid = m.$('#e-forn').value || null;
    const campos = { fornecedorId: fid, fornecedorNome: fid ? fornecedor(fid).nome : '', responsavel: m.$('#e-resp').value, observacoes: m.$('#e-obs').value.trim() };
    if (m.$('#e-ped')) { campos.dataPedido = m.$('#e-ped').value || null; campos.previsaoEntrega = m.$('#e-prev').value || null; }
    try { await atualizarCompra(c.id, campos, { descricao: 'Dados da compra alterados' }); toast('Compra atualizada.', 'ok'); m.fechar(); } catch (e) { toast(erroAmigavel(e), 'bad'); }
  };
}
function janelaItens(c) {
  let lista = c.itens.map(i => ({ ...i }));
  const m = modal({
    titulo: `Itens da compra nº ${c.numero}`, largo: true,
    corpo: `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Produto</th><th class="num">Quantidade</th><th></th></tr></thead><tbody id="ji"></tbody></table></div>
      <select class="inp" id="ji-add" style="max-width:340px;margin-top:10px"><option value="">+ Adicionar produto…</option>${optsProdutos()}</select>`,
    rodape: `<button class="btn" data-fechar>Cancelar</button><button class="btn primary" id="ji-ok">Salvar itens</button>`
  });
  const des = () => { m.$('#ji').innerHTML = lista.map((i, k) => `<tr><td>${esc(i.produtoNome)}</td><td class="num"><input class="inp" data-q="${k}" value="${i.qtd}" style="width:90px;text-align:right"></td><td><button class="icon-btn" data-rm="${k}">${ic('x')}</button></td></tr>`).join(''); m.$$('[data-q]').forEach(x => (x.oninput = () => (lista[x.dataset.q].qtd = paraNumero(x.value) || 0))); m.$$('[data-rm]').forEach(x => (x.onclick = () => { lista.splice(+x.dataset.rm, 1); des(); })); };
  des();
  m.$('#ji-add').onchange = e => { const p = produto(e.target.value); if (p) lista.push(itemDeProduto(p, sugestaoReposicao(p))); e.target.value = ''; des(); };
  m.$('#ji-ok').onclick = async () => { lista = lista.filter(i => i.qtd > 0); if (!lista.length) return toast('A compra precisa de ao menos um item. Para desistir, cancele a compra.', 'bad'); try { await atualizarCompra(c.id, { itens: lista }, { descricao: 'Itens alterados' }); toast('Itens atualizados.', 'ok'); m.fechar(); } catch (e) { toast(erroAmigavel(e), 'bad'); } };
}
