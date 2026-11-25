"""The pledge challenges and skill requests a member can act on.

* Skill requests are Person 2's content: they are read from `apps.content.models.SkillRequest` (managed by admins at
  admin/skill-requests/). A request's id here is its row id as text ("3"), which is what a skill offer stores.
* Challenges are still the frontend's own list (src/member/memberImpact.ts: CHALLENGES). Person 2's tables have no
  challenge model yet (their `Pledge` is the public pledge card, a different thing), so they stay here; when a model
  exists, change `all_challenges` and `get_challenge` and nothing else moves.

Either way the server takes a title, deadline and organisation from here, never from the client.
"""
MAX_REQUESTS = 100  # a list is never unbounded

CHALLENGES = {
    "ch1": {"id": "ch1", "title": "7-day no single-use plastic", "days": 7, "cause": "Environment",
            "proof": "Share a photo log; a coordinator verifies it."},
    "ch2": {"id": "ch2", "title": "Teach one person to read a bus sign", "days": 14, "cause": "Education",
            "proof": "Short note from the learner or a guardian."},
    "ch3": {"id": "ch3", "title": "Organise a lane clean-up with neighbours", "days": 10, "cause": "Village Development",
            "proof": "Before/after photos, verified by local admin."},
}


def all_challenges() -> list:
    return list(CHALLENGES.values())


def get_challenge(ref):
    return CHALLENGES.get(ref)


def _skill_request(r) -> dict:
    return {"id": str(r.pk), "skill": r.skill, "title": r.title, "org": r.org, "effort": r.effort, "mode": r.mode,
            "deadline": r.deadline}


def all_skill_requests() -> list:
    from apps.content.models import SkillRequest
    return [_skill_request(r) for r in SkillRequest.objects.order_by("id")[:MAX_REQUESTS]]


def get_skill_request(ref):
    """The request with this id, or None. Only plain ASCII digits count (other scripts' digits are not ids)."""
    if not (isinstance(ref, str) and ref.isascii() and ref.isdigit() and len(ref) <= 9):
        return None
    from apps.content.models import SkillRequest
    r = SkillRequest.objects.filter(pk=int(ref)).first()
    return _skill_request(r) if r else None
