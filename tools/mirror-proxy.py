"""electron-builder 构件镜像代理：
- winCodeSign-2.6.0/winCodeSign-2.6.0.7z → 本地干净包（已剔除 darwin 软链目录，
  Windows 普通权限下 7-Zip 解包原包必失败，干净包可直接解）
- 其余路径 → 流式转发 https://npmmirror.com/mirrors/electron-builder-binaries/
一次性工具：python tools/mirror-proxy.py  （默认 127.0.0.1:8765）
"""
import http.server
import os
import socketserver
import urllib.request

BASE = os.path.dirname(os.path.abspath(__file__))
CLEAN = os.path.join(BASE, "wcs-clean", "winCodeSign-2.6.0.7z")
# 相对路径 → 本地文件（electron-builder 请求的 URL 形如 <mirror>/winCodeSign-2.6.0/winCodeSign-2.6.0.7z）
LOCAL = {"winCodeSign-2.6.0/winCodeSign-2.6.0.7z": CLEAN}
UPSTREAM = "https://npmmirror.com/mirrors/electron-builder-binaries/"


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):  # 静默，只打关键行
        print("[mirror-proxy]", self.path, flush=True)

    def do_GET(self):
        rel = self.path.lstrip("/")
        if rel in LOCAL:
            with open(LOCAL[rel], "rb") as f:
                data = f.read()
            self.send_response(200)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            print(f"  -> local {rel} ({len(data)} bytes)", flush=True)
            return
        # 其余转发上游
        url = UPSTREAM + rel
        try:
            with urllib.request.urlopen(url) as r:
                data = r.read()
            self.send_response(200)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            print(f"  -> upstream {rel} ({len(data)} bytes)", flush=True)
        except Exception as e:  # noqa: BLE001
            print(f"  -> upstream FAIL {rel}: {e}", flush=True)
            self.send_error(502, f"upstream error: {e}")


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8765"))
    with socketserver.TCPServer(("127.0.0.1", port), Handler) as httpd:
        print(f"mirror proxy on http://127.0.0.1:{port}", flush=True)
        httpd.serve_forever()
