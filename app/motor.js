// Executa comandos sobre o caderno do restaurante e escreve a resposta.
// Todo número mostrado sai daqui, somado a partir dos registros; a IA nunca faz conta.
import {
  DIAS, MESES, curta, diaSemana, diferenca, fimMes, inicioMes, intervalo, nomeada, somar, valida,
} from './datas.js';
import { interpretar, normalizarUnidade, semAcento, semanaDe, mesDe } from './interpretar.js';

const reais = (centavos) => {
  const inteiro = centavos % 100 === 0;
  return (centavos / 100).toLocaleString('pt-BR', {
    style: 'currency', currency: 'BRL', minimumFractionDigits: inteiro ? 0 : 2, maximumFractionDigits: 2,
  }).replace(/\u00a0/g, ' ');
};
const qtd = (n) => (Math.round(n * 1000) / 1000).toLocaleString('pt-BR');
const pct = (a, b) => Math.round(((a - b) / b) * 100);
const soma = (xs, f = (x) => x.valor) => xs.reduce((t, x) => t + f(x), 0);
const chaveItem = (s) => semAcento(s).trim().split(/\s+/).map((p) => (p.length > 3 ? p.replace(/([aeiou])s$/, '$1').replace(/oes$/, 'ao') : p)).join(' ');
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const maiuscula = (s) => (s === 'iFood' ? s : s[0].toUpperCase() + s.slice(1));
const de = (nome) => (nome === 'esta semana' ? 'desta semana' : /^semana/.test(nome) ? `da ${nome}` : `de ${nome}`);
const comUnidade = (e) => `${qtd(e.quantidade)} ${e.unidade !== 'kg' && e.unidade !== 'L' && e.unidade !== 'un' && e.quantidade > 1 ? `${e.unidade}s` : e.unidade}`;

const CATEGORIAS = [
  ['pessoal', /\b(salarios?|garco\w*|cozinheir\w*|diarias?|freela\w*|funcionari\w*|folha|vale|motoboys?|adiantamento|ferias|rescisao|inss|fgts)\b/],
  ['aluguel e contas', /\b(aluguel|luz|energia|agua|internet|telefone|condominio|iptu|gas|botijao)\b/],
  ['taxas e impostos', /\b(taxas?|impostos?|simples|comissao|maquininha|contador\w*|ifood|rappi)\b/],
  ['marketing', /\b(marketing|anuncios?|panfletos?|instagram|propaganda|divulgacao)\b/],
  ['manutenção', /\b(manutencao|consertos?|reparos?|geladeira|freezer|fogao|encanador|eletricista)\b/],
  ['insumos', /\b(carnes?|frangos?|peixes?|arroz|feijao|oleo|verduras?|legumes|hortifruti|feira|bebidas?|refrigerantes?|cervejas?|queijos?|farinha|tomates?|batatas?|embalage\w+|mercado|atacad\w+|acougue|insumos?|ingredientes?|paes|pao|leite|ovos?|massas?|molhos?|temperos?|frutas?|cebolas?|alho|gelo|cafe)\b/],
];
const NOMES_CATEGORIA = CATEGORIAS.map(([n]) => n).concat('outros');
const categoria = (desc) => CATEGORIAS.find(([, re]) => re.test(semAcento(desc)))?.[0] ?? 'outros';

/** Reconstrói a situação atual a partir dos registros, na ordem em que chegaram. */
export function apurar(registros) {
  const s = { vendas: [], despesas: [], contas: [], estoque: new Map(), metas: new Map() };
  for (const r of registros) {
    if (r.tipo === 'venda') {
      if (r.corrigir) s.vendas = s.vendas.filter((v) => v.data !== r.data || (r.canal && v.canal !== r.canal));
      s.vendas.push(r);
    } else if (r.tipo === 'despesa') s.despesas.push(r);
    else if (r.tipo === 'conta') s.contas.push({ ...r, paga: null });
    else if (r.tipo === 'conta_paga') {
      const c = s.contas.find((x) => x.id === r.conta);
      if (c) {
        c.paga = r.data;
        s.despesas.push({ id: r.id, data: r.data, valor: c.valor, descricao: c.descricao, categoria: categoria(c.descricao) });
      }
    } else if (r.tipo === 'estoque') {
      const k = chaveItem(r.item);
      const e = s.estoque.get(k) ?? { item: r.item, quantidade: 0, unidade: r.unidade, minimo: null };
      if (r.movimento === 'entrada') e.quantidade += r.quantidade;
      if (r.movimento === 'saida') e.quantidade = Math.max(0, e.quantidade - r.quantidade);
      if (r.movimento === 'ajuste') e.quantidade = r.quantidade;
      if (r.movimento === 'minimo') e.minimo = r.quantidade;
      s.estoque.set(k, e);
    } else if (r.tipo === 'meta') s.metas.set(r.mes, r.valor);
  }
  return s;
}

