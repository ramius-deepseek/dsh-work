import unittest
from datetime import date, datetime, timezone

from kiwoom_autotrade.timeutil import KST, is_market_open, to_kst


class MarketHoursTests(unittest.TestCase):
    def test_weekday_session_boundaries(self):
        # 2026-12-29 is a Tuesday
        self.assertFalse(
            is_market_open(datetime(2026, 12, 29, 8, 59, tzinfo=KST))
        )
        self.assertTrue(is_market_open(datetime(2026, 12, 29, 9, 0, tzinfo=KST)))
        self.assertTrue(
            is_market_open(datetime(2026, 12, 29, 15, 29, 59, tzinfo=KST))
        )
        self.assertFalse(
            is_market_open(datetime(2026, 12, 29, 15, 30, tzinfo=KST))
        )

    def test_weekend_is_closed(self):
        self.assertFalse(
            is_market_open(datetime(2026, 12, 26, 10, 0, tzinfo=KST))
        )
        self.assertFalse(
            is_market_open(datetime(2026, 12, 27, 10, 0, tzinfo=KST))
        )

    def test_holiday_is_closed(self):
        holiday = date(2026, 12, 25)
        self.assertFalse(
            is_market_open(
                datetime(2026, 12, 25, 10, 0, tzinfo=KST), frozenset({holiday})
            )
        )
        self.assertTrue(
            is_market_open(datetime(2026, 12, 29, 10, 0, tzinfo=KST), frozenset({holiday}))
        )

    def test_naive_datetimes_are_treated_as_kst(self):
        self.assertTrue(is_market_open(datetime(2026, 12, 29, 10, 0)))
        self.assertFalse(is_market_open(datetime(2026, 12, 29, 16, 0)))

    def test_aware_utc_is_converted_to_kst(self):
        # 00:00 UTC == 09:00 KST
        self.assertTrue(
            is_market_open(datetime(2026, 12, 29, 0, 0, tzinfo=timezone.utc))
        )
        # 06:30 UTC == 15:30 KST
        self.assertFalse(
            is_market_open(datetime(2026, 12, 29, 6, 30, tzinfo=timezone.utc))
        )

    def test_to_kst(self):
        local = to_kst(datetime(2026, 12, 29, 10, 0))
        self.assertEqual(local.tzinfo, KST)
        converted = to_kst(datetime(2026, 12, 29, 1, 0, tzinfo=timezone.utc))
        self.assertEqual(converted.hour, 10)
        self.assertEqual(converted.tzinfo, KST)


if __name__ == "__main__":
    unittest.main()
