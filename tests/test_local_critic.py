import unittest
from v3.local_critic import validate
class CriticTests(unittest.TestCase):
 def test_valid(self):
  x={"findings":[{"issue":"Spacing","evidence":"Two adjacent labels","severity":"low","fix":"Increase gap"}]};self.assertEqual(validate(x),x)
 def test_rejects(self):
  for x in [None,{"findings":[{}]},{"findings":[],"release":True},{"findings":[{"issue":"x","evidence":"x","severity":"critical","fix":"x"}]}]:
   with self.assertRaises(ValueError):validate(x)
if __name__=="__main__":unittest.main()
