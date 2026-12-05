import unittest
from examples.python.webhook import verify_webhook

class WebhookTests(unittest.TestCase):
    def test_vector(self):
        d=dict(amount=1,channel="online | e-commerce",currency="EGP",kashierOrderId="9ad06b17-755b-4e21-9774-aff3e2726ac9",merchantOrderId=1653481557813,method="card",orderReference="TEST-ORD-38855",status="SUCCESS",transactionId="TX-249893963",transactionResponseCode="00")
        d["signatureKeys"]=list(reversed(d))
        sig="9610477b2255b2a8ef84fd89adfaa5f1305ff9c20324205851890f1ea03109f4"
        self.assertTrue(verify_webhook({"data":d},sig,"11111"))
        d["amount"]=2
        self.assertFalse(verify_webhook({"data":d},sig,"11111"))
        self.assertFalse(verify_webhook({},sig,"11111"))
