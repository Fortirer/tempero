// Transforma uma mensagem em português numa lista de comandos, só com regras (sem IA).
// O mesmo formato de comando é produzido por ia.js; quem executa é motor.js.
import {
  MESES, diaSemana, fimMes, inicioMes, inicioSemana, mesAnterior, montar, somar, valida,
} from './datas.js';

export const semAcento = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const SEMANA = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
const MES = Object.fromEntries(MESES.map((m, i) => [semAcento(m), i + 1]));
const CANAIS = [
  [/\bi-?food\b/, 'iFood'], [/\brappi\b/, 'Rappi'], [/\b99 ?food\b/, '99Food'], [/\bkeeta\b/, 'Keeta'],
  [/\bdelivery\b|\bentregas?\b/, 'delivery'], [/\bsalao\b|\bmesas?\b/, 'salão'],
  [/\bbalcao\b/, 'balcão'], [/\balmoco\b/, 'almoço'], [/\b(?:jantar|janta)\b/, 'jantar'], [/\bretiradas?\b/, 'retirada'],
];
const UNIDADES = [
  [/^(kg|kgs|kilos?|quilos?)$/, 'kg', 1], [/^(g|gr|gramas?)$/, 'kg', 0.001],
  [/^(l|lt|litros?)$/, 'L', 1], [/^(ml)$/, 'L', 0.001], [/^(un|und|unidades?)$/, 'un', 1],
  [/^(duzias?)$/, 'un', 12], [/^(cx|caixas?)$/, 'caixa', 1], [/^(pct|pacotes?)$/, 'pacote', 1],
  [/^(fardos?)$/, 'fardo', 1], [/^(garrafas?)$/, 'garrafa', 1], [/^(latas?)$/, 'lata', 1], [/^(sacos?)$/, 'saco', 1],
];

export const CATEGORIAS = [
  ['pessoal', /\b(salarios?|equipe|garco\w*|cozinheir\w*|diarias?|freela\w*|funcionari\w*|folha|vale|motoboys?|adiantamento|ferias|rescisao|inss|fgts)\b/],
  ['aluguel e contas', /\b(aluguel|luz|energia|agua|internet|telefone|condominio|iptu|gas|botijao)\b/],
  ['taxas e impostos', /\b(taxas?|impostos?|simples|comissao|maquininha|contador\w*|ifood|rappi)\b/],
  ['marketing', /\b(marketing|anuncios?|panfletos?|instagram|propaganda|divulgacao)\b/],
  ['manutenção', /\b(manutencao|consertos?|reparos?|geladeira|freezer|fogao|encanador|eletricista)\b/],
  ['insumos', /\b(carnes?|frangos?|peixes?|arroz|feijao|oleo|verduras?|legumes|hortifruti|feira|bebidas?|refrigerantes?|cerveja\w*|queijos?|farinha|tomates?|batatas?|embalage\w+|mercado|atacad\w+|acougue|insumos?|ingredientes?|paes|pao|leite|ovos?|massas?|molhos?|temperos?|frutas?|cebolas?|alho|gelo|cafe)\b/],
];
export const categoria = (desc) => CATEGORIAS.find(([, re]) => re.test(semAcento(desc)))?.[0] ?? 'outros';
export function normalizarUnidade(u) {
  const achada = UNIDADES.find(([re]) => re.test(semAcento(u || 'un')));
  return achada ? { unidade: achada[1], fator: achada[2] } : { unidade: 'un', fator: 1 };
}

const QTD = /(?<![\d.,])(\d+(?:[.,]\d+)?)\s*(kgs?|kilos?|quilos?|gramas?|gr|g|litros?|lt|l|ml|unidades?|und|un|duzias?|caixas?|cx|pacotes?|pct|fardos?|garrafas?|latas?|sacos?)\b/g;
const VALOR = /(?<![\d.,/])(r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\d/%])(?:\s*(mil|k)\b(?:\s+e\s+(\d{1,3})\b)?)?(\s*(?:reais|real|contos?)\b)?/g;
const PEDIDOS = /(\d+)\s*(pedidos?|comandas?|clientes?|cupons|atendimentos?)\b/;

const numero = (t) => Number(/^\d{1,3}(\.\d{3})+/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t.replace(',', '.'));
const apagar = (s, i, f) => s.slice(0, i) + ' '.repeat(f - i) + s.slice(f);

