from flask import Flask, send_from_directory, abort, request, make_response, jsonify
import logging
import os
import time
import json
import sqlite3
import ipaddress
import threading
import requests
from waitress import serve
import traceback

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = BASE_DIR
DATA_DIR = '/tmp'
os.makedirs(DATA_DIR, exist_ok=True)

if os.environ.get("VERCEL"):
    DATA_DIR = '/tmp'
elif os.path.exists('/data') and os.access('/data', os.W_OK):
    DATA_DIR = '/data'
else:
    DATA_DIR = BASE_DIR

os.makedirs(DATA_DIR, exist_ok=True)
LOG_PATH = os.path.join(DATA_DIR, 'snake.log')
DB_PATH = os.path.join(DATA_DIR, 'analytics.db')

ALLOWED_FILES = {
    'index.html', 'index.js', 'style.css', 'favicon.ico',
    'track.js', 'analytics.js', 'block.js',
    'manifest.json', 'service-worker.js', 'sw-register.js', 'pwa-update.js',
    'icon-192.png', 'icon-512.png'
}

CACHE_TIME = {
    'index.html': 0,
    'index.js': 3600,
    'style.css': 3600,
    'favicon.ico': 86400,
    'track.js': 3600,
    'analytics.js': 3600,
    'block.js': 3600,
    'manifest.json': 0,
    'service-worker.js': 0,
    'sw-register.js': 0,
    'pwa-update.js': 0,
    'icon-192.png': 604800,
    'icon-512.png': 604800
}
BLOCKED_COUNTRIES = {
    'UA', 'US', 'FI', 'CN', 'JP', 'DE', 'ME', 'NO', 'SE', 'FR', 'BY', 'PL',
    'KZ', 'LT', 'LV', 'GB', 'ES', 'IT', 'NL', 'KR', 'TR', 'BR', 'CZ', 'HU',
    'RO', 'GR', 'IL', 'VN', 'ID', 'CH', 'AT', 'BE', 'RS', 'HR', 'MD', 'EE',
    'IE', 'DK', 'TH', 'PH', 'PT', 'PK', 'SA', 'AE', 'MX', 'IS', 'BA', 'BD',
    'LK', 'MY', 'LA', 'MN', 'UZ', 'KG', 'AZ', 'GE', 'AM', 'TJ', 'TM', 'IR',
    'DZ', 'AO', 'BJ', 'BW', 'BF', 'BI', 'CV', 'CM', 'CF', 'TD', 'KM', 'CG',
    'CD', 'CI', 'DJ', 'EG', 'GQ', 'ER', 'SZ', 'ET', 'GA', 'GM', 'GH', 'GN',
    'GW', 'KE', 'LS', 'LR', 'LY', 'MG', 'MW', 'ML', 'MR', 'MU', 'MA', 'MZ',
    'NA', 'NE', 'NG', 'RW', 'ST', 'SN', 'SC', 'SL', 'SO', 'ZA', 'SS', 'SD',
    'TZ', 'TG', 'TN', 'UG', 'ZM', 'ZW', 'EH', 'RE', 'YT', 'SH', 'CU', 'AR',
    'VE', 'KP'
}

WHITE_COUNTRIES = {'RU'}
DEFAULT_FORBIDDEN_TEXT = (
    'Доступ ограничен',
    'К сожалению, игра недоступна в вашем регионе',
)

GEO_API_URL = "http://ip-api.com/json/{ip}"
GEO_REQUEST_TIMEOUT = 2
GEO_CACHE_TTL = 3600
GEO_ERROR_TTL = 300

logging.basicConfig(level=logging.INFO, format='%(asctime)s | %(levelname)s | %(message)s')
logger = logging.getLogger(__name__)

app = Flask(__name__)

_geo_session = requests.Session()
_geo_cache = {}
_geo_lock = threading.Lock()


def _get_real_ip():
    forwarded_for = request.headers.get('X-Forwarded-For')
    if forwarded_for:
        return forwarded_for.split(',')[0].strip()
    return request.remote_addr or ''


def _column_exists(conn, table, column):
    cur = conn.execute(f"PRAGMA table_info({table})")
    return any(row[1] == column for row in cur.fetchall())


