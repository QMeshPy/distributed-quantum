"""Read-only competitive fees for AMM output quotes."""

PIPS_PER_UNIT = 1_000_000
MAX_TOKEN_AMOUNT = 2**256 - 1


def competitive_fee_quote(
    gross_output: int,
    rival_output: int,
    *,
    edge_pips: int = 100,
    max_fee_pips: int = 10_000,
) -> dict[str, int | bool]:
    """Quote an output fee using raw token units and FeeLast rounding.

    Source for the rounding policy:
    https://github.com/Arnab-Afk/ethglobalmumbai/blob/20b374ee21a54deddc8278f65559349cdf205c96/packages/fee-last/quoter/fee.mjs
    """
    for field, value, maximum in (
        ("gross_output", gross_output, MAX_TOKEN_AMOUNT),
        ("rival_output", rival_output, MAX_TOKEN_AMOUNT),
        ("edge_pips", edge_pips, PIPS_PER_UNIT),
        ("max_fee_pips", max_fee_pips, PIPS_PER_UNIT),
    ):
        if type(value) is not int or not 0 <= value <= maximum:
            raise ValueError(f"{field} must be an integer from 0 through {maximum}")

    min_output = rival_output + max(1, rival_output * edge_pips // PIPS_PER_UNIT)
    surplus = gross_output - min_output
    fee_pips = 0
    if surplus > 0:
        fee_pips = min(max_fee_pips, surplus * PIPS_PER_UNIT // gross_output)
        if fee_pips < max_fee_pips:
            bumped_fee = gross_output * (fee_pips + 1) // PIPS_PER_UNIT
            if bumped_fee <= surplus:
                fee_pips += 1

    fee_amount = gross_output * fee_pips // PIPS_PER_UNIT
    return {
        "can_compete": surplus >= 0,
        "min_output": min_output,
        "fee_pips": fee_pips,
        "user_output": gross_output - fee_amount,
        "fee_amount": fee_amount,
    }
