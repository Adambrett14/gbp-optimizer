"""Poe API wrapper. The ONLY module that performs network calls."""
import os
from dotenv import load_dotenv
from openai import OpenAI
from models import ProfileInput, AIResult

load_dotenv()

MAX_FIELD_CHARS = 2000  # safety cap so a giant paste can't blow up the request


def _truncate(text: str, limit: int = MAX_FIELD_CHARS) -> str:
    text = text.strip()
    if len(text) <= limit:
        return text
    return text[:limit] + " …[truncated]"


def build_request_block(profile: ProfileInput) -> str:
    """Format the profile into the master bot's exact expected input contract."""
    reviews = _truncate(profile.reviews) or "none provided"
    return (
        "[GBP AUDIT REQUEST]\n"
        f"Business Name: {profile.business_name}\n"
        f"Primary Category: {profile.primary_category}\n"
        f"City/Service Area: {profile.city}\n"
        f"Current Description: {_truncate(profile.description)}\n"
        f"Services/Products: {_truncate(profile.services)}\n"
        f"Hours Listed: {'yes' if profile.hours_listed else 'no'}\n"
        f"Photo Count: {profile.photo_count}\n"
        f"Recent Reviews: {reviews}\n\n"
        "Return your analysis with these clearly labeled sections:\n"
        "## OPTIMIZED DESCRIPTION\n"
        "## CATEGORY SUGGESTIONS\n"
        "## GOOGLE POSTS\n"
        "## Q&A SEEDING\n"
        "## REVIEW REPLIES\n"
    )


# Maps the bot's section headers -> the AIResult field they fill.
_SECTION_MAP = {
    "optimized description": "optimized_description",
    "category suggestions": "category_suggestions",
    "google posts": "google_posts",
    "q&a seeding": "qa_seeding",
    "review replies": "review_replies",
}


def parse_sections(text: str) -> AIResult:
    """Split the bot's markdown by '## HEADER' into the 5 sections.

    Robust to extra whitespace and casing. Missing sections become
    'No content returned' rather than crashing.
    """
    sections: dict[str, str] = {}
    current_key: str | None = None
    buffer: list[str] = []

    def flush() -> None:
        if current_key is not None:
            sections[current_key] = "\n".join(buffer).strip()

    for line in text.splitlines():
        stripped = line.strip()
        if stripped.startswith("##"):
            header = stripped.lstrip("#").strip().lower()
            if header in _SECTION_MAP:
                flush()
                current_key = _SECTION_MAP[header]
                buffer = []
                continue
        if current_key is not None:
            buffer.append(line)
    flush()

    def get(key: str) -> str:
        value = sections.get(key, "").strip()
        return value if value else "No content returned"

    return AIResult(
        optimized_description=get("optimized_description"),
        category_suggestions=get("category_suggestions"),
        google_posts=get("google_posts"),
        qa_seeding=get("qa_seeding"),
        review_replies=get("review_replies"),
        raw_response=text,
    )


def _error_result(message: str) -> AIResult:
    """Build an AIResult that carries an error instead of crashing the app."""
    return AIResult(
        optimized_description="—",
        category_suggestions="—",
        google_posts="—",
        qa_seeding="—",
        review_replies="—",
        raw_response="",
        error=message,
    )


def run_analysis(profile: ProfileInput) -> AIResult:
    """Send ONE request to the master Poe bot and parse the response.

    Never raises to the caller — all failures return an AIResult with .error set.
    """
    api_key = os.getenv("POE_API_KEY")
    base_url = os.getenv("POE_BASE_URL")
    bot_name = os.getenv("GBP_BOT_NAME")

    if not api_key:
        return _error_result("Add POE_API_KEY to ")
    if not base_url:
        return _error_result("Add POE_BASE_URL to ")
    if not bot_name:
        return _error_result("Add GBP_BOT_NAME to ")

    try:
        client = OpenAI(api_key=api_key, base_url=base_url, timeout=45.0)
        response = client.chat.completions.create(
            model=bot_name,
            messages=[{"role": "user", "content": build_request_block(profile)}],
        )
        content = response.choices[0].message.content or ""
        if not content.strip():
            return _error_result("The bot returned an empty response.")
        return parse_sections(content)
    except Exception as exc:  # broad on purpose: app must never hard-crash
        return _error_result(f"AI request failed: {exc}")