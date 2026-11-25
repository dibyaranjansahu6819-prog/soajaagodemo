import base64
from datetime import date
from unittest import mock

from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.test import SimpleTestCase
from rest_framework.test import APIClient

from apps.accounts.models import User, Role, Team
from apps.accounts.testing import ApiTestCase, client_for, make_admin, make_member, make_event
from apps.impact.badges import member_goal
from apps.impact.models import Contribution
from apps.impact.services import DuplicateCheckin, events_attended, record_activity

from . import totp
from .qr import attendance_payload, clean_code, member_ref, parse_payload
from .services import MANUAL_LIMIT_PER_EVENT, MAX_WRONG_CODES

SCAN, MANUAL, MYQR = "/api/v1/attendance/scan/", "/api/v1/attendance/manual/", "/api/v1/member/qr/"
NOW = 1_700_000_000
STEP = totp.STEP_SECONDS


class Base(ApiTestCase):
    def setUp(self):
        super().setUp()
        patch = mock.patch("apps.attendance.totp._now", return_value=NOW)  # freeze the clock
        self.clock = patch.start()
        self.addCleanup(patch.stop)
        self.desk_user = make_admin(Role.LOCAL_ADMIN, Team.ATTENDANCE)
        self.desk = client_for(self.desk_user)
        self.asha = make_member("Asha Rout", avatar="avatars/asha.jpg")
        self.event = make_event(title="Plantation drive", status="LIVE")

    def code(self, member=None, at=NOW):
        return totp.current_code(member or self.asha, now=at)

    def scan(self, payload=None, client=None, **extra):
        body = {"payload": payload if payload is not None else attendance_payload(self.asha), **extra}
        return (client or self.desk).post(SCAN, body, format="json")


# --------------------------------------------------------------------------- the rotating code

class TotpTests(ApiTestCase):
    def test_matches_the_published_test_vectors(self):
        secret = bytes(range(20))
        self.assertEqual(base64.b64encode(secret).decode(), "AAECAwQFBgcICQoLDA0ODxAREhM=")
        for t, counter, code in ((1700000000, 113333333, "598209"), (1700000014, 113333334, "754764"), (1700000029, 113333335, "595627")):
            self.assertEqual(totp.counter_at(t), counter)
            self.assertEqual(totp.code_for(secret, counter), code)

    def test_code_changes_every_fifteen_seconds_and_is_six_digits(self):
        m = make_member()
        a, b = totp.current_code(m, 1700000000), totp.current_code(m, 1700000000 + STEP)
        self.assertNotEqual(a, b)
        self.assertEqual(totp.current_code(m, 1700000000), totp.current_code(m, 1700000000 + 4))  # same step, same code
        self.assertRegex(a, r"^\d{6}$")

    def test_each_member_has_their_own_secret(self):
        a, b = make_member("A"), make_member("B")
        self.assertNotEqual(totp.secret_for(a), totp.secret_for(b))
        self.assertEqual(len(totp.secret_for(a)), 20)
        self.assertEqual(totp.secret_for(a), totp.secret_for(a))  # derived, so nothing is stored

    def test_bumping_the_epoch_kills_the_old_secret(self):
        m = make_member()
        old = totp.current_code(m, NOW)
        m.qr_epoch += 1
        m.save()
        self.assertFalse(totp.verify_code(m, old, NOW))
        self.assertTrue(totp.verify_code(m, totp.current_code(m, NOW), NOW))

    def test_window_is_current_and_previous_step_only(self):
        m = make_member()
        c = totp.counter_at(NOW)
        secret = totp.secret_for(m)
        ok = lambda counter: totp.verify_code(m, totp.code_for(secret, counter), NOW)  # noqa: E731
        self.assertTrue(ok(c))
        self.assertTrue(ok(c - 1))
        self.assertFalse(ok(c - 2))   # 30+ seconds old: a forwarded screenshot
        self.assertFalse(ok(c + 1))   # never a future code

    def test_bad_shapes_are_refused(self):
        m = make_member()
        for bad in ("", None, "12345", "1234567", "abcdef", "12 345", "٣٣٣٣٣٣"):
            self.assertFalse(totp.verify_code(m, bad, NOW), bad)


