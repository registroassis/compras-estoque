// Certificados digitais: painel de vencimentos e cadastro.
import { S, pode, salvarSimples } from './nucleo.js';
import { manter, esc, ic, $, $$, data, normalizar, modal, toast, erroAmigavel, lerForm, cpfCnpj, soDigitos, situacaoCertificado, confirmar, isoDia } from './util.js';

const F = { busca: '', filtro: 'ativos' };
const TIPOS = ['e-CPF A1', 'e-CPF A3', 'e-CNPJ A1', 'e-CNPJ A3', 'Certificado de servidor (SSL)', 'Outro'];

export function render(el, nav) {
  const re = () => manter(() => render(el, nav));
  nav.subtitulo(`Alertas automáticos ${S.alertas.diasCertificado.filter(d => d > 0).join(', ')} dias antes e no dia do vencimento.`);
  const todos = S.certificados.map(c => ({ c, s: situacaoCertificado(c) }));
  const lista = todos.filter(({ c, s }) => (F.filtro === 'todos' || (F.filtro === 'ativos' ? s.k !== 'subst' : F.filtro === 'vencidos' ? s.k === 'vencido' : F.filtro === 'proximos' ? s.d !== null && s.d >= 0 && s.d <= 90 : s.k === 'subst'))
    && (!F.busca || normalizar(`${c.titular} ${c.documento} ${c.tipo} ${c.responsavel}`).includes(normalizar(F.busca))))
    .sort((a, b) => (a.s.d ?? 99999) - (b.s.d ?? 99999));
  const cnt = k => todos.filter(x => k(x.s)).length;
  el.innerHTML = `
  <div class="grid g4" style="margin-bottom:16px">
    <div class="card kpi bad"><div class="v">${cnt(s => s.k === 'vencido')}</div><div class="l">Vencidos</div></div>
    <div class="card kpi bad"><div class="v">${cnt(s => s.d !== null && s.d >= 0 && s.d <= 30 && s.k !== 'subst')}</div><div class="l">Vencem em até 30 dias</div></div>
    <div class="card kpi warn"><div class="v">${cnt(s => s.d !== null && s.d > 30 && s.d <= 90 && s.k !== 'subst')}</div><div class="l">Vencem em 31 a 90 dias</div></div>
    <div class="card kpi ok"><div class="v">${cnt(s => s.k === 'ok')}</div><div class="l">Vigentes (mais de 90 dias)</div></div></div>
  <div class="filters"><label class="f">Buscar<input class="inp" id="ce-b" value="${esc(F.busca)}" placeholder="Titular, CPF/CNPJ, responsável"></label>
    <div class="chips">${[['ativos', 'Em uso'], ['proximos', 'Próximos 90 dias'], ['vencidos', 'Vencidos'], ['subst', 'Substituídos'], ['todos', 'Todos']].map(([k, r]) => `<button class="chip ${F.filtro === k ? 'on' : ''}" data-f="${k}">${r}</button>`).join('')}</div>
    <span class="grow"></span>${pode('certificados') ? `<button class="btn primary" id="ce-novo">${ic('plus')} Novo certificado</button>` : ''}</div>
  <div class="grid g3">${lista.length ? lista.map(({ c, s }) => `
    <div class="card cert ${s.k === 'vencido' || s.k === 'hoje' ? 'bad' : s.k === 'urg' ? 'urg' : s.k === 'atencao' ? 'warn' : ''}" style="${s.k === 'subst' ? 'opacity:.6' : ''}">
      <div class="row between" style="align-items:flex-start"><div><h3>${esc(c.titular)}</h3><div class="small muted">${esc(cpfCnpj(c.documento || ''))}</div></div><span class="tag ${s.c}">${s.r}</span></div>
      <div class="row between" style="margin-top:12px;align-items:flex-end"><div class="small"><div>${esc(c.tipo || '')}</div><div class="muted">${esc(c.autoridade || '')}</div></div>
        <div class="right">${s.d !== null && s.k !== 'subst' ? `<div class="dias" style="color:${s.d < 0 ? 'var(--bad)' : ''}">${s.d < 0 ? Math.abs(s.d) : s.d}</div><div class="tiny muted">${s.d < 0 ? 'dias vencido' : s.d === 0 ? 'vence hoje' : 'dias para vencer'}</div>` : ''}</div></div>
      <div class="small" style="margin-top:10px;border-top:1px solid var(--line);padding-top:8px;display:grid;grid-template-columns:1fr 1fr;gap:4px">
        <span class="muted">Emissão</span><span>${data(c.emissao)}</span><span class="muted">Vencimento</span><b>${data(c.vencimento)}</b><span class="muted">Responsável</span><span>${esc(c.responsavel || '—')}</span></div>
      ${c.observacoes ? `<div class="tiny muted" style="margin-top:8px">${esc(c.observacoes)}</div>` : ''}
      ${pode('certificados') && s.k !== 'subst' ? `<div class="row" style="margin-top:12px"><button class="btn sm" data-ed="${esc(c.id)}">${ic('edit')} Editar</button><button class="btn sm gold" data-ren="${esc(c.id)}">${ic('refresh')} Registrar renovação</button></div>` : ''}
    </div>`).join('') : '<div class="card empty" style="grid-column:1/-1">Nenhum certificado nesta visão.</div>'}</div>`;
  $('#ce-b').oninput = e => { F.busca = e.target.value; re(); };
  $$('[data-f]').forEach(b => (b.onclick = () => { F.filtro = b.dataset.f; re(); }));
  const n = $('#ce-novo'); if (n) n.onclick = () => abrirCertificado();
  $$('[data-ed]').forEach(b => (b.onclick = () => abrirCertificado(b.dataset.ed)));
  $$('[data-ren]').forEach(b => (b.onclick = () => renovar(b.dataset.ren)));
}

