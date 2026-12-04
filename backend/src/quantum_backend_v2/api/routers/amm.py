"""Authenticated, read-only Arbitrum AMM analysis."""

from __future__ import annotations

import asyncio
from typing import Annotated, Any, Self

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StrictInt, model_validator

from quantum_backend_v2.api.deps.auth import CurrentUser
from quantum_backend_v2.application.amm_analysis import analyze_liquidity, validate_ranges
from quantum_backend_v2.application.amm_fee_policy import competitive_fee_quote
from quantum_backend_v2.application.amm_market_data import (
    ARBITRUM_ONE_MARKET_DATA,
    MAX_BLOCK_SPAN,
    AmmMarketDataError,
    load_swap_window,
)
from quantum_backend_v2.application.peer_tasks import PeerTaskDispatcher
from quantum_backend_v2.chains.rpc import RpcConfigurationError, resolve_rpc_url

_Block = Annotated[StrictInt, Field(ge=0, le=2**63 - 1)]
_RawAmount = Annotated[str, Field(pattern=r"^(0|[1-9][0-9]{0,77})$")]


class LiquidityAnalysisRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    first_block: _Block
    training_end_block: _Block
    last_block: _Block
    capital_usdc: float = Field(default=1000, ge=1, le=1_000_000, allow_inf_nan=False)
    gas_usdc: float = Field(default=0, ge=0, le=1_000_000, allow_inf_nan=False)
    shortfall_bps: float = Field(default=50, ge=1, le=10_000, allow_inf_nan=False)
    ranges: tuple[tuple[StrictInt, StrictInt], ...] | None = Field(
        default=None, min_length=4, max_length=6
    )

    @model_validator(mode="after")
    def _check_ranges_and_limits(self) -> Self:
        if not self.first_block <= self.training_end_block < self.last_block:
            raise ValueError("Use first_block <= training_end_block < last_block.")
        if (
            max(
                self.training_end_block - self.first_block + 1,
                self.last_block - self.training_end_block,
            )
            > MAX_BLOCK_SPAN
        ):
            raise ValueError(f"Each window can contain at most {MAX_BLOCK_SPAN} blocks.")
        if self.gas_usdc > self.capital_usdc:
            raise ValueError("Gas costs cannot exceed capital.")
        if self.ranges is not None:
            validate_ranges(self.ranges)
        return self


class CompetitiveFeeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    gross_output: _RawAmount
    rival_output: _RawAmount
    edge_pips: Annotated[StrictInt, Field(ge=0, le=1_000_000)] = 100
    max_fee_pips: Annotated[StrictInt, Field(ge=0, le=1_000_000)] = 10_000


def build_amm_router(*, dispatcher: PeerTaskDispatcher) -> APIRouter:
    router = APIRouter(prefix="/api/v1/amm/arbitrum", tags=["arbitrum-amm"])
    concurrency_limit = asyncio.Semaphore(2)

    @router.post("/analyze")
    async def run_analysis(body: LiquidityAnalysisRequest, _user: CurrentUser) -> dict[str, Any]:
        """Compare range policies and estimate execution shortfall from finalized swaps."""
        try:
            rpc_url = resolve_rpc_url(ARBITRUM_ONE_MARKET_DATA)
        except RpcConfigurationError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from None

        try:
            async with asyncio.timeout(60), concurrency_limit:
                async with httpx.AsyncClient(timeout=8) as client:
                    training = await load_swap_window(
                        client, rpc_url, body.first_block, body.training_end_block
                    )
                    holdout = await load_swap_window(
                        client, rpc_url, body.training_end_block + 1, body.last_block
                    )
                return await analyze_liquidity(
                    training,
                    holdout,
                    capital_usdc=body.capital_usdc,
                    gas_usdc=body.gas_usdc,
                    shortfall_bps=body.shortfall_bps,
                    candidates=body.ranges,
                    dispatcher=dispatcher,
                )
        except TimeoutError:
            raise HTTPException(status_code=504, detail="Arbitrum analysis timed out.") from None
        except AmmMarketDataError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from None
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from None

    @router.post("/competitive-fee")
    async def quote_fee(
        body: CompetitiveFeeRequest, _user: CurrentUser
    ) -> dict[str, str | int | bool]:
        """Return an unsigned output-fee calculation using same-unit quotes."""
        try:
            quote = competitive_fee_quote(
                int(body.gross_output),
                int(body.rival_output),
                edge_pips=body.edge_pips,
                max_fee_pips=body.max_fee_pips,
            )
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from None
        return {
            **quote,
            **{key: str(quote[key]) for key in ("min_output", "user_output", "fee_amount")},
        }

    return router
