import tempfile,unittest,sys
from pathlib import Path
from urllib.parse import parse_qs,urlsplit
from unittest.mock import patch
import sefaz_rr as s

class Robot(unittest.TestCase):
    def test_tree(self):
        with tempfile.TemporaryDirectory() as tmp:
            dest=Path(tmp)
            def fake(u,h=None):
                q=parse_qs(urlsplit(u).query)
                if 'file' in q:
                    if 'falha' in u:return b'<html>erro</html>',{}
                    return b'%PDF-1.4\nconteudo teste\n%%EOF',{}
                folders=''.join(f'<a href="?dir={i}">Pasta</a>' for i in range(5))
                if not q:return folders.encode(),{}
                if q['dir']==['0']:return (folders+'<a href="?dir=0%2Fano">ano</a>').encode(),{}
                return (folders+'<a href="?file='+q['dir'][0]+'%2Flei+%C3%A7.pdf">PDF</a><a href="https://exemplo.com/?file=a.pdf"></a><a href="?file=falha.pdf"></a><a href="?file=arquivo.doc"></a>').encode(),{}
            with patch.object(s,'extract',return_value='Texto de legislação estadual de teste com mais de 35 caracteres'):
                a=s.sync(dest,fetch=fake)
                self.assertEqual((len(a['files']),a['pending'],a['folders']),(6,1,6))
                self.assertEqual(len(list((dest/'pdf').glob('*.pdf'))),1)
                self.assertEqual(len(a['blocks']),1)
                self.assertTrue(any(r['path']=='0/ano/lei ç.pdf' for r in a['files']))
                b=s.sync(dest,fetch=fake)
                self.assertEqual(a,b)
                before=(dest/'catalogo.json').read_bytes()
                with self.assertRaises(ValueError): s.sync(dest,fetch=lambda u:(b'<html>bloqueado</html>',{}))
                self.assertEqual(before,(dest/'catalogo.json').read_bytes())
                with patch.object(s,'discover',return_value=({'0/ano/lei ç.pdf'},1)):
                    c=s.sync(dest,fetch=lambda u,h:(None,{}),force=True)
                    self.assertEqual(len(c['files']),6)
                    self.assertEqual(sum(bool(x.get('missing')) for x in c['files']),5)
    def test_url(self):
        self.assertFalse(s.safe('https://www.sefaz.rr.gov.br.evil.com/downloads/legislacao'))
        self.assertFalse(s.safe('https://www.sefaz.rr.gov.br/downloads/outro'))
        self.assertTrue(s.safe(s.url('dir','PMPF - CERVEJA')))
if __name__=='__main__': unittest.main()
