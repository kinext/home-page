from collections import deque
from contextlib import closing
from datetime import timedelta
from hmac import compare_digest
import json
import os
from pathlib import Path
from secrets import token_hex, token_urlsafe
import sqlite3
from threading import Lock
from time import monotonic
from urllib.parse import urlsplit

from flask import Flask, abort, flash, jsonify, redirect, render_template, request, send_from_directory, session, url_for
from jinja2 import DictLoader
from waitress import serve

ROOT = Path(__file__).resolve().parent
PUBLIC_FILES = {
    "index.html", "home.css", "launcher.js", "dashboard-config.js",
    "mountain.jpg", "pages.css", "deployments.js",
}
SERVICES = {
    "nas": "NAS", "jellyfin": "Jellyfin", "radarr": "Radarr", "sonarr": "Sonarr",
    "qbittorrent": "qBittorrent", "jellyseerr": "Jellyseerr", "prowlarr": "Prowlarr",
    "stalwart": "Stalwart",
}
MAX_DEPLOYMENTS = 40
DEFAULT_STATE = {"version": 0, "title": "Deployments", "description": "", "links": {}, "deployments": []}
BASE_TEMPLATE = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{ title }} · My Homelab</title><link rel="stylesheet" href="/pages.css"></head>
<body><main class="page {{ page_class }}">
<a class="back" href="/">← My Homelab</a>
<header class="page-header"><h1>{{ title }}</h1></header>
{% for category, message in get_flashed_messages(with_categories=true) %}
<p class="{{ category }}" role="status">{{ message }}</p>
{% endfor %}
{% block content %}{% endblock %}
</main></body></html>"""
LOGIN_TEMPLATE = """{% extends "base.html" %}{% block content %}
<form class="login-form" method="post" action="{{ url_for('login') }}">
  <input type="hidden" name="csrf" value="{{ csrf }}">
  <label>Username <input name="username" autocomplete="username" required maxlength="128"></label>
  <label>Password <input type="password" name="password" autocomplete="current-password" required maxlength="512"></label>
  <button type="submit">Sign in</button>
</form>
{% endblock %}"""
EDITOR_TEMPLATE = """{% extends "base.html" %}{% block content %}
<form class="logout" method="post" action="{{ url_for('logout') }}">
  <input type="hidden" name="csrf" value="{{ csrf }}"><button type="submit">Sign out</button>
</form>
<form class="editor" method="post" action="{{ url_for('admin') }}">
  <input type="hidden" name="csrf" value="{{ csrf }}">
  <input type="hidden" name="version" value="{{ state.version }}">
  <fieldset>
    <legend>Deployments page</legend>
    <label>Page title <input name="title" required maxlength="100" value="{{ state.title }}"></label>
    <label>Page description <textarea name="description" rows="3" maxlength="1200">{{ state.description }}</textarea></label>
  </fieldset>
  {% for item in entries %}
  {% set row = loop.index0 %}
  <fieldset>
    <legend>{{ item.name or 'New deployment' }}</legend>
    <label>Name <input name="name_{{ row }}" maxlength="100" value="{{ item.name }}"></label>
    <label>URL <input type="url" name="url_{{ row }}" maxlength="2048" value="{{ item.url }}"></label>
    <label>Description <textarea name="description_{{ row }}" rows="2" maxlength="500">{{ item.description }}</textarea></label>
    {% if item.name %}<label class="checkbox"><input type="checkbox" name="remove_{{ row }}"> Remove this deployment</label>{% endif %}
  </fieldset>
  {% endfor %}
  <fieldset>
    <legend>Launcher links</legend>
    <p class="editor-hint">Leave a field blank to use its default ksjves.com path.</p>
    {% for key, label in services.items() %}
    <label>{{ label }} <input type="url" name="link_{{ key }}" maxlength="2048"
      placeholder="https://ksjves.com/{{ key }}" value="{{ state.links.get(key, '') }}"></label>
    {% endfor %}
  </fieldset>
  <button type="submit">Save changes</button>
