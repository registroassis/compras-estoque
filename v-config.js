// Configurações (somente administradores): usuários, colaboradores, listas, QR Code, alertas e backup.
import * as B from './backend.js';
import { S, auditar, gerarToken, salvarSimples, carregarDadosIniciais } from './nucleo.js';
import { esc, ic, $, $$, modal, toast, erroAmigavel, lerForm, confirmar, dataHora, PERMISSOES, TIPOS_NOTIF, baixarArquivo, paraNumero, comoData } from './util.js';
import { prefEfetiva } from './v-notificacoes.js';
import { MODELOS_PADRAO, mensagemWhatsApp } from './compras-ui.js';

let aba = 'usuarios', qrToken = null;
export const pausar = () => aba === 'qr' || aba === 'listas' || aba === 'alertas' || aba === 'mensagens';

export function render(el, nav) {
  nav.subtitulo('Gestão do sistema — acesso exclusivo de administradores.');
  const ABAS = [['usuarios', 'Usuários e permissões'], ['colaboradores', 'Colaboradores'], ['listas', 'Categorias, setores e unidades'], ['qr', 'QR Code e link público'], ['mensagens', 'Mensagens do WhatsApp'], ['alertas', 'Prazos dos alertas'], ['backup', 'Backup']];
  el.innerHTML = `<div class="tabs">${ABAS.map(([k, r]) => `<button data-aba="${k}" class="${aba === k ? 'on' : ''}">${r}</button>`).join('')}</div><div id="cfg"></div>`;
  $$('[data-aba]').forEach(b => (b.onclick = () => { aba = b.dataset.aba; render(el, nav); }));
  ({ usuarios, colaboradores, listas, qr, mensagens, alertas, backup })[aba]($('#cfg'));
}

