"""The member's attendance QR (task 3.6).

The card shows `JAAGO|<jaagoId>|<memberId>|<code>` where <code> is a 6-digit rotating code
(see totp.py). The old static format `JAAGO|<jaagoId>|<memberId>` is refused: it never expires.
A desk that cannot read the camera types the JAAGO ID plus the code shown on the card.
"""
import re
from typing import NamedTuple, Optional

# re.ASCII: \d and \w would otherwise also match digits and letters of other scripts
FULL = re.compile(r"^JAAGO\|(JG-[0-9]{4}-[0-9]{4,})\|([\w-]{1,40})(?:\|(\d{6}))?$", re.ASCII)
BARE = re.compile(r"^(JG-[0-9]{4}-[0-9]{4,})$", re.IGNORECASE | re.ASCII)
CODE = re.compile(r"^\d{6}$", re.ASCII)
MAX_LENGTH = 80


class Parsed(NamedTuple):
    jaago_id: str
    member_ref: Optional[str]  # None when only the bare ID was typed
    code: Optional[str]        # None for the old static QR or a bare ID


def member_ref(member) -> str:
    """The member id inside the QR. It must be the same id the profile API gives the frontend.
    Person 1: if the public member id becomes a UUID, change it here and nowhere else."""
    return str(member.pk)


def attendance_payload(member, now=None) -> str:
    """What the card's QR holds right now (the frontend builds the same string)."""
    from .totp import current_code

    return f"JAAGO|{member.jaago_id}|{member_ref(member)}|{current_code(member, now)}"


def clean_code(raw) -> Optional[str]:
    """A typed code: "123456" or "123 456". Anything else is None."""
    code = re.sub(r"[\s-]", "", str(raw or ""))
    return code if CODE.match(code) else None


def parse_payload(raw) -> Optional[Parsed]:
    """Returns the parts of a JAAGO member QR or typed ID, or None when it is neither."""
    raw = (raw or "").strip() if isinstance(raw, str) else ""
    if not raw or len(raw) > MAX_LENGTH:
        return None
    m = FULL.match(raw)
    if m:
        return Parsed(m.group(1), m.group(2), m.group(3))
    m = BARE.match(raw)
    if m:
        return Parsed(m.group(1).upper(), None, None)
    return None
