// A guided, offline interpretation of the fictional Juniper Row fixture only.
// References always point to the input ordering, including rating-only rows.
const tagged = (row, topic, sentiment) => row.tags?.some(t =>
  t.topic === topic && (!sentiment || t.sentiment === sentiment));
const share = (part, all) => all ? (100 * part / all).toFixed(1) + '%' : 'unknown';
const isRecent = r => r.date >= '2026-09-22';

function examples(...groups) {
  const refs = new Set();
  for (const group of groups) {
    // Spread examples across the dates in the group rather than citing one day.
    const n = Math.min(group.length, groups.length === 1 ? 5 : 3);
    for (let i = 0; i < n; i++) {
      const row = group[Math.floor(i * group.length / n)];
      refs.add(row.ref);
    }
  }
  return [...refs].slice(0, 10);
}

function evidence(rows) {
  const all = rows.map((r,i) => ({...r, ref:i+1}));
  const written = all.filter(r => r.text?.trim());
  const find = (topic,sentiment) => written.filter(r => tagged(r,topic,sentiment));
  const updates = find('Maintenance updates','negative');
  const repairs = find('Maintenance work','positive');
  const mixed = updates.filter(r => tagged(r,'Maintenance work','positive'));
  const weekends = find('Saturday hours','negative');
  const earlier = weekends.filter(r => !isRecent(r));
  const recent = weekends.filter(isRecent);
  const n = written.filter(isRecent).length;
  const visits = find('Tours','positive');
  const leasing = find('Leasing follow-up','negative');
  const parking = find('Parking','negative');
  const guests = parking.filter(r => /guest|visito|friends|parents/i.test(r.text));
  const online = weekends.filter(r => /Google|map|listing|website/i.test(r.text));
  return {all, written, find, updates, repairs, mixed, weekends, earlier, recent, visits,
    leasing, parking, guests, online, priorCount:written.length-n, recentCount:n};
}

