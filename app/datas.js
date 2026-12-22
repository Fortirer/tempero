// Datas são sempre texto "AAAA-MM-DD". As contas usam UTC só como calendário.
export const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho',
  'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const ms = (d) => Date.parse(`${d}T00:00:00Z`);
export const somar = (d, n) => new Date(ms(d) + n * 864e5).toISOString().slice(0, 10);
export const diferenca = (a, b) => Math.round((ms(b) - ms(a)) / 864e5);
export const diaSemana = (d) => new Date(ms(d)).getUTCDay();
export const inicioSemana = (d) => somar(d, -((diaSemana(d) + 6) % 7)); // semana começa na segunda
export const inicioMes = (d) => `${d.slice(0, 7)}-01`;
export const montar = (a, m, d) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
export const fimMes = (d) => {
  const [a, m] = d.split('-').map(Number);
  return montar(a, m, new Date(Date.UTC(a, m, 0)).getUTCDate());
};
export const mesAnterior = (d, n = 1) => {
  const [a, m] = d.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1 - n, 1)).toISOString().slice(0, 10);
};
export const valida = (d) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d ?? '') && !Number.isNaN(ms(d)) && new Date(ms(d)).toISOString().slice(0, 10) === d;
export const intervalo = (ini, fim) => {
  const dias = [];
  for (let d = ini; d <= fim; d = somar(d, 1)) dias.push(d);
  return dias;
};
export const curta = (d) => `${d.slice(8)}/${d.slice(5, 7)}`;
export const nomeada = (d) => `${DIAS[diaSemana(d)]}, ${curta(d)}`;

/**
 * Dia de trabalho do restaurante. Antes da hora de virada (4h por padrão) ainda
 * vale o dia anterior: quem fecha o caixa à 0h40 e escreve "hoje" fala da noite que passou.
 */
export function diaDeTrabalho(instante, fuso = 'America/Sao_Paulo', virada = 4) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(instante.getTime() - virada * 36e5));
}