function acharValores(n) {
  return [...n.matchAll(VALOR)].map((m) => ({
    i: m.index, f: m.index + m[0].length,
    valor: Math.round((numero(m[2]) * (m[3] ? 1000 : 1) + Number(m[4] || 0)) * 100) / 100,
    marcado: Boolean(m[1] || m[3] || m[5]),
  }));
}

/** Acha dias citados. `futuro` faz "dia 10" ser o próximo dia 10 (contas a pagar). */
function acharDias(n, hoje, futuro = false) {
  const texto = n;
  const dias = [];
  const usar = (re, fn) => {
    n = n.replace(re, (...a) => {
      const grupos = a.slice(0, -2);
      const d = fn(...grupos);
      if (!d || !valida(d)) return a[0];
      dias.push({ i: a.at(-2), f: a.at(-2) + a[0].length, data: d });
      return ' '.repeat(a[0].length);
    });
  };
  const ajustarAno = (m, d) => {
    const ano = Number(hoje.slice(0, 4));
    const data = montar(ano, m, d);
    if (futuro) return data < hoje ? montar(ano + 1, m, d) : data;
    return data > hoje ? montar(ano - 1, m, d) : data;
  };
  usar(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g, (_, d, m, a) =>
    (a ? montar(a.length === 2 ? `20${a}` : a, m, d) : ajustarAno(m, d)));
  usar(new RegExp(`\\b(?:dia )?(\\d{1,2}) de (${Object.keys(MES).join('|')})(?: de (\\d{4}))?\\b`, 'g'),
    (_, d, m, a) => (a ? montar(a, MES[m], d) : ajustarAno(MES[m], d)));
  usar(/\bdia (\d{1,2})\b(?![.,]\d)/g, (_, d) => {
    const deste = montar(hoje.slice(0, 4), hoje.slice(5, 7), d);
    if (futuro) return valida(deste) && deste >= hoje ? deste : `${somar(fimMes(hoje), 1).slice(0, 8)}${d.padStart(2, '0')}`;
    return valida(deste) && deste <= hoje ? deste : `${mesAnterior(hoje).slice(0, 8)}${d.padStart(2, '0')}`;
  });
  usar(/\banteontem\b/g, () => somar(hoje, -2));
  usar(/\bontem\b/g, () => somar(hoje, -1));
  usar(/\bdepois de amanha\b/g, () => somar(hoje, 2));
  usar(/\bamanha\b/g, () => somar(hoje, 1));
  usar(/\bhoje\b/g, () => hoje);
  usar(/\b(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira| feira)?( passad[oa]| anterior)?\b/g, (_, s, passada) => {
    const salto = futuro ? (SEMANA[s] - diaSemana(hoje) + 7) % 7 : -((diaSemana(hoje) - SEMANA[s] + 7) % 7);
    return somar(hoje, salto === 0 && passada ? -7 : salto);
  });
  // em "segunda 14/12" os dois citam o mesmo dia: vale a data escrita
  const ordem = dias.sort((a, b) => a.i - b.i);
  const juntos = [];
  for (const d of ordem) {
    const ant = juntos.at(-1);
    if (ant && /^[a-z]/.test(texto.slice(ant.i)) && /^\d/.test(texto.slice(d.i)) && /^[\s,(]*$/.test(texto.slice(ant.f, d.i))) {
      juntos[juntos.length - 1] = { ...d, i: ant.i };
    } else juntos.push(d);
  }
  return { dias: juntos, resto: n };
}

export const semanaDe = (hoje, n = 0) => {
  const inicio = somar(inicioSemana(hoje), -7 * n);
  return { tipo: 'semana', inicio, fim: somar(inicio, 6) };
};
export const mesDe = (hoje, n = 0) => {
  const inicio = mesAnterior(hoje, n);
  return { tipo: 'mes', inicio, fim: fimMes(inicio) };
};
export const anterior = (p) => {
  if (p.tipo === 'semana') return { tipo: 'semana', inicio: somar(p.inicio, -7), fim: somar(p.fim, -7) };
  if (p.tipo === 'mes') return mesDe(p.inicio, 1);
  if (p.tipo === 'ano') {
    const a = Number(p.inicio.slice(0, 4)) - 1;
    return { tipo: 'ano', inicio: `${a}-01-01`, fim: `${a}-12-31` };
  }
  if (p.tipo === 'dia') return { tipo: 'dia', inicio: somar(p.inicio, -7), fim: somar(p.fim, -7) };
  const dias = Math.round((Date.parse(p.fim) - Date.parse(p.inicio)) / 864e5) + 1;
  return { tipo: 'livre', inicio: somar(p.inicio, -dias), fim: somar(p.inicio, -1) };
};

function acharPeriodos(n, hoje) {
  const achados = [];
  const usar = (re, fn) => {
    n = n.replace(re, (...a) => {
      achados.push({ i: a.at(-2), ...fn(...a.slice(0, -2)) });
      return ' '.repeat(a[0].length);
    });
  };
  const ano = Number(hoje.slice(0, 4));
  // "de 1/12 a 15/12", "do dia 1 ao dia 15", "de 1 a 15 de novembro"
  const nomesMes = Object.keys(MES).join('|');
  usar(new RegExp(`\\b(?:de |do |entre )?(?:dia |o dia )?(\\d{1,2})(?:\\/(\\d{1,2}))? (?:a|ao|ate|ate o|e)(?: o)?(?: dia)? (\\d{1,2})(?:\\/(\\d{1,2})| de (${nomesMes}))?\\b(?![.,]?\\d)`, 'g'), (_, d1, m1, d2, m2, nome) => {
    const mesFim = Number(nome ? MES[nome] : m2 ?? m1 ?? hoje.slice(5, 7));
    const mesIni = Number(m1 ?? mesFim);
    const anoFim = montar(ano, mesIni, d1) > hoje ? ano - 1 : ano;
    return { tipo: 'livre', inicio: montar(anoFim, mesIni, d1), fim: montar(mesFim < mesIni ? anoFim + 1 : anoFim, mesFim, d2) };
  });
  usar(/\b(?:fim|final) de semana( passado| anterior)?\b/g, (_, p) => {
    let sab = somar(hoje, -((diaSemana(hoje) + 1) % 7));
    if (p && somar(sab, 1) >= hoje) sab = somar(sab, -7);
    return { tipo: 'livre', inicio: sab, fim: somar(sab, 1) };
  });
  const NUMEROS = { dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6 };
  usar(/\bultim[oa]s (\d{1,3}|dois|duas|tres|quatro|cinco|seis) (dias|semanas|meses)\b/g, (_, q, un) => {
    const qtde = Math.max(1, NUMEROS[q] ?? Number(q));
    if (un !== 'meses') return { tipo: 'livre', inicio: somar(hoje, 1 - qtde * (un === 'semanas' ? 7 : 1)), fim: hoje };
    // do mesmo dia do mês, N meses atrás, até hoje; em meses mais curtos vale o último dia
    const mes = mesAnterior(hoje, qtde);
    const mesmoDia = `${mes.slice(0, 8)}${hoje.slice(8)}`;
    return { tipo: 'livre', inicio: somar(mesmoDia > fimMes(mes) ? fimMes(mes) : mesmoDia, 1), fim: hoje };
  });
  usar(/\bsemana retrasada\b/g, () => semanaDe(hoje, 2));
  usar(/\b(?:semana (?:passada|anterior)|ultima semana)\b/g, () => semanaDe(hoje, 1));
  usar(/\bsemana\b/g, () => semanaDe(hoje));
  usar(/\bmes retrasado\b/g, () => mesDe(hoje, 2));
  usar(/\b(?:mes (?:passado|anterior)|ultimo mes)\b/g, () => mesDe(hoje, 1));
  usar(/\bmes\b/g, () => mesDe(hoje));
  usar(/\bano passado\b/g, () => ({ tipo: 'ano', inicio: `${ano - 1}-01-01`, fim: `${ano - 1}-12-31` }));
  usar(/\bano\b/g, () => ({ tipo: 'ano', inicio: `${ano}-01-01`, fim: `${ano}-12-31` }));
  const { dias, resto } = acharDias(n, hoje);
  n = resto;
  for (const d of dias) achados.push({ i: d.i, tipo: 'dia', inicio: d.data, fim: d.data });
  usar(new RegExp(`\\b(${Object.keys(MES).join('|')})(?: de (\\d{4}))?\\b`, 'g'), (_, m, a) => {
    const y = a ? Number(a) : MES[m] > Number(hoje.slice(5, 7)) ? ano - 1 : ano;
    return { tipo: 'mes', inicio: montar(y, MES[m], 1), fim: fimMes(montar(y, MES[m], 1)) };
  });
  usar(/\bretrasad[oa]\b/g, () => (achados.some((p) => p.tipo === 'mes') ? mesDe(hoje, 2) : semanaDe(hoje, 2)));
  usar(/\bpassad[oa]\b/g, () => (achados.some((p) => p.tipo === 'mes') ? mesDe(hoje, 1) : semanaDe(hoje, 1)));
  return { periodos: achados.sort((a, b) => a.i - b.i).map(({ i, ...p }) => p), resto: n };
}

const PERGUNTA = /\?|^(e |entao |me |a gente )?(quant[oa]s?|qual|quais|como|compar\w*|resumo|relatorio|balanco|mostra\w*|ver |lista\w*|o que|cade|tem |teve |sera|estamos|da pra|por que)\b/;
const COMPARA = /\bcompar\w*|\b(mais|menos|melhor|pior|maior|menor)\b.*\b(que|do que)\b|\banterior\b|\bcresc\w+|\baument\w+|\bcaiu\b|\bcaimos\b|\bversus\b|\bvs\b|\bdiferenca\b/;
const VENDA = /\b(vend\w+|fatur\w+|caixa|fechamento|fech(?:ou|amos|ei)|movimento|entrou)\b/;
const DESPESA = /\b(gast(?:ei|amos|ou|o|os)|paguei|pagamos|comprei|compramos|despesas?|compras? de|custou|custos?)\b/;

function consulta(n, hoje, contexto) {
  const { periodos, resto } = acharPeriodos(n, hoje);
  const canal = CANAIS.find(([re]) => re.test(n))?.[1] ?? null;
  let assunto = null;
  // só estes assuntos têm comparação entre períodos
  const herdado = /^(e|compar\w*)\b/.test(n) && ['vendas', 'despesas', 'lucro'].includes(contexto.assunto) ? contexto.assunto : 'vendas';
  if (/\bmeta\b/.test(n)) assunto = 'meta';
  else if (/\b(previsao|projecao|vou fechar|vamos fechar)\b/.test(n)) assunto = 'meta';
  else if (/\b(contas?|boletos?|venc\w+|pagar)\b/.test(n)) assunto = 'contas';
  else if (/\b(estoque|acabando|em falta|faltando|falta comprar|preciso comprar|lista de compras)\b/.test(n)
    || /\b(quant[oa]s?|tem|temos|tenho|resta\w*)\b.*\b(tem|temos|tenho|resta\w*|ainda)\b/.test(n)
    || /^(ainda )?(tem|temos) /.test(n)) assunto = 'estoque';
  else if (/\b(lucr\w+|sobrou|resultado|prejuizo|margem)\b/.test(n)) assunto = 'lucro';
  else if (/\bticket\b|\bpedidos\b/.test(n)) assunto = 'ticket';
  else if (/\b(melhor|pior|mais forte|mais fraco|mais movimentado)\b.*\bdias?\b|\bdias?( da semana)? (que )?(a gente |eu )?(vend\w+ )?(mais|menos|melhor|pior)\b(?! que\b)/.test(n) && !/\bque\b.*\b(semana|mes)\b.*\b(passad|anterior)/.test(n)) assunto = 'melhor_dia';
  else if (/\b(resumo|relatorio|balanco|como (foi|esta|ta|vai|andam?|estao|estamos))\b/.test(n) && !/\bvend/.test(n)) assunto = 'resumo';
  else if (DESPESA.test(n)) assunto = 'despesas';
  else if (/\b(vend\w*|fatur\w*|caixa|entrou|movimento|media)\b/.test(n) || canal) assunto = 'vendas';
  else if (COMPARA.test(n)) assunto = herdado;
  else if (/^e\b/.test(n) && (periodos.length || canal)) assunto = contexto.assunto ?? 'vendas';
  if (!assunto) return null;

  const cmd = { tipo: 'consulta', assunto, canal, termo: null, periodo: periodos[0] ?? null, comparar: null, simNao: /\b(mais|melhor|maior)\b.*\bque\b|\b(cresc|aument)/.test(n) && !/^(quanto|compar)/.test(n) };
  if (assunto === 'vendas' && !cmd.periodo && /\bmedia\b/.test(n)) cmd.periodo = mesDe(hoje);
  if (assunto === 'melhor_dia') {
    if (/\bdias? da semana\b/.test(n)) cmd.periodo = null; // média por dia da semana
    if (/\bpior|\bfraco|\bmenos\b/.test(n)) cmd.termo = 'pior';
    return cmd;
  }
  if (assunto === 'estoque') {
    const m = resto.match(/\b(?:tem|temos|tenho|resta\w*|estoque)\s+(?:ainda\s+)?(?:de|do|da)\s+(.+?)\s*(?:no estoque|em estoque|ainda)?\s*\??$/)
      ?? resto.match(/\bquant[oa]s?\s+(?!tem|temos)(?:de\s+)?(.+?)\s+(?:ainda\s+)?(?:tem|temos|tenho|resta\w*)\b/)
      ?? resto.match(/^(?:ainda )?(?:tem|temos)\s+(?:ainda\s+)?(?!no\b|em\b)(.+?)\s*(?:no estoque|em estoque|ainda)?\s*\?$/);
    if (/\b(acabando|em falta|faltando|falta comprar|preciso comprar|lista de compras)\b/.test(n)) cmd.termo = '!baixo';
    else if (m) cmd.termo = m[1].trim();
    return cmd;
  }
  if (assunto === 'despesas') {
    const m = resto.match(/\b(?:gast\w+|despesas?|custos?|paguei|pagamos)\s+(?:com|de|em|no|na)\s+([a-z]+(?: [a-z]+)?)/);
    const termo = m?.[1].replace(/\b(nest[ea]|ness[ea]|est[ea]|ess[ea]|n[oa]|d[oa]|em)\b.*/, '').trim();
    if (termo) cmd.termo = termo;
  }
  if (COMPARA.test(n)) {
    if (periodos.length >= 2) [cmd.periodo, cmd.comparar] = periodos;
    else {
      const p = periodos[0] ?? semanaDe(hoje);
      const depois = new RegExp(`\\b(que|com|vs|versus)\\b.*\\b(semana|mes|ano|ontem|passad[oa])`).test(n);
      if (depois && p.fim < hoje && p.tipo !== 'livre') { // "vendi mais que na semana passada?"
        cmd.comparar = p;
        cmd.periodo = p.tipo === 'semana' ? semanaDe(hoje) : p.tipo === 'mes' ? mesDe(hoje)
          : p.tipo === 'ano' ? { tipo: 'ano', inicio: `${hoje.slice(0, 4)}-01-01`, fim: `${hoje.slice(0, 4)}-12-31` }
            : { tipo: 'dia', inicio: hoje, fim: hoje };
      } else [cmd.periodo, cmd.comparar] = [p, anterior(p)];
    }
  }
  return cmd;
}

const limpar = (s) => s
  .replace(/r\$/gi, ' ').replace(/[.,:;!?()]+/g, ' ').replace(/\s+/g, ' ').trim()
  .replace(/^(?:(?:de|do|da|dos|das|com|em|no|na|nos|nas|o|a|os|as|por|pra|pro|pros|pras|ao|aos|para|e|um|uma|foi|foram|deu|que|reais)\s+)+/i, '')
  .replace(/(?:\s+(?:de|do|da|com|em|no|na|o|a|por|pra|para|e|foi|deu|que|reais))+$/i, '')
  .replace(/^(?:de|do|da|com|em|no|na|o|a|por|pra|para|e|foi|deu|que)$/i, '').trim();

function parte(original, hoje, contexto, dataHerdada) {
  const n = semAcento(original);
  const palavraSo = n.replace(/[^a-z ]/g, '').trim();
  if (/^(desfaz\w*|desfazer|cancela\w*|apaga\w*|errei|anula\w*)( (isso|a ultima|o ultimo|ultimo|ultima|esse|essa|registro|lancamento))*$/.test(palavraSo)) return [{ tipo: 'desfazer' }];
  if (/^(ajuda|menu|comandos|help|o que voce faz|como funciona|oi+|ola|bom dia|boa tarde|boa noite|comecar|inicio)\b/.test(palavraSo) && !/\d/.test(n)) return [{ tipo: 'ajuda' }];
  if (/^(obrigad[oa]|valeu|vlw|ok|beleza|blz|show|perfeito|certo)\b/.test(palavraSo) && !/\d/.test(n)) return [{ tipo: 'agradecimento' }];

  const pergunta = PERGUNTA.test(n);
  if (pergunta) return [consulta(n, hoje, contexto)].filter(Boolean);

  // "vendas de 1 a 15 de novembro": os números são datas, então é pergunta mesmo sem "?"
  const lidos = acharPeriodos(n, hoje);
  if (lidos.periodos.some((p) => p.tipo === 'livre') && !acharValores(lidos.resto).length && !/\b(nao abri\w*|fechad\w+)\b/.test(n)) return [consulta(n, hoje, contexto)].filter(Boolean);

  // quantidades com unidade (estoque)
  const comUnidade = [...n.matchAll(QTD)];
  const entrada = /\b(cheg(?:ou|aram)|receb(?:i|emos)|comprei|compramos|entrou|entraram|repus)\b/.test(n);
  const saida = /\b(us(?:ei|amos|ou)|gast(?:ei|amos)|sai(?:u|ram)|perd(?:i|emos)|jog(?:uei|amos)|estrag(?:ou|aram)|consumi\w*)\b/.test(n);
  const ajuste = /\b(tenho|temos|tem|sobr(?:ou|aram)|restam?|fic(?:ou|aram)|cont(?:ei|amos)|estoque)\b/.test(n);
  const minimo = /\bminimo\b|\bavis\w+\b.*\b(menos|abaixo|baixar|chegar)\b/.test(n);
  const zerou = n.match(/\b(?:acab(?:ou|aram)|zerou|zeraram)\s+(?:o |a |os |as )?([a-z].*)$/);
  if (zerou && !comUnidade.length) {
    const i = n.length - zerou[1].length;
    return [{ tipo: 'estoque', movimento: 'ajuste', item: limpar(original.slice(i)), quantidade: 0, unidade: null }];
  }
  if (minimo) {
    const q = comUnidade[0] ?? n.match(/(\d+(?:[.,]\d+)?)()/);
    const item = n.match(/\b(?:minimo (?:de|do|da)|quando(?: (?:o|a|os|as)(?= ))?|se(?: (?:o|a|os|as)(?= ))?|estoque (?:de|do|da))\s*([a-z][a-z ]*?)(?:\s+(?:estiver|ficar|chegar|baixar|tiver|for|e|em|abaixo|com)\b|\s*(?::|\d|$))/);
    if (q && item) {
      const i = n.indexOf(item[1], item.index);
      return [{ tipo: 'estoque', movimento: 'minimo', item: original.slice(i, i + item[1].length).trim(), quantidade: numero(q[1]), unidade: q[2] || null }];
    }
  }
  if (comUnidade.length && (entrada || saida || ajuste)) {
    const movimento = entrada ? 'entrada' : saida ? 'saida' : 'ajuste';
    const dias = acharDias(n, hoje);
    let mascara = dias.resto;
    const itens = comUnidade.map((m, k) => {
      const ini = m.index + m[0].length;
      const lim = comUnidade[k + 1]?.index ?? n.length;
      const corte = mascara.slice(ini, lim).search(/\s(?:por|deu|custou|a r\$|paguei|no valor)\b|r\$|\d|\s{3,}/);
      const f = corte < 0 ? lim : ini + corte;
      mascara = apagar(mascara, m.index, f);
      let item = limpar(original.slice(ini, f).replace(/\b(chegou|chegaram|recebi|comprei|usei|usamos|saiu|sobrou|estragou)\b/gi, ' '));
      // "tenho arroz 5 kg": o nome vem antes
      if (!item && k === 0) item = limpar(original.slice(0, m.index).replace(/^.*\b(chegou|chegaram|recebi|comprei|usei|tenho|temos|tem|sobrou|estoque)\b/i, ''));
      return { item, quantidade: numero(m[1]), unidade: m[2] };
    }).filter((x) => x.item);
    const cmds = itens.map((x) => ({ tipo: 'estoque', movimento, ...x }));
    // "chegou 30 ovos e 10 kg de feijão": número sem unidade seguido de nome também é item, não dinheiro
    for (const m of mascara.matchAll(/(?<!r\$ ?|\bpor |\bdeu |\bcustou |[\d.,])\b(\d+) (?!mil\b|reais\b|contos?\b|de\b|do\b|no\b|na\b|em\b)([a-z][a-z ]*?)(?= e\b| por\b|\s{2}|,|$)/g)) {
      const i = m.index + m[1].length + 1;
      cmds.push({ tipo: 'estoque', movimento, item: limpar(original.slice(i, i + m[2].length)), quantidade: Number(m[1]), unidade: 'un' });
      mascara = apagar(mascara, m.index, i + m[2].length);
    }
    const total = acharValores(mascara)[0];
    if (total && entrada) {
      cmds.push({ tipo: 'despesa', data: dias.dias[0]?.data ?? dataHerdada ?? hoje, valor: total.valor, descricao: itens.map((x) => x.item).join(', '), categoria: 'insumos' });
    }
    if (cmds.length) return cmds;
  }

  const ehConta = /\b(venc\w+|a pagar|boleto|conta)\b/.test(n) && !/\b(paguei|pagamos|pago|paga)\b/.test(n);
  const { dias, resto } = acharDias(n, hoje, ehConta);
  let mascara = resto;
  const data = dias[0]?.data ?? dataHerdada ?? hoje;
  const ped = mascara.match(PEDIDOS);
  if (ped) mascara = apagar(mascara, ped.index, ped.index + ped[0].length);
  const valores = acharValores(mascara);
  const semValores = (ate) => {
    let t = original;
    for (const x of [...dias, ...ate]) t = apagar(t, x.i, x.f);
    if (ped) t = apagar(t, ped.index, ped.index + ped[0].length);
    return t;
  };

  if (!valores.length) {
    if (/\b(nao abri(?:mos|u)?|nao vend(?:i|emos|eu)( nada)?|ficamos? fechad\w+|estava fechad\w+|estamos fechad\w+|fechado|fechados|folga|nao teve movimento)\b/.test(n)) {
      return [{ tipo: 'venda', data, valor: 0, pedidos: null, canal: null, corrigir: false }];
    }
    if (/\b(paguei|pagamos|quitei|foi pag[oa])\b/.test(n)) {
      const termo = limpar(semValores([]).replace(/\b(j[áa]|paguei|pagamos|quitei|foi pag[oa]|contas?|boletos?)\b/gi, ' ').replace(/\s+/g, ' '));
      return [{ tipo: 'pagar_conta', termo, data }];
    }
    return [consulta(n, hoje, contexto)].filter(Boolean);
  }

  if (/\bmeta\b/.test(n)) {
    const v = valores[0].valor;
    const { periodos } = acharPeriodos(n, hoje);
    const mes = periodos.find((p) => p.tipo === 'mes');
    // mês citado sem ano é o próximo quando já passou: "meta de janeiro" dita em dezembro
    let alvo = mes?.inicio ?? inicioMes(hoje);
    if (alvo < inicioMes(hoje)) alvo = montar(Number(alvo.slice(0, 4)) + 1, alvo.slice(5, 7), 1);
    return [{ tipo: 'meta', mes: alvo.slice(0, 7), valor: v }];
  }

  if (ehConta && !VENDA.test(n.replace(/venc\w+/g, ''))) {
    const descricao = limpar(semValores(valores.slice(0, 1)).replace(/\b(contas?|boletos?|vence(?:ndo)?|vencimento|a pagar|tenho|lan[cç]a\w*|anota\w*|dia|at[ée])\b/gi, ' ')) || 'conta';
    if (!dias.length) return [{ tipo: 'falta', texto: `Entendi a conta "${descricao}". Quando ela vence? Escreva tudo junto, por exemplo: *conta de ${descricao} ${valores[0].valor} vence dia 10*.` }];
    return [{ tipo: 'conta', descricao, valor: valores[0].valor, vencimento: dias[0].data }];
  }

  const semUnidade = n.match(/\b(?:chegou|chegaram|recebi|recebemos|usei|usamos|tenho|temos|sobrou|sobraram)\s+(\d+)\s+(?!mil\b|reais\b|de\b|do\b|da\b|no\b|na\b|em\b|com\b|pedidos?\b|clientes?\b)([a-z][a-z ]*)/);
  if (semUnidade && !valores[0].marcado) {
    const i = n.indexOf(semUnidade[2], semUnidade.index);
    return [{ tipo: 'estoque', movimento: entrada ? 'entrada' : saida ? 'saida' : 'ajuste', item: limpar(semValores([]).slice(i, i + semUnidade[2].length)), quantidade: Number(semUnidade[1]), unidade: 'un' }];
  }

  if (DESPESA.test(n)) {
    const v = valores.find((x) => x.marcado) ?? valores.at(-1);
    const descricao = limpar(semValores([v]).replace(/\b(gast(?:ei|amos|ou|o|os)|paguei|pagamos|comprei|compramos|despesas?|compras?|custou|custos?|hoje|anota\w*|lan[cç]a\w*)\b/gi, ' ')) || 'despesa';
    return [{ tipo: 'despesa', data, valor: v.valor, descricao, categoria: null }];
  }

  const corrigir = /\b(corrig\w+|correcao|na verdade|o certo|errei)\b/.test(n);
  const canais = CANAIS.flatMap(([re, nome]) => { const m = n.match(re); return m ? [{ i: m.index, f: m.index + m[0].length, nome }] : []; });
  let sobra = semAcento(semValores(valores));
  for (const c of canais) sobra = apagar(sobra, c.i, c.f);
  sobra = limpar(sobra.replace(/\b(esqueci|esquecemos|anot\w+|lanc\w+|registr\w+|ai|so|total|deu|foi|foram|tivemos|fizemos|fiz|restaurante|pelo|pela|via|dia|ate|agora|mais|pix|cartao|dinheiro)\b/g, ' '));
  if (!VENDA.test(n) && !corrigir && sobra) {
    // "feira 810", "diária dos garçons 1.900": nome de gasto conhecido, sem verbo
    if (valores.length === 1 && !canais.length && categoria(sobra) !== 'outros') {
      return [{ tipo: 'despesa', data, valor: valores[0].valor, descricao: limpar(semValores(valores).replace(/\b(hoje|total|deu|foi)\b/gi, ' ')), categoria: null, deduzido: true }];
    }
    return [];
  }

  // "vendi 30 pizzas" fala de quantidade, não de dinheiro
  const proxima = n.slice(valores[0].f).match(/^\s+([a-z]+)/)?.[1];
  const conhecidas = /^(hoje|ontem|amanha|anteontem|no|na|nos|nas|em|com|de|do|da|dia|e|pelo|pela|via|ate|so|agora|ao|a|foi|nest\w|domingo|segunda|terca|quarta|quinta|sexta|sabado|ifood|rappi|keeta|delivery|salao|balcao|almoco|jantar|retirada|total|pix|dinheiro|cartao)$/;
  if (valores.length === 1 && !valores[0].marcado && proxima && !conhecidas.test(proxima)) {
    return [{ tipo: 'falta', texto: `Anoto as vendas em reais. Quanto deu esse total? Por exemplo: *vendi 1.250 hoje*.` }];
  }

  const base = { tipo: 'venda', data, pedidos: null, canal: null, corrigir };
  const parear = (marcas) => valores.map((v) => {
    const antes = marcas.filter((x) => x.i < v.i);
    const primeiroAntes = marcas[0].i < valores[0].i;
    return primeiroAntes ? antes.at(-1) : marcas.find((x) => x.i > v.i);
  });
  if (valores.length >= 2 && dias.length === valores.length) {
    const pares = parear(dias);
    if (pares.every(Boolean)) return valores.map((v, k) => ({ ...base, valor: v.valor, data: pares[k].data }));
  }
  if (valores.length >= 2 && canais.length >= 2) {
    canais.sort((a, b) => a.i - b.i);
    // "total 5000, salão 3000, ifood 2000": o total já é a soma
    const usados = valores.length === canais.length + 1 ? valores.slice(1) : valores;
    if (usados.length === canais.length) return usados.map((v, k) => ({ ...base, valor: v.valor, canal: canais[k].nome }));
  }
  if (valores.length > 1) return [{ tipo: 'falta', texto: 'Vi mais de um valor e não quero anotar errado. Mande um por linha, por exemplo:\n*segunda 2.100*\n*terça 1.850*' }];
  return [{ ...base, valor: valores[0].valor, pedidos: ped ? Number(ped[1]) : null, canal: canais.length === 1 ? canais[0].nome : null }];
}

/** @returns {object[]} lista de comandos; vazia quando nada foi entendido */
export function interpretar(texto, { hoje, contexto = {} }) {
  const limpo = texto.normalize('NFC').replace(/[ \t\u00a0]+/g, ' ').trim();
  const verbos = 'paguei|pagamos|gastei|gastamos|comprei|compramos|vendi|vendemos|usei|usamos|chegou|recebi';
  const partes = limpo
    .split(/\n+|;|(?<=\?)\s+|(?<=[^\d\s][.!])\s+|(?<=\d[.!])\s+(?=\p{L})/u)
    .flatMap((p) => p.split(new RegExp(`(?:,\\s*(?:e\\s+)?|\\s+e\\s+)(?=(?:${verbos})\\b)`, 'i')))
    .map((p) => p.trim()).filter((p) => /[\p{L}\d]/u.test(p));
  const comandos = [];
  const perdidas = [];
  let dataHerdada = null;
  for (const p of partes) {
    const cmds = parte(p, hoje, contexto, dataHerdada);
    if (!cmds.length) perdidas.push(p);
    const comData = cmds.find((c) => c.tipo === 'venda' || c.tipo === 'despesa');
    if (comData) dataHerdada = comData.data;
    comandos.push(...cmds);
  }
  // cumprimento junto de um pedido não precisa de resposta própria
  const uteis = comandos.filter((c) => c.tipo !== 'ajuda' && c.tipo !== 'agradecimento');
  const lista = uteis.length ? uteis : comandos.slice(0, 1);
  if (lista.length && perdidas.length && uteis.length) lista.push({ tipo: 'falta', texto: `Não entendi esta parte e não anotei: "${perdidas.join(' / ')}"` });
  return lista;
}
