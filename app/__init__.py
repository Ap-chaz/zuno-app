# This is the HEART of the Zuno Backend
# It creates the Flask Application and connects all the pieces together
# We use something called the "App Factory Pattern" - instead of creating the app directly at top level, we wrap it in a function called create_app(). This allows full control over configuration and makes testing much easier.
# Everything connect through here

from flask import Flask, jsonify
from flask_mysqldb import MySQL
from flask_bcrypt import Bcrypt
from flask_jwt_extended import JWTManager
from flask_mail import Mail                  # NEW — handles sending emails
from dotenv import load_dotenv
from datetime import timedelta
from app.routes.health import health_bp
import os

# Load all variables from our .env file into the environment
# This must happen before we read any os.getenv() calls
load_dotenv()

# ── EXTENSION INSTANCES ────────────────────────────────
# We create these here but do NOT attach them to the app yet.
# They get attached inside create_app() using .init_app(app).
# This is the correct pattern for larger Flask applications.

mysql = MySQL()       # handles all database connections
bcrypt = Bcrypt()     # handles password hashing
jwt = JWTManager()    # handles login token creation and verification
mail = Mail()         # NEW — handles sending emails to users

REQUIRED_SECRETS = {
    'SECRET_KEY': 16,
    'JWT_SECRET_KEY': 32,
    'LINK_SIGNING_SECRET': 16,
    'MPESA_CALLBACK_SECRET': 16,
}


def _check_secrets():
    """
    Refuse to start with missing/weak secrets. A payments API that silently
    signs tokens or payment links with an empty key is worse than one that
    does not boot. Set ZUNO_SKIP_SECRET_CHECK=1 only for local tooling/tests.
    """
    if os.getenv('ZUNO_SKIP_SECRET_CHECK') == '1':
        return
    problems = [
        f"{name} (min {min_len} chars)"
        for name, min_len in REQUIRED_SECRETS.items()
        if len(os.getenv(name, '')) < min_len
    ]
    if problems:
        raise RuntimeError(
            "Missing or too-short secrets in environment: " + ", ".join(problems))


