// Restaurante de teste: 3 meses de mensagens inventadas, passadas pelo mesmo motor do app.
// Fica só na memória da página. Não lê nem grava as anotações de verdade.
import { curta, diaSemana, somar } from './datas.js';
import { abrirCaderno } from './loja.js';
import { criarMotor } from './motor.js';

const DIAS_DE_USO = 91;
const BASE = [4100, 0, 2300, 2500, 2900, 4700, 5400]; // domingo a sábado; segunda não abre

const guardaNaMemoria = () => {
  const itens = new Map();
  return { getItem: (k) => itens.get(k) ?? null, setItem: (k, v) => { itens.set(k, v); } };
};

export function cadernoDeExemplo(hoje) {
  const caderno = abrirCaderno(guardaNaMemoria());
  let semente = 7;
  const sorteio = () => { semente = (semente * 16807) % 2147483647; return semente / 2147483647; };
  const perto = (v) => Math.round((v * (0.85 + sorteio() * 0.3)) / 10) * 10;
  const br = (v) => v.toLocaleString('pt-BR');

  caderno.mudar((d) => {
    d.nome = 'Cantina de teste';
    d.copiaEm = Date.now();
    const motor = criarMotor(caderno.loja);
    const contexto = {};
    let vez = 0;
    const inicio = somar(hoje, 1 - DIAS_DE_USO);
    for (let dia = inicio; dia <= hoje; dia = somar(dia, 1)) {
      const diga = (texto) => d.falas.push([texto, motor.responder(texto, { hoje: dia, grupo: `teste-${vez++}`, contexto })]);
      const semana = diaSemana(dia);
      const doMes = dia.slice(8);
      if (dia === inicio) {
        diga('tenho 20 kg de arroz');
        diga('tenho 8 kg de queijo');
        diga('avisar quando arroz abaixo de 5 kg');
      }
      if (dia === inicio || doMes === '01') diga('meta do mês 95 mil');
      if (semana === 1) diga('hoje não abrimos');
      else {
        const venda = perto(BASE[semana]);
        if (semana === 6) diga(`salão ${br(Math.round(venda * 0.6))}, ifood ${br(Math.round(venda * 0.4))}`);
        else diga(`vendi ${br(venda)} hoje com ${Math.round(venda / 42)} pedidos`);
      }
      if (semana === 2) diga(`gastei ${br(perto(1700))} com carne`);
      if (semana === 4) diga(`feira ${br(perto(850))}`);
      if (semana === 5) {
        diga('usei 4 kg de arroz');
        if (/Hora de comprar/.test(d.falas.at(-1)[1])) diga('comprei 20 kg de arroz por 118');
      }
      if (semana === 6) diga('paguei a equipe 1.900');
      if (doMes === '05') diga('paguei o aluguel 4.500');
      if (doMes === '08') diga('conta de luz 780 vence dia 15');
      if (doMes === '15') diga('paguei a luz');
      if (semana === 0) diga('esta semana vendeu mais que a anterior?');
    }
  });
  return caderno;
}
