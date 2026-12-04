# -*- coding: utf-8 -*-
"""
Teste de ponta a ponta no navegador (Chromium headless via Playwright), com
o site servido numa SUBPASTA, como no GitHub Pages. Dados 100% fictícios.

Uso (desenvolvimento):
    pip install playwright pymupdf && python -m playwright install chromium
    python3 tests/e2e_navegador.py

Gera capturas e PDFs em saida-testes/ (fora do controle de versão).
"""
import os, sys, json, time, threading, functools, http.server, socketserver, tempfile, shutil, re
from playwright.sync_api import sync_playwright, expect

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SAIDA = os.path.join(RAIZ, 'saida-testes')
os.makedirs(SAIDA, exist_ok=True)
SUBPASTA = 'bo-pmma'

RELATORIO = """🚨 *35º BPM - 2º PELOTÃO* 🚨
*SERVIÇO DO DIA:* 14/11/2026
*CPU DO BPM:* Nome do CPU
*TÍTULO DA OCORRÊNCIA:* Furto de motocicleta
*EQUIPE:* RP
Cb Policial A
Cb Policial B
Sd Policial C
*B.O:* 001/2026
*DATA:* 13/11/2026
*HORA:* 23:00
*LOCAL:* Rua Exemplo, bairro Centro, Barão de Grajaú.
*COORDENADAS:* -6.7512, -43.0234
*PROCEDIMENTO ADOTADO:* BO INFORMATIVO
*Vítima:* Anastazio Exemplo da Silva, CPF 012.345.678-90, nasc. 01/02/1990
*Acusado:*
*HISTÓRICO:* Por volta das 23h, o senhor Anastácio Exemplo da Silva acionou a guarnição informando o furto de sua motocicleta Honda placa ABC1D23, cor preta.
"""