</form>
{% endblock %}"""


class DashboardStore:
    def __init__(self, data_dir):
        data_dir.mkdir(parents=True, exist_ok=True)
        self.database = data_dir / "dashboard.sqlite3"
        with closing(self.connect()) as db, db:
            db.execute("CREATE TABLE IF NOT EXISTS dashboard (id INTEGER PRIMARY KEY, state TEXT NOT NULL)")
            db.execute("INSERT OR IGNORE INTO dashboard VALUES (1, ?)", (json.dumps(DEFAULT_STATE),))

    def connect(self):
        return sqlite3.connect(self.database)

    def read(self):
        with closing(self.connect()) as db:
            return json.loads(db.execute("SELECT state FROM dashboard WHERE id = 1").fetchone()[0])

    def save(self, version, state):
        with closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            current = json.loads(db.execute("SELECT state FROM dashboard WHERE id = 1").fetchone()[0])
            if current["version"] != version:
                return False
            db.execute("UPDATE dashboard SET state = ? WHERE id = 1",
                       (json.dumps({**state, "version": version + 1}),))
            return True


def url_field(value):
    if not value:
        return ""
    if len(value) <= 2048 and not any(char.isspace() for char in value):
        try:
            url = urlsplit(value)
            if url.scheme in {"http", "https"} and url.hostname and url.username is None and url.password is None:
                return value
        except ValueError:
            pass
    raise ValueError("Enter a full HTTP or HTTPS URL without login credentials.")


def editor_state(form):
    def field(key, limit):
        value = form.get(key, "").strip()
        if len(value) > limit:
            raise ValueError(f"Keep text within its field length limit of {limit} characters.")
        return value

    title = field("title", 100)
    if not title:
        raise ValueError("Enter a page title.")
    links = {}
    for key in SERVICES:
        value = url_field(form.get(f"link_{key}", "").strip())
        if value:
            links[key] = value
    items = []
    for row in range(MAX_DEPLOYMENTS):
        if form.get(f"remove_{row}"):
            continue
        name = field(f"name_{row}", 100)
        description = field(f"description_{row}", 500)
        url = url_field(form.get(f"url_{row}", "").strip())
        if not (name or description or url):
            continue
        if not name:
            raise ValueError("Enter a name for each deployment.")
        items.append({"name": name, "url": url, "description": description})
    return {"title": title, "description": field("description", 1200), "links": links, "deployments": items}


def create_app():
    app = Flask(__name__, static_folder=None)
    app.jinja_loader = DictLoader({"base.html": BASE_TEMPLATE, "login.html": LOGIN_TEMPLATE, "editor.html": EDITOR_TEMPLATE})
    app.config.update(
        SECRET_KEY=token_hex(32), SESSION_COOKIE_NAME="__Host-homelab_admin",
        SESSION_COOKIE_SECURE=True, SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax",
        PERMANENT_SESSION_LIFETIME=timedelta(hours=8), MAX_CONTENT_LENGTH=512 * 1024,
    )
    store = DashboardStore(Path(os.environ.get("HOMELAB_DATA_DIR", ROOT / ".homelab-data")))
    username = os.environ.get("HOMELAB_ADMIN_USER", "")
    password = os.environ.get("HOMELAB_ADMIN_PASSWORD", "")
    admin_enabled = bool(username and password)
    failures = deque()
    attempt_lock = Lock()

    def csrf_token():
        if "csrf" not in session:
            session["csrf"] = token_urlsafe(32)
        return session["csrf"]

    def require_csrf():
        expected = session.get("csrf")
        submitted = request.form.get("csrf", "")
        if not expected or not compare_digest(expected.encode(), submitted.encode()):
            abort(403)

    def admin_access():
        if not admin_enabled:
            abort(404)
        return session.get("admin") is True

    def editor(state, status=200):
        blank_rows = min(3, MAX_DEPLOYMENTS - len(state["deployments"]))
        entries = state["deployments"] + [{"name": "", "description": "", "url": ""}] * blank_rows
        return render_template("editor.html", title="Dashboard admin", page_class="page--admin",
                               csrf=csrf_token(), state=state, entries=entries, services=SERVICES), status

    @app.after_request
    def response_headers(response):
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "same-origin"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; script-src 'self'; style-src 'self'; "
            "img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; "
            "base-uri 'none'; form-action 'self'"
        )
        if request.path.startswith("/admin") or request.path == "/api/public":
            response.headers["Cache-Control"] = "no-store"
        elif response.mimetype in {"text/html", "text/css", "text/javascript", "application/javascript"}:
            response.headers["Cache-Control"] = "no-store"
        if request.path == "/api/public":
            response.headers["Access-Control-Allow-Origin"] = "https://kinext.github.io"
        return response

    @app.get("/")
    def home():
        return send_from_directory(ROOT, "index.html")

    @app.get("/<asset>")
    def public_asset(asset):
        if asset not in PUBLIC_FILES:
            abort(404)
        return send_from_directory(ROOT, asset)

    @app.get("/deployments/")
    @app.get("/deployments")
    @app.get("/deployments/index.html")
    def deployments():
        return send_from_directory(ROOT / "deployments", "index.html")

    @app.get("/api/public")
    def public_configuration():
        state = store.read()
        state.pop("version")
        return jsonify(state)

    @app.route("/admin/login", methods=["GET", "POST"])
    def login():
        if admin_access():
            return redirect(url_for("admin"), code=303)
        status = 200
        if request.method == "POST":
            require_csrf()
            name_ok = compare_digest(username.encode(), request.form.get("username", "").encode())
            password_ok = compare_digest(password.encode(), request.form.get("password", "").encode())
            with attempt_lock:
                now = monotonic()
                while failures and failures[0] <= now - 60:
                    failures.popleft()
                if len(failures) >= 12:
                    flash("Too many attempts. Try again in a minute.", "error")
                    status = 429
                elif name_ok and password_ok:
                    session.clear()
                    session.permanent = True
                    session["admin"] = True
                    return redirect(url_for("admin"), code=303)
                else:
                    failures.append(now)
                    flash("The username or password was incorrect.", "error")
                    status = 401
        return render_template("login.html", title="Admin sign-in", page_class="page--login", csrf=csrf_token()), status

    @app.route("/admin/", methods=["GET", "POST"])
    def admin():
        if not admin_access():
            if request.method == "POST":
                abort(403)
            return redirect(url_for("login"), code=303)
        if request.method == "GET":
            return editor(store.read())
        require_csrf()
        try:
            updated = editor_state(request.form)
            version = int(request.form.get("version", ""))
        except ValueError as error:
            flash(str(error), "error")
            return editor(store.read(), 400)
        if not store.save(version, updated):
            flash("The dashboard changed since this page loaded. Review the latest version before saving.", "error")
            return editor(store.read(), 409)
        flash("Dashboard saved.", "status")
        return redirect(url_for("admin"), code=303)

    @app.get("/admin")
    def admin_redirect():
        admin_access()
        return redirect(url_for("admin"), code=303)

    @app.post("/admin/logout")
    def logout():
        if not admin_access():
            abort(403)
        require_csrf()
        session.clear()
        return redirect(url_for("login"), code=303)

    return app


if __name__ == "__main__":
    serve(create_app(), host="0.0.0.0", port=int(os.environ.get("PORT", "3002")),
          max_request_body_size=512 * 1024)
