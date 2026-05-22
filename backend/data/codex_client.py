"""GraphQL client for Codex Supergraph with API-key auth and MPP 402 fallback."""
from __future__ import annotations

import json
from typing import Any

import httpx
import structlog

from backend.config import settings

log = structlog.get_logger()

CODEX_ENDPOINT = "https://graph.codex.io/graphql"
MANTLE_NETWORK_ID = 5000

# ---------------------------------------------------------------------------
# GraphQL query strings (from codex-supergraph skill query-templates)
# ---------------------------------------------------------------------------

QUERY_GET_NETWORKS = """
query GetNetworks {
  getNetworks { id name }
}
"""

QUERY_GET_TOKEN_PRICES = """
query GetTokenPrices($inputs: [GetPriceInput!]!) {
  getTokenPrices(inputs: $inputs) {
    address
    networkId
    priceUsd
    timestamp
  }
}
"""

QUERY_FILTER_TOKENS = """
query FilterTokens(
  $filters: TokenFilters
  $statsType: TokenPairStatisticsType
  $rankings: [TokenRanking]
  $limit: Int
  $offset: Int
) {
  filterTokens(
    filters: $filters
    statsType: $statsType
    rankings: $rankings
    limit: $limit
    offset: $offset
  ) {
    count
    page
    results {
      priceUSD
      marketCap
      buyVolume24
      sellVolume24
      volume24
      circulatingMarketCap
      liquidity
      txnCount24
      holders
      token {
        info {
          address
          name
          symbol
          networkId
        }
      }
    }
  }
}
"""

QUERY_LIST_PAIRS = """
query ListPairs($tokenAddress: String!, $networkId: Int!) {
  listPairsWithMetadataForToken(tokenAddress: $tokenAddress, networkId: $networkId) {
    results {
      pair {
        address
        networkId
        token0
        token1
      }
      volume
      liquidity
    }
  }
}
"""

QUERY_PAIR_METADATA = """
query PairMetadata($pairId: String!) {
  pairMetadata(pairId: $pairId) {
    id
    pairAddress
    networkId
    liquidity
    price
    priceChange24
    volume24
    token0 { address symbol name }
    token1 { address symbol name }
  }
}
"""

QUERY_GET_BARS = """
query GetBars(
  $symbol: String!
  $from: Int!
  $to: Int!
  $resolution: String!
  $countback: Int
  $removeEmptyBars: Boolean
) {
  getBars(
    symbol: $symbol
    from: $from
    to: $to
    resolution: $resolution
    countback: $countback
    removeEmptyBars: $removeEmptyBars
  ) { t o h l c volume }
}
"""

QUERY_GET_TOKEN_BARS = """
query GetTokenBars(
  $symbol: String!
  $from: Int!
  $to: Int!
  $resolution: String!
  $countback: Int
  $removeEmptyBars: Boolean
) {
  getTokenBars(
    symbol: $symbol
    from: $from
    to: $to
    resolution: $resolution
    countback: $countback
    removeEmptyBars: $removeEmptyBars
  ) { t o h l c volume }
}
"""


class CodexClientError(Exception):
    """Raised when a Codex Supergraph request fails."""


