"""Deploy SentinelChainTrustRegistry to Polygon Amoy and register the demo issuer.

Before running: npm install, fill .env, then open /demo and run Step 3 once
(this creates the demo issuer organisation in MongoDB).
"""
import json, sys
from pathlib import Path

import solcx
from pymongo import MongoClient
from web3 import Web3
from web3.middleware import ExtraDataToPOAMiddleware

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from app.core.config import settings  # noqa: E402

ORG = "Guided Demo National University"


def main():
    org = MongoClient(settings.MONGODB_URI).get_default_database()["organizations"].find_one({"name": ORG})
    if not org:
        sys.exit("Demo issuer not found. Run /demo up to Step 3 first.")
    w3 = Web3(Web3.HTTPProvider(settings.POLYGON_RPC_URL))
    w3.middleware_onion.inject(ExtraDataToPOAMiddleware, layer=0)
    acct = w3.eth.account.from_key(settings.PRIVATE_KEY)

    def send(call):
        tx = call.build_transaction({"from": acct.address, "nonce": w3.eth.get_transaction_count(acct.address, "pending")})
        h = w3.eth.send_raw_transaction(acct.sign_transaction(tx).raw_transaction)
        return w3.eth.wait_for_transaction_receipt(h, timeout=180)

    solcx.install_solc("0.8.28")
    name = "SentinelChainTrustRegistry"
    src = ROOT / "app" / "contracts" / f"{name}.sol"
    out = solcx.compile_files(
        [str(src)], output_values=["abi", "bin"], solc_version="0.8.28",
        import_remappings={"@openzeppelin/": str(ROOT / "node_modules" / "@openzeppelin") + "/"},
        allow_paths=str(ROOT), evm_version="cancun",
    )
    c = next(v for k, v in out.items() if k.endswith(":" + name))
    address = send(w3.eth.contract(abi=c["abi"], bytecode=c["bin"]).constructor()).contractAddress
    registry = w3.eth.contract(address=address, abi=c["abi"])
    ref = bytes.fromhex(org["org_ref"].removeprefix("0x"))
    send(registry.functions.registerIssuer(ref, acct.address))
    (src.parent / f"{name}.abi.json").write_text(json.dumps(c["abi"], indent=2))
    print(f"Done. Add this to .env and restart the backend:\nCONTRACT_ADDRESS={address}")


if __name__ == "__main__":
    main()
