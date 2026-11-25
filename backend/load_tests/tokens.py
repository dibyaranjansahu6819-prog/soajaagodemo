"""Hands each virtual user its own seeded account. No Django, no network.

One account per virtual user, never shared: refresh tokens are single-use (rotated), so two users on one account
would invalidate each other. Extra virtual users beyond the number of minted accounts simply stop.
"""
try:
    from load_tests.safety import Account
except ImportError:  # run as `locust -f load_tests/locustfile.py`: this folder is on sys.path
    from safety import Account


class TokenPool:
    def __init__(self, accounts: list[Account]):
        self._accounts = list(accounts)
        self._next = 0
        self.refused = 0

    @property
    def size(self) -> int:
        return len(self._accounts)

    def claim(self):
        """The next unused account, or None once every account is taken."""
        if self._next >= len(self._accounts):
            self.refused += 1
            return None
        account = self._accounts[self._next]
        self._next += 1
        return account

    def peer_profile_id(self, account: Account):
        """The profile id of ANOTHER seeded member (used to check that reading it is refused), or None."""
        if len(self._accounts) < 2:
            return None
        for other in self._accounts:
            if other.profile_id != account.profile_id:
                return other.profile_id
        return None
