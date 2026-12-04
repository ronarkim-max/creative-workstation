class Par:
    def __init__(s, o): object.__setattr__(s,'_o',o); object.__setattr__(s,'_v',{})
    def __getattr__(s,k):
        v=s._v
        class P:
            def __init__(p): p.name=k
            @property
            def val(p): return v.get(k)
            @val.setter
            def val(p,x): v[k]=x
            def eval(p):
                x=v.get(k)
                return OPS.get(x) if k=='top' else x
        return P() if k in ('top','period','val') or True else None
    def __setattr__(s,k,x): s._v[k]=x
class Conn:
    def __init__(s,o): s.o=o
    def connect(s,src): s.o._in=[src]
    def disconnect(s): s.o._in=[]
class Op:
    def __init__(s,path,typ): s.path=path; s.name=path.split('/')[-1]; s.typ=typ; s._in=[]; s._st={}; s.par=Par(s); s.children=[]; OPS[path]=s
    @property
    def inputs(s): return [i for i in s._in if i.path in OPS]
    @property
    def inputConnectors(s): return [Conn(s)]
    def op(s,n): return OPS.get(s.path.rstrip('/')+'/'+n if s.path!='/' else '/'+n)
    def create(s,t,n):
        o=Op((s.path.rstrip('/') if s.path!='/' else '')+'/'+n,t); s.children.append(o); return o
    def parent(s): return OPS.get('/'.join(s.path.split('/')[:-1]) or '/')
    def store(s,k,v): s._st[k]=v
    def fetch(s,k,d=None,search=True): return s._st.get(k,d)
    def unstore(s,k): s._st.pop(k,None)
    def destroy(s):
        OPS.pop(s.path,None); p=s.parent()
        if p: p.children=[c for c in p.children if c is not s]
OPS={}
def op(p): return OPS.get(p) if isinstance(p,str) else p
