import { DIAS, curta, diaDeTrabalho, diaSemana, nomeada, somar } from './datas.js';
import { semanaDe } from './interpretar.js';
import { abrirCaderno, conferir } from './loja.js';
import { apurar, criarMotor } from './motor.js';

const $ = (id) => document.getElementById(id);
const hoje = () => diaDeTrabalho(new Date());
const reais = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
const DICAS = ['esta semana vendeu mais que a anterior?', 'resumo da semana', 'quanto sobrou este mês?', 'melhor dia do mês', 'o que está acabando?', 'contas a pagar', 'como está a meta?', 'desfazer', 'ajuda'];

// app/?teste abre um restaurante inventado, separado das anotações deste aparelho
const teste = new URLSearchParams(location.search).has('teste');
const caderno = teste ? (await import('./exemplo.js')).cadernoDeExemplo(hoje()) : abrirCaderno();
const motor = criarMotor(caderno.loja);
const contexto = {};
let vez = 0;

function balao(texto, meu) {
  const b = document.createElement('div');
  b.className = meu ? 'm eu' : 'm';
  for (const p of texto.replace(/R\$ /g, 'R$\u00a0').split(/(\*[^*\n]+\*)/)) {
    const forte = !meu && /^\*[^*\n]+\*$/.test(p);
    const e = document.createElement(forte ? 'b' : 'span');
    e.textContent = forte ? p.slice(1, -1) : p;
    b.append(e);
  }
  $('conversa').append(b);
  return b;
}
const descer = () => { $('conversa').scrollTop = $('conversa').scrollHeight; };

function mandar(texto) {
  balao(texto, true);
  try {
    const resposta = caderno.mudar((d) => {
      const r = motor.responder(texto, { hoje: hoje(), grupo: `${Date.now()}-${vez++}`, contexto });
      d.falas.push([texto, r]);
      return r;
    });
    const b = balao(resposta, false);
    descer();
    if (b.offsetHeight > $('conversa').clientHeight) b.scrollIntoView({ block: 'start' });
  } catch (e) {
    console.error(e);
    balao('⚠️ Não consegui salvar neste aparelho, então *não anotei*. Pode faltar espaço, ou o navegador está no modo anônimo.', false);
    descer();
  }
  desenhar();
}

function linha(r) {
  const n = { entrada: ', chegou', saida: ', usou', ajuste: '', minimo: ', mínimo' };
  switch (r.tipo) {
    case 'venda': return [`Venda, ${nomeada(r.data)}${r.canal ? `, ${r.canal}` : ''}`, reais(r.valor)];
    case 'despesa': return [`Gasto, ${r.descricao}, ${curta(r.data)}`, reais(r.valor)];
    case 'conta': return [`Conta, ${r.descricao}, vence ${curta(r.vencimento)}`, reais(r.valor)];
    case 'conta_paga': return [`Conta paga, ${curta(r.data)}`, ''];
    case 'estoque': return [`Estoque, ${r.item}${n[r.movimento]}`, `${r.quantidade.toLocaleString('pt-BR')} ${r.unidade}`];
    default: return [`Meta, ${r.mes.slice(5)}/${r.mes.slice(0, 4)}`, reais(r.valor)];
  }
}

function desenhar() {
  const d = caderno.dados;
  const s = apurar(d.registros);
  $('titulo').textContent = d.nome || 'temperAI';
  if (document.activeElement !== $('nome')) $('nome').value = d.nome;
  const ini = semanaDe(hoje()).inicio;
  const dia = (x) => s.vendas.filter((v) => v.data === x).reduce((t, v) => t + v.valor, 0);
  const pares = [...Array(7)].map((_, i) => [dia(somar(ini, i - 7)), dia(somar(ini, i)), DIAS[diaSemana(somar(ini, i))]]);
  const topo = Math.max(1, ...pares.flatMap((p) => p.slice(0, 2)));
  const tot = (k) => reais(pares.reduce((t, p) => t + p[k], 0));
  $('nums').innerHTML = `<div><b>${tot(1)}</b><i style="background:var(--sol)"></i>esta semana, até agora</div><div><b>${tot(0)}</b><i style="background:var(--old)"></i>semana passada inteira</div>`;
  $('barras').innerHTML = pares.map(([a, b, n]) => `<div title="${n}: ${reais(b)}; semana passada, ${reais(a)}"><div class="par"><u style="height:${(a / topo) * 100}%"></u><u style="height:${(b / topo) * 100}%"></u></div>${n.slice(0, 3)}</div>`).join('');
  $('barras').setAttribute('aria-label', `Vendas por dia: ${pares.map(([a, b, n]) => `${n} ${reais(b)}, semana passada ${reais(a)}`).join('; ')}`);
  const ultimas = d.registros.slice(-8).reverse().map(linha);
  $('lista').replaceChildren(...(ultimas.length ? ultimas : [['Nada anotado ainda.', '']]).map((l) => {
    const li = document.createElement('li');
    for (const t of l) { const x = document.createElement('span'); x.textContent = t; li.append(x); }
    return li;
  }));
  $('ultima').textContent = d.copiaEm ? `Última cópia: ${new Date(d.copiaEm).toLocaleDateString('pt-BR')}.` : 'Você ainda não salvou nenhuma.';
  const velha = d.registros.length >= 5 && (!d.copiaEm || Date.now() - d.copiaEm > 7 * 864e5);
  if (teste) return;
  $('aviso').hidden = !velha;
  $('aviso-texto').textContent = d.copiaEm ? 'Faz mais de uma semana desde a última cópia de segurança.' : 'Suas anotações ainda não têm cópia de segurança.';
}

