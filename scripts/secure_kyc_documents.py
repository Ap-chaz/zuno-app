"""
Lock ID photos that were uploaded before they were private.

Old uploads sit at public, guessable addresses (zuno/kyc/seller_<number>/id_front). This moves
each one to an address that needs our signature, gives it a random name, and saves the new address.

    python scripts/secure_kyc_documents.py            show what would change, change nothing
    python scripts/secure_kyc_documents.py --apply    do it

Safe to run again: photos that are already locked are skipped.
"""
import os
import re
import secrets
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import cloudinary.uploader

os.environ.setdefault('AUTO_INIT_DB', 'false')
from app import create_app, mysql
from app.services.upload import _configure_cloudinary, signed_id_url

PUBLIC = re.compile(r'^https?://res\.cloudinary\.com/[^/]+/(image|raw|video)/upload/(?:v\d+/)?(zuno/kyc/.+?)(\.\w+)?$')


def lock(url):
    kind, public_id, extension = PUBLIC.match(url).groups()
    if kind == 'raw':           # raw files keep their ending as part of the name
        public_id += extension or ''
    result = cloudinary.uploader.rename(
        public_id, f"{public_id.rsplit('.', 1)[0]}_{secrets.token_urlsafe(12)}",
        resource_type=kind, type='upload', to_type='authenticated', invalidate=True)
    return signed_id_url(result)


def main(apply):
    app = create_app(run_scheduler=False)
    done = failed = 0
    with app.app_context():
        _configure_cloudinary()
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT id, seller_id, id_front_url, id_back_url, selfie_url FROM kyc_submissions")
        for row in cursor.fetchall():
            for column in ('id_front_url', 'id_back_url', 'selfie_url'):
                url = row[column]
                if not url or not PUBLIC.match(url):
                    continue
                if not apply:
                    print(f"would lock submission {row['id']} {column}")
                    done += 1
                    continue
                try:
                    locked = lock(url)
                except Exception as e:
                    failed += 1
                    print(f"FAILED submission {row['id']} {column}: {e}")
                    continue
                cursor.execute(f"UPDATE kyc_submissions SET {column} = %s WHERE id = %s", (locked, row['id']))
                cursor.execute("UPDATE users SET id_document_url = %s WHERE id = %s AND id_document_url = %s",
                               (locked, row['seller_id'], url))
                mysql.connection.commit()
                done += 1
                print(f"locked submission {row['id']} {column}")
        cursor.close()
    print(f"{done} photo(s) {'locked' if apply else 'to lock'}, {failed} failed")
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main('--apply' in sys.argv))