// ---------- Usuários ----------
function usuarios(el) {
  el.innerHTML = `<div class="row between" style="margin-bottom:12px"><p class="muted small" style="margin:0">Usuários administrativos entram com e-mail e senha. Os colaboradores não precisam de login (usam o QR Code).</p><button class="btn primary" id="u-novo">${ic('plus')} Novo usuário</button></div>
  <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Permissões</th><th>Recebe alertas</th><th>Situação</th><th></th></tr></thead><tbody>
  ${S.usuarios.map(u => `<tr><td><b>${esc(u.nome)}</b>${u.principal ? ' <span class="tag gold">principal</span>' : ''}</td><td class="small">${esc(u.email)}</td><td>${u.papel === 'admin' ? '<span class="tag navy">Administrador</span>' : '<span class="tag">Autorizado</span>'}</td>
    <td class="small">${u.papel === 'admin' ? 'Acesso completo' : PERMISSOES.filter(([k]) => (u.permissoes || {})[k]).map(p => p[1].split(' (')[0]).join(', ') || 'Somente consulta'}</td>
    <td class="small">${TIPOS_NOTIF.filter(([k]) => prefEfetiva(u, k)).length} de ${TIPOS_NOTIF.length}</td><td>${u.ativo !== false ? '<span class="tag ok">Ativo</span>' : '<span class="tag">Desativado</span>'}</td>
    <td class="nowrap"><button class="btn sm" data-ed="${esc(u.id)}">${ic('edit')} Editar</button></td></tr>`).join('')}</tbody></table></div>`;
  $('#u-novo').onclick = () => abrirUsuario();
  $$('[data-ed]').forEach(b => (b.onclick = () => abrirUsuario(b.dataset.ed)));
}
function abrirUsuario(id) {
  const u = id ? S.usuarios.find(x => x.id === id) : { papel: 'usuario', ativo: true, permissoes: { solicitacoes: true, compras: true, estoque: true }, notificacoes: {} };
  const ehPrincipal = id && id === S.principalUid;
  const m = modal({
    titulo: id ? 'Editar usuário' : 'Novo usuário', largo: true,
    corpo: `<form id="fu" class="stack"><div class="grid g3">
      <label class="f">Nome <span class="req">*</span><input class="inp" name="nome" value="${esc(u.nome || '')}"></label>
      <label class="f">E-mail (login) <span class="req">*</span><input class="inp" type="email" name="email" value="${esc(u.email || '')}" ${id ? 'readonly' : ''}></label>
      ${!id ? `<label class="f">Senha provisória <span class="req">*</span><input class="inp" name="senha" minlength="8" placeholder="mínimo 8 caracteres"></label>` : '<div></div>'}
      <label class="f">Perfil<select class="inp" name="papel" ${ehPrincipal ? 'disabled' : ''}><option value="usuario" ${u.papel !== 'admin' ? 'selected' : ''}>Usuário autorizado (permissões abaixo)</option><option value="admin" ${u.papel === 'admin' ? 'selected' : ''}>Administrador (acesso completo)</option></select></label>
      <label class="check" style="align-self:end"><input type="checkbox" name="ativo" ${u.ativo !== false ? 'checked' : ''} ${ehPrincipal ? 'disabled' : ''}> Acesso ativo</label></div>
      <fieldset id="fu-perm"><legend>Permissões (usuário autorizado)</legend><div class="grid g2">${PERMISSOES.map(([k, r]) => `<label class="check"><input type="checkbox" name="p_${k}" ${(u.permissoes || {})[k] ? 'checked' : ''}> ${r}</label>`).join('')}</div><div class="tiny muted" style="margin-top:6px">Todos os usuários ativos podem consultar as telas. As permissões liberam as alterações.</div></fieldset>
      <fieldset><legend>Alertas que esta pessoa acompanha na tela</legend><div class="grid g2">${TIPOS_NOTIF.map(([k, r]) => `<label class="check"><input type="checkbox" name="n_${k}" ${prefEfetiva(u, k) ? 'checked' : ''}> ${r}</label>`).join('')}</div></fieldset></form>`,
    rodape: `${id ? `<button class="btn" id="fu-reset">Enviar link de nova senha</button>` : ''}<button class="btn" data-fechar>Cancelar</button><button class="btn primary" id="fu-ok">${ic('check')} Salvar</button>`
  });
  const pap = m.$('[name=papel]'); const tog = () => (m.$('#fu-perm').style.opacity = pap.value === 'admin' ? .45 : 1); pap.onchange = tog; tog();
  const rs = m.$('#fu-reset'); if (rs) rs.onclick = async () => { try { await B.redefinirSenha(u.email); toast('Link de redefinição enviado para ' + u.email, 'ok'); } catch (e) { toast(erroAmigavel(e), 'bad'); } };
  m.$('#fu-ok').onclick = async () => {
    const d = lerForm(m.$('#fu'));
    if (!d.nome) return toast('Informe o nome.', 'bad');
    const permissoes = {}, notificacoes = {}; PERMISSOES.forEach(([k]) => (permissoes[k] = !!d['p_' + k])); TIPOS_NOTIF.forEach(([k]) => (notificacoes[k] = !!d['n_' + k]));
    const doc = { nome: d.nome, papel: ehPrincipal ? 'admin' : d.papel, ativo: ehPrincipal ? true : d.ativo, permissoes, notificacoes };
    const b = m.$('#fu-ok'); b.disabled = true;
    try {
      let uid = id;
      if (!id) {
        if (!d.email || !d.senha || d.senha.length < 8) { b.disabled = false; return toast('Informe e-mail e senha provisória (mínimo 8 caracteres).', 'bad'); }
        uid = await B.criarLoginDeOutroUsuario(d.email, d.senha);
        doc.email = d.email; doc.criadoEm = B.agora(); doc.principal = false;
      }
      const l = B.lote(); id ? l.update('usuarios/' + uid, doc) : l.set('usuarios/' + uid, doc);
      auditar(l, id ? 'editar' : 'criar', 'usuario', uid, `${id ? 'Usuário alterado' : 'Usuário criado'}: ${d.nome} (${doc.papel === 'admin' ? 'administrador' : 'autorizado'}${doc.ativo ? '' : ', desativado'})`, { permissoes, notificacoes });
      await l.commit();
      toast(id ? 'Usuário atualizado.' : `Usuário criado. Informe a senha provisória a ${d.nome}.`, 'ok'); m.fechar();
    } catch (e) { toast(erroAmigavel(e), 'bad'); b.disabled = false; }
  };
}

