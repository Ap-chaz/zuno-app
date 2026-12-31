# app/routes/sellers.py
#
# Finding sellers. Nothing private (phone, email, papers) is ever returned.
#
# - Verified Sellers (default): verified businesses only, for anyone.
# - ?all=1 (choosing a seller for a new deal): verified businesses until a signed-in person types
#   at least two letters of a name, then every active seller whose name matches.
#
# GET /api/sellers?q=&category=&limit=&all=  -> { sellers: [...], total }
# GET /api/sellers/<id>                      -> { seller: {...} }

from flask import Blueprint, request, jsonify
from flask_jwt_extended import get_jwt_identity, jwt_required
from app import mysql
from app.services.business import IS_BUSINESS, NETWORK_NAMES, social_links
from app.utils.errors import err
from app.utils.helpers import tier_limit
from app.utils.security import check_rate_limit

sellers_bp = Blueprint('sellers', __name__)

_FROM = f"""
    SELECT u.id, u.full_name, u.business_name, u.bio, u.profile_photo, u.is_verified,
           u.seller_tier, u.created_at, {IS_BUSINESS} AS is_business, b.category, b.location,
           b.instagram, b.facebook, b.tiktok, b.whatsapp,
           COALESCE(r.average_rating, 0)         AS average_rating,
           COALESCE(r.total_ratings, 0)          AS total_ratings,
           COALESCE(r.completed_transactions, 0) AS completed_transactions,
           COALESCE(r.trust_score, 0)            AS trust_score,
           COALESCE(r.trust_level, 'NEW')        AS trust_level
    FROM users u
    LEFT JOIN seller_reputation r ON r.seller_id = u.id
    LEFT JOIN business_profiles b ON b.seller_id = u.id
"""


def _public(row):
    row['is_business'] = bool(row['is_business'])
    social = {n: row.pop(n) for n in NETWORK_NAMES}
    row['links'] = social_links(social) if row['is_business'] else {}
    if row['is_business']:
        row['display_name'] = row['business_name'] or row['full_name']
    else:
        # Nobody checked the shop name they typed, so they go by the name on the account
        row['display_name'] = row['full_name']
        row['business_name'] = row['category'] = row['location'] = None
    row['deal_limit'] = tier_limit(row['seller_tier'])
    row['average_rating'] = float(row['average_rating'])
    row['trust_score'] = float(row['trust_score'])
    if row.get('created_at'):
        row['created_at'] = row['created_at'].isoformat()
    return row


def _like(text):
    """% and _ mean "anything" to the database, so a search for them would list everyone."""
    return '%' + text.replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_') + '%'


@sellers_bp.route('', methods=['GET'])
@jwt_required(optional=True)
def list_sellers():
    rate_limit_error = check_rate_limit(60, 1, scope='sellers_list')
    if rate_limit_error:
        return rate_limit_error

    q = (request.args.get('q') or '').strip()[:60]
    category = (request.args.get('category') or '').strip()[:60]
    try:
        limit = max(1, min(int(request.args.get('limit', 50)), 100))
    except ValueError:
        limit = 50
    everyone = request.args.get('all') in ('1', 'true', 'yes') and len(q) >= 2 \
        and get_jwt_identity() is not None

    where = ["u.role = 'seller'", "u.is_active = TRUE", "u.phone_verified = TRUE",
             "COALESCE(r.is_visible_in_search, TRUE) = TRUE"]
    params = []
    if not everyone:
        where.append(IS_BUSINESS)
    if category:
        where.append("b.category = %s")
        params.append(category)
    if q and everyone:
        where.append(f"(u.full_name LIKE %s OR ({IS_BUSINESS} AND u.business_name LIKE %s))")
        params += [_like(q)] * 2
    elif q:
        where.append("(COALESCE(u.business_name, u.full_name) LIKE %s OR b.instagram LIKE %s "
                     "OR b.facebook LIKE %s OR b.tiktok LIKE %s)")
        params += [_like(q)] + [_like(q.lstrip('@'))] * 3

    cursor = mysql.connection.cursor()
    cursor.execute(f"""
        {_FROM} WHERE {' AND '.join(where)}
        ORDER BY is_business DESC, u.is_verified DESC, r.trust_score DESC, u.id ASC
        LIMIT %s
    """, (*params, limit))
    rows = [_public(r) for r in cursor.fetchall()]
    mysql.connection.commit()
    cursor.close()
    return jsonify({'sellers': rows, 'total': len(rows)}), 200


@sellers_bp.route('/<int:seller_id>', methods=['GET'])
@jwt_required(optional=True)
def get_seller(seller_id):
    """A business is public. Anyone else can be opened only by someone who is signed in."""
    cursor = mysql.connection.cursor()
    cursor.execute(f"""
        {_FROM} WHERE u.id = %s AND u.role = 'seller' AND u.is_active = TRUE AND u.phone_verified = TRUE
    """, (seller_id,))
    row = cursor.fetchone()
    mysql.connection.commit()
    cursor.close()
    if not row or not (row['is_business'] or get_jwt_identity()):
        return err('Seller not found', 404, 'NOT_FOUND')
    return jsonify({'seller': _public(row)}), 200