def servidor():
    base = tempfile.mkdtemp()
    os.symlink(RAIZ, os.path.join(base, SUBPASTA))
    class Silencioso(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Silencioso, directory=base)
    class S(socketserver.ThreadingMixIn, http.server.HTTPServer):
        daemon_threads = True
    srv = S(('127.0.0.1', 0), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, base

def e2e_permuta(b, url, checar):
    """Fluxo do módulo PERMUTA DE SERVIÇO (dados fictícios), tela de celular."""
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True,
                        has_touch=True, accept_downloads=True, locale='pt-BR')
    pg = ctx.new_page()
    console = []
    pg.on('console', lambda m: console.append(f'{m.type}: {m.text}'))
    pg.on('pageerror', lambda e: console.append(f'pageerror: {e}'))
    pg.on('dialog', lambda d: d.accept())
    pg.goto(url)
    prefs = {'unidade': 'U', 'municipio': 'Barão de Grajaú', 'uf': 'MA', 'integrantes': [
        {'posto': 'Sd PM', 'nome': 'Policial Ação Fictício', 'matricula': '0123/2015'},
        {'posto': 'Cb PM', 'nome': 'Policial Conceição Teste', 'matricula': ''}]}
    pg.evaluate("p => { localStorage.setItem('pmmabo.preferencias', JSON.stringify(p)); sessionStorage.setItem('pmmabo.ocorrencia', JSON.stringify({formato:1, ocorrencia:{numeroBo:'777/2026'}, local:{}})); }", prefs)
    pg.reload()
    pg.get_by_role('button', name=re.compile('Permuta de serviço')).click()
    pg.wait_for_selector('[data-bind="permuta:solicitante.nome"]')
    checar(pg.locator('input[data-bind*="autoriz" i], input[data-bind*="assinat" i], input[data-bind*="comandante" i]').count() == 0,
           'permuta: nenhum campo para autorização, comandante ou assinaturas')
    checar(pg.input_value('[data-bind="permuta:emissao.local"]') == 'Barão de Grajaú - MA', 'permuta: local de emissão inicial')
    pg.get_by_role('button', name='Gerar PDF').click()
    erro = pg.inner_text('#permuta-resultado')
    checar('não foi gerado' in erro and 'SOLICITANTE: informe o nome' in erro, 'permuta: mensagens claras para dados ausentes')
    pg.select_option('[data-permuta-cadastro="solicitante"]', '0')
    checar(pg.input_value('[data-bind="permuta:solicitante.numero"]') == '0123/2015', 'permuta: cadastro preenche nº funcional com zero à esquerda')
    pg.select_option('[data-permuta-cadastro="substituto"]', '1')
    checar(pg.input_value('[data-bind="permuta:substituto.numero"]') == '', 'permuta: nº funcional ausente no cadastro NÃO é inventado')
    checar(pg.input_value('[data-bind="permuta:substituto.nome"]') == 'Policial Conceição Teste', 'permuta: nome copiado do cadastro')
    pg.locator('[data-bind="permuta:substituto.numero"]').press_sequentially('04562019')
    checar(pg.input_value('[data-bind="permuta:substituto.numero"]') == '0456/2019', 'permuta: nº funcional digitado só com números ganha a barra (colocação/ano)')
    pg.fill('[data-bind="permuta:servico.data"]', '20112026')
    checar(pg.input_value('[data-bind="permuta:servico.data"]') == '20/11/2026', 'permuta: máscara de data')
    pg.fill('[data-bind="permuta:servico.inicio"]', '1900')
    pg.fill('[data-bind="permuta:servico.fim"]', '0700')
    checar('termina no dia seguinte (21/11/2026)' in pg.inner_text('#permuta-meianoite'), 'permuta: pergunta se termina no dia seguinte (sem tratar como erro definitivo)')
    pg.fill('[data-bind="permuta:emissao.data"]', '01012027')
    pg.get_by_role('button', name='Gerar PDF').click()
    checar('dia seguinte' in pg.inner_text('#permuta-resultado'), 'permuta: exige confirmação do término no dia seguinte')
    checar(pg.input_value('[data-bind="permuta:substituto.numero"]') == '0456/2019', 'permuta: dados preservados após erro')
    pg.locator('[data-bind="permuta:servico.terminaDiaSeguinte"]').check()
    # nome longo: aviso imediato e abreviação decidida pelo usuário
    pg.fill('[data-bind="permuta:substituto.nome"]', 'Policial Conceição Teste de Albuquerque Sobrinho')
    pg.wait_for_timeout(400)
    checar('não cabe' in pg.inner_text('#permuta-mensagens'), 'permuta: aviso de nome longo antes de gerar')
    pg.locator('summary', has_text='Identificação do substituto no corpo').click()
    pg.fill('[data-bind="permuta:substitutoTexto"]', 'Cb PM 0456/2019 Policial C. T. A. S.')
    pg.wait_for_timeout(400)
    checar('Dados completos' in pg.inner_text('#permuta-mensagens') or 'não cabe' not in pg.inner_text('#permuta-mensagens'), 'permuta: abreviação resolve o espaço')
    pg.get_by_role('button', name='Visualizar documento').click()
    pg.wait_for_selector('#permuta-resultado .resultado', timeout=30000)
    tem_visualizador = pg.evaluate('navigator.pdfViewerEnabled !== false')
    if tem_visualizador:
        checar(pg.locator('iframe.previa-pdf').get_attribute('src').startswith('blob:'), 'permuta: prévia do documento (blob local)')
    else:
        checar('não exibe PDF dentro da página' in pg.inner_text('#permuta-resultado'), 'permuta: sem visualizador embutido, orienta abrir em nova aba')
    # o Chromium de teste não tem visualizador de PDF; conferimos o que o botão abre
    pg.evaluate("() => { window.__abertos = []; window.open = (u) => { window.__abertos.push(String(u)); return null; }; }")
    pg.get_by_role('button', name='Abrir em nova aba').click()
    abertos = pg.evaluate('window.__abertos')
    n_abertos = len(abertos)
    checar(n_abertos == 1 and abertos[0].startswith('blob:'), f'permuta: “Abrir em nova aba” abre só o PDF gerado no aparelho ({n_abertos}x)')
    pg.screenshot(path=f'{SAIDA}/ui_permuta_previa.png', full_page=False)
    with pg.expect_download() as dl:
        pg.get_by_role('button', name='Baixar PDF').click()
    checar(dl.value.suggested_filename == 'Solicitacao_Permuta_2026-11-20.pdf', f'permuta: nome do arquivo ({dl.value.suggested_filename})')
    dl.value.save_as(os.path.join(SAIDA, 'e2e_Solicitacao_Permuta_2026-11-20.pdf'))
    checar(pg.url.rstrip('/') == url.rstrip('/'), 'permuta: URL sem dados')
    checar(not [m for m in console if re.search(r'Policial|0123/2015|0456/2019', m)], 'permuta: nada no console')
    # rascunho separado
    pg.locator('[data-acao-check="salvar-permuta"]').check()
    pg.wait_for_timeout(400)
    r = pg.evaluate("localStorage.getItem('pmmabo.permutaRascunho')") or ''
    checar('0456/2019' in r, 'permuta: rascunho salvo no aparelho quando ativado')
    pg.get_by_role('button', name='Limpar formulário').click()
    checar(pg.evaluate("localStorage.getItem('pmmabo.permutaRascunho')") is None and pg.evaluate("sessionStorage.getItem('pmmabo.permuta')") is None, 'permuta: limpar remove o rascunho da permuta')
    checar('Policial Ação' in (pg.evaluate("localStorage.getItem('pmmabo.preferencias')") or ''), 'permuta: limpar mantém cadastros/configurações')
    checar('777/2026' in (pg.evaluate("sessionStorage.getItem('pmmabo.ocorrencia')") or ''), 'permuta: limpar não afeta a ocorrência em andamento')
    checar(pg.input_value('[data-bind="permuta:solicitante.nome"]') == '', 'permuta: formulário vazio após limpar')
    # offline
    expect(pg.locator('#status-offline')).to_contain_text('Pronto para uso sem internet', timeout=20000)
    cache = pg.evaluate("""async () => { const out = []; for (const k of await caches.keys()) { const c = await caches.open(k); for (const r of await c.keys()) out.push(r.url); } return out; }""")
    checar(any(u.endswith('/templates/permuta.pdf') for u in cache), 'permuta: modelo em branco no cache offline')
    checar(not any('Solicitacao' in u or u.startswith('blob:') for u in cache), 'permuta: nenhum PDF preenchido no cache')
    ctx.set_offline(True)
    pg.reload(); pg.get_by_role('button', name=re.compile('Permuta de serviço')).click()
    for k, v in [('solicitante.posto', 'Sd PM'), ('solicitante.numero', '0123/2015'), ('solicitante.nome', 'Policial Ação Fictício'),
                 ('substituto.posto', 'Cb PM'), ('substituto.numero', '0456/2019'), ('substituto.nome', 'Policial Teste'),
                 ('servico.data', '21112026'), ('servico.inicio', '0700'), ('servico.fim', '1900')]:
        pg.fill(f'[data-bind="permuta:{k}"]', v)
    pg.get_by_role('button', name='Gerar PDF').click()
    pg.wait_for_selector('#permuta-resultado .resultado', timeout=30000)
    with pg.expect_download() as dl:
        pg.get_by_role('button', name='Baixar PDF').click()
    dl.value.save_as(os.path.join(SAIDA, 'e2e_offline_Solicitacao_Permuta_2026-11-21.pdf'))
    checar(dl.value.suggested_filename == 'Solicitacao_Permuta_2026-11-21.pdf', 'permuta: geração OFFLINE')
    ctx.set_offline(False)
    erros = [m for m in console if m.startswith(('error', 'pageerror'))]
    checar(not erros, f'permuta: sem erros no console {erros[:2]}')
    ctx.close()