export function demoReport(rows) {
  const f = evidence(rows);
  const {mixed, updates, repairs, leasing, visits, parking, guests, earlier, recent} = f;
  const card = (kind,title,detail,...groups) => ({kind,title,detail,refs:examples(...groups)});
  return {
    insights:[
      card('Blind spot', 'A good repair can hide a bad wait',
        `Of ${updates.length} reviews criticizing maintenance updates, ${mixed.length} also praise the repair itself. Residents describe taking time off or arranging pet care without a visit window. Track time to the first useful update separately from time to finish the work.`,
        mixed),
      card('Early warning', 'Saturday visitors are finding a locked door',
        `Saturday access complaints rose from ${earlier.length} of ${f.priorCount} written reviews (${share(earlier.length,f.priorCount)}) to ${recent.length} of ${f.recentCount} (${share(recent.length,f.recentCount)}) across consecutive 90-day periods. Reviewers describe wasted trips. Google lists hours, while the leasing site requires an appointment.`,
        recent,earlier),
      card('Hidden strength', 'Show what a careful repair looks like',
        `${repairs.length} reviews praise maintenance work. People notice when technicians explain a fix, clean up or check a repair before leaving. Give leasing staff a real example to share on tours. Avoid promising turnaround times the reviews cannot establish.`,
        repairs.filter(r => /explain|talked|showed|clean|swept|before leaving|checked/i.test(r.text))),
      card('Investigation', 'Where does the leasing conversation stall?',
        `${visits.length} reviews praise tours, yet ${leasing.length} describe poor leasing follow-up. These are separate accounts. Compare inquiry, tour and callback logs to locate missed handoffs before drawing conclusions about lost leases.`,
        visits,leasing),
      card('Visitor experience', 'Make guest parking easier to find',
        `${parking.length} reviews criticize parking. ${guests.length} explicitly mention visitors, guests, parents or friends. Walk the route at dusk and check whether a first-time visitor can identify the right spaces. The feedback alone cannot establish how many extra spaces are needed.`,
        guests),
    ],
    actions:[
      card('Week 1 · High impact · Low effort','Confirm weekend access before the next Saturday',
        'Have the leasing lead verify Saturday staffing and walk-in policy. Align the listing, website and booking confirmation. Check the public view on a phone. Log visitors turned away each Saturday for four weeks.',
        f.online),
      card('Weeks 1–2 · High impact · Medium effort','Give every open repair a next update',
        'Have the service coordinator review ten open tickets each morning. Assign a contact, a visit window when known and a next check-in when timing is uncertain. Compare the share with a useful update on day 1 and day 14.',
        mixed),
      card('Weeks 2–3 · High impact · Medium effort','Follow the path from inquiry to tour',
        'Ask leasing to track each inquiry through its first human reply. Distinguish requests from confirmed tours. For confirmed visitors, include verified parking directions. Measure unanswered inquiries after one business day and count parking questions.',
        leasing,guests),
      card('Day 30 · Medium impact · Low effort','Check whether the changes helped',
        'Compare weekly counts of turned-away visitors, overdue callbacks and tickets without an update. Read new reviews alongside these records. A quiet week with few reviews is weak evidence of improvement.',
        recent,leasing,updates),
    ],
    listing:[
      card('Profile check','Resolve the Saturday hours conflict',
        'Google shows Saturday 10 am–4 pm. The leasing site says Saturday is by appointment only. Confirm when visitors can actually enter. Align public hours, booking instructions and the door sign before publishing a change.',
        f.online),
      card('Description','Lead with the homes and the visit',
        'Juniper Row Apartments offers one- and two-bedroom apartments in Exampleton. Residents have access to a shared courtyard, fitness room, package lockers, bike storage and on-site parking. Contact the leasing office to arrange a tour.',
        f.find('Amenities','positive'),visits),
      card('Category','Keep Apartment complex as the primary category',
        'The supplied listing describes an apartment community. Residents discuss move-ins and repairs, and visitors describe apartment tours. Keep the main category focused on the property. Verify any separate leasing business before adding other categories.',
        f.find('Move-in','positive'),visits),
      card('Google post','Planning a weekend tour?',
        'Thinking of visiting Juniper Row on Saturday? Request a tour on our leasing website and wait for a confirmation email before heading over. Ask the leasing team about visitor parking so you know where to go when you arrive.',
        f.online,guests),
      card('FAQ','Does submitting a tour request confirm my visit?',
        'A tour request is the first step. The leasing team confirms appointments by email. For a Saturday visit, please wait until you have a confirmed time before traveling.',
        f.find('Saturday hours','neutral'),leasing.filter(r => /tour|visit|showing/.test(r.text))),
    ],
  };
}

function topicAnswer(f,topic) {
  const positive = f.find(topic,'positive'), negative = f.find(topic,'negative');
  const neutral = f.find(topic,'neutral');
  const detail = {
    'Amenities':'Residents mention package lockers, bike storage, the courtyard and the fitness room.',
    'Move-in':'Prepared keys and clear instructions stand out. Some residents describe delays or cleaning on arrival.',
    'Grounds':'People notice clean paths and tidy landscaping. Check the entrances and paths after rain.',
    'Noise':'Reports differ by unit. Ask which room, floor and time of day before treating this as property-wide.',
    'Parking':'Visitor directions and readable signs are worth checking before assuming the lot is too small.',
    'Tours':'Visitors appreciate time to measure rooms and compare layouts. Others report rushed visits or delays.',
    'Leasing follow-up':'Check for unanswered questions, delayed callbacks and requests mistaken for confirmed appointments.',
  }[topic];
  return {answer:`${topic} appears in ${positive.length + negative.length + neutral.length} written reviews. ${positive.length} are positive, ${negative.length} negative and ${neutral.length} neutral on this topic. ${detail}`,
    refs:examples(negative,positive,neutral)};
}