function form(c) {
  return `<form id="fc" class="grid g2">
    <label class="f">Nome do titular <span class="req">*</span><input class="inp" name="titular" value="${esc(c.titular || '')}"></label>
    <label class="f">CPF ou CNPJ<input class="inp" name="documento" value="${esc(cpfCnpj(c.documento || ''))}"></label>
    <label class="f">Tipo de certificado<select class="inp" name="tipo">${TIPOS.map(t => `<option ${c.tipo === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="f">Autoridade certificadora<input class="inp" name="autoridade" value="${esc(c.autoridade || '')}" placeholder="Ex.: Certisign, Serasa, Valid, AR-…"></label>
    <label class="f">Data de emissão<input class="inp" type="date" name="emissao" value="${esc(c.emissao || '')}"></label>
    <label class="f">Data de vencimento <span class="req">*</span><input class="inp" type="date" name="vencimento" value="${esc(c.vencimento || '')}"></label>
    <label class="f">Responsável<input class="inp" name="responsavel" value="${esc(c.responsavel || '')}" placeholder="Quem cuida da renovação"></label><div></div>
    <label class="f" style="grid-column:1/-1">Observações<textarea class="inp" name="observacoes">${esc(c.observacoes || '')}</textarea></label></form>`;
}
function validar(d) { if (!d.titular) return 'Informe o titular.'; if (!d.vencimento) return 'Informe a data de vencimento.'; if (d.emissao && d.emissao > d.vencimento) return 'A emissão deve ser anterior ao vencimento.'; return null; }

function abrirCertificado(id) {
  const c = id ? S.certificados.find(x => x.id === id) : {};
  const m = modal({ titulo: id ? 'Editar certificado' : 'Novo certificado', corpo: form(c), rodape: `<button class="btn" data-fechar>Cancelar</button><button class="btn primary" id="fc-ok">Salvar</button>` });
  m.$('#fc-ok').onclick = async () => {
    const d = lerForm(m.$('#fc')); d.documento = soDigitos(d.documento);
    const er = validar(d); if (er) return toast(er, 'bad');
    if (!id || (c.vencimento !== d.vencimento)) { d.alertasEnviados = []; d.situacao = 'ativo'; }
    try { await salvarSimples('certificados', 'certificado', id, d, `${d.titular} (${d.tipo}) — vence ${data(d.vencimento)}`); toast('Certificado salvo.', 'ok'); m.fechar(); } catch (e) { toast(erroAmigavel(e), 'bad'); }
  };
}
function renovar(id) {
  const c = S.certificados.find(x => x.id === id);
  const m = modal({ titulo: 'Registrar renovação', corpo: `<div class="alert-box info" style="margin-bottom:12px">O certificado atual será mantido no histórico como <b>substituído</b> e um novo registro será criado.</div>` + form({ ...c, emissao: isoDia(), vencimento: '' }), rodape: `<button class="btn" data-fechar>Cancelar</button><button class="btn gold" id="fc-ok">Salvar renovação</button>` });
  m.$('#fc-ok').onclick = async () => {
    const d = lerForm(m.$('#fc')); d.documento = soDigitos(d.documento); const er = validar(d); if (er) return toast(er, 'bad');
    try {
      const novo = await salvarSimples('certificados', 'certificado', null, { ...d, alertasEnviados: [], situacao: 'ativo', renovaId: id }, `Renovação: ${d.titular} — novo vencimento ${data(d.vencimento)}`);
      await salvarSimples('certificados', 'certificado', id, { situacao: 'substituido', substituidoPor: novo }, `${c.titular}: certificado substituído pela renovação`);
      toast('Renovação registrada.', 'ok'); m.fechar();
    } catch (e) { toast(erroAmigavel(e), 'bad'); }
  };
}