// ---------- Colaboradores ----------
function colaboradores(el) {
  el.innerHTML = `<div class="row between" style="margin-bottom:12px"><p class="muted small" style="margin:0;max-width:640px">Nomes que aparecem na página dos colaboradores (QR Code). Quem não estiver na lista pode digitar o próprio nome.</p>
    <div class="row"><button class="btn" id="co-lote">${ic('layers')} Adicionar vários</button><button class="btn primary" id="co-novo">${ic('plus')} Incluir colaborador</button></div></div>
  <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Nome</th><th class="right">Ações</th></tr></thead><tbody>${S.colaboradores.map(c => `<tr><td><b>${esc(c.nome)}</b></td><td class="right nowrap"><button class="btn sm" data-ed="${esc(c.id)}" title="Corrigir nome">${ic('edit')}</button> <button class="btn sm danger" data-del="${esc(c.id)}">${ic('x')} Excluir</button></td></tr>`).join('') || '<tr><td colspan="2" class="empty">Nenhum colaborador cadastrado.</td></tr>'}</tbody></table></div>
  <p class="tiny muted">${S.colaboradores.length} colaborador(es). Excluir tira o nome da lista; as solicitações que a pessoa já fez continuam no histórico.</p>`;
  const ed = id => {
    const c = id ? S.colaboradores.find(x => x.id === id) : {};
    const m = modal({ titulo: id ? 'Corrigir nome' : 'Incluir colaborador', corpo: `<form id="fc" class="stack" onsubmit="return false"><label class="f">Nome completo<input class="inp" name="nome" value="${esc(c.nome || '')}"></label></form>`, rodape: `<button class="btn" data-fechar>Cancelar</button><button class="btn primary" id="fc-ok">Salvar</button>` });
    m.$('#fc-ok').onclick = async () => { const nome = lerForm(m.$('#fc')).nome.replace(/\s+/g, ' '); if (nome.length < 3) return toast('Informe o nome.', 'bad'); if (!id && S.colaboradores.some(x => x.nome.toLowerCase() === nome.toLowerCase())) return toast('Este nome já está na lista.', 'bad'); try { await salvarSimples('colaboradores', 'colaborador', id, { nome, ativo: true }, nome); toast('Salvo.', 'ok'); m.fechar(); } catch (e) { toast(erroAmigavel(e), 'bad'); } };
  };
  $('#co-novo').onclick = () => ed();
  $$('[data-ed]').forEach(b => (b.onclick = () => ed(b.dataset.ed)));
  $$('[data-del]').forEach(b => (b.onclick = async () => {
    const c = S.colaboradores.find(x => x.id === b.dataset.del);
    if (!(await confirmar('Excluir colaborador', `Tirar <b>${esc(c.nome)}</b> da lista da página dos colaboradores?`, { ok: 'Excluir', perigo: true }))) return;
    try { const l = B.lote(); l.delete('colaboradores/' + c.id); auditar(l, 'excluir', 'colaborador', c.id, `Colaborador excluído da lista: ${c.nome}`); await l.commit(); toast('Excluído.'); } catch (e) { toast(erroAmigavel(e), 'bad'); }
  }));
  $('#co-lote').onclick = () => {
    const m = modal({ titulo: 'Adicionar vários colaboradores', corpo: `<p class="small muted" style="margin-top:0">Um nome por linha.</p><textarea class="inp" id="lt" style="min-height:260px" placeholder="Maria da Silva"></textarea>`, rodape: `<button class="btn" data-fechar>Cancelar</button><button class="btn primary" id="lt-ok">Adicionar</button>` });
    m.$('#lt-ok').onclick = async () => {
      const existentes = new Set(S.colaboradores.map(c => c.nome.toLowerCase()));
      const nomes = [...new Set(m.$('#lt').value.split('\n').map(l => l.split(/[;\t]/)[0].replace(/\s+/g, ' ').trim()).filter(n => n.length >= 3 && !existentes.has(n.toLowerCase())))];
      if (!nomes.length) return toast('Nenhum nome novo para adicionar.', 'bad');
      try { const l = B.lote(); nomes.forEach(nome => l.set('colaboradores/' + B.novoId('colaboradores'), { nome, ativo: true, criadoEm: B.agora(), criadoPor: S.eu.nome })); auditar(l, 'criar', 'colaborador', '', `${nomes.length} colaborador(es) adicionados: ${nomes.join(', ')}`); await l.commit(); toast(`${nomes.length} colaborador(es) adicionados.`, 'ok'); m.fechar(); } catch (e) { toast(erroAmigavel(e), 'bad'); }
    };
  };
}

