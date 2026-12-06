import unittest

from main import app


class RouteRegistrationTests(unittest.TestCase):
    def test_costings_routes_are_registered(self):
        costings_operations = app.openapi()["paths"]["/api/costings"]

        self.assertIn("get", costings_operations)
        self.assertIn("post", costings_operations)
