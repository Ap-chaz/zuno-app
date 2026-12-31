# app/services/upload.py
#
# Handles all file uploads to Cloudinary for Zuno.
#
# FIX APPLIED:
# Cloudinary configuration is now done INSIDE each function
# instead of at module level. This ensures .env values are
# always loaded before Cloudinary tries to read them.
# Configuring at module level caused "Must supply api_key"
# because the file was imported before load_dotenv() ran.

import cloudinary
import cloudinary.uploader
import cloudinary.utils
import os
import secrets

PHOTO_TYPES = {'image/jpeg', 'image/png', 'image/webp', 'image/heic'}


def file_type(file):
    """
    What a file really is, read from its first bytes. The name and the type sent by the browser
    are chosen by whoever uploads it, so they prove nothing. Returns None for anything unknown.
    """
    head = file.stream.read(16)
    file.stream.seek(0)
    if head.startswith(b'\xff\xd8\xff'):
        return 'image/jpeg'
    if head.startswith(b'\x89PNG\r\n\x1a\n'):
        return 'image/png'
    if head[:4] == b'RIFF' and head[8:12] == b'WEBP':
        return 'image/webp'
    if head[4:8] == b'ftyp' and head[8:12] in (b'heic', b'heix', b'hevc', b'mif1', b'msf1'):
        return 'image/heic'
    if head.startswith(b'%PDF-'):
        return 'application/pdf'
    return None


def _configure_cloudinary():
    """
    Configures Cloudinary with credentials from .env.
    Called at the start of every upload function to ensure
    credentials are always available when needed.
    
    We do this inside functions rather than at module level
    because module-level code runs at import time, which can
    be before load_dotenv() has populated os.environ.
    """
    cloudinary.config(
        cloud_name=os.getenv('CLOUDINARY_CLOUD_NAME'),
        api_key=os.getenv('CLOUDINARY_API_KEY'),
        api_secret=os.getenv('CLOUDINARY_API_SECRET'),
        secure=True
    )


def signed_id_url(result):
    """The private address of an 'authenticated' file."""
    url, _ = cloudinary.utils.cloudinary_url(
        result['public_id'], type='authenticated', resource_type=result.get('resource_type', 'image'),
        version=result.get('version'), format=result.get('format'), sign_url=True, secure=True)
    return url


def upload_id_document(file, seller_id, document_type='id_front'):
    """
    Uploads a KYC identity document to Cloudinary, locked.

    type='authenticated' means the file only opens through an address signed with our secret,
    and the random name means it cannot be guessed from the account number either. The signed
    address is stored in our database and shown only to admins.

    Returns { success, url } or { success: False, error }.
    """
    # Configure Cloudinary fresh before every upload
    _configure_cloudinary()

    try:
        result = cloudinary.uploader.upload(
            file,
            folder=f"zuno/kyc/seller_{seller_id}",
            public_id=f"{document_type}_{secrets.token_urlsafe(12)}",
            type='authenticated',
            format='jpg',
            overwrite=False,
            tags=[f"seller_{seller_id}", "kyc", document_type],
            resource_type='image'
        )
        return {'success': True, 'url': signed_id_url(result), 'public_id': result['public_id']}

    except Exception as e:
        print(f"[CLOUDINARY] Upload failed: {str(e)}")
        return {
            'success': False,
            'error': str(e)
        }


def upload_dispute_evidence(file, dispute_id, submitted_by):
    """
    Uploads dispute evidence to Cloudinary.

    Args:
        file         : the file object from the request
        dispute_id   : dispute database ID
        submitted_by : phone number of who is submitting
    """
    _configure_cloudinary()

    try:
        result = cloudinary.uploader.upload(
            file,
            folder=f"zuno/disputes/dispute_{dispute_id}",
            tags=[f"dispute_{dispute_id}", "evidence"],
            resource_type='auto'
        )

        return {
            'success': True,
            'url': result['secure_url']
        }

    except Exception as e:
        print(f"[CLOUDINARY] Evidence upload failed: {str(e)}")
        return {
            'success': False,
            'error': str(e)
        }


def upload_shipping_receipt(file, transaction_id):
    """Uploads the photo of a courier receipt. Cloudinary rejects anything that is not an image."""
    _configure_cloudinary()

    try:
        result = cloudinary.uploader.upload(
            file,
            folder=f"zuno/shipping/{transaction_id}",
            tags=["shipping_receipt"],
            transformation=[{'width': 1600, 'crop': 'limit'}, {'quality': 'auto'}],
            resource_type='image'
        )
        return {'success': True, 'url': result['secure_url']}

    except Exception as e:
        print(f"[CLOUDINARY] Shipping receipt upload failed: {str(e)}")
        return {'success': False, 'error': str(e)}


def upload_product_photo(file, seller_id, product_name):
    """
    Uploads a product catalog photo to Cloudinary.
    Automatically optimizes for web display.
    """
    _configure_cloudinary()

    try:
        result = cloudinary.uploader.upload(
            file,
            folder=f"zuno/products/seller_{seller_id}",
            tags=[f"seller_{seller_id}", "product"],
            transformation=[
                {'width': 1200, 'crop': 'limit'},
                {'quality': 'auto'}
            ],
            resource_type='image'
        )

        return {
            'success': True,
            'url': result['secure_url']
        }

    except Exception as e:
        print(f"[CLOUDINARY] Product photo upload failed: {str(e)}")
        return {
            'success': False,
            'error': str(e)
        }


def upload_profile_photo(file, user_id):
    """
    Uploads a seller profile photo to Cloudinary.
    Crops to square for consistent display.
    """
    _configure_cloudinary()

    try:
        result = cloudinary.uploader.upload(
            file,
            folder=f"zuno/profiles",
            public_id=f"seller_{user_id}",
            overwrite=True,
            transformation=[
                {'width': 400, 'height': 400,
                 'crop': 'fill', 'gravity': 'face'},
                {'quality': 'auto'}
            ],
            resource_type='image'
        )

        return {
            'success': True,
            'url': result['secure_url']
        }

    except Exception as e:
        print(f"[CLOUDINARY] Profile photo upload failed: {str(e)}")
        return {
            'success': False,
            'error': str(e)
        }