class CodexClient:
    """Async GraphQL client for Codex Supergraph.

    Supports two authentication modes:
    1. API-key auth (``Authorization: <key>`` header).
    2. MPP 402 challenge/credential fallback when no key is configured.
    """

    def __init__(self, api_key: str | None = None, timeout: float = 30.0) -> None:
        self._api_key = api_key or settings.codex_api_key
        self._timeout = timeout
        self._client: httpx.AsyncClient | None = None

    # -- lifecycle -----------------------------------------------------------

    async def _get_client(self) -> httpx.AsyncClient:
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(timeout=self._timeout)
        return self._client

    async def close(self) -> None:
        if self._client and not self._client.is_closed:
            await self._client.aclose()
            self._client = None

    async def __aenter__(self) -> "CodexClient":
        return self

    async def __aexit__(self, *exc: Any) -> None:
        await self.close()

    # -- low-level -----------------------------------------------------------

    def _auth_headers(self, extra: dict[str, str] | None = None) -> dict[str, str]:
        headers: dict[str, str] = {"Content-Type": "application/json"}
        if self._api_key:
            headers["Authorization"] = self._api_key
        if extra:
            headers.update(extra)
        return headers

    async def _execute_query(
        self,
        query: str,
        variables: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Execute a GraphQL query with automatic MPP 402 retry."""
        client = await self._get_client()
        payload: dict[str, Any] = {"query": query}
        if variables:
            payload["variables"] = variables

        body = json.dumps(payload)
        headers = self._auth_headers()

        # First attempt
        resp = await client.post(CODEX_ENDPOINT, content=body, headers=headers)

        # MPP fallback: if 402 and we have no API key, solve the challenge
        if resp.status_code == 402 and not self._api_key:
            credential = self._solve_mpp_challenge(resp)
            if credential:
                headers["Authorization"] = f"Payment {credential}"
                resp = await client.post(
                    CODEX_ENDPOINT, content=body, headers=headers
                )

        if resp.status_code == 429:
            log.warning("codex_rate_limited", status=resp.status_code)
            raise CodexClientError("Rate limited by Codex Supergraph (429)")

        if resp.status_code >= 400:
            log.error(
                "codex_request_failed",
                status=resp.status_code,
                body=resp.text[:500],
            )
            raise CodexClientError(
                f"Codex request failed ({resp.status_code}): {resp.text[:300]}"
            )

        result = resp.json()
        if "errors" in result:
            log.error("codex_graphql_errors", errors=result["errors"])
            raise CodexClientError(
                f"GraphQL errors: {json.dumps(result['errors'][:3])}"
            )
        return result.get("data", {})

    @staticmethod
    def _solve_mpp_challenge(resp: httpx.Response) -> str | None:
        """Extract and return the first MPP credential from a 402 response.

        The 402 body or ``WWW-Authenticate`` header contains challenge info.
        For simplicity we pick the first ``Payment`` challenge value.
        In production the client would sign a proof here.
        """
        www_auth = resp.headers.get("WWW-Authenticate", "")
        # Expected pattern: "Payment challenge=<base64url>"
        if "Payment" in www_auth:
            parts = www_auth.split("Payment", 1)
            if len(parts) > 1:
                challenge = parts[1].strip().split(",", 1)[0].strip()
                return challenge

        # Fallback: try parsing the response body for challenge info
        try:
            body = resp.json()
            challenges = body.get("challenges", [])
            if challenges:
                return challenges[0].get("credential", "")
        except Exception:  # noqa: BLE001
            pass
        return None

    # -- public API ----------------------------------------------------------

    async def get_networks(self) -> list[dict[str, Any]]:
        """Return available networks (``[{id, name}]``)."""
        data = await self._execute_query(QUERY_GET_NETWORKS)
        return data.get("getNetworks", [])

    async def get_token_prices(self, inputs: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Get token prices for a list of ``{address, networkId}`` inputs."""
        data = await self._execute_query(
            QUERY_GET_TOKEN_PRICES, {"inputs": inputs}
        )
        return data.get("getTokenPrices", [])

    async def filter_tokens(
        self,
        filters: dict[str, Any] | None = None,
        rankings: list[dict[str, str]] | None = None,
        limit: int = 25,
        offset: int = 0,
    ) -> dict[str, Any]:
        """Discover / search tokens with optional filters and rankings."""
        variables: dict[str, Any] = {
            "rankings": rankings or [{"attribute": "volume24", "direction": "DESC"}],
            "limit": min(limit, 200),
            "offset": offset,
        }
        if filters is not None:
            variables["filters"] = filters
        data = await self._execute_query(QUERY_FILTER_TOKENS, variables)
        return data.get("filterTokens", {})

    async def list_pairs_for_token(
        self, token_address: str, network_id: int = MANTLE_NETWORK_ID
    ) -> list[dict[str, Any]]:
        """Get pairs containing *token_address* on *network_id*."""
        data = await self._execute_query(
            QUERY_LIST_PAIRS,
            {"tokenAddress": token_address, "networkId": network_id},
        )
        pairs_resp = data.get("listPairsWithMetadataForToken", {})
        return pairs_resp.get("results", [])

    async def get_pair_metadata(
        self, pair_address: str, network_id: int = MANTLE_NETWORK_ID
    ) -> dict[str, Any] | None:
        """Return metadata for a single pair (TVL, volume, price, etc.)."""
        pair_id = f"{pair_address}:{network_id}"
        data = await self._execute_query(QUERY_PAIR_METADATA, {"pairId": pair_id})
        return data.get("pairMetadata")

    async def get_bars(
        self,
        pair_address: str,
        network_id: int,
        resolution: str,
        from_ts: int,
        to_ts: int,
        countback: int | None = None,
    ) -> list[dict[str, Any]]:
        """Get OHLCV bars for a pair. ``symbol`` is ``pairAddress:networkId``."""
        symbol = f"{pair_address}:{network_id}"
        variables: dict[str, Any] = {
            "symbol": symbol,
            "from": from_ts,
            "to": to_ts,
            "resolution": resolution,
            "removeEmptyBars": True,
        }
        if countback is not None:
            variables["countback"] = countback
        data = await self._execute_query(QUERY_GET_BARS, variables)
        return data.get("getBars", [])

    async def get_token_bars(
        self,
        token_address: str,
        network_id: int,
        resolution: str,
        from_ts: int,
        to_ts: int,
        countback: int | None = None,
    ) -> list[dict[str, Any]]:
        """Get aggregated OHLCV bars for a token across top-liquidity pairs."""
        symbol = f"{token_address}:{network_id}"
        variables: dict[str, Any] = {
            "symbol": symbol,
            "from": from_ts,
            "to": to_ts,
            "resolution": resolution,
            "removeEmptyBars": True,
        }
        if countback is not None:
            variables["countback"] = countback
        data = await self._execute_query(QUERY_GET_TOKEN_BARS, variables)
        return data.get("getTokenBars", [])
