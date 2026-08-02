from dataclasses import dataclass, field


@dataclass
class ProfileInput:
    """Everything the user pastes about one business."""
    business_name: str
    primary_category: str
    city: str
    description: str
    services: str
    hours_listed: bool
    photo_count: int
    reviews: str  # raw pasted reviews; empty string is allowed


@dataclass
class ScoreItem:
    """One line of the scoring checklist."""
    label: str
    points_earned: int
    points_possible: int
    passed: bool
    note: str


@dataclass
class AuditResult:
    """Output of the local, no-AI scoring."""
    score: int
    items: list[ScoreItem] = field(default_factory=list)

    @property
    def missing(self) -> list[ScoreItem]:
        """The checklist items that didn't fully pass — the 'what's missing' list."""
        return [item for item in self.items if not item.passed]


@dataclass
class AIResult:
    """Parsed output from the Poe bot, split into the 5 sections."""
    optimized_description: str
    category_suggestions: str
    google_posts: str
    qa_seeding: str
    review_replies: str
    raw_response: str
    error: str | None = None