class QrFormatTests(ApiTestCase):
    def test_parse_the_new_and_old_formats(self):
        self.assertEqual(tuple(parse_payload("JAAGO|JG-2026-0042|7|483920")), ("JG-2026-0042", "7", "483920"))
        self.assertEqual(tuple(parse_payload("JAAGO|JG-2026-0042|7")), ("JG-2026-0042", "7", None))  # old static QR
        self.assertEqual(tuple(parse_payload(" jg-2026-0042 ")), ("JG-2026-0042", None, None))

    def test_rejects_everything_else(self):
        for bad in ("", "   ", "hello", "JG-2026-42", "JAAGO|JG-2026-0042", "JAAGO|JG-2026-0042|", "jaago|JG-2026-0042|1|123456",
                    "JAAGO|JG-2026-0042|1|12345", "JAAGO|JG-2026-0042|1|1234567", "JAAGO|JG-2026-0042|1|abcdef",
                    "JAAGO|JG-2026-0042|1|123456|9", "JG-2026-0042; DROP TABLE x", "x" * 500, None, 42, ["JG-2026-0042"]):
            self.assertIsNone(parse_payload(bad), bad)

    def test_typed_codes(self):
        self.assertEqual(clean_code("483920"), "483920")
        self.assertEqual(clean_code(" 483 920 "), "483920")
        self.assertEqual(clean_code("483-920"), "483920")
        for bad in ("", None, "48392", "4839201", "abcdef", "48392x", "٣٣٣٣٣٣", "１２３４５６"):  # other scripts' digits
            self.assertIsNone(clean_code(bad), bad)

    def test_other_scripts_digits_are_not_accepted_anywhere(self):
        self.assertIsNone(parse_payload("JG-٢٠٢٦-٠٠٤٢"))
        self.assertIsNone(parse_payload("JAAGO|JG-2026-0042|7|٤٨٣٩٢٠"))
        self.assertIsNone(parse_payload("JAAGO|JG-2026-0042|é|483920"))

    def test_payload_round_trip(self):
        m = make_member()
        with mock.patch("apps.attendance.totp._now", return_value=NOW):
            p = attendance_payload(m)
            self.assertEqual(p, f"JAAGO|{m.jaago_id}|{m.pk}|{totp.current_code(m, NOW)}")
            self.assertEqual(parse_payload(p).member_ref, member_ref(m))


class MemberQrEndpointTests(Base):
    def test_member_gets_what_the_card_needs(self):
        r = client_for(self.asha.user).get(MYQR).json()
        self.assertEqual((r["jaagoId"], r["memberRef"], r["algorithm"], r["stepSeconds"], r["digits"], r["serverTime"]),
                         (self.asha.jaago_id, str(self.asha.pk), "HMAC-SHA256", 15, 6, NOW))
        secret = base64.b64decode(r["secret"])
        self.assertEqual(totp.code_for(secret, totp.counter_at(NOW)), self.code())  # the phone gets the same code

    def test_only_members_and_only_their_own_secret(self):
        bikram = make_member("Bikram")
        mine, theirs = (client_for(m.user).get(MYQR).json()["secret"] for m in (self.asha, bikram))
        self.assertNotEqual(mine, theirs)
        for u in (self.desk_user, make_admin()):
            self.assertEqual(client_for(u).get(MYQR).status_code, 403)
        self.assertIn(APIClient().get(MYQR).status_code, (401, 403))

    def test_it_is_rate_limited(self):
        c = client_for(self.asha.user)
        codes = [c.get(MYQR).status_code for _ in range(32)]
        self.assertEqual(codes[:30], [200] * 30)
        self.assertIn(429, codes[30:])


# --------------------------------------------------------------------------- scanning

