#!/usr/bin/env python3
"""Serve the interface for work in a browser: python3 scripts/serve.py [port]

Responses say no-store, because browsers otherwise keep some ES modules cached after an edit.
"""
import functools, http.server, os, sys

class NoStore(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
handler = functools.partial(NoStore, directory=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web'))
print(f'http://127.0.0.1:{port}/', flush=True)
http.server.ThreadingHTTPServer(('127.0.0.1', port), handler).serve_forever()
