// Lista o que falta conferir/completar. Nada aqui bloqueia a geração.
import { SN_BO } from './opcoes.js';
import { alertaFormato } from './mascaras.js';
import { avaliarCampoMulti, avaliarLinhas } from './layout.js';

export function calcularPendencias(e) {
  // {etapa, nivel: 'falta'|'alerta'|'info', texto, alvo?: seletor do campo, abrir?: seções a abrir}
  const p = [];
  const add = (etapa, nivel, texto, alvo = '', abrir = []) => p.push({ etapa, nivel, texto, alvo, abrir });
  const bind = (c) => `[data-bind="${c}"]`;
  const o = e.ocorrencia;
  if (!o.numeroBo) add(1, 'falta', 'Nº CIOPS/COPOM (número do BO) não informado.', bind('ocorrencia.numeroBo'));
  if (!o.unidade) add(1, 'falta', 'Unidade policial militar não informada.', bind('ocorrencia.unidade'));
  if (!o.tipos.length) add(1, 'falta', 'Tipo de documento não marcado (comunicação, acidente, prisão/apreensão, BOA, TC ou outros).', '[data-lista="ocorrencia.tipos"]');
  if (o.tipos.includes('outros') && !o.tipoOutrosTexto) add(1, 'alerta', 'Tipo "Outros" marcado sem especificação.', bind('ocorrencia.tipoOutrosTexto'));
  for (const [k, nome] of [['fato', 'FATO'], ['comunicacao', 'COMUNICAÇÃO'], ['atendimento', 'ATENDIMENTO'], ['fechamento', 'FECHAMENTO']]) {
    const d = o.datas[k];
    if (!d.data || !d.hora) add(1, 'falta', `Data/hora de ${nome} ${!d.data && !d.hora ? 'não informadas' : 'incompletas'}.`, bind(`ocorrencia.datas.${k}.${d.data ? 'hora' : 'data'}`));
    if (d.data && alertaFormato('data', d.data)) add(1, 'alerta', `Data de ${nome} em formato inválido.`, bind(`ocorrencia.datas.${k}.data`));
    if (d.hora && alertaFormato('hora', d.hora)) add(1, 'alerta', `Hora de ${nome} em formato inválido.`, bind(`ocorrencia.datas.${k}.hora`));
  }
  if ((o.dataInformada || o.horaInformada) && !o.datas.fato.data) add(1, 'info', `O relatório informou ${[o.dataInformada, o.horaInformada].filter(Boolean).join(' ')}: escolha em qual campo usar.`, '[data-acao="usar-informada"]');
  if (!o.fatos[0].descricao) add(1, 'falta', 'Natureza do fato (quadro 1) vazia.', bind('ocorrencia.fatos.0.descricao'));
  if (!e.local.logradouro) add(2, 'falta', 'Logradouro do local não informado.', bind('local.logradouro'));
  if (!e.local.municipio) add(2, 'falta', 'Município do local não informado.', bind('local.municipio'));
  if (!e.marcas.amb__interior && !e.marcas.amb__via_publica) add(2, 'alerta', 'Marque "Interior do ambiente" ou "Via pública".', '[data-marca="amb__interior"]');
  if (!e.envolvidos.length) add(3, 'alerta', 'Nenhum envolvido cadastrado.', '[data-acao="add-envolvido"]');
  e.envolvidos.forEach((x, i) => {
    const id = `E-${x.numero}`; const sec = `env-${x.uid}`;
    if (!x.nome) add(3, 'falta', `${id}: nome não informado.`, bind(`envolvidos.${i}.nome`), [sec]);
    if (!x.participacao.length && !x.acidente.length) add(3, 'falta', `${id}: participação não definida${x.papelImportado ? ` (importado como ${x.papelImportado})` : ''}.`, `[data-lista="envolvidos.${i}.participacao"]`, [sec]);
    if (x.cpf && alertaFormato('cpf', x.cpf)) add(3, 'alerta', `${id}: CPF com formato/dígito a conferir.`, bind(`envolvidos.${i}.cpf`), [sec]);
    if (!x.cpf && !x.semDocumento) add(3, 'info', `${id}: CPF não informado (marque "sem documento conhecido" se for o caso).`, bind(`envolvidos.${i}.cpf`), [sec]);
    if (x.nascimento && alertaFormato('data', x.nascimento)) add(3, 'alerta', `${id}: data de nascimento a conferir.`, bind(`envolvidos.${i}.nascimento`), [sec]);
    if (x.algemado === 'sim' && !x.algemaJustificativas.length) add(3, 'falta', `${id}: algemado sem justificativa marcada.`, `[data-lista="envolvidos.${i}.algemaJustificativas"]`, [sec, `${x.uid}-algema`]);
    if (x.relato.texto && !avaliarCampoMulti(x.relato.texto, 'relato_texto', 'env').cabe) add(3, 'info', `${id}: relato individual excede o campo; o restante irá para folha de continuação.`, bind(`envolvidos.${i}.relato.texto`), [sec, `${x.uid}-relato`]);
  });
  e.veiculos.forEach((v, i) => {
    const id = `V-${v.numero}`; const sec = `vei-${v.uid}`;
    if (!e.envolvidos.some((x) => x.veiculoUid === v.uid)) add(4, 'info', `${id} sem envolvido vinculado: terá ficha própria, só com dados do veículo.`, `[data-vinculo-veiculo="${v.uid}"]`, [sec]);
    if (v.placa && alertaFormato('placa', v.placa)) add(4, 'alerta', `${id}: placa fora do padrão.`, bind(`veiculos.${i}.placa`), [sec]);
  });
  e.objetos.forEach((ob, i) => {
    if (!ob.participacao) add(4, 'falta', `Objeto ${ob.numero}: participação (apreendido, furtado...) não definida.`, bind(`objetos.${i}.participacao`));
    if (!ob.descricao) add(4, 'falta', `Objeto ${ob.numero}: descrição vazia.`, bind(`objetos.${i}.descricao`));
  });
  if (e.objetos.length > 6) add(4, 'info', `${e.objetos.length} objetos: o BO tem 6 linhas; os demais irão para a folha de continuação.`);
  if (!e.relato) add(5, 'falta', 'Relato policial do ocorrido (quadro 5) vazio.', bind('relato'));
  else if (!avaliarCampoMulti(e.relato, 'relato').cabe) add(5, 'info', 'O relato excede o campo do BO: o restante irá para a folha de continuação identificada (nada será cortado).', bind('relato'));
  for (const [k, rot] of SN_BO) if (!e.sn[k]) add(5, 'falta', `Sem resposta: ${rot}`, `[data-unico="sn.${k}"]`);
  if (e.sn.disparo === 'sim' && !e.disparoQuantidade) add(5, 'falta', 'Disparo de arma de fogo: quantidade não informada.', bind('disparoQuantidade'));
  if (e.outrasProvidencias && !avaliarLinhas(e.outrasProvidencias, ['outras_providencias_1', 'outras_providencias_2']).cabe) add(5, 'info', 'Outras providências excedem as 2 linhas: o restante irá para a folha de continuação.', bind('outrasProvidencias'));
  if (!e.equipe.length) add(6, 'falta', 'Nenhum integrante da EQUIPE cadastrado.', '[data-acao="add-policial"]');
  const q8 = e.equipe.filter((x) => x.noQuadro8);
  if (e.equipe.length && !q8.length) add(6, 'falta', 'Nenhum policial marcado para o quadro 8 (atendente).', bind('equipe.0.noQuadro8'));
  if (q8.length > 2) add(6, 'info', `${q8.length} atendentes: o quadro 8 tem 2 linhas; os demais irão para a folha de continuação, com espaço para assinatura.`, bind('equipe.2.noQuadro8'));
  e.equipe.forEach((x, i) => { if (!x.matricula) add(6, 'info', `Policial ${i + 1} (${x.nome || 'sem nome'}): matrícula não informada.`, bind(`equipe.${i}.matricula`)); });
  return p;
}