def main():
    srv, base = servidor()
    url = f'http://127.0.0.1:{srv.server_address[1]}/{SUBPASTA}/'
    falhas = []
    def checar(cond, msg):
        print(('OK   ' if cond else 'FALHA'), msg)
        if not cond: falhas.append(msg)

    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get('PW_CHROME') or None)
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True,
                            has_touch=True, accept_downloads=True, locale='pt-BR')
        pg = ctx.new_page()
        console, requisicoes = [], []
        pg.on('console', lambda m: console.append(f'{m.type}: {m.text}'))
        pg.on('pageerror', lambda e: console.append(f'pageerror: {e}'))
        ctx.on('request', lambda r: requisicoes.append(r.url))
        pg.on('dialog', lambda d: d.accept())

        pg.goto(url)
        pg.get_by_role('button', name=re.compile('Criar BO pelo WhatsApp')).click()
        pg.fill('textarea[data-import]', RELATORIO)
        pg.get_by_role('button', name='Analisar relatório').click()
        pg.wait_for_selector('.item-rev')
        txt = pg.inner_text('main')
        checar('Nome divergente' in txt and 'Anastácio' in txt, 'revisão mostra nome divergente (Anastazio x Anastácio)')
        checar('Datas diferentes' in txt, 'revisão mostra datas diferentes (serviço x data)')
        checar('NÃO foi aplicada a FATO' in txt, 'pendência: data/hora não aplicada automaticamente')
        sug = pg.locator('.item-rev', has_text='Veículo mencionado no histórico')
        checar(sug.count() == 1 and not sug.locator('input').is_checked(), 'veículo do histórico é sugestão desmarcada')
        pg.screenshot(path=f'{SAIDA}/ui_revisao.png', full_page=True)
        pg.get_by_role('button', name='Aplicar selecionados e conferir').click()

        # etapa 1
        pg.wait_for_selector('.progresso')
        checar('Etapa 1 de 6' in pg.inner_text('.progresso'), 'indicador “Etapa 1 de 6” no lugar da faixa de etapas')
        checar('Somente nesta aba' in pg.inner_text('#status-rascunho'), 'estado do rascunho visível: somente nesta aba')
        checar(pg.input_value('[data-bind="ocorrencia.numeroBo"]') == '001/2026', 'nº BO aplicado')
        checar(pg.input_value('[data-bind="ocorrencia.datas.fato.data"]') == '', 'data do FATO continua vazia após importar')
        pg.get_by_role('button', name='Usar em FATO').click()
        checar(pg.input_value('[data-bind="ocorrencia.datas.fato.hora"]') == '23:00', 'usuário escolhe usar a hora informada no FATO')
        pg.locator('[data-bind="ocorrencia.datas.comunicacao.data"]').fill('13112026')
        checar(pg.input_value('[data-bind="ocorrencia.datas.comunicacao.data"]') == '13/11/2026', 'máscara de data')
        pg.locator('[data-bind="ocorrencia.datas.comunicacao.hora"]').fill('2305')
        pg.get_by_role('button', name='Comunicação de ocorrência policial').click()
        # naturezas: começa com 1 campo e cresce sob demanda, até o limite do modelo
        naturezas = '[data-bind^="ocorrencia.fatos."][data-bind$=".descricao"]'
        checar(pg.locator(naturezas).count() == 1, 'etapa 1 mostra inicialmente um campo “Natureza do fato”')
        pg.get_by_role('button', name='+ Adicionar outra natureza').click()
        pg.fill('[data-bind="ocorrencia.fatos.1.descricao"]', 'Receptação (fictício)')
        pg.locator('[data-lista="ocorrencia.fatos.1.envolvidos"]').first.click()
        checar(pg.locator('[data-lista="ocorrencia.fatos.1.envolvidos"]').first.get_attribute('aria-pressed') == 'true', 'natureza 2 vinculada ao E-1')
        pg.screenshot(path=f'{SAIDA}/ui_etapa1.png', full_page=True)

        # etapa 2
        pg.click('#btn-proxima')
        checar(pg.input_value('[data-bind="local.logradouro"]') == 'Rua Exemplo', 'logradouro importado')
        checar(pg.input_value('[data-bind="local.bairro"]') == 'Centro', 'bairro importado')
        pg.get_by_role('button', name='Via pública').click()
        pg.locator('summary', has_text='Iluminação artificial').click()
        pg.get_by_role('button', name='Sim - pouca visibilidade').click()
        pg.get_by_role('button', name='Sim - boa visibilidade').click()
        checar(pg.get_by_role('button', name='Sim - pouca visibilidade').get_attribute('aria-pressed') == 'false', 'grupo de escolha única troca a marcação')

        # etapa 3: envolvidos
        pg.click('#btn-proxima')
        checar(pg.locator('details.registro').count() == 1, 'vítima importada como E-1')
        pg.locator('details.registro summary').first.click()
        checar(pg.input_value('[data-bind="envolvidos.0.cpf"]') == '012.345.678-90', 'CPF com zero inicial preservado')
        checar(pg.input_value('[data-bind="envolvidos.0.res.logradouro"]') == '', 'endereço da ocorrência NÃO copiado para a vítima')
        checar(pg.input_value('[data-bind="envolvidos.0.nome"]') == 'Anastazio Exemplo da Silva', 'nome não corrigido silenciosamente')
        pg.get_by_role('button', name='+ Adicionar envolvido').click()
        pg.fill('[data-bind="envolvidos.1.nome"]', 'Pessoa Sem Documento Ação')
        pg.locator('details.registro').nth(1).get_by_role('button', name='A apurar').click()
        pg.locator('[data-bind="envolvidos.1.semDocumento"]').check()
        pg.fill('[data-bind="envolvidos.1.cpf"]', '123')
        checar('incompleto' in pg.inner_text('[data-alerta-de="envolvidos.1.cpf"]'), 'alerta de CPF não bloqueia')
        pg.fill('[data-bind="envolvidos.1.cpf"]', '')
        pg.screenshot(path=f'{SAIDA}/ui_etapa3.png', full_page=False)

        # etapa 4: veículos/objetos
        pg.click('#btn-proxima')
        pg.get_by_role('button', name='+ Adicionar veículo').click()
        pg.fill('[data-bind="veiculos.0.placa"]', 'abc-1d23')
        checar(pg.input_value('[data-bind="veiculos.0.placa"]') == 'ABC1D23', 'máscara de placa')
        pg.fill('[data-bind="veiculos.0.marcaModelo"]', 'Honda / Modelo Fictício')
        pg.locator('[data-vinculo-veiculo]').first.click()
        checar('E-1' in pg.inner_text('details.registro >> nth=0'), 'vínculo explícito E-1 ↔ V-1')
        pg.get_by_role('button', name='+ Adicionar veículo').click()
        pg.fill('[data-bind="veiculos.1.placa"]', 'XYZ9876')
        pg.get_by_role('button', name='+ Adicionar objeto').click()
        pg.select_option('[data-bind="objetos.0.participacao"]', '2')
        pg.fill('[data-bind="objetos.0.descricao"]', 'Capacete preto')
        pg.fill('[data-bind="objetos.0.quantidade"]', '1')

        # etapa 5: histórico
        pg.click('#btn-proxima')
        checar(pg.locator('[data-acao="trocar-equipe"]').count() == 1, 'sugestão de trocar guarnição por EQUIPE (não automática)')
        rel = pg.input_value('[data-bind="relato"]')
        checar('guarnição' in rel, 'histórico importado não foi alterado silenciosamente')
        pg.get_by_role('button', name='Substituir por “EQUIPE”').click()
        try:
            expect(pg.locator('[data-bind="relato"]')).to_have_value(re.compile('acionou a EQUIPE'), timeout=5000); ok = True
        except Exception: ok = False
        checar(ok, 'substituição aplicada após confirmação')
        longo = ('Texto fictício de histórico longo com acentuação: ação, coração, órgão, você. ' * 70).strip()
        pg.fill('[data-bind="relato"]', longo)
        checar('excede o campo' in pg.inner_text('[data-contador-de="relato"]'), 'contador indica excesso do campo')
        pg.locator('.pergunta', has_text='Fotografado?').get_by_role('button', name='NÃO').click()

        # etapa 6
        pg.click('#btn-proxima')
        checar(pg.inner_text('#btn-proxima') == 'Gerar BO' and 'Voltar' in pg.inner_text('#btn-anterior'), 'última etapa: rodapé com “Voltar” e “Gerar BO”')
        checar('PDF editável' in pg.inner_text('#rodape-formato'), 'formato selecionado visível no rodapé')
        pend = pg.inner_text('#app')
        checar('Sem resposta: A Polícia Civil foi acionada?' in pend, 'pergunta SIM/NÃO sem resposta fica pendente (sem “NÃO” automático)')
        checar(pg.locator('[data-bind^="equipe."][data-bind$=".nome"]').count() == 3, 'EQUIPE importada (3 integrantes)')
        pg.screenshot(path=f'{SAIDA}/ui_etapa6.png', full_page=True)
        checar(pg.locator('.grupo-pend').count() >= 2, 'pendências agrupadas por seção')
        pg.locator('.grupo-pend', has_text='Histórico e providências').get_by_role('button', name='Corrigir').first.click()
        checar('Etapa 5 de 6' in pg.inner_text('.progresso'), '“Corrigir” leva à etapa do campo')
        pg.click('[data-acao="ver-etapas"]'); pg.click('[data-etapa="6"]')
        checar(pg.locator('.botao-gerar').count() == 4 and pg.locator('[data-gerar="fichas"]').is_visible(), 'botões de geração visíveis (BO, envolvidos/veículos, tudo, relatório do WhatsApp)')
        checar('E-1' in pg.inner_text('[data-gerar="fichas"]'), 'botão de fichas mostra quais fichas sairão')
        pg.get_by_role('button', name=re.compile('Gerar relatório do WhatsApp')).click()
        rel_zap = pg.input_value('#texto-relatorio')
        checar('*B.O:* 001/2026' in rel_zap and '*HISTÓRICO:*' in rel_zap and '*EQUIPE:*' in rel_zap, 'relatório do WhatsApp gerado no padrão do grupo')
        checar(pg.get_by_role('button', name='Copiar texto').count() == 1, 'relatório: botão “Copiar texto”')
        pg.screenshot(path=f'{SAIDA}/ui_relatorio_whatsapp.png', full_page=True)
        for tipo, nome_btn in [('conjunto', 'Gerar tudo'), ('bo', None)]:
            if nome_btn: pg.get_by_role('button', name=re.compile(nome_btn)).click()
            else: pg.click('#btn-proxima')
            pg.wait_for_selector('.resultado', timeout=30000)
            with pg.expect_download() as dl:
                pg.get_by_role('button', name='Baixar PDF').click()
            d = dl.value
            destino = os.path.join(SAIDA, f'e2e_{d.suggested_filename}')
            d.save_as(destino)
            checar(d.suggested_filename == ('OCORRENCIA_001-2026.pdf' if tipo == 'conjunto' else 'BO_001-2026.pdf'), f'nome do download: {d.suggested_filename}')
        res = pg.inner_text('.resultado')
        checar('continuação' in res.lower(), 'resultado informa folha de continuação')
        pg.get_by_role('button', name='Cópia final para impressão').click()
        checar('impressão' in pg.inner_text('#rodape-formato'), 'rodapé acompanha o formato escolhido')
        pg.get_by_role('button', name=re.compile('Gerar tudo')).click()
        pg.wait_for_selector('.resultado >> text=_impressao.pdf', timeout=30000)
        with pg.expect_download() as dl:
            pg.get_by_role('button', name='Baixar PDF').click()
        dl.value.save_as(os.path.join(SAIDA, f'e2e_{dl.value.suggested_filename}'))
        checar(dl.value.suggested_filename == 'OCORRENCIA_001-2026_impressao.pdf', 'download da cópia para impressão')

        # privacidade: URL e rede
        checar(pg.url.rstrip('/') == url.rstrip('/'), 'URL nunca contém dados')
        externas = [u for u in requisicoes if not u.startswith(url.split(f'/{SUBPASTA}/')[0]) and not u.startswith('blob:') and not u.startswith('data:')]
        checar(not externas, f'nenhuma requisição externa ({externas[:3]})')
        sensiveis = [m for m in console if re.search(r'Anast|012\.345|ABC1D23|Exemplo', m)]
        checar(not sensiveis, 'nenhum dado pessoal no console')

        # rascunho no aparelho
        pg.click('[data-acao="ver-rascunho"]')
        pg.locator('[data-acao-check="salvar-aparelho"]').check()
        checar('Salvo neste aparelho' in pg.inner_text('#status-rascunho'), 'estado do rascunho muda para “Salvo neste aparelho”')
        pg.wait_for_timeout(500)
        ls = pg.evaluate("localStorage.getItem('pmmabo.rascunho')")
        checar(ls and '012.345.678-90' in ls, 'rascunho salvo no aparelho quando ativado')
        pg2 = ctx.new_page()
        pg2.goto(url)
        cont = pg2.get_by_role('button', name=re.compile('Continuar BO'))
        checar(cont.count() == 1 and '001/2026' in cont.inner_text(), 'outra aba oferece “Continuar BO” com o número do boletim')
        checar(pg2.locator('#btn-inicio').is_hidden(), 'tela inicial sem botão “Início”')
        cont.click()
        checar(pg2.input_value('[data-bind="ocorrencia.numeroBo"]') == '001/2026', 'rascunho retomado')
        pg2.close()

        # exportar/importar JSON
        with pg.expect_download() as dl:
            pg.get_by_role('button', name='Exportar rascunho (JSON)').click()
        jpath = os.path.join(SAIDA, 'rascunho_teste.json'); dl.value.save_as(jpath)
        dados = json.load(open(jpath, encoding='utf-8'))
        checar(dados['tipo'] == 'pmma-bo-rascunho' and dados['formato'] == 1, 'JSON com tipo e versão do formato')
        # reabrir rascunho com duas naturezas em outra janela
        ctx3 = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        pg3 = ctx3.new_page(); pg3.goto(url)
        pg3.locator('input[data-arquivo="json"]').set_input_files(jpath)
        pg3.wait_for_selector('.progresso')
        checar(pg3.locator(naturezas).count() == 2 and pg3.input_value('[data-bind="ocorrencia.fatos.1.descricao"]') == 'Receptação (fictício)', 'rascunho reaberto mostra as 2 naturezas')
        checar(pg3.locator('[data-lista="ocorrencia.fatos.1.envolvidos"]').first.get_attribute('aria-pressed') == 'true', 'vínculo da natureza 2 com o envolvido preservado')
        ctx3.close()

        # offline
        pg.goto(url)
        expect(pg.locator('#status-offline')).to_contain_text('Pronto para uso sem internet', timeout=20000)
        caches = pg.evaluate("""async () => { const out = []; for (const k of await caches.keys()) { const c = await caches.open(k); for (const r of await c.keys()) out.push(r.url); } return out; }""")
        checar(all(('/' + SUBPASTA + '/') in u for u in caches) and not any(u.startswith('blob:') for u in caches), f'cache contém só arquivos do app ({len(caches)} itens)')
        checar(not any(re.search(r'\.json$', u) and 'rascunho' in u for u in caches), 'nenhum rascunho no cache')
        ctx.set_offline(True)
        pg.reload()
        pg.wait_for_selector('.acao-card')
        pg.get_by_role('button', name=re.compile('Continuar BO')).click()
        pg.click('[data-acao="ver-etapas"]'); pg.click('[data-etapa="6"]')
        pg.get_by_role('button', name=re.compile('Gerar envolvidos e veículos')).click()
        pg.wait_for_selector('.resultado >> text=FICHAS_001-2026', timeout=30000)
        with pg.expect_download() as dl:
            pg.get_by_role('button', name='Baixar PDF').click()
        dl.value.save_as(os.path.join(SAIDA, f'e2e_offline_{dl.value.suggested_filename}'))
        checar(True, 'geração de PDF funcionando OFFLINE')
        ctx.set_offline(False)

        # apagar mantém preferências
        pg.evaluate("localStorage.setItem('pmmabo.preferencias', JSON.stringify({unidade:'Unidade teste', integrantes:[]}))")
        pg.click('[data-acao="ver-rascunho"]')
        pg.get_by_role('button', name='Apagar dados da ocorrência').click()
        checar(pg.evaluate("sessionStorage.getItem('pmmabo.ocorrencia')") is None and pg.evaluate("localStorage.getItem('pmmabo.rascunho')") is None, 'apagar remove ocorrência e rascunho')
        checar('Unidade teste' in (pg.evaluate("localStorage.getItem('pmmabo.preferencias')") or ''), 'apagar mantém preferências da unidade')

        # computador (tela larga)
        ctx2 = b.new_context(viewport={'width': 1280, 'height': 900})
        pc = ctx2.new_page(); pc.goto(url)
        pc.screenshot(path=f'{SAIDA}/ui_computador_inicio.png')
        pc.get_by_role('button', name=re.compile('Preencher BO manualmente')).click()
        pc.screenshot(path=f'{SAIDA}/ui_computador_etapa1.png')
        # tema: escolha lembrada entre recargas
        checar(pc.evaluate("document.documentElement.dataset.tema") == 'escuro', 'tema escuro por padrão')
        pc.click('#btn-config'); pc.click('.escolha-tema [data-tema="claro"]')
        pc.reload()
        checar(pc.evaluate("document.documentElement.dataset.tema") == 'claro', 'tema claro lembrado após recarregar')
        pc.emulate_media(color_scheme='dark'); pc.click('#btn-config'); pc.click('.escolha-tema [data-tema="sistema"]')
        checar(pc.evaluate("document.documentElement.dataset.tema") == 'escuro', '“Sistema” segue o aparelho (escuro)')
        pc.emulate_media(color_scheme='light'); pc.wait_for_timeout(200)
        checar(pc.evaluate("document.documentElement.dataset.tema") == 'claro', '“Sistema” segue o aparelho (claro)')
        pc.screenshot(path=f'{SAIDA}/ui_computador_config_claro.png')
        ctx2.close()
        erros = [m for m in console if m.startswith(('error', 'pageerror'))]
        checar(not erros, f'sem erros no console {erros[:3]}')
        e2e_permuta(b, url, checar)
        b.close()
    srv.shutdown(); shutil.rmtree(base, ignore_errors=True)
    print(f'\n{len(falhas)} falha(s)')
    sys.exit(1 if falhas else 0)

if __name__ == '__main__':
    main()
