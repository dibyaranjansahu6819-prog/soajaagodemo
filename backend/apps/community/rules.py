"""Voices rules shared by trust (3.13), access and posting (3.8). Mirrors src/member/communityAccess.ts."""
import re

# re.ASCII makes \b and \d behave like the frontend's JavaScript regexes
SOA_COLLEGE = re.compile(r"\b(SOA|ITER|IMS|SUM|IBCS|SNS|IDS|SPS|Siksha|Anusandhan)\b", re.IGNORECASE | re.ASCII)
REG_NO = re.compile(r"^[0-9A-Z]{1,64}$", re.ASCII)       # SOA registration number: letters and digits, upper case (e.g. 2241016123 or 22BCE0042)
PHONE = re.compile(r"^\+?[0-9]{10,15}$", re.ASCII)  # Person 1: digits, optional +, 10 to 15
JAAGO_ID = re.compile(r"^JG-[0-9]{4}-[0-9]{4,}$", re.IGNORECASE | re.ASCII)  # the counter may outgrow 4 digits

MIN_OFFLINE_ACTIVITIES = 2  # QR-verified events needed before a vouched member may post


def is_soa_college(college) -> bool:
    return bool(college and SOA_COLLEGE.search(college))


def is_soa_student(member) -> bool:
    return member.member_type == "student" and is_soa_college(member.college)
