"""Rule-based GBP completeness scoring. Pure functions, no AI, no I/O."""
from models import ProfileInput, AuditResult, ScoreItem


def _score_description(profile: ProfileInput) -> ScoreItem:
    desc = profile.description.strip()
    length = len(desc)
    if length >= 500:
        return ScoreItem("Description length", 20, 20, True,
                         f"Strong ({length} chars).")
    if length >= 250:
        return ScoreItem("Description length", 12, 20, False,
                         f"Decent ({length} chars) — aim for 500+ to use the full limit.")
    if length > 0:
        return ScoreItem("Description length", 5, 20, False,
                         f"Too short ({length} chars) — expand toward 500+.")
    return ScoreItem("Description length", 0, 20, False,
                     "No description provided.")


def _score_city_in_description(profile: ProfileInput) -> ScoreItem:
    city = profile.city.strip().lower()
    desc = profile.description.strip().lower()
    if city and city in desc:
        return ScoreItem("City in description", 15, 15, True,
                         f"'{profile.city}' is mentioned — good local signal.")
    if not city:
        return ScoreItem("City in description", 0, 15, False,
                         "No city/service area provided.")
    return ScoreItem("City in description", 0, 15, False,
                     f"Add '{profile.city}' to the description for local relevance.")


def _score_category(profile: ProfileInput) -> ScoreItem:
    if profile.primary_category.strip():
        return ScoreItem("Primary category", 15, 15, True,
                         "Category is set.")
    return ScoreItem("Primary category", 0, 15, False,
                     "Primary category is empty — this is critical for discovery.")


def _score_hours(profile: ProfileInput) -> ScoreItem:
    if profile.hours_listed:
        return ScoreItem("Business hours", 10, 10, True, "Hours are listed.")
    return ScoreItem("Business hours", 0, 10, False,
                     "Add business hours so customers know when you're open.")


def _score_photos(profile: ProfileInput) -> ScoreItem:
    count = profile.photo_count
    if count >= 10:
        return ScoreItem("Photos", 20, 20, True, f"{count} photos — great.")
    if count >= 5:
        return ScoreItem("Photos", 14, 20, False,
                         f"{count} photos — add a few more (10+ ideal).")
    if count >= 1:
        return ScoreItem("Photos", 7, 20, False,
                         f"Only {count} photo(s) — aim for at least 10.")
    return ScoreItem("Photos", 0, 20, False, "No photos — add at least 10.")


def _score_services(profile: ProfileInput) -> ScoreItem:
    services = profile.services.strip()
    if len(services) >= 40:
        return ScoreItem("Services/products", 20, 20, True,
                         "Services are well described.")
    if len(services) > 0:
        return ScoreItem("Services/products", 10, 20, False,
                         "Services listed but thin — add more detail.")
    return ScoreItem("Services/products", 0, 20, False,
                     "No services/products listed.")


def score_profile(profile: ProfileInput) -> AuditResult:
    """Run all checks and return an itemized AuditResult (0–100)."""
    items = [
        _score_description(profile),
        _score_city_in_description(profile),
        _score_category(profile),
        _score_hours(profile),
        _score_photos(profile),
        _score_services(profile),
    ]
    total = sum(item.points_earned for item in items)
    return AuditResult(score=total, items=items)