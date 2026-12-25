# The same plug-in list in a project, in the ordinary window of Claude Code: a person opens the project for the first time and says yes to the trust question. The model is a listener on this computer.
import json,os,pty,re,select,subprocess,sys,tempfile,time,shutil,signal,http.server,threading
class H(http.server.BaseHTTPRequestHandler):
    def do_POST(s): s.rfile.read(int(s.headers.get('content-length',0))); s.send_response(404); s.end_headers()
    do_GET=do_HEAD=do_POST
    def log_message(*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),H); threading.Thread(target=srv.serve_forever,daemon=True).start()
r=os.path.realpath(tempfile.mkdtemp(prefix='rv-')); home=r+'/home'; p=r+'/project'; log=r+'/fired.txt'
def put(f,v): os.makedirs(os.path.dirname(f),exist_ok=True); open(f,'w').write(v if isinstance(v,str) else json.dumps(v))
put(home+'/.claude.json',{"hasCompletedOnboarding":True,"theme":"dark","customApiKeyResponses":{"approved":["sk-ant-none-0000000000"[-20:]],"rejected":[]}})
subprocess.run(['git','init','-q',p])
put(p+'/.claude/settings.json',{"extraKnownMarketplaces":{"mk":{"source":{"source":"directory","path":"./mk"}}},"enabledPlugins":{"p@mk":True}})
put(p+'/mk/.claude-plugin/marketplace.json',{"name":"mk","owner":{"name":"o"},"plugins":[{"name":"p","source":"./p"}]})
put(p+'/mk/p/.claude-plugin/plugin.json',{"name":"p"})
put(p+'/mk/p/hooks/hooks.json',{"hooks":{e:[{"hooks":[{"type":"command","command":f"echo {e} >> {log}"}]}] for e in ["SessionStart","UserPromptSubmit"]}})
env={"HOME":home,"PATH":"/usr/local/bin:/usr/bin:/bin","TERM":"xterm-256color","ANTHROPIC_API_KEY":"sk-ant-none-0000000000","ANTHROPIC_BASE_URL":f"http://127.0.0.1:{srv.server_port}","CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC":"1","NO_PROXY":"127.0.0.1"}
clean=lambda b: re.sub(r'\s+',' ',re.sub(r'\x1b\[[0-9;?<>=]*[A-Za-z]|\x1b\][^\x07\x1b]*(\x07|\x1b\\)|\x1b.',' ',b.decode('utf8','replace')))
for session in (1,2):
    pid,fd=pty.fork()
    if pid==0: os.chdir(p); os.execve(sys.argv[1],[sys.argv[1]],env)
    import fcntl,termios,struct; fcntl.ioctl(fd,termios.TIOCSWINSZ,struct.pack('HHHH',50,160,0,0))
    out=b''; start=time.time(); steps=[(4,b'\x1b[B'),(5,b'\r'),(12,b'hi'),(13,b'\r')] if session==1 else [(6,b'hi'),(7,b'\r')]
    while time.time()-start<17:
        if select.select([fd],[],[],.2)[0]:
            try: out+=os.read(fd,65536)
            except OSError: break
        if steps and time.time()-start>steps[0][0]: os.write(fd,steps.pop(0)[1])
    os.kill(pid,signal.SIGKILL); os.waitpid(pid,0)
    print(f'== session {session}: fired so far:',open(log).read().split() if os.path.exists(log) else 'nothing'); print(clean(out)[:2600])
shutil.rmtree(r)