// ---------- Listas ----------
function listas(el) {
  const L = S.listas;
  el.innerHTML = `<div class="grid g3">${[['categorias', 'Categorias de produtos'], ['setores', 'Setores do cartório'], ['unidades', 'Unidades de medida']].map(([k, t]) => `<div class="card"><h3 style="margin-bottom:8px">${t}</h3><textarea class="inp" id="l-${k}" style="min-height:300px">${esc(L[k].join('\n'))}</textarea><div class="tiny muted">Um item por linha.</div></div>`).join('')}</div>
  <div class="row" style="margin-top:12px"><button class="btn primary" id="l-ok">${ic('check')} Salvar listas</button><span class="small muted">Renomear uma categoria aqui não altera os produtos já cadastrados — edite-os também.</span></div>`;
  $('#l-ok').onclick = async () => {
    const v = k => [...new Set($('#l-' + k).value.split('\n').map(x => x.trim()).filter(Boolean))];
    const nova = { categorias: v('categorias'), setores: v('setores'), unidades: v('unidades') };
    if (!nova.categorias.length || !nova.setores.length || !nova.unidades.length) return toast('Nenhuma lista pode ficar vazia.', 'bad');
    try { const l = B.lote(); l.set('config/listas', nova); auditar(l, 'editar', 'config', 'listas', 'Listas de categorias, setores e unidades alteradas', nova); await l.commit(); toast('Listas salvas.', 'ok'); } catch (e) { toast(erroAmigavel(e), 'bad'); }
  };
}