const AJUDA = `Oi! Eu cuido do caderno do restaurante. É só escrever do seu jeito:

*Vendas*
• vendi 3.200 hoje com 80 pedidos
• salão 2.000, ifood 1.200
• corrigir ontem 2.850

*Gastos e contas*
• gastei 450 com carne
• conta de luz 620 vence dia 10
• paguei a luz

*Estoque*
• chegou 20 kg de arroz
• usei 3 kg de arroz
• avisar quando arroz abaixo de 5 kg

*Perguntas*
• esta semana vendeu mais que a anterior?
• qual foi o melhor dia do mês?
• quanto sobrou este mês?
• o que está acabando?
• como está a meta?

Errou? Escreva *desfazer*.`;

/**
 * @param {object} loja  { listar(), inserir(registro, grupo), removerUltimoGrupo() } de UM restaurante
 */
export function criarMotor(loja) {
  const vendasDe = (s, p, canal) => s.vendas.filter((v) => v.data >= p.inicio && v.data <= p.fim && (!canal || v.canal === canal));

  function rotulo(p, hoje) {
    if (p.tipo === 'semana') {
      const n = diferenca(p.inicio, semanaDe(hoje).inicio) / 7;
      if (n === 0) return 'esta semana';
      if (n === 1) return 'semana passada';
      return `semana de ${curta(p.inicio)}`;
    }
    if (p.tipo === 'mes') return `${MESES[Number(p.inicio.slice(5, 7)) - 1]}${p.inicio.slice(0, 4) === hoje.slice(0, 4) ? '' : ` de ${p.inicio.slice(0, 4)}`}`;
    if (p.tipo === 'ano') return p.inicio.slice(0, 4);
    if (p.inicio === p.fim) {
      if (p.inicio === hoje) return `hoje, ${curta(hoje)}`;
      if (p.inicio === somar(hoje, -1)) return `ontem, ${curta(p.inicio)}`;
      return nomeada(p.inicio);
    }
    return `${curta(p.inicio)} a ${curta(p.fim)}`;
  }

  /** Corta o período no último dia que já dá para contar: hoje só entra se a venda de hoje já foi anotada. */
  function cortar(s, p, hoje) {
    if (p.fim < hoje) return p;
    const temHoje = s.vendas.some((v) => v.data === hoje);
    return { ...p, fim: temHoje ? hoje : somar(hoje, -1), cortado: true };
  }
  function faltando(s, p) {
    const primeiro = s.vendas.reduce((m, v) => (v.data < m ? v.data : m), '9999');
    const com = new Set(s.vendas.map((v) => v.data));
    return intervalo(p.inicio > primeiro ? p.inicio : primeiro, p.fim).filter((d) => !com.has(d));
  }
  const avisoFalta = (dias) => {
    if (!dias.length) return '';
    const lista = dias.slice(0, 4).map((d) => nomeada(d)).join('; ');
    return `\n⚠️ Sem venda anotada: ${lista}${dias.length > 4 ? ` e mais ${dias.length - 4}` : ''}. Se não abriu, escreva *${DIAS[diaSemana(dias[0])]} ${curta(dias[0])} fechado*.`;
  };

  const acoes = {
    ajuda: () => AJUDA,
    agradecimento: () => 'De nada! Estou por aqui. 👍',
    falta: (c) => c.texto,

    desfazer() {
      const saiu = loja.removerUltimoGrupo();
      if (!saiu.length) return 'Não tem nada para desfazer.';
      const nome = (r) => ({
        venda: () => `venda de ${reais(r.valor)} (${nomeada(r.data)})`,
        despesa: () => `gasto de ${reais(r.valor)} com ${r.descricao}`,
        conta: () => `conta ${r.descricao} de ${reais(r.valor)}`,
        conta_paga: () => 'pagamento de conta',
        estoque: () => `estoque de ${r.item}`,
        meta: () => `meta de ${reais(r.valor)}`,
      })[r.tipo]();
      return `↩️ Desfiz: ${saiu.map(nome).join('; ')}.`;
    },

    vendas(cmds, hoje, gravar) {
      const fora = cmds.find((c) => c.data > hoje);
      if (fora) return `${nomeada(fora.data)} ainda não chegou, então não anotei. Confira a data.`;
      const jaCorrigido = new Set();
      for (const c of cmds) {
        // numa correção com vários canais, só o primeiro limpa o dia
        const corrigir = c.corrigir && !(cmds.length > 1 && jaCorrigido.has(c.data) && c.canal === null);
        jaCorrigido.add(c.data);
        gravar({ tipo: 'venda', data: c.data, valor: Math.round(c.valor * 100), pedidos: c.pedidos ?? null, canal: c.canal ?? null, corrigir });
      }
      const s = apurar(loja.listar());
      const dias = [...new Set(cmds.map((c) => c.data))].sort();
      if (dias.length > 1) {
        return `✅ Anotado:\n${dias.map((d) => `• ${maiuscula(nomeada(d))}: ${reais(soma(vendasDe(s, { inicio: d, fim: d })))}`).join('\n')}`;
      }
      const d = dias[0];
      const doDia = vendasDe(s, { inicio: d, fim: d });
      const total = soma(doDia);
      if (cmds.length === 1 && cmds[0].valor === 0) return total ? `✅ Anotado. ${maiuscula(nomeada(d))} segue com ${reais(total)}.` : `✅ Anotado: ${nomeada(d)} sem vendas.`;
      let t = cmds[0].corrigir ? `✅ Corrigido: ${nomeada(d)} ficou com *${reais(total)}*.`
        : `✅ Anotado: *${reais(Math.round(soma(cmds) * 100))}* em ${nomeada(d)}${cmds.length === 1 && cmds[0].canal ? ` (${cmds[0].canal})` : ''}.`;
      if (cmds.length > 1) t += `\n${cmds.map((c) => `• ${maiuscula(c.canal ?? 'geral')}: ${reais(Math.round(c.valor * 100))}`).join('\n')}`;
      if (!cmds[0].corrigir && doDia.length > cmds.length) t += `\nTotal do dia: *${reais(total)}*. Era para trocar, e não somar? Escreva *corrigir ${curta(d)} ${qtd(soma(cmds))}*.`;
      const antes = soma(vendasDe(s, { inicio: somar(d, -7), fim: somar(d, -7) }));
      if (antes > 0 && total > 0) {
        const p = pct(total, antes);
        const genero = [0, 6].includes(diaSemana(d)) ? 'o' : 'a';
        t += p === 0 ? `\nPraticamente igual a${genero === 'o' ? 'o' : ''} ${DIAS[diaSemana(d)]} anterior (${reais(antes)}).`
          : `\n${p > 0 ? '📈' : '📉'} ${Math.abs(p)}% ${p > 0 ? 'acima' : 'abaixo'} d${genero} ${DIAS[diaSemana(d)]} anterior (${reais(antes)}).`;
      }
      return t;
    },

    despesa(c, hoje, gravar) {
      if (c.data > hoje) return `${nomeada(c.data)} ainda não chegou. Para uma conta futura, escreva *conta de ${c.descricao} ${qtd(c.valor)} vence dia 10*.`;
      const cat = NOMES_CATEGORIA.includes(c.categoria) ? c.categoria : categoria(c.descricao);
      const valor = Math.round(c.valor * 100);
      const aberta = acharConta(apurar(loja.listar()), c.descricao);
      if (aberta && aberta.valor === valor) return acoes.pagar_conta({ termo: c.descricao, data: c.data }, hoje, gravar);
      gravar({ tipo: 'despesa', data: c.data, valor, descricao: c.descricao, categoria: cat });
      const s = apurar(loja.listar());
      const mes = soma(s.despesas.filter((d) => d.categoria === cat && d.data.slice(0, 7) === c.data.slice(0, 7)));
      return `✅ Gasto anotado: *${reais(valor)}* com ${c.descricao} (${cat}), ${nomeada(c.data)}.\nNo mês, ${cat}: ${reais(mes)}.`;
    },

    conta(c, hoje, gravar) {
      gravar({ tipo: 'conta', descricao: c.descricao, valor: Math.round(c.valor * 100), vencimento: c.vencimento });
      return `🗓️ Conta anotada: *${c.descricao}*, ${reais(Math.round(c.valor * 100))}, vence ${nomeada(c.vencimento)}.\nQuando pagar, escreva *paguei ${c.descricao}*.`;
    },

    pagar_conta(c, hoje, gravar) {
      const abertas = apurar(loja.listar()).contas.filter((x) => !x.paga);
      const conta = acharConta({ contas: abertas }, c.termo);
      if (!conta) {
        return abertas.length ? `Não achei conta em aberto com esse nome. Em aberto: ${abertas.map((x) => x.descricao).join(', ')}.\nSe foi outro gasto, escreva com o valor: *paguei 300 de ${c.termo || 'gás'}*.`
          : `Não tem conta em aberto. Se foi um gasto, escreva com o valor: *paguei 300 de ${c.termo || 'gás'}*.`;
      }
      gravar({ tipo: 'conta_paga', conta: conta.id, data: c.data > hoje ? hoje : c.data });
      return `✅ Conta paga: *${conta.descricao}*, ${reais(conta.valor)}. Já entrou nos gastos.`;
    },

    estoque(c, hoje, gravar) {
      const { unidade, fator } = normalizarUnidade(c.unidade);
      const e = apurar(loja.listar()).estoque.get(chaveItem(c.item));
      const un = c.unidade ? unidade : e?.unidade ?? 'un';
      const quantidade = c.quantidade * (c.unidade ? fator : 1);
      if (e && e.unidade !== un) return `Controlo *${e.item}* em ${e.unidade}, e você escreveu em ${un}. Mande a quantidade em ${e.unidade} para eu não misturar.`;
      if (!e && c.movimento === 'saida') return `Ainda não tenho *${c.item}* no estoque. Me diga primeiro quanto tem: *tenho 10 ${un} de ${c.item}*.`;
      const passou = c.movimento === 'saida' && quantidade > e.quantidade;
      gravar({ tipo: 'estoque', movimento: c.movimento, item: c.item, quantidade, unidade: un });
      const novo = apurar(loja.listar()).estoque.get(chaveItem(c.item));
      if (c.movimento === 'minimo') return `🔔 Combinado: aviso quando *${novo.item}* chegar a ${comUnidade({ ...novo, quantidade })}. Agora tem ${comUnidade(novo)}.`;
      let t = `📦 *${maiuscula(novo.item)}*: ${novo.quantidade === 0 ? 'zerado' : `agora tem ${comUnidade(novo)}`}.`;
      if (passou) t += `\n⚠️ Você usou mais do que estava anotado (${comUnidade(e)}). Vale contar o que tem.`;
      else if (novo.minimo !== null && novo.quantidade <= novo.minimo) t += `\n🔔 Está no mínimo (${comUnidade({ ...novo, quantidade: novo.minimo })}). Hora de comprar.`;
      return t;
    },

    meta(c, hoje, gravar) {
      gravar({ tipo: 'meta', mes: c.mes, valor: Math.round(c.valor * 100) });
      const nome = MESES[Number(c.mes.slice(5)) - 1];
      if (c.mes !== hoje.slice(0, 7)) return `🎯 Meta de ${nome} anotada: *${reais(Math.round(c.valor * 100))}*.`;
      return `✅ Meta anotada.\n${consultas.meta({}, hoje)}`;
    },

    consulta: (c, hoje) => (consultas[c.assunto] ?? consultas.resumo)(c, hoje),
  };

  function acharConta(s, termo) {
    const abertas = s.contas.filter((x) => !x.paga).sort((a, b) => (a.vencimento < b.vencimento ? -1 : 1));
    const palavras = semAcento(termo ?? '').split(/[^a-z0-9]+/).filter((p) => p.length > 2 && !/^(conta|boleto|com|das|dos)$/.test(p));
    if (!palavras.length) return abertas.length === 1 && !termo ? abertas[0] : null;
    return abertas.find((x) => { const d = semAcento(x.descricao).split(/[^a-z0-9]+/); return palavras.every((p) => d.includes(p)); }) ?? null;
  }

  function comparar(c, hoje) {
    const s = apurar(loja.listar());
    const custo = c.assunto === 'despesas';
    const lucro = c.assunto === 'lucro';
    const gastos = (p) => s.despesas.filter((d) => d.data >= p.inicio && d.data <= p.fim && casa(d, c.termo));
    const valorDe = (p) => (custo ? soma(gastos(p)) : soma(vendasDe(s, p, c.canal)) - (lucro ? soma(s.despesas.filter((d) => d.data >= p.inicio && d.data <= p.fim)) : 0));
    const nomeA = rotulo(c.periodo, hoje);
    const nomeB = rotulo(c.comparar, hoje);
    // Gastos contam até hoje; vendas, até o último dia anotado.
    const a = custo && c.periodo.fim >= hoje ? { ...c.periodo, fim: hoje, cortado: true } : cortar(s, c.periodo, hoje);
    if (a.fim < a.inicio) {
      return `Ainda não tem venda anotada ${nomeA === 'esta semana' ? 'nesta semana' : `em ${nomeA}`}. ${maiuscula(nomeB)} fechou em *${reais(valorDe(c.comparar))}*.`;
    }
    const b = { ...c.comparar };
    if (a.cortado && a.fim < c.periodo.fim) {
      const ate = somar(b.inicio, diferenca(a.inicio, a.fim));
      if (ate < b.fim) { b.fim = ate; b.cortado = true; }
    }
    const [va, vb] = [valorDe(a), valorDe(b)];
    const sufixo = (p) => (p.cortado && p.inicio !== p.fim ? ` (${curta(p.inicio)} a ${curta(p.fim)})` : p.cortado && b.cortado ? ` (só ${curta(p.inicio)})` : '');
    const dif = va - vb;
    const verbo = custo ? ['gastou mais', 'gastou menos'] : lucro ? ['sobrou mais', 'sobrou menos'] : ['vendeu mais', 'vendeu menos'];
    let t;
    if (!va && !vb) return `Não tenho ${custo ? 'gastos' : 'vendas'}${c.canal ? ` de ${c.canal}` : ''} anotados nesses dois períodos.`;
    if (!va || !vb) t = `Não dá para comparar ainda: falta anotação ${de(!vb ? nomeB : nomeA)}${(!vb ? b : a).cortado ? ' nesses dias' : ''}.`;
    else if (dif === 0) t = 'Deu exatamente igual.';
    else {
      const p = vb > 0 ? Math.abs(pct(va, vb)) : null;
      t = `${dif > 0 ? '📈 *Sim' : '📉 *Não'}, ${dif > 0 ? verbo[0] : verbo[1]}*: ${reais(Math.abs(dif))} ${dif > 0 ? 'a mais' : 'a menos'}${p ? ` (${p}%)` : ''}.`;
      // "Sim/Não" só responde a "mais que"; para "menos que" ou "compare", a frase vale sozinha.
      if (!c.simNao) t = t.replace(/\*(Sim|Não), (\w)/, (_, __, l) => `*${l.toUpperCase()}`);
    }
    t += `\n• ${maiuscula(nomeA)}${sufixo(a)}: *${reais(va)}*\n• ${maiuscula(nomeB)}${sufixo(b)}: *${reais(vb)}*`;
    if (b.cortado && valorDe(c.comparar)) t += `\nComparei só os mesmos dias. ${maiuscula(nomeB)} inteir${c.comparar.tipo === 'semana' ? 'a' : 'o'} fechou em ${reais(valorDe(c.comparar))}.`;
    if (!custo && !c.canal) {
      const difs = intervalo(a.inicio, a.fim).map((d, i) => ({ d, v: soma(vendasDe(s, { inicio: d, fim: d })) - soma(vendasDe(s, { inicio: somar(b.inicio, i), fim: somar(b.inicio, i) })) }));
      if (c.periodo.tipo === 'semana' && c.comparar.tipo === 'semana' && !lucro && difs.length > 1 && dif !== 0 && vb > 0) {
        const puxou = difs.sort((x, y) => (dif > 0 ? y.v - x.v : x.v - y.v))[0];
        t += `\nQuem mais puxou foi ${DIAS[diaSemana(puxou.d)]}: ${reais(Math.abs(puxou.v))} a ${puxou.v > 0 ? 'mais' : 'menos'}.`;
      }
      const primeira = s.vendas.reduce((m, v) => (v.data < m ? v.data : m), '9999');
      if (vb && primeira > b.inicio) t += `\n⚠️ Suas anotações começam em ${curta(primeira)}, então falta uma parte ${de(nomeB)}.`;
      t += avisoFalta([...faltando(s, b), ...faltando(s, a)]);
    }
    return t;
  }
  const casa = (d, termo) => {
    if (!termo) return true;
    const k = chaveItem(termo);
    return chaveItem(d.descricao).includes(k) || chaveItem(d.categoria).includes(k);
  };

  const consultas = {
    vendas(c, hoje) {
      const s = apurar(loja.listar());
      if (!s.vendas.length) return 'Ainda não tem venda anotada. Comece com *vendi 3.200 hoje*.';
      if (c.comparar) return comparar(c, hoje);
      const p = c.periodo ?? { tipo: 'dia', inicio: hoje, fim: hoje };
      if (p.inicio > hoje) return 'Esse período ainda não chegou.';
      const vs = vendasDe(s, p, c.canal);
      const nome = `${rotulo(p, hoje)}${c.canal ? `, ${c.canal}` : ''}`;
      if (!vs.length) return `Não tenho venda anotada: ${nome}.`;
      const total = soma(vs);
      let t = `💰 ${maiuscula(nome)}: *${reais(total)}*`;
      const pedidos = soma(vs, (v) => v.pedidos ?? 0);
      if (pedidos) t += ` em ${plural(pedidos, 'pedido', 'pedidos')}`;
      if (p.inicio === p.fim) {
        const canais = [...new Set(vs.map((v) => v.canal).filter(Boolean))];
        if (canais.length > 1) t += `\n${canais.map((k) => `• ${maiuscula(k)}: ${reais(soma(vs.filter((v) => v.canal === k)))}`).join('\n')}`;
        const ant = soma(vendasDe(s, { inicio: somar(p.inicio, -7), fim: somar(p.inicio, -7) }, c.canal));
        if (ant) t += `\n${maiuscula(DIAS[diaSemana(p.inicio)])} anterior: ${reais(ant)}.`;
        return t;
      }
      const dias = [...new Set(vs.map((v) => v.data))].sort();
      const porDia = dias.map((d) => ({ d, v: soma(vs.filter((v) => v.data === d)) }));
      const abertos = porDia.filter((x) => x.v > 0);
      if (abertos.length) t += `\nMédia de ${reais(Math.round(total / abertos.length / 100) * 100)} por dia aberto (${plural(abertos.length, 'dia', 'dias')}).`;
      if (porDia.length <= 7) t += `\n${porDia.map((x) => `• ${maiuscula(nomeada(x.d))}: ${x.v ? reais(x.v) : 'fechado'}`).join('\n')}`;
      if (!c.canal) t += avisoFalta(faltando(s, cortar(s, p, hoje)));
      return t;
    },

    ticket(c, hoje) {
      const s = apurar(loja.listar());
      const p = c.periodo ?? mesDe(hoje);
      const com = vendasDe(s, p, c.canal).filter((v) => v.pedidos);
      if (!com.length) return `Para o ticket médio preciso do número de pedidos. Anote assim: *vendi 3.200 hoje com 80 pedidos*.`;
      const n = soma(com, (v) => v.pedidos);
      return `🧾 ${maiuscula(rotulo(p, hoje))}: ticket médio de *${reais(Math.round(soma(com) / n))}*, com ${plural(n, 'pedido', 'pedidos')}.\nContei só as vendas em que você informou os pedidos.`;
    },

    melhor_dia(c, hoje) {
      const s = apurar(loja.listar());
      const pior = c.termo === 'pior';
      if (!c.periodo) {
        const p = { inicio: somar(hoje, -56), fim: hoje };
        const medias = mediasPorDia(s, p).filter((m) => m.n);
        if (medias.length < 2) return 'Preciso de mais dias anotados para comparar os dias da semana.';
        medias.sort((a, b) => (pior ? a.media - b.media : b.media - a.media));
        return `📅 Média por dia da semana, últimas 8 semanas:\n${medias.map((m, i) => `${i === 0 ? '• *' : '• '}${maiuscula(DIAS[m.dia])}: ${reais(m.media)}${i === 0 ? '*' : ''}`).join('\n')}`;
      }
      const vs = vendasDe(s, c.periodo, c.canal);
      const dias = [...new Set(vs.map((v) => v.data))].map((d) => ({ d, v: soma(vs.filter((v) => v.data === d)) })).filter((x) => x.v > 0)
        .sort((a, b) => (pior ? a.v - b.v : b.v - a.v));
      if (!dias.length) return `Não tenho venda anotada: ${rotulo(c.periodo, hoje)}.`;
      return `🏆 ${maiuscula(rotulo(c.periodo, hoje))}, dia mais ${pior ? 'fraco' : 'forte'}: *${nomeada(dias[0].d)}*, com ${reais(dias[0].v)}.${dias[1] ? `\nDepois: ${dias.slice(1, 3).map((x) => `${nomeada(x.d)} (${reais(x.v)})`).join('; ')}.` : ''}`;
    },

    despesas(c, hoje) {
      if (c.comparar) return comparar(c, hoje);
      const s = apurar(loja.listar());
      const p = c.periodo ?? mesDe(hoje);
      const ds = s.despesas.filter((d) => d.data >= p.inicio && d.data <= p.fim && casa(d, c.termo));
      const nome = `${rotulo(p, hoje)}${c.termo ? `, ${c.termo}` : ''}`;
      if (!ds.length) return `Não tenho gasto anotado: ${nome}.`;
      const grupos = [...new Set(ds.map((d) => (c.termo ? d.descricao : d.categoria)))]
        .map((k) => ({ k, v: soma(ds.filter((d) => (c.termo ? d.descricao : d.categoria) === k)) })).sort((a, b) => b.v - a.v).slice(0, 8);
      return `💸 Gastos, ${nome}: *${reais(soma(ds))}*${grupos.length > 1 ? `\n${grupos.map((g) => `• ${maiuscula(g.k)}: ${reais(g.v)}`).join('\n')}` : ''}`;
    },

    lucro(c, hoje) {
      if (c.comparar) return comparar(c, hoje);
      const s = apurar(loja.listar());
      const p = c.periodo ?? mesDe(hoje);
      const v = soma(vendasDe(s, p));
      const d = soma(s.despesas.filter((x) => x.data >= p.inicio && x.data <= p.fim));
      if (!v && !d) return `Não tenho nada anotado: ${rotulo(p, hoje)}.`;
      const abertas = soma(s.contas.filter((x) => !x.paga && x.vencimento >= p.inicio && x.vencimento <= p.fim));
      return `🧮 ${maiuscula(rotulo(p, hoje))}\n• Vendas: ${reais(v)}\n• Gastos: ${reais(d)}\n• ${v >= d ? 'Sobrou' : 'Faltou'}: *${reais(Math.abs(v - d))}*${v ? ` (${Math.round(((v - d) / v) * 100)}% das vendas)` : ''}${abertas ? `\nAinda há ${reais(abertas)} em contas a pagar no período.` : ''}\n${d ? 'Conta só o que foi anotado aqui.' : 'Nenhum gasto anotado nesse período, então isso ainda não é lucro.'}`;
    },

    contas(c, hoje) {
      const abertas = apurar(loja.listar()).contas.filter((x) => !x.paga && (!c.periodo || x.vencimento <= c.periodo.fim))
        .sort((a, b) => (a.vencimento < b.vencimento ? -1 : 1));
      if (!abertas.length) return `Nenhuma conta em aberto${c.periodo ? ` até ${curta(c.periodo.fim)}` : ''}. 🎉`;
      return `🗓️ Contas em aberto: *${reais(soma(abertas))}*\n${abertas.map((x) => `• ${maiuscula(x.descricao)}: ${reais(x.valor)}, ${x.vencimento < hoje ? `⚠️ venceu ${curta(x.vencimento)}` : x.vencimento === hoje ? 'vence hoje' : `vence ${nomeada(x.vencimento)}`}`).join('\n')}`;
    },

    estoque(c) {
      const itens = [...apurar(loja.listar()).estoque.values()];
      if (!itens.length) return 'O estoque está vazio aqui. Comece com *tenho 10 kg de arroz*.';
      if (c.termo === '!baixo') {
        const baixos = itens.filter((e) => e.quantidade <= (e.minimo ?? 0));
        if (!baixos.length) return `Nada no mínimo agora.${itens.some((e) => e.minimo === null) ? ' Para eu avisar de um item, escreva *avisar quando arroz abaixo de 5 kg*.' : ''}`;
        return `🛒 Para comprar:\n${baixos.map((e) => `• ${maiuscula(e.item)}: ${e.quantidade ? `tem ${comUnidade(e)}` : 'zerado'}${e.minimo ? ` (mínimo ${comUnidade({ ...e, quantidade: e.minimo })})` : ''}`).join('\n')}`;
      }
      if (c.termo) {
        const k = chaveItem(c.termo);
        const achados = itens.filter((e) => chaveItem(e.item).includes(k));
        if (!achados.length) return `Não tenho *${c.termo}* no estoque.`;
        return achados.map((e) => `📦 ${maiuscula(e.item)}: *${e.quantidade ? comUnidade(e) : 'zerado'}*`).join('\n');
      }
      return `📦 Estoque:\n${itens.sort((a, b) => a.item.localeCompare(b.item, 'pt')).map((e) => `• ${maiuscula(e.item)}: ${e.quantidade ? comUnidade(e) : 'zerado'}${e.quantidade <= (e.minimo ?? 0) ? ' 🔔' : ''}`).join('\n')}`;
    },

    meta(c, hoje) {
      const s = apurar(loja.listar());
      const m = c.periodo?.tipo === 'mes' ? c.periodo : mesDe(hoje);
      const meta = s.metas.get(m.inicio.slice(0, 7));
      const v = soma(vendasDe(s, m));
      const nome = MESES[Number(m.inicio.slice(5, 7)) - 1];
      const corrente = m.inicio === inicioMes(hoje);
      let projecao = null;
      if (corrente) {
        const medias = mediasPorDia(s, { inicio: somar(hoje, -28), fim: hoje });
        const resta = intervalo(somar(cortar(s, m, hoje).fim, 1), fimMes(hoje));
        const cobertos = new Set(s.vendas.filter((x) => x.data > somar(hoje, -28)).map((x) => x.data)).size;
        if (cobertos >= 14) projecao = v + soma(resta, (d) => medias[diaSemana(d)].media);
      }
      const linhaProjecao = projecao ? `\nNo ritmo das últimas 4 semanas, o mês fecha perto de ${reais(Math.round(projecao / 10000) * 10000)}.` : '';
      if (!meta) return `Ainda não tem meta para ${nome}. Escreva *meta do mês 80 mil*.\nVendido até agora: ${reais(v)}.${linhaProjecao}`;
      if (v >= meta) return `🎯 Meta de ${nome} batida! *${reais(v)}* de ${reais(meta)} (${Math.floor((v / meta) * 100)}%).${linhaProjecao}`;
      const dias = corrente ? diferenca(cortar(s, m, hoje).fim, fimMes(hoje)) : 0;
      return `🎯 Meta de ${nome}: ${Math.floor((v / meta) * 100)}%\n• Vendido: *${reais(v)}* de ${reais(meta)}\n• Falta: ${reais(meta - v)}${dias > 0 ? `, ou ${reais(Math.ceil((meta - v) / dias / 100) * 100)} por dia em ${plural(dias, 'dia', 'dias')}` : ''}${linhaProjecao}`;
    },

    resumo(c, hoje) {
      const p = c.periodo ?? semanaDe(hoje);
      const s = apurar(loja.listar());
      if (!s.vendas.length && !s.despesas.length) return `Ainda não tem nada anotado.\n\n${AJUDA}`;
      const v = soma(vendasDe(s, p));
      const ds = s.despesas.filter((d) => d.data >= p.inicio && d.data <= p.fim);
      const insumos = soma(ds.filter((d) => d.categoria === 'insumos'));
      const linhas = [`📋 *Resumo: ${rotulo(p, hoje)}*`, `• Vendas: ${reais(v)}`, `• Gastos: ${reais(soma(ds))}`, `• ${v >= soma(ds) ? 'Sobrou' : 'Faltou'}: ${reais(Math.abs(v - soma(ds)))}`];
      if (insumos && v) linhas.push(`• Insumos: ${Math.round((insumos / v) * 100)}% das vendas`);
      const contas = s.contas.filter((x) => !x.paga && x.vencimento <= somar(hoje, 7));
      if (contas.length) linhas.push(`• A pagar em 7 dias: ${reais(soma(contas))} (${contas.map((x) => x.descricao).join(', ')})`);
      const baixos = [...s.estoque.values()].filter((e) => e.quantidade <= (e.minimo ?? 0));
      if (baixos.length) linhas.push(`• Acabando: ${baixos.map((e) => e.item).join(', ')}`);
      return linhas.join('\n') + avisoFalta(faltando(s, cortar(s, p, hoje)));
    },
  };

  function mediasPorDia(s, p) {
    const porDia = new Map();
    for (const v of vendasDe(s, p)) porDia.set(v.data, (porDia.get(v.data) ?? 0) + v.valor);
    return DIAS.map((_, dia) => {
      // dia fechado (venda zero) entra na projeção como zero, por isso conta na média
      const xs = [...porDia].filter(([d]) => diaSemana(d) === dia).map(([, v]) => v);
      return { dia, n: xs.length, media: xs.length ? Math.round(soma(xs, (x) => x) / xs.length / 100) * 100 : 0 };
    });
  }

  const dinheiroOk = (v, minimo) => Number.isFinite(v) && v >= minimo && v <= 10_000_000;
  function problema(c) {
    if (c.tipo === 'venda' && (!valida(c.data) || !dinheiroOk(c.valor, 0))) return true;
    if (c.tipo === 'despesa' && (!valida(c.data) || !dinheiroOk(c.valor, 0.01) || !c.descricao)) return true;
    if (c.tipo === 'conta' && (!valida(c.vencimento) || !dinheiroOk(c.valor, 0.01) || !c.descricao)) return true;
    if (c.tipo === 'pagar_conta' && !valida(c.data)) return true;
    if (c.tipo === 'estoque' && (!c.item || !Number.isFinite(c.quantidade) || c.quantidade < 0 || !['entrada', 'saida', 'ajuste', 'minimo'].includes(c.movimento))) return true;
    if (c.tipo === 'meta' && (!/^\d{4}-(0[1-9]|1[0-2])$/.test(c.mes ?? '') || !dinheiroOk(c.valor, 1))) return true;
    if (c.tipo === 'consulta') return [c.periodo, c.comparar].some((p) => p && (!valida(p.inicio) || !valida(p.fim) || p.fim < p.inicio || diferenca(p.inicio, p.fim) > 3700));
    return c.tipo !== 'venda' && !acoes[c.tipo];
  }

  /** Executa os comandos e devolve o texto da resposta. `grupo` junta o que veio na mesma mensagem, para o desfazer. */
  function executar(comandos, { hoje, grupo }) {
    if (!comandos.length) return 'Não entendi. Tente algo como *vendi 3.200 hoje* ou *esta semana vendeu mais que a anterior?*\nEscreva *ajuda* para ver tudo que eu faço.';
    const gravar = (r) => loja.inserir(r, grupo);
    const respostas = [];
    const vendas = comandos.filter((c) => c.tipo === 'venda');
    let vendasFeitas = false;
    for (const c of comandos) {
      if (problema(c)) { respostas.push('Não consegui entender um dos valores ou datas, então não anotei essa parte. Pode escrever de novo?'); continue; }
      if (c.tipo === 'venda') {
        if (!vendasFeitas) respostas.push(acoes.vendas(vendas.filter((x) => !problema(x)), hoje, gravar));
        vendasFeitas = true;
      } else respostas.push(acoes[c.tipo](c, hoje, gravar));
    }
    return respostas.join('\n\n');
  }

  /** Atalho sem IA: interpreta por regras e executa. */
  function responder(texto, { hoje, grupo, contexto = {} }) {
    const comandos = interpretar(texto, { hoje, contexto });
    const ultima = comandos.findLast((c) => c.tipo === 'consulta');
    if (ultima) contexto.assunto = ultima.assunto;
    return executar(comandos, { hoje, grupo });
  }

  return { executar, responder };
}

/** Caderno em memória, usado nos testes, no terminal e na demonstração. */
export function lojaEmMemoria(iniciais = []) {
  let proximo = 1;
  let registros = [];
  const loja = {
    listar: () => registros,
    inserir(r, grupo) { registros = [...registros, { ...r, id: proximo++, grupo }]; },
    removerUltimoGrupo() {
      const g = registros.at(-1)?.grupo;
      const saiu = registros.filter((r) => r.grupo === g);
      registros = registros.filter((r) => r.grupo !== g);
      return saiu;
    },
  };
  for (const [grupo, r] of iniciais.entries()) loja.inserir(r, `inicial-${grupo}`);
  return loja;
}