// Deliberately bounded answers. No model, external retrieval or improvised facts.
export function demoAsk(question,rows) {
  const q = String(question || '').trim().toLowerCase();
  const f = evidence(rows);
  const {all,written,updates,repairs,mixed,earlier,recent,leasing,visits} = f;
  const answer = (text,...groups) => ({answer:text, refs:examples(...groups)});
  const unknown = answer('The sample doesn’t establish that. Try asking about Saturday access, repair updates, leasing follow-up or guest parking.');
  if (!written.length || !q || /competitor|revenue|rent (cost|price|amount)|how much|vacanc|occupancy|crime|conversion rate|who (lives|works)/.test(q)) return unknown;
  if (/first|prioriti|quick win|where (should|do) (we|i) start|action plan/.test(q) && !/first (visit|impression)/.test(q)) {
    return answer(`Start with Saturday access. Complaints rose from ${earlier.length} to ${recent.length} in the latest 90 days. Confirm whether visitors need an appointment, then align the hours and booking instructions. Next check ${updates.length} complaints about repair updates and assign a contact to each open ticket.`,recent,updates);
  }
  if (/saturday|weekend|hours|locked|wors|trend|ris(e|ing)|emerging|early warning|changed (lately|recently)|increas|spike/.test(q)) {
    return answer(`Saturday access complaints rose from ${earlier.length} of ${f.priorCount} written reviews (${share(earlier.length,f.priorCount)}) to ${recent.length} of ${f.recentCount} (${share(recent.length,f.recentCount)}) over successive 90-day windows. Google shows Saturday 10 am–4 pm and the website requires an appointment. Verify the office policy before changing either. The reviews don’t measure how many leases were lost.`,recent,earlier);
  }
  if (/parking|visitor|directions|guest/.test(q)) return topicAnswer(f,'Parking');
  if (/noise|quiet|loud|sound/.test(q)) return topicAnswer(f,'Noise');
  if (/grounds|landscap|garden|walkway/.test(q)) return topicAnswer(f,'Grounds');
  if (/move[- ]?in|moving|keys/.test(q)) return topicAnswer(f,'Move-in');
  if (/amenit|locker|bike|courtyard|fitness|gym/.test(q)) return topicAnswer(f,'Amenities');
  if (/tour|leasing|callback|application|inquir|follow[- ]?up/.test(q) && !/maintenance|repair/.test(q)) {
    if (/tour/.test(q) && /positive|good|bad|negative|like|praise/.test(q)) return topicAnswer(f,'Tours');
    if (/how many/.test(q)) return topicAnswer(f,'Leasing follow-up');
    return answer(`${visits.length} reviews praise the tour itself. Separately, ${leasing.length} criticize leasing follow-up, including missing confirmations and unanswered questions. Compare request timestamps with the first human response. We can’t tell from these reviews which prospects signed leases.`,visits,leasing);
  }
  if (/reply|replies|unanswered|response rate|respond/.test(q)) {
    const replied = all.filter(r => r.reply?.trim());
    const open = written.filter(r => !r.reply && r.tags.some(t=>t.sentiment==='negative'));
    return answer(`${replied.length} of ${all.length} entries have a recorded owner reply (${share(replied.length,all.length)}). ${open.length} written reviews with a negative topic have no reply in this sample. This does not tell us whether anyone responded privately.`,open);
  }
  if (/star|rating|average|platform|source|how many reviews/.test(q)) {
    const source = ['Google','Yelp','Apartments.com','Facebook'].find(s=>q.includes(s.toLowerCase()));
    const selected = all.filter(r => !source || r.source === source);
    const rated = selected.filter(r => Number.isFinite(r.rating));
    const mean = rated.length ? (rated.reduce((s,r)=>s+r.rating,0)/rated.length).toFixed(2) : null;
    const coverage = source ? '' : ' The sample includes Google, Apartments.com, Yelp and Facebook.';
    return answer(`The ${source || 'combined'} sample includes ${selected.length} entries. ${mean ? rated.length + ' have ratings, averaging ' + mean + ' out of 5.' : 'None has a star rating.'}${coverage} These figures describe this fictional dataset only.`,selected.filter(r=>r.text));
  }
  if (/prais|positiv|strength|sell|love|best|highlight|doing well|compliment|hidden|appreciat|stand out/.test(q) && !/mixed|complain|complaint|frustrat|but |despite/.test(q)) {
    return answer(`${repairs.length} reviews praise the maintenance work. Residents notice small details like explaining a fix or cleaning up. In ${mixed.length} of those reviews, the same person also criticizes updates. Share the praise with technicians and check how the office schedules visits.`,repairs,mixed);
  }
  if (/repair|maintenan|ticket|technician|mixed|blind spot|complain|complaint|problem|frustrat|negative|pain point|fix|issue|concern|pattern|surpris|improv/.test(q)) {
    return answer(`Maintenance updates are the most frequent negative topic, with ${updates.length} mentions in ${written.length} written reviews. In ${mixed.length}, the reviewer also praises the work. Ask when residents first learned the scheduled time and whether anyone notified them of delays. A completed repair alone doesn’t answer either question.`,mixed,updates);
  }
  return unknown;
}

