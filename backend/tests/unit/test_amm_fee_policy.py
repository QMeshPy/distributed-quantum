import pytest

from quantum_backend_v2.application.amm_fee_policy import competitive_fee_quote


@pytest.mark.parametrize(
    ("gross", "rival", "options", "expected"),
    [
        (1_000_000, 997_000, {"edge_pips": 0}, (True, 997_001, 2_999, 997_001, 2_999)),
        (1_000_000, 996_400, {}, (True, 996_499, 3_501, 996_499, 3_501)),
        (200, 99, {"max_fee_pips": 1_000_000}, (True, 100, 500_001, 100, 100)),
        (1_000_000, 900_000, {}, (True, 900_090, 10_000, 990_000, 10_000)),
        (200, 99, {"max_fee_pips": 0}, (True, 100, 0, 200, 0)),
        (100, 99, {}, (True, 100, 0, 100, 0)),
        (100, 100, {}, (False, 101, 0, 100, 0)),
        (0, 0, {}, (False, 1, 0, 0, 0)),
        (
            10**30,
            998 * 10**27,
            {"edge_pips": 0},
            (True, 998 * 10**27 + 1, 1_999, 998_001 * 10**24, 1_999 * 10**24),
        ),
    ],
)
def test_competitive_fee_quote(gross, rival, options, expected):
    fields = ("can_compete", "min_output", "fee_pips", "user_output", "fee_amount")
    quote = competitive_fee_quote(gross, rival, **options)
    assert quote == dict(zip(fields, expected, strict=True))


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("gross_output", True),
        ("gross_output", 1.0),
        ("gross_output", -1),
        ("rival_output", 2**256),
        ("edge_pips", 1_000_001),
        ("max_fee_pips", -1),
    ],
)
def test_competitive_fee_quote_rejects_invalid_inputs(field, value):
    inputs = {"gross_output": 200, "rival_output": 99, field: value}
    with pytest.raises(ValueError, match=field):
        competitive_fee_quote(**inputs)