// ---------- QR Code ----------
async function qr(el) {
  el.innerHTML = '<div class="spinner"></div>';
  try { const d = await B.obter('config/publico'); qrToken = d && d.token; } catch (e) { el.innerHTML = `<div class="alert-box bad">${esc(erroAmigavel(e))}</div>`; return; }
  const base = location.href.split('#')[0].replace(/admin\.html.*$/, '');
  const link = `${base}index.html?k=${qrToken}`;
  el.innerHTML = `<div class="grid g2">
    <div class="print-area"><div class="qr-sheet"><img src="icon-192.png" style="width:64px!important;height:64px!important;border-radius:14px"><h2 style="font-size:1.5rem">Precisa de material?</h2><div class="muted">Aponte a câmera do celular para o código<br>e faça sua solicitação em segundos.</div><canvas id="qr-c"></canvas><div style="font-weight:800;color:var(--navy-800)">Solicitação de Materiais</div><div class="tiny muted">Registro Assis · Gestão de Compras e Estoque</div></div></div>
    <div class="card stack"><h2>Link público dos colaboradores</h2><div class="kbd" id="qr-link">${esc(link)}</div>
      <div class="row"><button class="btn" id="qr-copiar">${ic('copy')} Copiar link</button><button class="btn" id="qr-png">${ic('download')} Baixar imagem</button><button class="btn primary" id="qr-print">${ic('print')} Imprimir cartaz</button></div>
      <div class="alert-box info small">Imprima e fixe o cartaz na copa, no almoxarifado e nos setores. O código secreto no link impede envios de fora do QR Code. O aparelho que escanear uma vez fica liberado para acessar pelo endereço.</div>
      <hr style="border:0;border-top:1px solid var(--line);width:100%">
      <h3>Suspeita de uso indevido?</h3><p class="small muted" style="margin:0">Gere um novo código. Os cartazes antigos e os aparelhos que já acessaram deixam de funcionar até escanearem o novo QR Code.</p>
      <div><button class="btn danger" id="qr-novo">${ic('refresh')} Gerar novo QR Code</button></div></div></div>`;
  const { QRCode } = await import('./qr.js');
  await QRCode.toCanvas($('#qr-c'), link, { width: 520, margin: 1, color: { dark: '#0a1d36', light: '#ffffff' }, errorCorrectionLevel: 'M' });
  $('#qr-copiar').onclick = async () => { try { await navigator.clipboard.writeText(link); toast('Link copiado.', 'ok'); } catch { toast('Copie manualmente o link acima.'); } };
  $('#qr-png').onclick = () => $('#qr-c').toBlob(b => baixarArquivo('QR Code - Solicitacao de Materiais Registro Assis.png', b));
  $('#qr-print').onclick = () => window.print();
  $('#qr-novo').onclick = async () => {
    if (!(await confirmar('Gerar novo QR Code', 'Os QR Codes impressos atuais deixarão de funcionar. Será preciso imprimir e fixar os novos cartazes. Continuar?', { ok: 'Gerar novo', perigo: true }))) return;
    try { const l = B.lote(); l.set('config/publico', { token: gerarToken(), geradoEm: B.agora(), geradoPor: S.eu.nome }); auditar(l, 'editar', 'config', 'publico', 'Novo QR Code gerado (o anterior foi invalidado)'); await l.commit(); toast('Novo QR Code gerado. Imprima os novos cartazes.', 'ok'); qr(el); } catch (e) { toast(erroAmigavel(e), 'bad'); }
  };
}

