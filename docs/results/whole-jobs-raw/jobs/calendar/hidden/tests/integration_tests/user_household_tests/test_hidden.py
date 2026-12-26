from datetime import timedelta

from fastapi.testclient import TestClient

from tests.integration_tests.user_household_tests.test_group_mealplan_ical import JULY_1, create_entry, enable_feed, get_feed, unfold
from tests.utils.fixture_schemas import TestUser

BERLIN = {"tz": "Europe/Berlin", "dinner": "18:30"}


def feed(api_client, token, **params):
    r = get_feed(api_client, token, params)
    assert r.status_code == 200
    return unfold(r.text)


def test_duration(api_client: TestClient, unique_user_fn_scoped: TestUser):
    create_entry(api_client, unique_user_fn_scoped, date=JULY_1, entry_type="dinner", title="x")
    token = enable_feed(api_client, unique_user_fn_scoped)
    day = f"{JULY_1:%Y%m%d}"
    start = f"DTSTART:{day}T163000Z\r\nDTEND:"
    assert f"{start}{day}T173000Z\r\n" in feed(api_client, token, **BERLIN)
    assert f"{start}{day}T180000Z\r\n" in feed(api_client, token, **BERLIN, duration=90)
    assert f"{start}{JULY_1 + timedelta(days=1):%Y%m%d}T163000Z\r\n" in feed(api_client, token, **BERLIN, duration=1440)
    for wrong in (0, -5, 1441, "long"):
        assert get_feed(api_client, token, {"duration": wrong}).status_code == 422


def test_lang(api_client: TestClient, unique_user_fn_scoped: TestUser):
    create_entry(api_client, unique_user_fn_scoped, date=JULY_1, entry_type="dinner", title="x")
    token = enable_feed(api_client, unique_user_fn_scoped)
    assert "SUMMARY:Essen: x" in feed(api_client, token, lang="de-DE")
    assert "SUMMARY:Dinner: x" in feed(api_client, token, lang="xx-XX")
    assert "SUMMARY:Dinner: x" in feed(api_client, token)
