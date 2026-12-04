"""The deployed copy comparison must detect a partial producer rollout."""
import unittest
from forward_only_cross_league_audit import check_shared_producer_modules


class SharedProducerModuleTests(unittest.TestCase):
    def test_matching_source_is_accepted(self):
        self.assertEqual(check_shared_producer_modules(lambda repo, path: path), [])

    def test_one_changed_copy_is_reported(self):
        def read(repo, path):
            if repo == "nhl-gamebook-dashboard" and path == "adaptive_monitor.py":
                return "diverged"
            return path

        drift = check_shared_producer_modules(read)
        self.assertEqual(len(drift), 1)
        self.assertIn("nhl-gamebook-dashboard/adaptive_monitor.py", drift[0])
