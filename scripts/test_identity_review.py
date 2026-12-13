import unittest
from identity_review import enrich


class IdentityReviewTest(unittest.TestCase):
    def test_verified_bulk_carrier_without_photo(self):
        ship = dict(name='  Unity   Grit ', type='BULK CARRIER')
        registry = {'9774290': dict(name='Unity Grit', type='Bulk Carrier')}
        self.assertEqual(enrich([ship], registry), [])
        self.assertEqual(ship['imo'], '9774290')

    def test_new_and_ambiguous_names_remain_unassigned(self):
        bulk = dict(name='A', type='Bulk Carrier')
        tanker = dict(name='A', type='Tanker')
        rows = [bulk, tanker, tanker.copy()]
        pending = enrich(rows, {'1': bulk.copy(), '2': bulk.copy()})
        self.assertEqual([p['reason'] for p in pending], ['ambiguous','unreviewed'])
        self.assertFalse(any('imo' in ship for ship in rows))
