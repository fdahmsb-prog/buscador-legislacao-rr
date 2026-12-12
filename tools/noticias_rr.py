from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree

PERIODOS = {'1d': 1, '7d': 7, '30d': 30, '1y': 365}


def ler_rss(url, inicio):
    pedido = Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urlopen(pedido, timeout=8) as resposta:
        xml = resposta.read(2_000_001)
    if len(xml) > 2_000_000:
        raise ValueError('RSS acima do limite')
    canal = ElementTree.fromstring(xml).find('channel')
    if canal is None:
        raise ValueError('RSS sem canal')
    itens = {}
    for entrada in canal.findall('item'):
        titulo = (entrada.findtext('title') or '').strip()
        link = (entrada.findtext('link') or '').strip()
        fonte = (entrada.findtext('source') or '').strip()
        try:
            data = parsedate_to_datetime(entrada.findtext('pubDate') or '')
            if data.tzinfo is None:
                data = data.replace(tzinfo=timezone.utc)
            destino = urlsplit(link)
        except ValueError:
            continue
        if data < inicio or not titulo or destino.scheme not in ('http', 'https') or not destino.hostname:
            continue
        if fonte:
            titulo = titulo.removesuffix(' - ' + fonte)
        itens.setdefault(titulo.casefold(), {
            'titulo': titulo, 'link': link, 'fonte': fonte,
            'data': data.astimezone(timezone.utc).isoformat()
        })
    return sorted(itens.values(), key=lambda item: item['data'], reverse=True)[:40]


def consultar(parametros):
    termo = parametros.get('q', ['reforma tributária'])[0].strip()[:200]
    periodo = parametros.get('p', ['7d'])[0]
    if periodo not in PERIODOS:
        periodo = '7d'
    agora = datetime.now(timezone.utc)
    inicio = agora - timedelta(days=PERIODOS[periodo])
    fontes = {
        'google': 'https://news.google.com/rss/search?' + urlencode({
            'q': f'{termo} when:{periodo}', 'hl': 'pt-BR', 'gl': 'BR', 'ceid': 'BR:pt-419'
        }),
        'bing': 'https://www.bing.com/news/search?' + urlencode({
            'q': termo, 'format': 'rss', 'setlang': 'pt-BR', 'cc': 'BR'
        })
    }
    resultado = None
    for origem, url in fontes.items():
        try:
            itens = ler_rss(url, inicio)
        except (OSError, ValueError, ElementTree.ParseError):
            continue
        if itens or resultado is None:
            resultado = {'q': termo, 'periodo': periodo, 'origem': origem,
                         'atualizado': agora.isoformat(), 'itens': itens}
        if itens:
            break
    if resultado is None:
        raise RuntimeError('Nenhuma fonte respondeu com RSS válido')
    return resultado
