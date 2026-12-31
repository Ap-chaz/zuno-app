# app/services/business.py
#
# Who counts as a verified business, and the figures on the business dashboard.
#
# A business is a seller at Tier 2: an admin has checked the registration certificate and the
# KRA PIN. Only businesses are shown to the public. Everyone else can be found only by a signed-in
# person who types their name to start a deal.

import re
from datetime import datetime, timedelta

from app import mysql
from app.utils.validators import normalize_phone

CATEGORIES = ('Phones & electronics', 'Computers', 'Fashion', 'Beauty', 'Home & furniture',
              'Food & groceries', 'Vehicles & parts', 'Services', 'Other')

# For queries where `u` is the users table
IS_BUSINESS = ("(u.role = 'seller' AND u.is_active = TRUE AND u.phone_verified = TRUE "
               "AND u.is_verified = TRUE AND u.seller_tier >= 2)")

KRA_PIN = re.compile(r'^[AP]\d{9}[A-Z]$')
REGISTRATION = re.compile(r'^[A-Z0-9][A-Z0-9/ .-]{3,39}$')

# Social media pages. Only the handle is kept, so a listing can never link to some other website.
SOCIAL = {
    'instagram': ('https://instagram.com/{}', r'(?:instagram\.com/)?@?([A-Za-z0-9._]{1,30})'),
    'facebook': ('https://facebook.com/{}',
                 r'(?:(?:facebook|fb)\.com/)?(?:profile\.php\?id=|people/[^/]+/)?@?([A-Za-z0-9.]{3,50})'),
    'tiktok': ('https://tiktok.com/@{}', r'(?:tiktok\.com/)?@?([A-Za-z0-9._]{2,24})'),
}


def social_handle(network, typed):
    """The handle from what the seller typed or pasted ('' for none). Raises ValueError if it isn't one."""
    typed = str(typed or '').strip()
    if not typed:
        return ''
    if network == 'whatsapp':
        phone = normalize_phone(typed)
        if not phone:
            raise ValueError('Enter a WhatsApp number like 0712 345 678.')
        return phone.lstrip('+')
    plain = re.sub(r'^(https?://)?((www|m|web)\.)?', '', typed, flags=re.I)
    if 'profile.php' not in plain:
        plain = plain.split('?')[0]
    m = re.fullmatch(SOCIAL[network][1], plain.split('#')[0].split('&')[0].rstrip('/'), flags=re.I)
    if not m or re.search(r'\.(com|co|ke|net|org|me|php)$', m[1], flags=re.I):
        raise ValueError(f"Check the {NETWORK_NAMES[network]} name. Type it like @myshop.")
    return m[1]


NETWORK_NAMES = {'instagram': 'Instagram', 'facebook': 'Facebook', 'tiktok': 'TikTok', 'whatsapp': 'WhatsApp'}


def social_links(row):
    """Where a buyer goes for each page the business filled in."""
    links = {n: url.format(row[n]) for n, (url, _) in SOCIAL.items() if row.get(n)}
    if row.get('whatsapp'):
        links['whatsapp'] = f"https://wa.me/{row['whatsapp']}"
    return links


# The server's clock is UTC. A seller's day starts at midnight in Nairobi.
NAIROBI = timedelta(hours=3)

# What the seller really got from a finished deal: a settled dispute pays only the agreed share.
_EARNED = "IF(t.status = 'COMPLETED', t.seller_receives, p.amount)"
_WHEN = "COALESCE(t.completed_at, t.created_at)"
_FINISHED = """
    FROM transactions t
    LEFT JOIN payouts p ON p.transaction_id = t.id AND p.payout_type = 'SPLIT_SELLER'
    WHERE t.seller_id = %s AND t.is_test = 0
      AND (t.status = 'COMPLETED' OR (t.status = 'RESOLVED' AND p.amount > 0))
"""
_BUYER = "COALESCE(t.buyer_user_id, t.guest_buyer_phone, t.buyer_phone)"


def is_business(user):
    return bool(user) and user['role'] == 'seller' and int(user['seller_tier'] or 0) >= 2


def _number(value):
    return float(value or 0)


def _steps(first, last, days):
    """The bars of the chart: a day each, or a week or a month for longer periods."""
    if days > 100:
        at = first.replace(day=1)
        while at <= last:
            after = (at + timedelta(days=32)).replace(day=1)
            yield at, after
            at = after
        return
    size = timedelta(days=1 if days <= 31 else 7)
    at = first
    while at <= last:
        yield at, at + size
        at += size


