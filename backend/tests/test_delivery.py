from decimal import Decimal
import pytest
from app.services.delivery import Settings, Point, eligible, fee, polygons, quote
from app.services.pricing import PricingError


@pytest.mark.parametrize("distance, price", [
    ("0", "5"), ("3", "5"), ("3.001", "5.5"), ("4", "5.5"),
    ("7", "7"), ("16.99", "12"), ("17", "12"), ("35", "12"),
])
def test_fee(distance, price):
    assert fee(Decimal(distance), Settings()) == Decimal(price)


@pytest.mark.parametrize("lat,lng", [
    (36.80778, 10.17972), (36.86250, 10.19556), (36.75333, 10.2222), (36.80778, 10.10111),
])
def test_grand_tunis(lat, lng):
    assert eligible(Point(latitude=lat, longitude=lng))


def test_coverage():
    config = Settings()
    assert quote(config.origin, config)["fee"] == 5
    lng, lat = polygons()[0][0][0]
    assert eligible(Point(latitude=lat, longitude=lng))
    with pytest.raises(PricingError):
        quote(Point(latitude=35.83, longitude=10.64), config)
    with pytest.raises(ValueError):
        Point(latitude=200, longitude=0)
    with pytest.raises(ValueError):
        Settings(minimum=10, maximum=6)
