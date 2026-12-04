"""Тесты источников CSV: основной файл + обновления. Запуск: python csv_sources_tests.py"""
import unittest
from csv_sources import compose, update_channel, discover


def rows(channel, dates, value):
    return [{'channel': channel, 'grain': 'day', 'date': d, 'id': 1, 'status': '0', 'rating': None, 'events': value, 'sends': value, 'answers': 1, 'csi': None}
            for d in dates]


class ComposeTests(unittest.TestCase):
    def test_base_until_update_start(self):
        base = rows('communication', ['2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02'], 10)
        upd = rows('communication', ['2026-11-01', '2026-11-02', '2026-11-03'], 20)
        out, summary = compose([{'name': 'push-sms.csv', 'channel': 'communication', 'role': 'base', 'rows': base},
                                {'name': 'push-sms-update-2026-11-01.csv', 'channel': 'communication', 'role': 'update', 'rows': upd}])
        by_date = {r['date']: r['sends'] for r in out}
        self.assertEqual(by_date, {'2026-10-30': 10, '2026-10-31': 10, '2026-11-01': 20, '2026-11-02': 20, '2026-11-03': 20})
        self.assertEqual(summary['push-sms.csv']['ignored'], 2)
        self.assertEqual(summary['push-sms.csv']['usedTo'], '2026-10-31')
        self.assertIn('не учтено строк вне периода: 2', summary['push-sms.csv']['note'])

    def test_chain_of_updates(self):
        base = rows('communication', ['2026-10-31'], 1)
        nov = rows('communication', ['2026-11-01', '2026-11-30', '2026-12-01'], 2)
        dec = rows('communication', ['2026-12-01', '2026-12-02'], 3)
        out, summary = compose([{'name': 'push-sms.csv', 'channel': 'communication', 'role': 'base', 'rows': base},
                                {'name': 'push-sms-update-a.csv', 'channel': 'communication', 'role': 'update', 'rows': nov},
                                {'name': 'push-sms-update-b.csv', 'channel': 'communication', 'role': 'update', 'rows': dec}])
        self.assertEqual({r['date']: r['sends'] for r in out}, {'2026-10-31': 1, '2026-11-01': 2, '2026-11-30': 2, '2026-12-01': 3, '2026-12-02': 3})
        self.assertEqual(summary['push-sms-update-a.csv']['ignored'], 1)

    def test_same_start_last_name_wins(self):
        a = rows('communication', ['2026-11-01'], 5)
        b = rows('communication', ['2026-11-01'], 7)
        out, summary = compose([{'name': 'push-sms-update-1.csv', 'channel': 'communication', 'role': 'update', 'rows': a},
                                {'name': 'push-sms-update-2.csv', 'channel': 'communication', 'role': 'update', 'rows': b}])
        self.assertEqual([r['sends'] for r in out], [7])
        self.assertEqual(summary['push-sms-update-1.csv']['used'], 0)

    def test_channels_independent(self):
        push = rows('communication', ['2026-11-05'], 1)
        screen = rows('success_screen', ['2026-10-01', '2026-11-05'], 9)
        out, _ = compose([{'name': 'push-sms-update.csv', 'channel': 'communication', 'role': 'update', 'rows': push},
                          {'name': 'success-screen.csv', 'channel': 'success_screen', 'role': 'base', 'rows': screen}])
        self.assertEqual(len(out), 3)

    def test_names(self):
        self.assertEqual(update_channel('push-sms-update-2026-11-01.csv'), 'communication')
        self.assertEqual(update_channel('Success-Screen-Update.CSV'), 'success_screen')
        self.assertIsNone(update_channel('push-sms.csv'))


if __name__ == '__main__':
    unittest.main()