class ScanSuccessTests(Base):
    def test_scan_marks_the_member_present_and_shows_the_photo(self):
        r = self.scan()
        self.assertEqual(r.status_code, 201)
        body = r.json()
        self.assertEqual((body["ok"], body["jaagoId"], body["name"], body["checkedIn"]), (True, self.asha.jaago_id, "Asha Rout", 1))
        self.assertEqual(body["avatar"], "/media/avatars/asha.jpg")  # so the desk can compare the face
        self.assertEqual(body["event"], {"id": self.event.pk, "title": "Plantation drive"})
        self.assertRegex(body["at"], r"^\d\d:\d\d$")
        self.assertNotIn("manual", body)

    def test_it_becomes_a_verified_event_in_the_ledger_with_no_points(self):
        self.scan()
        c = Contribution.objects.get()
        self.assertEqual((c.kind, c.source, c.status, c.event, c.verified_by, c.member),
                         ("event", "qr", "VERIFIED", self.event, self.desk_user, self.asha))
        self.assertEqual((c.title, float(c.hours), c.review_note), ("Attended Plantation drive", 0.0, ""))

    def test_it_counts_for_the_members_dashboard_straight_away(self):
        self.scan()
        self.assertEqual(events_attended(self.asha), 1)
        self.assertEqual(member_goal(self.asha)["attended"], 1)
        self.assertEqual(client_for(self.asha.user).get("/api/v1/member/impact/").json()["stats"]["missions"], 1)

    def test_typed_id_with_the_code_on_the_card(self):
        c = self.code()
        self.assertEqual(self.scan(self.asha.jaago_id.lower(), code=c).status_code, 201)

    def test_typed_code_may_have_a_space(self):
        c = self.code()
        self.assertEqual(self.scan(self.asha.jaago_id, code=f"{c[:3]} {c[3:]}").status_code, 201)

    def test_the_previous_step_code_still_works(self):
        old = self.code(at=NOW - STEP)  # scanned a few seconds after the card refreshed
        self.assertEqual(self.scan(f"JAAGO|{self.asha.jaago_id}|{self.asha.pk}|{old}").status_code, 201)

    def test_running_count_and_main_admin_may_scan(self):
        bikram = make_member("Bikram")
        self.scan()
        r = self.scan(attendance_payload(bikram), client=client_for(make_admin()))
        self.assertEqual((r.status_code, r.json()["checkedIn"]), (201, 2))

    def test_audit_and_notification_hooks_are_called(self):
        with mock.patch("apps.attendance.services.audit") as audit, mock.patch("apps.attendance.services.notify") as notify:
            self.scan()
        audit.assert_called_once_with(self.desk_user, "attendance.scan", f"member={self.asha.pk} event={self.event.pk}")
        notify.assert_called_once_with(self.asha, "You're marked present", "Plantation drive")


