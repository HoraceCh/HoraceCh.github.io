"""Compare URLs, all element IDs, original Mermaid code blocks, and full logical Pagefind records."""
import sys,gzip,json
from html.parser import HTMLParser
from pathlib import Path
class Scan(HTMLParser):
    def __init__(self):
        super().__init__();self.ids=[];self.codes=[];self.images=0;self.broken=0;self.collect=False
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if 'id' in a:self.ids.append(a['id'])
        if tag=='pre' and a.get('data-language')=='mermaid':self.collect=True;self.codes.append('')
        if 'data-diagram-image' in a:self.images+=1
        if 'dr-fallback' in a.get('class','').split():self.broken+=1
    def handle_endtag(self,tag):
        if tag=='pre':self.collect=False
    def handle_data(self,t):
        if self.collect:self.codes[-1]+=t
def extract(out):
    def records(p):
        v=gzip.decompress(p.read_bytes());return json.loads(v.removeprefix(b'pagefind_dcd'))
    pages={str(f.relative_to(out)):f for f in out.rglob('*.html')}
    pf={v['url']:v for v in (records(f) for f in (out/'pagefind/fragment').glob('*.pf_fragment'))}
    return pages,pf
def compare(base,candidate):
    b,bf=extract(base);c,cf=extract(candidate);assert b.keys()==c.keys(),'Route mismatch'
    stats=dict(pages=len(b),existingIds=0,originalSources=0,rendered=0,fallback=[],pagefindRecords=len(bf))
    for path in b:
        x,y=Scan(),Scan();x.feed(b[path].read_text());y.feed(c[path].read_text());assert x.ids==y.ids,(path,'id mismatch');assert x.codes==y.codes,(path,'source mismatch')
        stats['existingIds']+=len(x.ids);stats['originalSources']+=len(x.codes);stats['rendered']+=y.images;stats['fallback'] += [path]*y.broken
    assert bf==cf,[(p,[x for x in bf[p] if bf[p][x]!=cf.get(p,{}).get(x)]) for p in bf if bf[p]!=cf.get(p)]
    return stats
if __name__=='__main__':print(json.dumps(compare(Path(sys.argv[1]),Path(sys.argv[2])),indent=2))
