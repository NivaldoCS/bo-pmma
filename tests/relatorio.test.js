// Relatório do WhatsApp no modelo do grupo (dados 100% fictícios).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gerarRelatorioWhatsApp, CABECALHO_PADRAO, RODAPE_PADRAO } from '../js/relatorio.js';
import { analisar } from '../js/importador.js';
import { ocorrenciaVazia, novoPolicial, novoEnvolvido, preferenciasPadrao } from '../js/estado.js';
import { ocorrenciaCompleta } from './ficticio.js';

const PREFS = { ...preferenciasPadrao(), relatorioCabecalho: '*POLICIA MILITAR DO MARANHÃO*\n*35º BPM Ten Cel Comandante Fictício*\n *2 pel BARÃO DE GRAJAÚ*' };

function exemplo() {
  const e = ocorrenciaCompleta();
  e.ocorrencia.servicoDia = '14/11/2026'; e.ocorrencia.cpu = 'Cap. Fictício'; e.ocorrencia.equipeNome = 'RP';
  e.ocorrencia.procedimentoAdotado = 'BOLETIM DE OCORRÊNCIA INFORMATIVO';
  e.equipe = [novoPolicial({ posto: '3º Sgt PM', nome: 'Policial A' }), novoPolicial({ posto: 'Sd PM', nome: 'Policial B' })];
  const acusado = novoEnvolvido(3);
  Object.assign(acusado, { nome: 'AUTOR FICTÍCIO', cpf: '529.982.247-25', nascimento: '17/05/1999', participacao: ['autor_do_fato'] });
  acusado.res = { ...acusado.res, tipoLogradouro: 'Avenida', logradouro: 'Exemplo', numero: 's/n', bairro: 'Centro', municipio: 'Barão de Grajaú' };
  e.envolvidos.push(acusado);
  return e;
}

test('relatório segue o modelo do grupo (blocos, ordem, rótulos, rodapé)', () => {
  const r = gerarRelatorioWhatsApp(exemplo(), PREFS);
  const esperado = [
    PREFS.relatorioCabecalho,
    '*SERVIÇO DO DIA:* 14/11/2026',
    '*CPU DO BPM:* Cap. Fictício',
    '*TÍTULO DA OCORRÊNCIA:* Furto de motocicleta',
    '*EQUIPE:* RP\n3º Sgt Policial A\nSd Policial B',
    '*B.O*: 001/2026\n*DATA:* 14/11/2026\n*HORA:* 23:00\n*LOCAL:* Rua Exemplo, s/n, bairro Centro, Barão de Grajaú MA.\n*PONTO DE REFERÊNCIA:* Próximo à praça (fictício)\n*COORDENADAS:*\nLat: -6.7500 Long: -43.0200',
    '*PROCEDIMENTO ADOTADO:*\nBOLETIM DE OCORRÊNCIA INFORMATIVO',
    '*VÍTIMA:*\nPessoa de Exemplo Ação\nCPF: 012.345.678-90\n01/02/1990\nTravessa Fictícia, nº 10, bairro Vila Exemplo, Barão de Grajaú MA\nTel.: (99) 98888-0000',
    '*ACUSADO:*\nAUTOR FICTÍCIO\nCPF: 529.982.247-25\n17/05/1999\nAvenida Exemplo, s/n, bairro Centro, Barão de Grajaú MA',
    '*ENVOLVIDO:*\nSuspeito Não Identificado',
  ];
  const blocos = r.split('\n\n');
  esperado.forEach((b, i) => assert.equal(blocos[i], b, `bloco ${i + 1}`));
  const fim = blocos[blocos.length - 1].split('\n');
  assert.equal(fim[0], '*HISTÓRICO:*');
  assert.match(fim[1], /^Por volta das 23h/);
  assert.deepEqual(fim.slice(-2), RODAPE_PADRAO.split('\n'));
});

test('cabeçalho e rodapé padrão vêm do modelo; VÍTIMA e ACUSADO sempre aparecem', () => {
  const r = gerarRelatorioWhatsApp(ocorrenciaVazia(preferenciasPadrao()), preferenciasPadrao());
  assert.ok(r.startsWith(CABECALHO_PADRAO));
  assert.ok(r.includes('\n\n*VÍTIMA:*\n\n*ACUSADO:*\n\n'));
  assert.ok(r.includes('*PROCEDIMENTO ADOTADO:*') && r.includes('*COORDENADAS:*'));
  assert.ok(r.trimEnd().endsWith('*PMMA - 190 anos atendendo você*'));
});

test('relatório gerado é importado de volta sem perdas', () => {
  const e = exemplo();
  const r = analisar(gerarRelatorioWhatsApp(e, PREFS), { municipiosConhecidos: ['Barão de Grajaú'], rodape: RODAPE_PADRAO });
  const c = r.campos;
  assert.equal(c.servicoDia, '14/11/2026'); assert.equal(c.cpu, 'Cap. Fictício'); assert.equal(c.titulo, 'Furto de motocicleta');
  assert.equal(c.equipeNome, 'RP'); assert.deepEqual(r.integrantes.map((p) => p.nome), ['Policial A', 'Policial B']);
  assert.equal(c.numeroBo, '001/2026'); assert.equal(c.data, '14/11/2026'); assert.equal(c.hora, '23:00');
  assert.equal(c.local_logradouro, 'Rua Exemplo'); assert.equal(c.local_numero, 'S/N'); assert.equal(c.local_bairro, 'Centro');
  assert.equal(c.local_municipio, 'Barão de Grajaú'); assert.equal(c.local_municipioIncerto, false);
  assert.equal(c.latitude, '-6.7500'); assert.equal(c.longitude, '-43.0200');
  assert.equal(c.procedimento, 'BOLETIM DE OCORRÊNCIA INFORMATIVO');
  const vit = r.pessoas.filter((p) => p.papel === 'vitima'); const aut = r.pessoas.filter((p) => p.papel === 'suspeito');
  assert.equal(vit.length, 1); assert.equal(aut.length, 1);
  assert.equal(vit[0].cpf, '012.345.678-90'); assert.equal(vit[0].nascimento, '01/02/1990'); assert.match(vit[0].endereco, /^Travessa Fictícia/);
  assert.equal(aut[0].nome, 'AUTOR FICTÍCIO'); assert.equal(aut[0].nascimento, '17/05/1999');
  assert.match(c.historico, /^Por volta das 23h/); assert.ok(!/PMMA - 190|Guardião/.test(c.historico), 'rodapé fora do histórico');
  assert.deepEqual(r.naoReconhecido, []);
});