async function salvarCopia() {
  const nome = `temperai-${hoje()}.json`;
  const conteudo = JSON.stringify({ ...caderno.dados, copiaEm: Date.now() });
  const url = URL.createObjectURL(new Blob([conteudo], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: nome });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  try { caderno.mudar((d) => { d.copiaEm = Date.now(); }); } catch (e) { console.error(e); }
  desenhar();
}

function perguntar(texto, confirmar = true) {
  $('dialogo-texto').textContent = texto;
  $('sim').hidden = !confirmar;
  $('nao').textContent = confirmar ? 'Cancelar' : 'Fechar';
  $('dialogo').showModal();
  return new Promise((ok) => {
    $('sim').onclick = () => { ok(true); $('dialogo').close(); };
    $('nao').onclick = () => $('dialogo').close();
    $('dialogo').onclose = () => ok(false);
  });
}
async function restaurar(arquivo) {
  let novo = null;
  try { novo = conferir(JSON.parse(await arquivo.text())); } catch { /* arquivo que não é cópia */ }
  if (!novo) { await perguntar('Este arquivo não é uma cópia do temperAI. Nada foi mudado.', false); return; }
  const n = novo.registros.length;
  if (!await perguntar(`A cópia tem ${n} ${n === 1 ? 'anotação' : 'anotações'}. Ela vai substituir as ${caderno.dados.registros.length} que estão neste aparelho. Continuar?`)) return;
  try { caderno.trocar(novo); } catch { await perguntar('Não coube no espaço deste aparelho. Nada foi mudado.', false); return; }
  mostrarConversa();
  desenhar();
}

function mandarZap(pergunta) {
  const texto = motor.responder(pergunta, { hoje: hoje(), grupo: 'zap', contexto: {} });
  const nome = caderno.dados.nome;
  window.open(`https://wa.me/?text=${encodeURIComponent((nome ? `*${nome}*\n` : '') + texto)}`, '_blank', 'noopener');
}

function aba(qual) {
  for (const k of ['conversa', 'caderno']) {
    $(`aba-${k}`).hidden = k !== qual;
    $(`t-${k}`).setAttribute('aria-selected', String(k === qual));
  }
  if (qual === 'conversa') descer(); else desenhar();
}
function mostrarConversa() {
  $('conversa').replaceChildren();
  if (caderno.ilegivel) balao('⚠️ Não consegui ler o caderno que estava neste aparelho. Guardei uma cópia dele, mas comecei um novo. Se você tem uma cópia de segurança, restaure na aba Caderno.', false);
  if (!caderno.dados.falas.length) balao(motor.responder('ajuda', { hoje: hoje(), grupo: 'x' }), false);
  for (const [a, b] of caderno.dados.falas) { balao(a, true); balao(b, false); }
  descer();
}

for (const d of DICAS) {
  const b = Object.assign(document.createElement('button'), { type: 'button', className: 'b', textContent: d });
  b.addEventListener('click', () => mandar(d));
  $('dicas').append(b);
}
$('envio').addEventListener('submit', (e) => {
  e.preventDefault();
  const t = $('texto').value.trim();
  if (!t) return;
  $('texto').value = '';
  $('texto').rows = 1;
  mandar(t);
});
$('texto').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('envio').requestSubmit(); }
});
$('texto').addEventListener('input', () => { $('texto').rows = Math.min(5, $('texto').value.split('\n').length); });
$('t-conversa').addEventListener('click', () => aba('conversa'));
$('t-caderno').addEventListener('click', () => aba('caderno'));
$('salvar').addEventListener('click', salvarCopia);
$('aviso-botao').addEventListener('click', salvarCopia);
$('abrir').addEventListener('click', () => $('arquivo').click());
$('arquivo').addEventListener('change', async () => { const [f] = $('arquivo').files; $('arquivo').value = ''; if (f) await restaurar(f); });
$('zap-semana').addEventListener('click', () => mandarZap('resumo da semana'));
$('zap-mes').addEventListener('click', () => mandarZap('resumo do mês'));
$('form-nome').addEventListener('submit', (e) => {
  e.preventDefault();
  $('nome').blur();
  const nome = $('nome').value.trim();
  try { caderno.mudar((d) => { d.nome = nome; }); } catch (erro) { console.error(erro); }
  desenhar();
});
// o mesmo caderno aberto em duas abas
addEventListener('storage', (e) => { if (!teste && e.key === caderno.chave) { caderno.recarregar(); mostrarConversa(); desenhar(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) desenhar(); });

if (teste) {
  $('aviso-texto').textContent = 'Restaurante de teste, com dados inventados. Suas anotações não estão aqui.';
  $('aviso-botao').hidden = true;
  $('sair-teste').hidden = false;
  $('aviso').hidden = false;
  $('copia').hidden = true; // uma cópia do teste poderia substituir o caderno de verdade
}
mostrarConversa();
desenhar();
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
