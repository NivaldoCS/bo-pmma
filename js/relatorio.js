// Relatório de ocorrência no modelo usado no WhatsApp pelo 2º Pelotão (35º BPM).
// Cabeçalho e rodapé vêm das configurações (os nomes do comando mudam com o tempo).
// O texto segue o modelo do grupo e pode ser importado de volta pelo "Criar BO pelo WhatsApp".
// Só monta texto: nada é enviado.

export const CABECALHO_PADRAO = [
  '*POLICIA MILITAR DO MARANHÃO*',
  '*Cmt Geral PMMA* *Cel QOEPM Wallace*',
  '*Sub Cmt Geral*Cel QOEPM Márcio Silva*',
  '*CPA/I-9*Ten. Cel QOEPM Sousa*',
  '*35º BPM Ten Cel Fernando Lustosa*',
  ' *2 pel BARÃO DE GRAJAÚ*',
].join('\n');
export const RODAPE_PADRAO = ['*CPAI/9 - Guardião do Leste Maranhense*', '*PMMA - 190 anos atendendo você*'].join('\n');

const OBJETO = { 1: 'apreendido', 2: 'furtado', 3: 'roubado', 4: 'perdido', 5: 'encontrado', 6: 'recuperado' };
// mesmo critério do importador para reconhecer uma linha de endereço dentro do bloco da pessoa
const PARECE_ENDERECO = /^(RUA|R\.|AVENIDA|AV\.?|TRAVESSA|TV\.?|POVOADO|RODOVIA|ESTRADA|PRA[CÇ]A|ALAMEDA|S[IÍ]TIO|FAZENDA|LOTEAMENTO|QUADRA|QD\.?|VILA|CONJUNTO|RESIDENCIAL|ZONA RURAL|BR[- ]?\d|MA[- ]?\d)\b|\bbairro\b/i;

const t = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const juntar = (lista, sep = ', ') => lista.map(t).filter(Boolean).join(sep);
const semPM = (posto) => t(posto).replace(/\s+PM$/i, '');
const numero = (n) => (/^s\/?n$/i.test(t(n)) ? 's/n' : `nº ${t(n)}`);

function enderecoPessoa(r, uf) {
  if (!r) return '';
  const rua = juntar([r.tipoLogradouro, r.logradouro], ' ');
  const cidade = juntar([r.municipio, r.estado || (r.municipio ? uf : '')], ' ');
  return juntar([rua, t(r.numero) && numero(r.numero), r.complemento, r.bairro && `bairro ${t(r.bairro)}`, cidade]);
}

/** Bloco da pessoa no modelo: NOME ⏎ CPF ⏎ nascimento ⏎ endereço (⏎ telefone). */
export function blocoPessoa(e, uf = '') {
  const L = [t(e.nome) || `E-${e.numero} (nome não informado)`];
  if (t(e.alcunha)) L[0] += ` (vulgo ${t(e.alcunha)})`;
  if (t(e.cpf)) L.push(`CPF: ${t(e.cpf)}`);
  if (t(e.nascimento)) L.push(t(e.nascimento));
  const end = enderecoPessoa(e.res, uf);
  if (end) L.push(PARECE_ENDERECO.test(end) ? end : `Endereço: ${end}`);
  if (t(e.res && e.res.telNumero)) L.push(`Tel.: ${juntar([e.res.telDdd && `(${t(e.res.telDdd)})`, e.res.telNumero], ' ')}`);
  return L.join('\n');
}

function grupoPessoa(e) {
  const p = e.participacao || []; const a = e.acidente || [];
  if (p.includes('ofendido') || a.includes('vitima')) return 'VÍTIMA';
  if (p.includes('autor_do_fato')) return 'ACUSADO';
  if (p.includes('comunicante')) return 'COMUNICANTE';
  if (p.includes('testemunha')) return 'TESTEMUNHA';
  return 'ENVOLVIDO';
}

