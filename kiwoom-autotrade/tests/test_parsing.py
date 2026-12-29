import unittest

from kiwoom_autotrade.parsing import to_float, to_int


class ToIntTests(unittest.TestCase):
    def test_parses_kiwoom_number_formats(self):
        self.assertEqual(to_int("+70000"), 70000)
        self.assertEqual(to_int("-125700"), -125700)
        self.assertEqual(to_int("000000059000"), 59000)
        self.assertEqual(to_int("1,234"), 1234)
        self.assertEqual(to_int(" 42 "), 42)
        self.assertEqual(to_int(12), 12)
        self.assertEqual(to_int(12.9), 12)

    def test_empty_values_become_zero(self):
        for value in (None, "", "  ", "+", "-"):
            with self.subTest(value=value):
                self.assertEqual(to_int(value), 0)

    def test_garbage_raises(self):
        with self.assertRaises(ValueError):
            to_int("abc")


class ToFloatTests(unittest.TestCase):
    def test_parses_rates_and_percentages(self):
        self.assertEqual(to_float("+1.25"), 1.25)
        self.assertEqual(to_float("-0.71"), -0.71)
        self.assertEqual(to_float("1,234.5%"), 1234.5)
        self.assertEqual(to_float("46.25"), 46.25)
        self.assertEqual(to_float(""), 0.0)
        self.assertEqual(to_float(None), 0.0)


if __name__ == "__main__":
    unittest.main()
