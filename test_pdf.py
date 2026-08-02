from models import ProfileInput
from audit import score_profile
from ai_client import run_analysis
from report import build_pdf

p = ProfileInput('Joe Plumbing', 'Plumber', 'Austin', 'We fix pipes.', 'Drain cleaning', False, 0, '')
pdf = build_pdf(p, score_profile(p), run_analysis(p))

with open('test.pdf', 'wb') as f:
    f.write(pdf)

print('PDF written:', len(pdf), 'bytes')