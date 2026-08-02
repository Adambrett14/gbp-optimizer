"""Streamlit UI for the GBP Optimizer. Ties together audit + AI + PDF export."""
import streamlit as st

from models import ProfileInput
from audit import score_profile
from ai_client import run_analysis
from report import build_pdf

st.set_page_config(page_title="GBP Optimizer", page_icon="📍", layout="wide")


def _init_state() -> None:
    """Ensure session keys exist before we read them (Streamlit reruns top-down)."""
    st.session_state.setdefault("profile", None)
    st.session_state.setdefault("audit", None)
    st.session_state.setdefault("ai_result", None)


def _reset() -> None:
    """New Audit button: wipe results, return to the input form."""
    st.session_state["profile"] = None
    st.session_state["audit"] = None
    st.session_state["ai_result"] = None


def _render_form() -> None:
    """The INPUT state: collect profile fields and run the audit on submit."""
    st.title("📍 GBP Optimizer")
    st.caption("Paste a business's Google Business Profile info to audit and optimize it.")

    with st.form("profile_form"):
        col1, col2 = st.columns(2)
        with col1:
            business_name = st.text_input("Business Name *")
            primary_category = st.text_input("Primary Category *")
            city = st.text_input("City / Service Area *")
            hours_listed = st.checkbox("Hours are listed on the profile")
        with col2:
            photo_count = st.number_input("Number of photos", min_value=0, step=1, value=0)
            description = st.text_area("Current Description", height=120)
            services = st.text_area("Services / Products", height=80)

        reviews = st.text_area("Paste 0–3 recent reviews (optional)", height=100)
        submitted = st.form_submit_button("Run Audit", type="primary")

    if submitted:
        # Validation: required fields must be present (edge-case spec).
        missing = []
        if not business_name.strip():
            missing.append("Business Name")
        if not primary_category.strip():
            missing.append("Primary Category")
        if not city.strip():
            missing.append("City / Service Area")
        if missing:
            st.error(f"Please fill required field(s): {', '.join(missing)}")
            return

        profile = ProfileInput(
            business_name=business_name.strip(),
            primary_category=primary_category.strip(),
            city=city.strip(),
            description=description.strip(),
            services=services.strip(),
            hours_listed=hours_listed,
            photo_count=int(photo_count),
            reviews=reviews.strip(),
        )

        # Local scoring is instant; AI call shows a spinner.
        st.session_state["profile"] = profile
        st.session_state["audit"] = score_profile(profile)
        with st.spinner("Asking the GBP specialist bot for optimized content…"):
            st.session_state["ai_result"] = run_analysis(profile)
        st.rerun()  # jump to results view


def _render_results() -> None:
    """The RESULTS state: score, AI tabs, PDF export, reset."""
    profile = st.session_state["profile"]
    audit = st.session_state["audit"]
    ai = st.session_state["ai_result"]

    top_left, top_right = st.columns([3, 1])
    with top_left:
        st.title(f"📍 {profile.business_name}")
        st.caption(f"{profile.primary_category} | {profile.city}")
    with top_right:
        st.button("🔄 New Audit", on_click=_reset, use_container_width=True)

    # --- Score banner ---
    st.metric("Completeness Score", f"{audit.score}/100")
    if audit.missing:
        with st.expander(f"What's missing ({len(audit.missing)} items)", expanded=True):
            for item in audit.missing:
                st.write(f"**{item.label}** — {item.points_earned}/{item.points_possible}: {item.note}")

    # --- AI error banner (score still shows above) ---
    if ai.error:
        st.warning(f"AI content unavailable: {ai.error}")

    # --- AI content tabs ---
    tabs = st.tabs([
        "Score Detail", "Description", "Categories",
        "Posts", "Q&A", "Replies", "Raw",
    ])
    with tabs[0]:
        for item in audit.items:
            mark = "✅" if item.passed else "⚠️"
            st.write(f"{mark} **{item.label}**: {item.points_earned}/{item.points_possible} — {item.note}")
    with tabs[1]:
        st.markdown(ai.optimized_description)
    with tabs[2]:
        st.markdown(ai.category_suggestions)
    with tabs[3]:
        st.markdown(ai.google_posts)
    with tabs[4]:
        st.markdown(ai.qa_seeding)
    with tabs[5]:
        st.markdown(ai.review_replies)
    with tabs[6]:
        st.text(ai.raw_response or "(no raw response)")

    # --- PDF export ---
    st.divider()
    pdf_bytes = build_pdf(profile, audit, ai)
    st.download_button(
        "📄 Export PDF Report",
        data=pdf_bytes,
        file_name=f"GBP_Audit_{profile.business_name.replace(' ', '_')}.pdf",
        mime="application/pdf",
        type="primary",
    )


def main() -> None:
    _init_state()
    if st.session_state["audit"] is None:
        _render_form()
    else:
        _render_results()


if __name__ == "__main__":
    main()