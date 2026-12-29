import unittest
from model import FLEETS, ROAD, simulate


class TestLoop(unittest.TestCase):
    def test_one_order(self):
        # 一圈 56 秒，装 5 秒，卸 8 秒
        self.assertEqual(simulate(1, jobs=1)['seconds'], 69)

    def test_scenarios(self):
        for n in FLEETS:
            for drop in [4, 8]:
                frames = simulate(n, drop=drop)['frames']
                self.assertEqual(frames[-1][0], 60)
                self.assertEqual(sum(state == 3 for _, _, cars in frames[:-1]
                                     for _, state in cars), 60 * drop)
                for _, _, cars in frames:
                    self.assertEqual(len({p for p, _ in cars}), n)
                    self.assertTrue(all(0 <= p < len(ROAD) for p, _ in cars))


if __name__ == '__main__':
    unittest.main()