const nextSteps = {
  'Maintenance updates':'Please share your work order number privately with the office and ask for the current status and next check-in.',
  'Saturday hours':'Please contact leasing to confirm a Saturday appointment before making another trip.',
  'Leasing follow-up':'Please send the office the date and subject of your original inquiry privately so the team can locate it.',
  Tours:'Please share the date of your visit privately with the leasing office so the team can review the tour arrangements.',
  Parking:'Please ask the leasing office about current parking instructions and let the team know which area was unclear.',
  Amenities:'Please let the office know privately which shared facility was affected and when.',
  'Move-in':'Please share the move-in date and the issue privately with the leasing team so they can review the handoff.',
  Grounds:'Please let the office know where on the grounds you noticed the issue.',
  Noise:'Please share the time and general location of the noise privately with the office.',
};
const parts = {
  'Maintenance updates':'the communication about your repair', 'Maintenance work':'the technician’s work',
  'Saturday hours':'Saturday access', 'Leasing follow-up':'the follow-up from leasing',
  Tours:'the tour', Parking:'parking', Amenities:'the shared amenities',
  'Move-in':'the move-in process', Grounds:'the grounds', Noise:'the noise level',
};

export function demoReply(row,tone='Warm') {
  const tags = row.tags || [];
  const good = tags.find(t=>t.sentiment==='positive');
  const issue = tags.find(t=>t.sentiment==='negative');
  const warm = tone === 'Warm', firm = tone === 'Firm';
  if (!row.text?.trim() || !tags.length) {
    if (row.rating >= 4) return warm ? 'Thank you for the kind rating! We’re glad you took a moment to share it.' : 'Thank you for rating Juniper Row. We appreciate your time.';
    return (tone === 'Apologetic' ? 'We’re sorry your experience fell short.' : 'Thank you for your feedback.') + ' If you’d like to tell us more, please contact the office privately.';
  }
  if (issue) {
    const about = parts[issue.topic] || 'your visit';
    const lead = warm ? `Thank you for telling us about ${about}.`
      : firm ? `We’ve noted your concern about ${about}.` : `We’re sorry for the frustration with ${about}.`;
    const nice = good ? ' We appreciate your kind words about the repair work, too.' : '';
    return lead + nice + ' ' + (nextSteps[issue.topic] || 'Please contact the office privately with more details.');
  }
  if (good) {
    const about = parts[good.topic] || 'your experience';
    return firm ? `Thank you for sharing your experience with ${about}. We appreciate the feedback.`
      : `We’re glad to hear you were happy with ${about}. Thank you for taking the time to tell us!`;
  }
  return 'Thanks for asking about Saturday visits. The leasing website lists Saturdays by appointment only. Please contact the office directly to confirm a time and check-in details.';
}