def _ensure_schema():
    """Apply db/schema.sql idempotently on startup so fresh databases have all tables, and seed admin accounts."""
    import re
    import MySQLdb
    from app.utils.validators import normalize_phone
    try:
        schema_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'db', 'schema.sql')
        if not os.path.exists(schema_path):
            return
        with open(schema_path, 'r', encoding='utf-8') as f:
            sql = re.sub(r'--[^\n]*', '', f.read())
        conn = MySQLdb.connect(
            host=os.getenv('DB_HOST', 'localhost'),
            user=os.getenv('DB_USER', 'root'),
            passwd=os.getenv('DB_PASSWORD', ''),
            db=os.getenv('DB_NAME', 'zuno_platform'),
            port=int(os.getenv('DB_PORT', 3306)),
            autocommit=True,
        )
        cur = conn.cursor()
        for stmt in sql.split(';'):
            if stmt.strip():
                cur.execute(stmt)

        # CREATE TABLE IF NOT EXISTS never changes a table that is already there,
        # so columns added later are filled in here. Shipping depends on this one.
        cur.execute("""
            SELECT COUNT(*) FROM information_schema.columns
            WHERE table_schema = DATABASE() AND table_name = 'transactions'
              AND column_name = 'shipping_receipt_url'
        """)
        if cur.fetchone()[0] == 0:
            try:
                cur.execute("ALTER TABLE transactions ADD COLUMN shipping_receipt_url "
                            "VARCHAR(500) NULL AFTER courier_name")
            except MySQLdb.OperationalError as e:
                if e.args[0] != 1060:  # 1060 = another worker added it a moment ago
                    raise

        # Promote any existing users listed in ADMIN_EMAILS or ADMIN_PHONES to role='admin'
        admin_emails = [e.strip().lower() for e in os.getenv('ADMIN_EMAILS', '').split(',') if e.strip()]
        admin_phones = [normalize_phone(p.strip()) or p.strip() for p in os.getenv('ADMIN_PHONES', '').split(',') if p.strip()]
        for em in admin_emails:
            cur.execute("UPDATE users SET role = 'admin', is_active = TRUE, phone_verified = TRUE, email_verified = TRUE WHERE LOWER(email) = %s", (em,))
        for ph in admin_phones:
            cur.execute("UPDATE users SET role = 'admin', is_active = TRUE, phone_verified = TRUE WHERE phone_number = %s", (ph,))

        # Seed or update a dedicated admin account if ADMIN_EMAIL and ADMIN_PASSWORD are provided
        seed_email = (os.getenv('ADMIN_EMAIL') or '').strip().lower()
        seed_password = os.getenv('ADMIN_PASSWORD') or ''
        seed_phone = normalize_phone((os.getenv('ADMIN_PHONE') or '+254799999999').strip()) or '+254799999999'
        seed_name = (os.getenv('ADMIN_NAME') or 'Zuno Admin').strip()
        if seed_email and len(seed_password) >= 8:
            pw_hash = bcrypt.generate_password_hash(seed_password).decode('utf-8')
            cur.execute("SELECT id FROM users WHERE LOWER(email) = %s OR phone_number = %s LIMIT 1", (seed_email, seed_phone))
            row = cur.fetchone()
            if row:
                cur.execute("""
                    UPDATE users
                    SET role = 'admin', password_hash = %s, is_active = TRUE,
                        phone_verified = TRUE, email_verified = TRUE,
                        failed_logins = 0, locked_until = NULL
                    WHERE id = %s
                """, (pw_hash, row[0]))
            else:
                cur.execute("""
                    INSERT INTO users (full_name, phone_number, email, email_verified, password_hash, role, is_active, is_verified, phone_verified, verification_status)
                    VALUES (%s, %s, %s, TRUE, %s, 'admin', TRUE, TRUE, TRUE, 'VERIFIED')
                """, (seed_name, seed_phone, seed_email, pw_hash))

        # Ensure verified sellers or specific accounts have seller role and reputation profile
        cur.execute("""
            UPDATE users
            SET role = 'seller', is_verified = TRUE, seller_tier = 1
            WHERE (email = 'vincentmwaniki11@gmail.com' OR phone_number = '+254143017541')
        """)
        cur.execute("""
            UPDATE users
            SET is_verified = TRUE, phone_verified = TRUE, email_verified = TRUE,
                verification_status = 'VERIFIED',
                seller_tier = GREATEST(COALESCE(seller_tier, 0), 1)
            WHERE email IN ('alvanpeter29@gmail.com', 'escrowzuno@gmail.com', 'christiankamau001@gmail.com')
        """)
        cur.execute("""
            UPDATE users
            SET role = 'admin', is_verified = TRUE, phone_verified = TRUE, email_verified = TRUE,
                verification_status = 'VERIFIED'
            WHERE email = 'alvaninc.studio@gmail.com'
        """)
        cur.execute("""
            INSERT IGNORE INTO seller_reputation (seller_id)
            SELECT id FROM users WHERE role = 'seller'
        """)

        cur.close()
        conn.close()
    except Exception as e:
        print(f"[DB] Auto-schema check skipped/warned: {e}")


