"""Prototype PDF tamper-risk model, trained on SYNTHETIC data. Advisory only."""
import io
import random

from PyPDF2 import PdfReader
from sklearn.linear_model import LogisticRegression

NAMES = ["Saved again after creation", "Made or changed with an editing tool", "Modified date differs from created date"]
EDITORS = ("photoshop", "ilovepdf", "smallpdf", "sejda", "pdfescape", "canva", "gimp", "foxit phantom")


def _train():
    rng = random.Random(42)
    X, y = [], []
    for i in range(2000):
        fake = i % 2
        probs = (0.7, 0.6, 0.75) if fake else (0.08, 0.05, 0.15)
        X.append([int(rng.random() < p) for p in probs])
        y.append(fake)
    return LogisticRegression().fit(X, y)


MODEL = _train()


def scan_pdf(data: bytes) -> dict:
    meta = PdfReader(io.BytesIO(data)).metadata or {}
    tools = f"{meta.get('/Producer', '')} {meta.get('/Creator', '')}".lower()
    created, modified = meta.get("/CreationDate"), meta.get("/ModDate")
    x = [
        int(data.count(b"%%EOF") > 1),
        int(any(e in tools for e in EDITORS)),
        int(bool(created and modified and created != modified)),
    ]
    risk = float(MODEL.predict_proba([x])[0][1])
    return {
        "risk_percent": round(risk * 100),
        "level": "HIGH" if risk >= 0.7 else "MEDIUM" if risk >= 0.4 else "LOW",
        "reasons": [n for n, v in zip(NAMES, x) if v],
        "note": "Prototype trained on synthetic data. Not proof of fraud or authenticity.",
    }