def overview(seller_id, days, now=None):
    """Everything on the business dashboard for the last `days` days, today included."""
    now = now or datetime.now()
    today = (now + NAIROBI).date()
    first = today - timedelta(days=days - 1)
    if days > 100:
        first = today.replace(day=1)        # whole months, so the bars can be compared
        for _ in range(11):
            first = (first - timedelta(days=1)).replace(day=1)
    length = (today - first).days + 1
    before = first - timedelta(days=length)
    start = datetime.combine(first, datetime.min.time()) - NAIROBI

    cur = mysql.connection.cursor()
    cur.execute(f"""
        SELECT DATE({_WHEN} + INTERVAL 3 HOUR) AS day, SUM({_EARNED}) AS earned, COUNT(*) AS sales
        {_FINISHED} AND {_WHEN} >= %s GROUP BY day
    """, (seller_id, datetime.combine(before, datetime.min.time()) - NAIROBI))
    by_day = {r['day']: (_number(r['earned']), r['sales']) for r in cur.fetchall()}

    def total(a, b):
        found = [v for d, v in by_day.items() if a <= d < b]
        return {'earned': sum(v[0] for v in found), 'sales': sum(v[1] for v in found)}

    end = today + timedelta(days=1)
    current, previous = total(first, end), total(before, first)

    cur.execute(f"""
        SELECT t.item_name AS name, COUNT(*) AS sales, SUM({_EARNED}) AS earned
        {_FINISHED} AND {_WHEN} >= %s GROUP BY t.item_name ORDER BY earned DESC, name LIMIT 5
    """, (seller_id, start))
    products = [{'name': r['name'], 'sales': r['sales'], 'earned': _number(r['earned'])}
                for r in cur.fetchall()]

    cur.execute(f"""
        SELECT COUNT(*) AS customers, COALESCE(SUM(ever > 1), 0) AS returning_customers FROM (
            SELECT {_BUYER} AS buyer, COUNT(*) AS ever, MAX({_WHEN}) AS latest
            {_FINISHED} GROUP BY buyer HAVING latest >= %s) c
    """, (seller_id, start))
    people = cur.fetchone()

    cur.execute("""
        SELECT COALESCE(SUM(seller_receives), 0) AS held FROM transactions
        WHERE seller_id = %s AND is_test = 0
          AND status IN ('FUNDED', 'IN_TRANSIT', 'DELIVERED', 'INSPECTION', 'DISPUTED')
    """, (seller_id,))
    held = cur.fetchone()['held']
    cur.execute("""
        SELECT COALESCE(SUM(amount), 0) AS coming FROM payouts
        WHERE seller_id = %s AND payout_type IN ('SELLER_RELEASE', 'SPLIT_SELLER') AND status <> 'COMPLETED'
    """, (seller_id,))
    coming = cur.fetchone()['coming']
    cur.execute("""
        SELECT AVG(TIMESTAMPDIFF(MINUTE, funded_at, shipped_at)) AS minutes FROM transactions
        WHERE seller_id = %s AND is_test = 0 AND shipped_at >= %s AND funded_at IS NOT NULL
    """, (seller_id, start))
    minutes = cur.fetchone()['minutes']
    cur.execute("""
        SELECT COUNT(*) AS n FROM disputes d JOIN transactions t ON t.id = d.transaction_id
        WHERE t.seller_id = %s AND t.is_test = 0 AND d.created_at >= %s
    """, (seller_id, start))
    problems = cur.fetchone()['n']
    cur.close()

    return {
        'days': days,
        'current': current,
        'previous': previous,
        'average_sale': round(current['earned'] / current['sales']) if current['sales'] else 0,
        'customers': int(people['customers']),
        'returning_customers': int(people['returning_customers']),
        'held': _number(held),
        'coming': _number(coming),
        'hours_to_ship': round(float(minutes) / 60, 1) if minutes is not None else None,
        'problems': problems,
        'series': [{'from': a.isoformat(), **total(a, b)} for a, b in _steps(first, today, days)],
        'top_products': products,
    }


def statement(seller_id, year, month):
    """Every sale finished in one month, oldest first, with the totals."""
    first = datetime(year, month, 1)
    after = (first + timedelta(days=32)).replace(day=1)
    cur = mysql.connection.cursor()
    cur.execute(f"""
        SELECT t.id, t.item_name, COALESCE(t.guest_buyer_name, t.buyer_name) AS buyer, t.amount, t.status,
               t.seller_fee_share AS fee, {_EARNED} AS received, {_WHEN} AS finished,
               o.status AS payout_status, o.mpesa_reference
        FROM transactions t
        LEFT JOIN payouts p ON p.transaction_id = t.id AND p.payout_type = 'SPLIT_SELLER'
        LEFT JOIN payouts o ON o.transaction_id = t.id AND o.payout_type IN ('SELLER_RELEASE', 'SPLIT_SELLER')
        WHERE t.seller_id = %s AND t.is_test = 0
          AND (t.status = 'COMPLETED' OR (t.status = 'RESOLVED' AND p.amount > 0))
          AND {_WHEN} >= %s AND {_WHEN} < %s
        ORDER BY finished, t.id
    """, (seller_id, first - NAIROBI, after - NAIROBI))
    rows = [{
        'id': r['id'], 'item': r['item_name'], 'buyer': r['buyer'], 'price': _number(r['amount']),
        # A settled dispute has no simple fee: the two sides agreed who gets what
        'fee': _number(r['fee']) if r['status'] == 'COMPLETED' else None,
        'received': _number(r['received']), 'date': (r['finished'] + NAIROBI).date().isoformat(),
        'paid': r['payout_status'] == 'COMPLETED', 'mpesa_reference': r['mpesa_reference'],
    } for r in cur.fetchall()]
    cur.close()
    return {'month': f"{year:04d}-{month:02d}", 'rows': rows, 'sales': len(rows),
            'price': sum(r['price'] for r in rows), 'fees': sum(r['fee'] or 0 for r in rows),
            'received': sum(r['received'] for r in rows)}
