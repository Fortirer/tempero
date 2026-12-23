// Caderno guardado neste aparelho (localStorage). Nada é enviado para a internet.
import { valida } from './datas.js';

// O nome antigo fica: trocar a chave esconderia as anotações já feitas.
const CHAVE = 'tempero-caderno-v1';
const TIPOS = {
  venda: (r) => valida(r.data) && dinheiro(r.valor),
  despesa: (r) => valida(r.data) && dinheiro(r.valor) && texto(r.descricao) && texto(r.categoria),
  conta: (r) => valida(r.vencimento) && dinheiro(r.valor) && texto(r.descricao),
  conta_paga: (r) => valida(r.data) && Number.isInteger(r.conta),
  estoque: (r) => ['entrada', 'saida', 'ajuste', 'minimo'].includes(r.movimento) && texto(r.item) && texto(r.unidade) && Number.isFinite(r.quantidade) && r.quantidade >= 0,
  meta: (r) => /^\d{4}-\d{2}$/.test(r.mes) && dinheiro(r.valor),
};
const dinheiro = (v) => Number.isInteger(v) && v >= 0;
const texto = (t) => typeof t === 'string' && t.length > 0;
const vazio = () => ({ versao: 1, nome: '', proximo: 1, registros: [], falas: [], copiaEm: null });

/** Confere um caderno lido de arquivo ou do aparelho. Devolve null se não for um caderno válido. */
export function conferir(d) {
  if (d?.versao !== 1 || !Array.isArray(d.registros)) return null;
  const ids = new Set();
  for (const r of d.registros) {
    if (!r || !Object.hasOwn(TIPOS, r.tipo) || !TIPOS[r.tipo](r) || !Number.isInteger(r.id) || ids.has(r.id) || !texto(r.grupo)) return null;
    ids.add(r.id);
  }
  const falas = Array.isArray(d.falas) ? d.falas.filter((f) => Array.isArray(f) && f.length === 2 && f.every((t) => typeof t === 'string')) : [];
  return { ...vazio(), nome: typeof d.nome === 'string' ? d.nome.slice(0, 60) : '', registros: d.registros, falas, proximo: Math.max(0, ...ids) + 1, copiaEm: typeof d.copiaEm === 'number' ? d.copiaEm : null };
}

export function abrirCaderno(guarda = localStorage) {
  let d = vazio();
  let ilegivel = false;
  const ler = () => {
    const bruto = guarda.getItem(CHAVE);
    if (!bruto) { d = vazio(); return; }
    let lido = null;
    try { lido = conferir(JSON.parse(bruto)); } catch { /* tratado abaixo */ }
    if (lido) { d = lido; return; }
    guarda.setItem(`${CHAVE}-ilegivel-${Date.now()}`, bruto); // nunca joga fora o que não conseguiu ler
    d = vazio();
    ilegivel = true;
  };
  ler();
  return {
    get dados() { return d; },
    get ilegivel() { return ilegivel; },
    chave: CHAVE,
    recarregar: ler,
    /** Aplica a mudança e só a mantém se o aparelho conseguiu gravar. */
    mudar(fn) {
      const antes = d;
      d = { ...d, registros: [...d.registros], falas: [...d.falas] };
      try {
        const r = fn(d);
        d.falas = d.falas.slice(-150);
        guarda.setItem(CHAVE, JSON.stringify(d));
        return r;
      } catch (e) { d = antes; throw e; }
    },
    trocar(novo) { guarda.setItem(CHAVE, JSON.stringify(novo)); d = novo; },
    loja: {
      listar: () => d.registros,
      inserir(r, grupo) { d.registros.push({ ...r, id: d.proximo++, grupo }); },
      removerUltimoGrupo() {
        const g = d.registros.at(-1)?.grupo;
        const saiu = d.registros.filter((r) => r.grupo === g);
        d.registros = d.registros.filter((r) => r.grupo !== g);
        return saiu;
      },
    },
  };
}