def create_app(run_scheduler=None):
    """
    Creates, configures, and returns the Zuno Flask application.
    This function is called once when the server starts (in run.py).
    """
    _check_secrets()
    app = Flask(__name__)

    # Behind Railway/Cloudflare the real client IP is in X-Forwarded-For.
    # Without this every user looks like the proxy and shares ONE rate limit.
    from werkzeug.middleware.proxy_fix import ProxyFix
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)

    # Reject huge uploads before they are read into memory (KYC/evidence photos)
    app.config['MAX_CONTENT_LENGTH'] = int(os.getenv('MAX_UPLOAD_MB', 8)) * 1024 * 1024

    # ── DATABASE CONFIGURATION ────────────────────────────────
    # These values come from our .env file via os.getenv()
    # The second argument is a default value if the .env key is missing
    app.config['MYSQL_HOST'] = os.getenv('DB_HOST', 'localhost')
    app.config['MYSQL_PORT'] = int(os.getenv('DB_PORT', 3306))
    app.config['MYSQL_USER'] = os.getenv('DB_USER', 'root')
    app.config['MYSQL_PASSWORD'] = os.getenv('DB_PASSWORD', '')
    app.config['MYSQL_DB'] = os.getenv('DB_NAME', 'zuno_platform')

    # DictCursor makes MySQL return each row as a dictionary
    # So we can do row['phone_number'] instead of row[2]
    # Much more readable and safe
    app.config['MYSQL_CURSORCLASS'] = 'DictCursor'

    # ── SECURITY CONFIGURATION ────────────────────────────────
    app.config['SECRET_KEY'] = os.getenv('SECRET_KEY')
    app.config['JWT_SECRET_KEY'] = os.getenv('JWT_SECRET_KEY')

    # Tokens expire after 24 hours — user must log in again after that
    app.config['JWT_ACCESS_TOKEN_EXPIRES'] = timedelta(
        hours=int(os.getenv('JWT_ACCESS_TOKEN_EXPIRES_HOURS', 24))
    )

    # ── JWT CONFIGURATION ─────────────────────────────────────
    # Tell JWT-Extended that our identity is a simple string
    # This is required for version 4.x compatibility
    app.config['JWT_IDENTITY_CLAIM'] = 'sub'

    # ── EMAIL CONFIGURATION ───────────────────────────────────
    # These settings tell Flask-Mail how to connect to Gmail
    # and send emails on behalf of Zuno.
    # All values come from .env — never hardcode credentials here.
    app.config['MAIL_SERVER'] = os.getenv('MAIL_SERVER', 'smtp.gmail.com')
    app.config['MAIL_PORT'] = int(os.getenv('MAIL_PORT', 587))
    app.config['MAIL_USE_TLS'] = os.getenv('MAIL_USE_TLS', 'True') == 'True'
    app.config['MAIL_USERNAME'] = os.getenv('MAIL_USERNAME')
    app.config['MAIL_PASSWORD'] = os.getenv('MAIL_PASSWORD')
    app.config['MAIL_DEFAULT_SENDER'] = os.getenv('MAIL_DEFAULT_SENDER')

    # ── ATTACH EXTENSIONS TO APP ──────────────────────────────
    mysql.init_app(app)
    bcrypt.init_app(app)
    jwt.init_app(app)
    mail.init_app(app)      # NEW — attach mail to app

    if os.getenv('AUTO_INIT_DB', 'true').lower() in ('1', 'true', 'yes') and not app.config.get('TESTING'):
        _ensure_schema()

    # ── REGISTER ROUTE BLUEPRINTS ─────────────────────────────
    # A Blueprint is a group of related routes.
    # We keep routes in separate files to stay organized.
    # url_prefix means every route in that file starts with that path.
    #
    # Example: auth_bp has a route '/login'
    #          With prefix '/api/auth', the full path is '/api/auth/login'

    from app.routes.auth import auth_bp
    from app.routes.contracts import contracts_bp
    from app.routes.transactions import transactions_bp
    from app.routes.payments import payments_bp
    from app.routes.courier import courier_bp
    from app.routes.disputes import disputes_bp
    from app.routes.negotiation import negotiation_bp
    from app.routes.reputation import reputation_bp
    from app.routes.catalog import catalog_bp
    from app.routes.admin import admin_bp
    from app.routes.sellers import sellers_bp
    from app.routes.notifications import notifications_bp
    from app.routes.support import support_bp

    app.register_blueprint(auth_bp,         url_prefix='/api/auth')
    app.register_blueprint(contracts_bp,    url_prefix='/api/contracts')
    app.register_blueprint(transactions_bp, url_prefix='/api/transactions')
    app.register_blueprint(payments_bp,     url_prefix='/api/payments')
    app.register_blueprint(courier_bp,      url_prefix='/api/courier')
    app.register_blueprint(disputes_bp,     url_prefix='/api/disputes')
    app.register_blueprint(negotiation_bp,  url_prefix='/api/negotiation')
    app.register_blueprint(reputation_bp,   url_prefix='/api/reputation')
    app.register_blueprint(catalog_bp,      url_prefix='/api/catalog')
    app.register_blueprint(admin_bp,        url_prefix='/api/admin')
    app.register_blueprint(sellers_bp,      url_prefix='/api/sellers')
    app.register_blueprint(notifications_bp, url_prefix='/api/notifications')
    app.register_blueprint(support_bp,      url_prefix='/api/support')
    app.register_blueprint(health_bp, url_prefix='')

    # ── BACKGROUND JOBS ───────────────────────────────────────
    # Jobs run in ONE dedicated process (python worker.py), never in every web
    # worker. For single-process local dev set RUN_SCHEDULER=true.
    if run_scheduler is None:
        run_scheduler = os.getenv('RUN_SCHEDULER', 'false').lower() == 'true'
    if run_scheduler:
        from app.services.scheduler import start_scheduler
        start_scheduler(app)

    # ── CORS CONFIGURATION ───────────────────────────────────
    # CORS allows your frontend (running on a different port
    # or domain) to make requests to this API.
    # Without this, browsers block cross-origin requests.
    from flask_cors import CORS
    # CORS_ORIGINS = comma separated list, e.g.
    #   https://zuno-ke.vercel.app,https://zuno.co.ke
    origins = [o.strip() for o in os.getenv(
        'CORS_ORIGINS', os.getenv('FRONTEND_URL', 'http://localhost:3000')
    ).split(',') if o.strip()]
    CORS(app, resources={
        r"/api/*": {
            "origins": origins,
            "methods": ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
            "allow_headers": ["Content-Type", "Authorization"],
            "max_age": 600
        }
    })

    # ── SECURITY HEADERS ──────────────────────────────────────
    # Add security headers to every response automatically
    from app.utils.security import add_security_headers
    app.after_request(add_security_headers)

    # ── GLOBAL ERROR HANDLERS ─────────────────────────────────
    # Register clean JSON error responses for all HTTP errors
    from app.utils.errors import register_error_handlers
    register_error_handlers(app)

   

    return app

# ── JWT ERROR HANDLERS ────────────────────────────────────────
# These are defined outside create_app() so VS Code can properly
# resolve the parameters and imports.
# jwt is the JWTManager instance created at the top of this file.
# Flask-JWT-Extended calls these automatically when token errors occur.

@jwt.unauthorized_loader
def missing_token_callback(error):
    """Called when a protected route is accessed with no token."""
    return jsonify({
        'error': 'Authorization required',
        'message': 'No token provided. Please log in.',
        'status': 401
    }), 401


@jwt.invalid_token_loader
def invalid_token_callback(error):
    """Called when a token is malformed or tampered with."""
    return jsonify({
        'error': 'Invalid token',
        'message': 'Your token is invalid. Please log in again.',
        'status': 401
    }), 401


@jwt.expired_token_loader
def expired_token_callback(jwt_header, jwt_data):
    """
    Called when a valid token has expired.
    jwt_header: the decoded header of the expired token
    jwt_data:   the decoded payload of the expired token
    Both are passed automatically by Flask-JWT-Extended.
    """
    return jsonify({
        'error': 'Token expired',
        'message': 'Your session expired. Please log in again.',
        'status': 401
    }), 401