// ---------- Mensagens do WhatsApp ----------
function mensagens(el) {
  const atual = t => (t === 'orcamento' ? S.alertas.msgOrcamento : S.alertas.msgPedido) || MODELOS_PADRAO[t];
  const exemplo = [{ produtoNome: 'Papel sulfite A4', detalhe: 'A4 · 75 g/m²', qtd: 2, unidade: 'caixa' }, { produtoNome: 'Clipes 4/0', detalhe: 'ACC · caixa com 500 g', qtd: 1, unidade: 'caixa' }];
  el.innerHTML = `<div class="alert-box info small" style="margin-bottom:12px">Estes são os textos que já vêm prontos ao abrir o WhatsApp de um fornecedor (você ainda pode editar antes de enviar). Use <span class="kbd">{itens}</span> onde deve entrar a lista de produtos e quantidades, e <span class="kbd">{saudacao}</span> para "bom dia/boa tarde/boa noite" automático.</div>
  <div class="grid g2">${[['orcamento', 'Solicitar orçamento'], ['pedido', 'Enviar pedido de compra']].map(([t, r]) => `<div class="card stack"><h3>${r}</h3>
    <textarea class="inp" id="m-${t}" style="min-height:260px">${esc(atual(t))}</textarea>
    <div class="row"><button class="btn sm" data-padrao="${t}">Restaurar texto padrão</button></div>
    <div class="tiny muted">Prévia:</div><pre id="p-${t}" style="white-space:pre-wrap;background:var(--navy-50);border:1px solid var(--line);border-radius:8px;padding:10px;font:inherit;font-size:.85rem;margin:0"></pre></div>`).join('')}</div>
  <div class="row" style="margin-top:12px"><button class="btn primary" id="m-ok">${ic('check')} Salvar mensagens</button></div>`;
  const previa = t => { const txt = $('#m-' + t).value; $('#p-' + t).textContent = txt.replace(/\{saudacao\}/g, 'bom dia').replace(/\{itens\}/g, exemplo.map(i => `• ${i.produtoNome} (${i.detalhe}) — ${i.qtd} ${i.unidade}`).join('\n')); };
  ['orcamento', 'pedido'].forEach(t => { $('#m-' + t).oninput = () => previa(t); previa(t); });
  $$('[data-padrao]').forEach(b => (b.onclick = () => { $('#m-' + b.dataset.padrao).value = MODELOS_PADRAO[b.dataset.padrao]; previa(b.dataset.padrao); }));
  $('#m-ok').onclick = async () => {
    const o = $('#m-orcamento').value.trim(), p = $('#m-pedido').value.trim();
    if (!o.includes('{itens}') || !p.includes('{itens}')) return toast('Inclua {itens} nas duas mensagens, para a lista de produtos aparecer.', 'bad');
    try { const l = B.lote(); l.set('config/alertas', { msgOrcamento: o, msgPedido: p }, true); auditar(l, 'editar', 'config', 'mensagens', 'Modelos das mensagens do WhatsApp alterados'); await l.commit(); toast('Mensagens salvas.', 'ok'); } catch (e) { toast(erroAmigavel(e), 'bad'); }
  };
}

// ---------- Alertas ----------
function alertas(el) {
  const a = S.alertas;
  el.innerHTML = `<div class="card" style="max-width:760px"><form id="fa" class="stack">
    <label class="f">Alertar sobre certificados com quantos dias de antecedência (separe por vírgula; 0 = no dia)<input class="inp" name="diasCertificado" value="${esc(a.diasCertificado.join(', '))}"></label>
    <div class="grid g2">
      <label class="f">Lembrar compra aguardando aprovação após (dias)<input class="inp" name="diasAprovacao" data-num value="${a.diasAprovacao}"></label>
      <label class="f">Lembrar orçamento pendente após (dias)<input class="inp" name="diasOrcamento" data-num value="${a.diasOrcamento}"></label>
      <label class="f">Lembrar compra aprovada não realizada após (dias)<input class="inp" name="diasCompraAprovada" data-num value="${a.diasCompraAprovada}"></label>
      <label class="f">Lembrar pedido não recebido após (dias, quando não há previsão de entrega)<input class="inp" name="diasRecebimento" data-num value="${a.diasRecebimento}"></label>
      <label class="f">Alertar uso indevido acima de quantas solicitações por hora<input class="inp" name="limiteSolicitacoesHora" data-num value="${a.limiteSolicitacoesHora}"></label>
    </div>
    <div class="alert-box info small">Os alertas aparecem na tela do app (sino no topo, tela Alertas e Painel) para quem estiver usando o sistema. Solicitação nova chega na hora, com aviso no topo da tela. Os prazos acima definem quando uma compra parada passa a gerar alerta.</div>
    <div><button class="btn primary" type="button" id="fa-ok">${ic('check')} Salvar</button></div></form></div>`;
  $('#fa-ok').onclick = async () => {
    const d = lerForm($('#fa'));
    d.diasCertificado = [...new Set(String(d.diasCertificado).split(/[,; ]+/).map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 365))].sort((x, y) => y - x);
    for (const k of ['diasAprovacao', 'diasOrcamento', 'diasCompraAprovada', 'diasRecebimento', 'limiteSolicitacoesHora']) if (d[k] === null || d[k] < 0) return toast('Preencha todos os prazos com números.', 'bad');
    try { const l = B.lote(); l.set('config/alertas', d, true); auditar(l, 'editar', 'config', 'alertas', 'Prazos dos alertas alterados', d); await l.commit(); toast('Prazos salvos.', 'ok'); } catch (e) { toast(erroAmigavel(e), 'bad'); }
  };
}

