// Relatório de ocorrência no padrão do WhatsApp, gerado a partir dos dados do BO.
// Usa os mesmos rótulos que o importador reconhece, então o texto pode ser importado de volta.
// Só monta texto: nada é enviado. Linhas sem informação são omitidas.

const ROTULO_PESSOA = { ofendido: 'Vítima', autor_do_fato: 'Acusado', testemunha: 'Testemunha', comunicante: 'Comunicante', a_apurar: 'Envolvido' };
const ORDEM_PESSOA = ['ofendido', 'autor_do_fato', 'comunicante', 'testemunha', 'a_apurar'];
const OBJETO = { 1: 'apreendido', 2: 'furtado', 3: 'roubado', 4: 'perdido', 5: 'encontrado', 6: 'recuperado' };

const t = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const juntar = (lista, sep = ', ') => lista.map(t).filter(Boolean).join(sep);

function cabecalho(unidade) {
  const partes = t(unidade).split(/\s+-\s+/).filter(Boolean);
  const base = partes.slice(0, 2).join(' - ') || 'PMMA';
  return `🚨 *${base.toUpperCase()}* 🚨`;
}

function endereco(r) {
  if (!r) return '';
  const rua = juntar([r.tipoLogradouro, r.logradouro], ' ');
  return juntar([rua, r.numero && `nº ${t(r.numero)}`, r.complemento, r.bairro, juntar([r.municipio, r.estado], '/')]);
}

function telefone(r) {
  if (!r || !t(r.telNumero)) return '';
  return juntar([r.telDdd && `(${t(r.telDdd)})`, r.telNumero], ' ');
}

export function linhaPessoa(e) {
  const partes = [t(e.nome) || `E-${e.numero} (nome não informado)`];
  if (t(e.alcunha)) partes.push(`vulgo ${t(e.alcunha)}`);
  if (t(e.cpf)) partes.push(`CPF ${t(e.cpf)}`);
  if (t(e.rg)) partes.push(`RG ${t(e.rg)}`);
  if (t(e.nascimento)) partes.push(`nasc. ${t(e.nascimento)}`);
  if (t(e.nomeMae)) partes.push(`mãe: ${t(e.nomeMae)}`);
  const end = endereco(e.res);
  if (end) partes.push(`endereço: ${end}`);
  const tel = telefone(e.res);
  if (tel) partes.push(`tel. ${tel}`);
  return partes.join(', ');
}

function rotuloPessoa(e) {
  const p = ORDEM_PESSOA.find((k) => (e.participacao || []).includes(k));
  if (p) return ROTULO_PESSOA[p];
  if ((e.acidente || []).includes('vitima')) return 'Vítima';
  return 'Envolvido';
}

function linhaVeiculo(v) {
  return juntar([v.marcaModelo, v.especie, v.placa && `placa ${t(v.placa)}`, v.cor && `cor ${t(v.cor)}`, v.ano && `ano ${t(v.ano)}`]);
}

function linhaObjeto(o) {
  return juntar([juntar([o.quantidade, o.descricao], ' '), OBJETO[o.participacao] && `(${OBJETO[o.participacao]})`], ' ');
}

/** Monta o relatório. `prefs` dá a unidade quando a ocorrência não tiver. */
export function gerarRelatorioWhatsApp(estado, prefs = {}) {
  const o = estado.ocorrencia; const l = estado.local;
  const L = [];
  const add = (rotulo, valor) => { const v = t(valor); if (v) L.push(`*${rotulo}:* ${v}`); };

  L.push(cabecalho(o.unidade || prefs.unidade));
  add('SERVIÇO DO DIA', o.servicoDia);
  add('CPU DO BPM', o.cpu);
  add('TÍTULO DA OCORRÊNCIA', juntar(o.fatos.map((f) => f.descricao), ' / ') || o.tituloImportado);

  const equipe = estado.equipe.map((p) => juntar([p.posto, p.nome], ' ')).filter(Boolean);
  if (t(o.equipeNome) || equipe.length) {
    L.push(`*EQUIPE:* ${t(o.equipeNome)}`.trimEnd());
    equipe.forEach((x) => L.push(x));
  }

  add('B.O', o.numeroBo);
  const fato = o.datas.fato;
  add('DATA', fato.data || o.dataInformada);
  add('HORA', fato.hora || o.horaInformada);
  const local = juntar([l.logradouro, l.numero && `nº ${t(l.numero)}`, l.bairro && `bairro ${t(l.bairro)}`, l.municipio]);
  add('LOCAL', local && `${local}.`);
  add('PONTO DE REFERÊNCIA', l.referencia);
  if (t(l.latitude) && t(l.longitude)) add('COORDENADAS', `${t(l.latitude)}, ${t(l.longitude)}`);
  add('PROCEDIMENTO ADOTADO', o.procedimentoAdotado);

  for (const e of estado.envolvidos) add(rotuloPessoa(e), linhaPessoa(e));

  estado.veiculos.forEach((v) => add('VEÍCULO', linhaVeiculo(v)));
  const objetos = estado.objetos.map(linhaObjeto).filter(Boolean);
  if (objetos.length) { L.push('*OBJETOS:*'); objetos.forEach((x) => L.push(`- ${x}`)); }

  const historico = String(estado.relato || '').trim();
  L.push(`*HISTÓRICO:* ${historico}`.trimEnd());
  return L.join('\n');
}