def init_db():
    conn = sqlite3.connect(DB_PATH)
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS events (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            event       TEXT    NOT NULL,
            session_id  TEXT,
            score       INTEGER,
            level       INTEGER,
            reason      TEXT,
            duration    INTEGER,
            mode        TEXT,
            platform    TEXT,
            message     TEXT,
            stack       TEXT,
            context     TEXT,
            url         TEXT,
            ua          TEXT,
            ip          TEXT,
            raw         TEXT,
            created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
            eaten           INTEGER,
            combo           INTEGER,
            spent           INTEGER,
            balance         INTEGER,
            skin_id         TEXT,
            previous_score  INTEGER
        );
        CREATE INDEX IF NOT EXISTS idx_events_event   ON events(event);
        CREATE INDEX IF NOT EXISTS idx_events_created ON events(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_events_session ON events(session_id);
    """)

    migrations = [
        ('eaten', 'INTEGER'),
        ('combo', 'INTEGER'),
        ('spent', 'INTEGER'),
        ('balance', 'INTEGER'),
        ('skin_id', 'TEXT'),
        ('previous_score', 'INTEGER'),
    ]
    for col, typ in migrations:
        if not _column_exists(conn, 'events', col):
            conn.execute(f"ALTER TABLE events ADD COLUMN {col} {typ}")
            logger.info(f"DB migration: добавлена колонка events.{col}")

    conn.commit()
    conn.close()


try:
    init_db()
    logger.info("База данных инициализирована успешно")
except Exception as e:
    logger.error(f"Ошибка инициализации БД: {e}", exc_info=True)
    traceback.print_exc()


def db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def _to_int(v):
    try:
        return int(v)
    except (TypeError, ValueError):
        return None


def _to_str(v, limit):
    if v is None:
        return None
    return str(v)[:limit]


def _is_private_ip(ip):
    try:
        addr = ipaddress.ip_address(ip)
        return addr.is_private or addr.is_loopback
    except ValueError:
        return False


def _get_country(ip: str | None) -> str | None:
    if not ip:
        return None
    if _is_private_ip(ip):
        return None
    now=time.time()
    with _geo_lock:
        cached = _geo_cache.get(ip)
        if cached:
            expire_at = cached[1]
            if now < expire_at:
                return cached[0]
    country=None
    try:
        res = _geo_session.get(
            f'http://ip-api.com/json/{ip}?fields=countryCode',
            timeout=GEO_REQUEST_TIMEOUT,
        )
        if res.status_code == 200:
            data = res.json()
            country = (data.get('countryCode') or '').strip().upper()
            if not country:
                country = None
    except requests.exceptions.RequestException as e:
        app.logger.info(f"Geo API error for {ip}: {e}")
    ttl=GEO_CACHE_TTL if (country and country != '') else GEO_ERROR_TTL
    with _geo_lock:
        _geo_cache[ip] = (country, now + ttl)
    return country


@app.before_request
def block_countries():
    if request.method == 'OPTIONS':
        return
    if request.path == '/health':
        return
    ip=_get_real_ip()
    country = _get_country(ip)
    setattr(request, 'geo_country', country or 'UNKNOWN')
    if country and country != 'RU':
        logger.warning(f"Геоблок: {country} | IP: {ip} | Путь: {request.path}")
        abort(403)


@app.after_request
def log_response(response):
    duration = time.time() - getattr(request, 'start_time', time.time())

    # Можно не логировать мелкие статические файлы, чтобы не засорять логи
    if request.path not in ('/favicon.ico', '/api/track') and not request.path.endswith(('.css', '.js')):
        country = getattr(request, 'geo_country', 'UNKNOWN')
        real_ip = _get_real_ip() or 'unknown'
        logger.info(
            f"{real_ip} [{country}] | {request.method} {request.path} | "
            f"{response.status_code} | {duration * 1000:.1f}ms"
        )
    return response


@app.route('/health')
def health():
    return jsonify({"status": "ok", "time": time.time()})


@app.route('/<path:filename>')
def serve_static(filename):
    fname = os.path.basename(filename)
    if fname not in ALLOWED_FILES:
        abort(404)
    cache_ttl = CACHE_TIME.get(fname, 3600)
    response = send_from_directory(STATIC_DIR, filename, conditional=True)
    if cache_ttl > 0:
        response.headers['Cache-Control'] = f'public, max-age={cache_ttl}'
    return response


@app.route('/')
def index():
    return send_from_directory(STATIC_DIR, 'index.html')


if __name__ == '__main__':
    serve(app, host='0.0.0.0', port=int(os.environ.get('PORT', 8000)))
