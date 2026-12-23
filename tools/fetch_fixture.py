"""Download a level by its code, for use as a test fixture.

    python tools/fetch_fixture.py ABCD-1234 [ABCD-5678 ...]

Reads BC_* from .env. Signs in anonymously and reuses that profile (identity.json, not committed).
"""
import hashlib
import json
import pathlib
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
FIXTURES = ROOT / "test" / "fixtures"
IDENTITY = ROOT / "identity.json"


class Backend:
    def __init__(self):
        lines = (ROOT / ".env").read_text(encoding="utf-8").splitlines()
        self.env = dict(line.split("=", 1) for line in lines if "=" in line and not line.startswith("#"))
        self.session, self.packet = "", 0

    def call(self, service, operation, data):
        env = self.env
        body = json.dumps({"messages": [{"service": service, "operation": operation, "data": data}],
                           "gameId": env["BC_APP_ID"], "sessionId": self.session, "packetId": self.packet},
                          separators=(",", ":")).encode()
        self.packet += 1
        signature = hashlib.md5(body + env["BC_APP_SECRET"].encode()).hexdigest().upper()
        request = urllib.request.Request(env["BC_SERVER_URL"], body, {
            "Content-Type": "application/json", "X-APPID": env["BC_APP_ID"], "X-SIG": signature})
        try:
            reply = json.load(urllib.request.urlopen(request, timeout=30))
        except urllib.error.HTTPError as error:
            reply = json.load(error)
        message = reply["responses"][0]
        if message["status"] != 200:
            raise RuntimeError(f"{service}/{operation}: {message.get('status')} {message.get('reason_code')}")
        self.session = message["data"].get("sessionId", self.session)
        return message["data"]

    def sign_in(self):
        saved = json.loads(IDENTITY.read_text()) if IDENTITY.exists() else {}
        anonymous = saved.get("anonymousId") or str(uuid.uuid4())
        app = self.env["BC_APP_ID"]
        data = self.call("authenticationV2", "AUTHENTICATE", {
            "externalId": anonymous, "authenticationToken": "", "authenticationType": "Anonymous",
            "forceCreate": True, "compressResponses": False, "profileId": saved.get("profileId", ""),
            "anonymousId": anonymous, "gameId": app, "releasePlatform": "WINDOWS",
            "gameVersion": self.env.get("BC_APP_VERSION", "1.0.0"), "clientLibVersion": "4.12.2",
            "clientLib": "csharp-unity",
            "extraJson": {"@class": ".DeviceAuthenticationRequest", "displayName": "map-preview"}})
        IDENTITY.write_text(json.dumps({"anonymousId": anonymous, "profileId": data.get("userId", "")}))

    def level(self, code):
        name = "events/getleveluploadurl"
        reply = self.call("script", "RUN", {"scriptName": name, "scriptData": {
            "eventKey": name, "code": code, "scriptData": {}, "incrementGetCount": 0, "maxLevelVersion": 999}})
        info = reply["response"].get("scriptData") or reply["response"]
        url = info.get("url")
        if not url:
            raise RuntimeError(f"no level file; reply keys {sorted(info)}")
        cut = url.index("uploadedLevels") + 15
        url = url[:cut] + urllib.parse.quote(url[cut:], safe="")
        return info, urllib.request.urlopen(url, timeout=30).read(2_000_001)


def main():
    codes = [re.sub(r"[^A-Z0-9]", "", c.upper()) for c in sys.argv[1:]]
    if not codes or any(len(c) != 8 for c in codes):
        raise SystemExit(__doc__)
    backend = Backend()
    backend.sign_in()
    for code in codes:
        shown = f"{code[:4]}-{code[4:]}"
        try:
            info, data = backend.level(code)
        except (RuntimeError, urllib.error.URLError, ValueError) as error:
            print(f"{shown}: {error}")
            continue
        (FIXTURES / f"{shown}.level").write_bytes(data)
        print(f"{shown}: {len(data)} bytes, {info.get('levelType')}, archived={info.get('archived', False)}")


if __name__ == "__main__":
    main()
