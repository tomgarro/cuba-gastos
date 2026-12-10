#!/usr/bin/env python3
"""Genera index.html (un solo archivo) a partir de src/. No editar index.html a mano."""
import pathlib
r = pathlib.Path(__file__).parent
html = (r / "src/app.html").read_text()
html = html.replace("/*CORE*/", (r / "src/core.js").read_text())
import base64, json
imgs = {p.stem: "data:image/webp;base64," + base64.b64encode(p.read_bytes()).decode() for p in sorted((r / "assets/cuba").glob("*.webp"))}
html = html.replace("/*CUBAIMG*/", "var CUBA_IMG=" + json.dumps(imgs) + ";")
html = html.replace("/*CUBA*/", (r / "src/cuba.js").read_text())
import json
html = html.replace("__VERSION__", json.loads((r / "package.json").read_text())["version"])
html = html.replace("/*RESUMEN*/", (r / "src/resumen.js").read_text())
html = html.replace("/*COMPARTIR*/", (r / "src/compartir.js").read_text())
html = html.replace("/*PREGUNTAS*/", (r / "src/preguntas.js").read_text())
html = html.replace("/*AVISOS*/", (r / "src/avisos.js").read_text())
html = html.replace("/*PERSONAL*/", (r / "src/personal.js").read_text())
html = html.replace("/*IA*/", (r / "src/ia.js").read_text())
html = html.replace("/*SHEETS*/", (r / "src/sheets.js").read_text())
# Kit de Tom (mothership/kit): actualización silenciosa y aviso de errores, iguales en todas las apps
html = html.replace("/*TOMUPDATE*/", (r / "src/tom-update.js").read_text())
html = html.replace("/*TOMPUSH*/", (r / "src/tom-push-client.js").read_text())
(r / "index.html").write_text(html)
# app.json: la versión que miran los equipos para actualizarse solos (y la ficha para la suite). Siempre igual a package.json.
ver = json.loads((r / "package.json").read_text())["version"]
app = {"id": "cuba", "name": "Cuba", "version": ver, "url": "https://tomgarro.github.io/cuba-gastos/", "icon": "icons/icon-512.png",
       "accent": "#c47a35", "language": "es-AR", "push": {"topics": ["tom", "odi"]}, "devices": ["phone", "iphone", "pc", "tablet"],
       "repo": "tomgarro/cuba-gastos"}
(r / "app.json").write_text(json.dumps(app, ensure_ascii=False, indent=2) + "\n")
print("index.html:", len(html), "bytes")