class RotationTests(Base):
    """The point of all this: a screenshot or a shared code stops working."""

    def test_a_forwarded_screenshot_dies_after_thirty_seconds(self):
        screenshot = attendance_payload(self.asha)
        self.clock.return_value = NOW + 2 * STEP + 1  # the friend reaches the desk 31 seconds later
        r = self.scan(screenshot)
        self.assertEqual((r.status_code, r.json()["error"]), (400, "That code is not valid. Ask the member to refresh their card."))
        self.assertFalse(Contribution.objects.exists())

    def test_a_code_from_the_future_is_refused(self):
        future = self.code(at=NOW + STEP)
        self.assertEqual(self.scan(f"JAAGO|{self.asha.jaago_id}|{self.asha.pk}|{future}").status_code, 400)

    def test_someone_elses_code_does_not_work(self):
        bikram = make_member("Bikram")
        r = self.scan(f"JAAGO|{self.asha.jaago_id}|{self.asha.pk}|{self.code(bikram)}")
        self.assertEqual(r.status_code, 400)

    def test_the_old_static_qr_is_refused(self):
        r = self.scan(f"JAAGO|{self.asha.jaago_id}|{self.asha.pk}")
        self.assertEqual((r.status_code, r.json()["error"]), (400, "This QR is out of date. Ask the member to open their card again."))
        self.assertFalse(Contribution.objects.exists())

    def test_a_typed_id_alone_is_not_enough(self):
        r = self.scan(self.asha.jaago_id)
        self.assertEqual((r.status_code, r.json()["error"]), (400, "Enter the 6-digit code shown on the member's card."))
        self.assertFalse(Contribution.objects.exists())

    def test_a_revoked_secret_stops_old_cards(self):
        card = attendance_payload(self.asha)
        self.asha.qr_epoch += 1
        self.asha.save()
        self.assertEqual(self.scan(card).status_code, 400)

    def test_guessing_codes_locks_the_member_for_a_few_minutes(self):
        wrong = "000000" if self.code() != "000000" else "111111"
        base = f"JAAGO|{self.asha.jaago_id}|{self.asha.pk}|"
        for _ in range(MAX_WRONG_CODES):
            self.assertEqual(self.scan(base + wrong).status_code, 400)
        r = self.scan(attendance_payload(self.asha))  # even the RIGHT code is paused now
        self.assertEqual((r.status_code, r.json()["error"]), (429, "Too many wrong codes for this member. Try again in a few minutes."))
        self.assertFalse(Contribution.objects.exists())
        cache.clear()  # the 5 minutes pass
        self.assertEqual(self.scan(attendance_payload(self.asha)).status_code, 201)

    def test_a_good_scan_resets_the_wrong_code_count(self):
        wrong = f"JAAGO|{self.asha.jaago_id}|{self.asha.pk}|" + ("000000" if self.code() != "000000" else "111111")
        for _ in range(MAX_WRONG_CODES - 1):
            self.scan(wrong)
        self.assertEqual(self.scan(attendance_payload(self.asha)).status_code, 201)
        self.assertIsNone(cache.get(f"qr-wrong:{self.asha.pk}"))

    def test_wrong_codes_do_not_notify_or_audit(self):
        with mock.patch("apps.attendance.services.audit") as audit, mock.patch("apps.attendance.services.notify") as notify:
            self.scan(f"JAAGO|{self.asha.jaago_id}|{self.asha.pk}|000000" if self.code() != "000000" else self.asha.jaago_id)
        audit.assert_not_called()
        notify.assert_not_called()


class DuplicateTests(Base):
    def test_a_second_scan_is_refused_and_nothing_is_added(self):
        self.scan()
        r = self.scan()
        self.assertEqual((r.status_code, r.json()["error"]), (409, f"{self.asha.jaago_id} is already checked in."))
        self.assertEqual(Contribution.objects.count(), 1)
        self.assertEqual(events_attended(self.asha), 1)

    def test_qr_then_typed_id_is_still_a_duplicate(self):
        self.scan()
        self.assertEqual(self.scan(self.asha.jaago_id, code=self.code()).status_code, 409)

    def test_a_duplicate_does_not_notify_or_audit_again(self):
        self.scan()
        with mock.patch("apps.attendance.services.audit") as audit, mock.patch("apps.attendance.services.notify") as notify:
            self.scan()
        audit.assert_not_called()
        notify.assert_not_called()

    def test_the_same_member_at_another_event_is_fine(self):
        self.scan()
        other = make_event(title="Blood camp", status="LIVE")
        self.assertEqual(self.scan(eventId=other.pk).status_code, 201)
        self.assertEqual(events_attended(self.asha), 2)

    def test_database_rule_blocks_a_race_the_code_missed(self):
        self.scan()
        for source in ("qr", "manual"):
            with self.assertRaises(IntegrityError), transaction.atomic():
                Contribution.objects.create(member=self.asha, kind="event", source=source, event=self.event,
                                            title="x", occurred_on=date.today())

    def test_a_manual_check_in_and_a_scan_cannot_both_count(self):
        self.desk.post(MANUAL, {"jaagoId": self.asha.jaago_id, "reason": "Phone battery died"}, format="json")
        self.assertEqual(self.scan().status_code, 409)
        with self.assertRaises(DuplicateCheckin):
            record_activity(self.asha, "event", source="qr", event=self.event, verified_by=self.desk_user)
        self.assertEqual(events_attended(self.asha), 1)