// ---------- Backup ----------
function backup(el) {
  el.innerHTML = `<div class="grid g2"><div class="card stack"><h2>Cópia completa agora</h2><p class="small muted" style="margin:0">Baixa todos os dados do sistema (produtos, estoque, movimentações, compras, solicitações, fornecedores, certificados, colaboradores, usuários e auditoria).</p>
    <div class="row"><button class="btn primary" id="bk-xls">${ic('xls')} Baixar em Excel</button><button class="btn" id="bk-json">${ic('download')} Baixar em JSON (técnico)</button></div><div id="bk-st" class="small muted"></div></div>
    <div class="card stack"><h2>Backup automático</h2><p class="small" style="margin:0">Os dados ficam no Google Cloud (Firestore), com redundância. Para ter cópias diárias automáticas com retenção, ative os <b>backups agendados do Firestore</b> — o passo a passo está no guia de publicação (seção “Backup”). Recomendação: manter também a cópia em Excel mensal na pasta do financeiro.</p></div>
    <div class="card stack"><h2>Cadastro inicial</h2><p class="small muted" style="margin:0">Carrega produtos, fornecedores e colaboradores do arquivo <span class="kbd">dados-iniciais.json</span> publicado junto com o site. Use só uma vez (itens repetidos seriam duplicados).</p><div><button class="btn" id="bk-ini">${ic('in')} Carregar cadastro inicial</button></div></div></div>`;
  $('#bk-ini').onclick = async () => { if (!(await confirmar('Carregar cadastro inicial', 'Importar os produtos, fornecedores e colaboradores do arquivo dados-iniciais.json?', { ok: 'Importar' }))) return; try { const n = await carregarDadosIniciais(); toast(n ? `${n} produto(s) importado(s).` : 'Nenhum dado inicial encontrado no site.', n ? 'ok' : ''); } catch (e) { toast(erroAmigavel(e), 'bad'); } };
  const COLS = ['produtos', 'movimentacoes', 'compras', 'solicitacoes', 'fornecedores', 'certificados', 'colaboradores', 'usuarios', 'auditoria', 'notificacoes'];
  const baixarTudo = async () => { const st = $('#bk-st'); const out = {}; for (const c of COLS) { st.textContent = `Lendo ${c}…`; out[c] = await B.listar(c, {}); } for (const c of ['listas', 'alertas', 'contadores']) out['config_' + c] = await B.obter('config/' + c); st.textContent = ''; return out; };
  const reg = async t => { try { const l = B.lote(); auditar(l, 'backup', 'sistema', '', `Backup completo baixado (${t})`); await l.commit(); } catch {} };
  const nome = `Backup Compras e Estoque Registro Assis - ${new Date().toLocaleDateString('pt-BR').replace(/\//g, '-')}`;
  $('#bk-json').onclick = async () => { try { const d = await baixarTudo(); baixarArquivo(nome + '.json', JSON.stringify(d, null, 1), 'application/json'); reg('JSON'); } catch (e) { toast(erroAmigavel(e), 'bad'); } };
  $('#bk-xls').onclick = async () => {
    try {
      const d = await baixarTudo(); const { XLSX } = await import('./rel.js'); const wb = XLSX.utils.book_new();
      const plano = v => v instanceof Date ? v.toLocaleString('pt-BR') : Array.isArray(v) || (v && typeof v === 'object') ? JSON.stringify(v) : v;
      COLS.forEach(c => { const rows = d[c].map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, plano(v)]))); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ vazio: '' }]), c.slice(0, 31)); });
      XLSX.writeFile(wb, nome + '.xlsx'); reg('Excel');
    } catch (e) { toast(erroAmigavel(e), 'bad'); }
  };
}
