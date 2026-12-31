"""
For an admin who lost both their phone and their backup codes.

    python scripts/reset_admin_2fa.py admin@example.com

Their password stays the same. The next time they sign in they set up a new authenticator app.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

os.environ.setdefault('AUTO_INIT_DB', 'false')
from app import create_app, mysql
from app.routes.two_factor import clear_two_factor


def main(email):
    with create_app(run_scheduler=False).app_context():
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT id FROM users WHERE LOWER(email) = %s AND role = 'admin'", (email.strip().lower(),))
        admin = cursor.fetchone()
        cursor.close()
        if not admin:
            sys.exit('No admin account uses that email address.')
        clear_two_factor(admin['id'])
        print('Done. They can sign in and set up a new authenticator app.')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