class EventResolutionTests(Base):
    def test_no_live_event(self):
        self.event.status = "UPCOMING"
        self.event.save()
        r = self.scan()
        self.assertEqual((r.status_code, r.json()["error"]), (409, "No event is live right now."))
        self.assertFalse(Contribution.objects.exists())

    def test_two_live_events_need_a_choice(self):
        other = make_event(title="Blood camp", status="LIVE")
        self.assertEqual(self.scan().status_code, 400)
        self.assertEqual(self.scan(eventId=other.pk).status_code, 201)
        self.assertEqual(Contribution.objects.get().event, other)

    def test_a_chosen_event_must_be_live(self):
        done = make_event(title="Old drive", status="COMPLETED")
        self.assertEqual(self.scan(eventId=done.pk).status_code, 409)
        self.assertEqual(self.scan(eventId=99999).status_code, 404)
        self.assertEqual(self.scan(eventId=0).status_code, 400)
        self.assertEqual(self.scan(eventId="abc").status_code, 400)
        self.assertFalse(Contribution.objects.exists())


class RefusalTests(Base):
    def test_garbage_is_refused_with_the_screens_own_words(self):
        for bad in ("hello", "JG-2026-42", "JAAGO|x|y", "x" * 150):
            r = self.scan(bad)
            self.assertEqual((r.status_code, r.json()["error"]), (400, "Not a JAAGO member QR."), bad)
        self.assertEqual(self.desk.post(SCAN, {}, format="json").status_code, 400)
        self.assertEqual(self.scan("x" * 250).status_code, 400)

    def test_unknown_member(self):
        r = self.scan("JG-2026-9999", code="123456")
        self.assertEqual((r.status_code, r.json()["error"]), (404, "Member not found."))

    def test_a_forged_or_edited_qr_is_refused(self):
        forged = f"JAAGO|{self.asha.jaago_id}|{self.asha.pk + 100}|{self.code()}"
        r = self.scan(forged)
        self.assertEqual((r.status_code, r.json()["error"]), (400, "This QR does not match the member."))
        self.assertFalse(Contribution.objects.exists())

    def test_a_disabled_member_cannot_be_checked_in(self):
        self.asha.user.is_active = False
        self.asha.user.save()
        self.assertEqual(self.scan().status_code, 409)
        self.assertFalse(Contribution.objects.exists())


# --------------------------------------------------------------------------- the manual override

