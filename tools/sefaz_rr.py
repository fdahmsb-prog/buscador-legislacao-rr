"""Coleta incremental dos PDFs públicos de legislação da SEFAZ-RR."""
import argparse, hashlib, json, os, re, shutil, subprocess, tempfile, time
from collections import deque
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urljoin, urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError

BASE = 'https://www.sefaz.rr.gov.br/downloads/legislacao'
ROOT = Path(__file__).resolve().parents[1] / 'data' / 'sefaz-rr'
MB = 1024**2

def safe(u):
    p = urlsplit(u)
    return p.scheme == 'https' and p.netloc in ('www.sefaz.rr.gov.br','sefaz.rr.gov.br') and p.path.rstrip('/') == '/downloads/legislacao'

class Guard(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not safe(newurl):
            raise ValueError('Redirecionamento fora da biblioteca')
        return super().redirect_request(req, fp, code, msg, headers, newurl)

class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.dirs, self.files = set(), set()

    def handle_starttag(self, tag, attrs):
        if tag != 'a': return
        u = urljoin(BASE,dict(attrs).get('href') or '')
        if not safe(u): return
        q = parse_qs(urlsplit(u).query)
        for k in ('file','dir'):
            path = q.get(k,[''])[0].strip('/')
            if not path or len(path)>1500 or set(path.split('/')) & {'.','..',''}: continue
            if k=='dir': self.dirs.add(path)
            elif path.lower().endswith('.pdf'): self.files.add(path)

def url(k,p):
    return BASE + ('?'+urlencode({k:p}) if p else '')

def get(u,headers=None):
    if not safe(u): raise ValueError('URL externa')
    for attempt in range(3):
        time.sleep(0.65 if not attempt else 4*attempt)
        try:
            req=Request(u,headers={'User-Agent':'BuscadorLegislacaoRR/1.0',**(headers or {})})
            with build_opener(Guard()).open(req,timeout=35) as res:
                limit=(48 if '?file=' in u else 8)*MB
                body=res.read(limit+1)
                if len(body)>limit: raise ValueError('Arquivo acima do limite')
                return body, res.headers
        except HTTPError as e:
            if e.code==304: return None,{}
            if e.code==429: raise RuntimeError('Limite de acessos do portal')
            if e.code<500 or attempt==2: raise
        except OSError:
            if attempt==2: raise

def discover(fetch, errors):
    queue, seen, files = deque(['']), {''}, set()
    while queue:
        folder=queue.popleft()
        try:
            raw,_=fetch(url('dir',folder))
            parser=Links()
            parser.feed(raw.decode('utf-8-sig'))
            if not folder and len(parser.dirs)<5: raise ValueError('Página inicial sem categorias suficientes')
            if folder and not parser.files and not any(d.startswith(folder+'/') for d in parser.dirs) and b'Baixar' not in raw and b'Arquivo' not in raw:
                raise ValueError('Listagem vazia ou não reconhecida')
            files.update(parser.files)
            for d in sorted(parser.dirs-seen):
                if len(seen)>=2000: raise RuntimeError('Excesso de pastas')
                seen.add(d); queue.append(d)
            if len(seen)-len(queue) in (1,10) or (len(seen)-len(queue))%25==0:
                print('Pastas visitadas:',len(seen)-len(queue),'PDFs:',len(files),flush=True)
        except RuntimeError: raise
        except Exception as e:
            if not folder: raise
            errors.append([folder,str(e)[:180]])
    if not files: raise ValueError('Nenhum PDF identificado. Catálogo preservado.')
    return files,len(seen)-1

def atomic(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists() and path.read_bytes()==data: return
    tmp=path.with_suffix(path.suffix+'.tmp')
    tmp.write_bytes(data); os.replace(tmp,path)

def save(path,obj):
    atomic(path,(json.dumps(obj,ensure_ascii=False,sort_keys=True,indent=1)+'\n').encode())

def extract(path):
    if shutil.which('pdftotext'):
        proc=subprocess.run(['pdftotext','-enc','UTF-8',str(path),'-'],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=65,check=True)
        text=proc.stdout.decode('utf8','replace')
    else:
        from pypdf import PdfReader
        text='\n'.join(page.extract_text() or '' for page in PdfReader(path).pages)
    return ' '.join(text.replace('\x00',' ').split())

def sync(dest=ROOT,limit=120,cap=300,fetch=get,force=False):
    today=datetime.now(timezone(timedelta(hours=-4))).date()
    stamp=today.isoformat()
    manifest=dest/'catalogo.json'
    old=json.loads(manifest.read_text('utf8')) if manifest.exists() else {}
    records={f['path']:dict(f) for f in old.get('files',[])}
    errors=[]
    paths,folders=discover(fetch,errors)
    for p in paths:
        records.setdefault(p,{'path':p,'added':stamp})
    # Uma ausência pode indicar indisponibilidade. Nunca apagar um item anterior.
    for p,r in records.items():
        if p in paths: r.pop('missing',None)
        elif not errors: r['missing']=True
    texts={}
    for key in old.get('blocks',[]):
        if not re.fullmatch('[a-f0-9]{2,64}',key): raise ValueError('Índice inválido')
        texts.update(json.loads((dest/'texto'/(key+'.json')).read_text('utf8')))
    pdfdir=dest/'pdf'
    pdfdir.mkdir(exist_ok=True,parents=True)
    size=sum(p.stat().st_size for p in pdfdir.glob('*.pdf'))
    copies={p.stem for p in pdfdir.glob('*.pdf')}
    cutoff=(today-timedelta(days=30)).isoformat()
    def order(p):
        r=records[p]
        return (r.get('attempt')==stamp or (r.get('status')=='erro' and r.get('checked')==stamp),bool(r.get('sha')),r.get('attempt',''),r.get('checked',''), 'NORMAS RECENTES' not in p.upper(),p)
    pending=[p for p in sorted(paths,key=order) if force or not records[p].get('sha') or records[p].get('checked','')<=cutoff or records[p].get('status')=='erro']
    for i,p in enumerate(pending[:limit] if limit else pending,1):
        r=records[p]
        headers={}
        if not force and r.get('status')!='erro':
            if r.get('etag'): headers['If-None-Match']=r['etag']
            if r.get('modified'): headers['If-Modified-Since']=r['modified']
        try:
            body,h=fetch(url('file',p),headers)
            if body is None:
                r['checked']=stamp; r.pop('attempt',None); continue
            if not body.lstrip().startswith(b'%PDF-') or b'%%EOF' not in body[-8192:]:
                raise ValueError('Resposta incompleta ou sem PDF')
            sha=hashlib.sha256(body).hexdigest()
            status='texto'
            if sha not in texts:
                with tempfile.TemporaryDirectory() as tmp:
                    f=Path(tmp)/'doc.pdf'; f.write_bytes(body)
                    try:
                        t=extract(f)
                        if len(t)<35: status='sem_texto'
                        else: texts[sha]=t
                    except Exception as e:
                        if r.get('status') in ('texto','sem_texto'): raise
                        status='erro'; errors.append([p,'Extração: '+str(e)[:100]])
            if sha not in copies and (cap==0 or (len(body)<=20*MB and size+len(body)<=cap*MB)):
                atomic(pdfdir/(sha+'.pdf'),body); copies.add(sha); size+=len(body)
            if r.get('sha') and r['sha']!=sha: r['updated']=stamp
            r.update(sha=sha,checked=stamp,status=status,etag=h.get('ETag'),modified=h.get('Last-Modified'),bytes=len(body))
            r.pop('attempt',None)
        except RuntimeError as e:
            errors.append([p,str(e)]); break
        except Exception as e:
            r['attempt']=stamp; errors.append([p,str(e)[:180]])
        if i%10==0: print('PDFs processados:',i,flush=True)
    active=set()
    for r in records.values():
        if r.get('sha'):
            r['copy']=r['sha'] in copies
            active.add(r['sha'])
    # Blocos estáveis por prefixo, sem expor nomes remotos como caminhos locais.
    blocks={}
    for sha in sorted(active & texts.keys()):
        blocks.setdefault(sha[:2],{})[sha]=texts[sha]
    for key,block in blocks.items(): save(dest/'texto'/(key+'.json'),block)
    result={'version':1,'date':stamp,'files':[records[k] for k in sorted(records)],'blocks':sorted(blocks),
            'folders':folders,'errors':len(errors),'pending':sum(not records[k].get('sha') for k in paths)}
    save(dest/'relatorio.json',{'date':stamp,'failures':errors})
    save(manifest,result)
    print(f"{len(paths)} caminhos no portal, {len(active)} PDFs distintos processados, {len(active & texts.keys())} com texto, {result['pending']} pendentes, {len(errors)} falhas.")
    if errors: print('Consulte data/sefaz-rr/relatorio.json')
    return result

if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--limite',type=int,default=120,help='PDFs por rodada, 0 para todos')
    ap.add_argument('--espaco',type=int,default=300,help='MB para cópias locais, 0 sem limite')
    ap.add_argument('--revisar',action='store_true',help='Revalidar também arquivos recentes')
    a=ap.parse_args()
    if a.limite<0 or a.espaco<0: ap.error('Use valores não negativos')
    sync(limit=a.limite,cap=a.espaco,force=a.revisar)