function linhaVeiculo(v) {
  return juntar([v.marcaModelo, v.especie, v.placa && `placa ${t(v.placa)}`, v.cor && `cor ${t(v.cor)}`, v.ano && `ano ${t(v.ano)}`]);
}
function linhaObjeto(o) {
  return juntar([juntar([o.quantidade, o.descricao], ' '), OBJETO[o.participacao] && `(${OBJETO[o.participacao]})`], ' ');
}

/** Monta o relatório no modelo do grupo. `prefs` traz cabeçalho, rodapé e UF. */
export function gerarRelatorioWhatsApp(estado, prefs = {}) {
  const o = estado.ocorrencia; const l = estado.local;
  const uf = t(prefs.uf) || 'MA';
  const blocos = [];
  const cab = String(prefs.relatorioCabecalho ?? CABECALHO_PADRAO).replace(/\s+$/, '');
  if (cab.trim()) blocos.push(cab);

  blocos.push(`*SERVIÇO DO DIA:* ${t(o.servicoDia)}`.trimEnd());
  blocos.push(`*CPU DO BPM:* ${t(o.cpu)}`.trimEnd());
  blocos.push(`*TÍTULO DA OCORRÊNCIA:* ${juntar(o.fatos.map((f) => f.descricao), ' / ') || t(o.tituloImportado)}`.trimEnd());

  const equipe = estado.equipe.map((p) => juntar([semPM(p.posto), p.nome], ' ')).filter(Boolean);
  blocos.push([`*EQUIPE:* ${t(o.equipeNome)}`.trimEnd(), ...equipe].join('\n'));

  const fato = o.datas.fato;
  const cidade = t(l.municipio) ? `${t(l.municipio)} ${uf}` : '';
  const local = juntar([l.logradouro, t(l.numero) && numero(l.numero), l.bairro && `bairro ${t(l.bairro)}`, cidade]);
  const dados = [
    `*B.O*: ${t(o.numeroBo)}`.trimEnd(),
    `*DATA:* ${t(fato.data || o.dataInformada)}`.trimEnd(),
    `*HORA:* ${t(fato.hora || o.horaInformada)}`.trimEnd(),
    `*LOCAL:* ${local ? `${local}.` : ''}`.trimEnd(),
  ];
  if (t(l.referencia)) dados.push(`*PONTO DE REFERÊNCIA:* ${t(l.referencia)}`);
  dados.push('*COORDENADAS:*');
  if (t(l.latitude) && t(l.longitude)) dados.push(`Lat: ${t(l.latitude)} Long: ${t(l.longitude)}`);
  blocos.push(dados.join('\n'));

  blocos.push(['*PROCEDIMENTO ADOTADO:*', t(o.procedimentoAdotado)].filter(Boolean).join('\n'));

  const grupos = { VÍTIMA: [], ACUSADO: [], COMUNICANTE: [], TESTEMUNHA: [], ENVOLVIDO: [] };
  for (const e of estado.envolvidos) grupos[grupoPessoa(e)].push(blocoPessoa(e, uf));
  for (const [rotulo, lista] of Object.entries(grupos)) {
    // VÍTIMA e ACUSADO aparecem sempre (como no modelo); os demais só quando houver
    if (!lista.length && !['VÍTIMA', 'ACUSADO'].includes(rotulo)) continue;
    blocos.push([`*${rotulo}:*`, lista.join('\n\n')].filter(Boolean).join('\n'));
  }

  const veiculos = estado.veiculos.map(linhaVeiculo).filter(Boolean);
  if (veiculos.length) blocos.push(veiculos.map((v) => `*VEÍCULO:* ${v}`).join('\n'));
  const objetos = estado.objetos.map(linhaObjeto).filter(Boolean);
  if (objetos.length) blocos.push(['*OBJETOS:*', ...objetos.map((x) => `- ${x}`)].join('\n'));

  const rod = String(prefs.relatorioRodape ?? RODAPE_PADRAO).trim();
  blocos.push(['*HISTÓRICO:*', String(estado.relato || '').trim(), rod].filter(Boolean).join('\n'));
  return blocos.join('\n\n');
}