class ManualTests(Base):
    def manual(self, client=None, **extra):
        body = {"jaagoId": self.asha.jaago_id, "reason": "Phone battery died", **extra}
        return (client or self.desk).post(MANUAL, body, format="json")

    def test_marks_present_with_a_reason_and_flags_it(self):
        r = self.manual()
        self.assertEqual(r.status_code, 201)
        self.assertEqual((r.json()["manual"], r.json()["name"], r.json()["avatar"], r.json()["checkedIn"]),
                         (True, "Asha Rout", "/media/avatars/asha.jpg", 1))
        c = Contribution.objects.get()
        self.assertEqual((c.source, c.status, c.verified_by, c.review_note, c.event), ("manual", "VERIFIED", self.desk_user, "Phone battery died", self.event))

    def test_counts_like_a_scan(self):
        self.manual()
        self.assertEqual(events_attended(self.asha), 1)
        self.assertEqual(client_for(self.asha.user).get("/api/v1/member/impact/").json()["stats"]["missions"], 1)

    def test_shows_in_the_members_timeline_as_desk_verified(self):
        self.manual()
        row = client_for(self.asha.user).get("/api/v1/member/contributions/").json()["results"][0]
        self.assertEqual(row["verifiedBy"], "Local admin · desk")

    def test_the_reason_is_in_the_audit_log(self):
        with mock.patch("apps.attendance.services.audit") as audit, mock.patch("apps.attendance.services.notify") as notify:
            self.manual()
        audit.assert_called_once_with(self.desk_user, "attendance.manual",
                                      f"member={self.asha.pk} event={self.event.pk} reason=Phone battery died")
        notify.assert_called_once()

    def test_a_real_reason_is_required(self):
        for reason in ("", "   ", "dead", "x" * 9, None):
            self.assertEqual(self.manual(reason=reason).status_code, 400, reason)
        self.assertEqual(self.manual(reason="x" * 201).status_code, 400)
        self.assertEqual(self.desk.post(MANUAL, {"jaagoId": self.asha.jaago_id}, format="json").status_code, 400)
        self.assertFalse(Contribution.objects.exists())

    def test_bad_ids(self):
        for bad in ("hello", "JG-2026-42", "", "JG-2026-0042; DROP"):
            self.assertEqual(self.manual(jaagoId=bad).status_code, 400, bad)
        self.assertEqual(self.manual(jaagoId="JG-2026-9999").status_code, 404)

    def test_needs_a_live_event_and_blocks_duplicates_and_disabled_members(self):
        self.assertEqual(self.manual().status_code, 201)
        self.assertEqual(self.manual().status_code, 409)
        self.event.status = "COMPLETED"
        self.event.save()
        self.assertEqual(self.manual(jaagoId=make_member("B").jaago_id).status_code, 409)
        self.event.status = "LIVE"
        self.event.save()
        gone = make_member("C")
        gone.user.is_active = False
        gone.user.save()
        self.assertEqual(self.manual(jaagoId=gone.jaago_id).status_code, 409)

    def test_each_admin_has_a_cap_per_event(self):
        members = [make_member(f"M{i}") for i in range(MANUAL_LIMIT_PER_EVENT)]
        Contribution.objects.bulk_create([
            Contribution(member=m, kind="event", source="manual", status="VERIFIED", event=self.event,
                         verified_by=self.desk_user, title="x", occurred_on=date.today()) for m in members
        ])
        r = self.manual()
        self.assertEqual((r.status_code, r.json()["error"]), (429, "Manual check-in limit reached for this event. Ask the main admin."))
        other_desk = client_for(make_admin(Role.LOCAL_ADMIN, Team.ATTENDANCE))
        self.assertEqual(self.manual(client=other_desk).status_code, 201)  # another admin has their own allowance

    def test_it_is_rate_limited_and_only_for_the_attendance_team(self):
        for u in (self.asha.user, make_admin(Role.LOCAL_ADMIN, Team.EVENTS)):
            self.assertEqual(self.manual(client=client_for(u)).status_code, 403)
        self.assertIn(self.manual(client=APIClient()).status_code, (401, 403))
        codes = [self.desk.post(MANUAL, {"jaagoId": "bad"}, format="json").status_code for _ in range(22)]
        self.assertIn(429, codes[20:])


# --------------------------------------------------------------------------- who and how fast

class PermissionTests(Base):
    def test_only_the_attendance_team_and_main_admin_may_scan(self):
        refused = [client_for(self.asha.user), client_for(make_admin(Role.LOCAL_ADMIN, Team.EVENTS)), APIClient()]
        for c in refused:
            self.assertIn(self.scan(client=c).status_code, (401, 403))
        self.assertFalse(Contribution.objects.exists())

    def test_a_disabled_scanner_is_refused(self):
        self.desk_user.is_active = False
        self.desk_user.save()
        self.assertEqual(self.scan(client=client_for(self.desk_user)).status_code, 403)

    def test_a_local_admin_with_no_team_is_refused(self):
        from django.core.exceptions import ValidationError
        with self.assertRaises(ValidationError):  # Person 1's database refuses a local admin with no team, so there is none to refuse
            make_admin(Role.LOCAL_ADMIN, None)


class LimitsTests(Base):
    def test_scanning_is_rate_limited(self):
        codes = [self.desk.post(SCAN, {"payload": "nope"}, format="json").status_code for _ in range(125)]
        self.assertEqual(codes[:120], [400] * 120)
        self.assertIn(429, codes[120:])

    def test_a_scan_uses_few_queries(self):
        with self.assertNumQueries(10):  # live event, member, the audit transaction's savepoint (2), insert (+2 savepoint markers), audit row, the member's notification, running count
            self.scan()


class SecretsStayServerSideTests(SimpleTestCase):
    def test_no_secret_is_stored_on_the_profile(self):
        from apps.accounts.models import MemberProfile

        names = {f.name for f in MemberProfile._meta.get_fields()}
        self.assertFalse({n for n in names if "secret" in n})
        self.assertIn("qr_epoch", names)  # only the revocation counter
