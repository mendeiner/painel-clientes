"""A fake SMTP server for the Phase 3 tests (never used in production). Nothing leaves this computer.

- STARTTLS with a throwaway self-signed certificate (made with Git's openssl) for the name "localhost".
- AUTH LOGIN; records whether TLS was already on when the password arrived.
- Modes: "ok", "recusar" (451 at RCPT TO: a temporary failure), "sem_tls" (doesn't offer STARTTLS).
"""
import base64
import email
import email.policy
import os
import shutil
import socketserver
import ssl
import subprocess
import threading


def openssl_exe():
    for c in (shutil.which("openssl"), r"C:\Program Files\Git\mingw64\bin\openssl.exe", r"C:\Program Files\Git\usr\bin\openssl.exe"):
        if c and os.path.isfile(c):
            return c
    raise RuntimeError("openssl não encontrado (vem com o Git para Windows)")


def make_cert(folder, name="localhost"):
    cert, key = os.path.join(folder, "smtp_cert.pem"), os.path.join(folder, "smtp_key.pem")
    subprocess.run([openssl_exe(), "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", f"/CN={name}",
                    "-addext", f"subjectAltName=DNS:{name}", "-keyout", key, "-out", cert],
                   check=True, capture_output=True)
    return cert, key


class FakeSMTP:
    def __init__(self, folder, user="painel@teste.invalid", password="senha-de-teste"):
        self.cert, self.key = make_cert(folder)
        self.user, self.password = user, password
        self.mode = "ok"
        self.messages = []      # [{"from", "to", "msg": email.message.Message, "tls_at_auth": bool}]
        self.auth_plain_seen = []
        self.lock = threading.Lock()
        outer = self

        class Handler(socketserver.StreamRequestHandler):
            def setup(self):
                super().setup()
                self.tls = False

            def send(self, line):
                self.wfile.write((line + "\r\n").encode())
                self.wfile.flush()

            def handle(self):
                self.send("220 fake.smtp ESMTP")
                authed, mail_from, rcpt, tls_at_auth = False, None, [], False
                while True:
                    raw = self.rfile.readline()
                    if not raw:
                        return
                    line = raw.decode("utf-8", "replace").rstrip("\r\n")
                    cmd = line.split(" ")[0].upper()
                    if cmd in ("EHLO", "HELO"):
                        caps = ["250-fake.smtp"]
                        if outer.mode != "sem_tls" and not self.tls:
                            caps.append("250-STARTTLS")
                        caps.append("250 AUTH LOGIN")
                        for c in caps:
                            self.send(c)
                    elif cmd == "STARTTLS" and outer.mode != "sem_tls":
                        self.send("220 vai")
                        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
                        ctx.load_cert_chain(outer.cert, outer.key)
                        self.connection = ctx.wrap_socket(self.connection, server_side=True)
                        self.rfile = self.connection.makefile("rb")
                        self.wfile = self.connection.makefile("wb")
                        self.tls = True
                    elif cmd == "AUTH":
                        self.send("334 VXNlcm5hbWU6")
                        u = base64.b64decode(self.rfile.readline().strip()).decode()
                        self.send("334 UGFzc3dvcmQ6")
                        p = base64.b64decode(self.rfile.readline().strip()).decode()
                        with outer.lock:
                            outer.auth_plain_seen.append(not self.tls)
                        if u == outer.user and p == outer.password:
                            authed, tls_at_auth = True, self.tls
                            self.send("235 ok")
                        else:
                            self.send("535 senha errada")
                    elif cmd == "MAIL":
                        if not authed:
                            self.send("530 autentique antes")
                            continue
                        mail_from = line.split(":", 1)[1].strip("<> ")
                        self.send("250 ok")
                    elif cmd == "RCPT":
                        if outer.mode == "recusar":
                            self.send("451 tente mais tarde")
                            continue
                        rcpt.append(line.split(":", 1)[1].strip("<> "))
                        self.send("250 ok")
                    elif cmd == "DATA":
                        self.send("354 manda")
                        data = []
                        while True:
                            l = self.rfile.readline()
                            if l in (b".\r\n", b".\n", b""):
                                break
                            data.append(l[1:] if l.startswith(b"..") else l)
                        msg = email.message_from_bytes(b"".join(data), policy=email.policy.default)
                        with outer.lock:
                            outer.messages.append({"from": mail_from, "to": rcpt, "msg": msg, "tls_at_auth": tls_at_auth})
                        self.send("250 aceito")
                    elif cmd == "QUIT":
                        self.send("221 tchau")
                        return
                    else:
                        self.send("502 ?")

        class Server(socketserver.ThreadingTCPServer):
            daemon_threads = True
            allow_reuse_address = True

            def handle_error(self, request, client_address):
                pass   # the "wrong certificate" test aborts the TLS handshake on purpose: not an error here

        self.server = Server(("127.0.0.1", 0), Handler)
        self.port = self.server.server_address[1]
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def take(self):
        with self.lock:
            out, self.messages = self.messages, []
        return out


def text_of(msg):
    """Subject (decoded) and the plain text body of a received message."""
    return str(msg["subject"]), msg.get_content()
