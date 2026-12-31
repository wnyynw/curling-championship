#!/usr/bin/env python3
"""Assemble the single-file game: template + embedded Three.js + game code."""
import pathlib
root = pathlib.Path(__file__).resolve().parent.parent
three = pathlib.Path.home() / "workspace/.tools/libs/three.min.js"
html = (root / "src/template.html").read_text()
html = html.replace("/*__THREE_JS__*/", three.read_text())
html = html.replace("/*__GAME_JS__*/", (root / "main.ts").read_text())
(root / "index.html").write_text(html)
print("built index.html", len(html), "bytes")
