"""Send the active FraudX model's synthetic OpenAPI example using Python 3.11."""

import argparse
import json
import sys
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="http://127.0.0.1:8001")
    parser.add_argument("--print-request", action="store_true", help="Print the JSON without scoring")
    parser.add_argument("--invalid", action="store_true", help="Send hour 25 to demonstrate HTTP 422")
    args = parser.parse_args()
    base = args.base_url.rstrip("/")

    try:
        with urlopen(f"{base}/openapi.json", timeout=10) as response:
            spec = json.load(response)
        content = spec["paths"]["/predict"]["post"]["requestBody"]["content"]
        payload = content["application/json"]["example"]
        if args.invalid:
            payload["features"]["TransactionHour"] = 25
        if args.print_request:
            print(json.dumps(payload, indent=2))
            return 0

        request = Request(
            f"{base}/predict",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        with urlopen(request, timeout=10) as response:
            print(json.dumps(json.load(response), indent=2))
    except HTTPError as exc:
        print(f"HTTP {exc.code}: {exc.read().decode('utf-8', errors='replace')}", file=sys.stderr)
        return 1
    except (URLError, TimeoutError) as exc:
        print(f"Could not reach {base}: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
