// Relatório do WhatsApp gerado a partir do BO (dados fictícios).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gerarRelatorioWhatsApp } from '../js/relatorio.js';
import { analisar } from '../js/importador.js';
import { ocorrenciaVazia, novoPolicial } from '../js/estado.js';
import { ocorrenciaCompleta } from './ficticio.js';

test('relatório no padrão do grupo, só com o que foi preenchido', () => {
  const e = ocorrenciaCompleta();
  e.ocorrencia.fatos[1].descricao = 'Receptação';
  e.equipe = [novoPolicial({ posto: 'Cb PM', nome: 'Policial A' }), novoPolicial({ posto: 'Sd PM', nome: 'Policial B' })];
  e.ocorrencia.equipeNome = 'RP';
  const r = gerarRelatorioWhatsApp(e);
  const l = r.split('\n');
  assert.equal(l[0], '🚨 *35º BPM - 2º PELOTÃO* 🚨');
  assert.ok(l.includes('*TÍTULO DA OCORRÊNCIA:* Furto de motocicleta / Receptação'));
  assert.deepEqual(l.slice(l.indexOf('*EQUIPE:* RP') + 1, l.indexOf('*EQUIPE:* RP') + 3), ['Cb PM Policial A', 'Sd PM Policial B']);
  assert.ok(l.includes('*B.O:* 001/2026'));
  assert.ok(l.includes('*DATA:* 14/11/2026') && l.includes('*HORA:* 23:00'));
  assert.ok(l.includes('*LOCAL:* Rua Exemplo, nº S/N, bairro Centro, Barão de Grajaú.'));
  assert.ok(l.includes('*COORDENADAS:* -6.7500, -43.0200'));
  assert.ok(l.some((x) => x.startsWith('*Vítima:* Pessoa de Exemplo Ação, CPF 012.345.678-90, nasc. 01/02/1990')));
  assert.ok(l.some((x) => x.startsWith('*Envolvido:* Suspeito Não Identificado')));
  assert.ok(l[l.length - 1].startsWith('*HISTÓRICO:* Por volta das 23h'));
  assert.ok(!r.includes('*CPU DO BPM:*'), 'campo vazio não aparece');
});

test('relatório gerado pode ser importado de volta', () => {
  const e = ocorrenciaCompleta();
  e.equipe = [novoPolicial({ posto: 'Cb PM', nome: 'Policial A' })];
  const r = analisar(gerarRelatorioWhatsApp(e), { municipiosConhecidos: ['Barão de Grajaú'] });
  assert.equal(r.campos.numeroBo, '001/2026');
  assert.equal(r.campos.titulo, 'Furto de motocicleta');
  assert.equal(r.campos.local_logradouro, 'Rua Exemplo');
  assert.equal(r.campos.local_bairro, 'Centro');
  assert.equal(r.campos.local_municipio, 'Barão de Grajaú');
  assert.equal(r.campos.data, '14/11/2026');
  assert.equal(r.campos.hora, '23:00');
  const vit = r.pessoas.find((p) => p.papel === 'vitima');
  assert.ok(vit && /Pessoa de Exemplo/.test(vit.nome) && vit.cpf === '012.345.678-90');
  assert.match(r.campos.historico, /^Por volta das 23h/);
  assert.deepEqual(r.integrantes.map((p) => p.nome), ['Policial A']);
});

test('ocorrência quase vazia gera relatório mínimo, sem erro', () => {
  const r = gerarRelatorioWhatsApp(ocorrenciaVazia({ unidade: '35º BPM - 2º Pelotão - Barão de Grajaú' }));
  assert.equal(r, '🚨 *35º BPM - 2º PELOTÃO* 🚨\n*HISTÓRICO:*');
});
