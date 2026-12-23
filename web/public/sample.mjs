// Authored fiction for the offline walkthrough. No scraped reviews or live listings.
const name = 'Juniper Row Apartments';
const profile = `Fictional training example • Juniper Row Apartments

Google Business Profile • December 20, 2026
Name: Juniper Row Apartments
Primary category: Apartment complex
Address: 24 Juniper Row, Exampleton, MD 00000
Phone: (301) 555-0142
Website: https://juniper-row.example/
Hours: Monday–Friday 9 am–6 pm, Saturday 10 am–4 pm, Sunday closed.
Description: One- and two-bedroom apartments in Exampleton with a shared courtyard, a fitness room and package lockers. Contact the leasing office to arrange a tour.
Services: Apartment tours, leasing and resident maintenance requests.
Photos: 18, including the exterior, leasing office, courtyard and model apartments.

Leasing website • December 20, 2026
Juniper Row Apartments • 24 Juniper Row, Exampleton, MD 00000 • (301) 555-0142
Monday–Friday 9 am–6 pm. Saturday by appointment only. No Saturday walk-ins. Sunday closed.
Request a tour: https://juniper-row.example/tours
The leasing team confirms tour requests by email. A request is not a confirmed appointment.
Residents can submit a maintenance request in the resident portal.
Amenities: Fitness room, package lockers, shared courtyard, bike storage and on-site parking.
No details published here about visitor parking, prices, available units or repair timelines.`;

// Each scene supplies its period counts, human annotations and a distribution of
// plausible ratings. Short accounts stand alone. Other accounts pair a concrete
// observation with a compatible consequence, never repeating the same pair.
const lines = text => text.trim().split('\n').map(s => s.trim());
const scenes = [];
function scene(oldCount, newCount, labels, stars, accounts, observations = '', followups = '') {
  const first = lines(observations), last = lines(followups);
  const reviews = lines(accounts);
  for (let i = 0; reviews.length < oldCount + newCount; i++) {
    const start = i % first.length;
    const end = (start + Math.floor(i / first.length)) % last.length;
    reviews.push(first[start] + ' ' + last[end]);
  }
  const annotations = labels.map(label => ({
    topic: label.slice(1),
    sentiment: ({ '+': 'positive', '-': 'negative', '=': 'neutral' })[label[0]],
  }));
  scenes.push({ oldCount, reviews, annotations, stars });
}

scene(17, 26, ['-Maintenance updates', '+Maintenance work'], '23334434', `
The guy who fixed my sink was in and out in 15 minutes. It took three calls to find out what day to leave the dog with my sister.
My bedroom window finally locks. I liked the tech a lot. The part I didn't like was seeing “assigned” all week with no clue when he'd be here.
Honestly the repair itself was great. Please put an ETA in the portal so I can plan around meetings.
Somebody fixed the gate latch on our patio while we were out. Nice work, but a text telling us it was done would've helped.
The stove is working perfectly again. We got the first notice about the visit after the technician had already left.
A+ for the maintenance crew. D for whoever is supposed to return messages about work orders.
I was ready to give up on the ticket when the tech knocked. He found the little piece jamming the drawer and fixed it right then.
Good repair. Bad communication. The towel bar is solid now and the app still says nobody has been assigned.
My washer stopped draining and the team got it going again. I had to chase down the office twice for an update before that happened.
We'd set aside an entire morning for a repair. No one called when it moved to the afternoon. Once here, the tech fixed both outlets and cleaned up.
The bathroom fan finally runs quietly. Wish I could say the same about my phone calls trying to track down that work order.
`, `
The maintenance tech got the sliding door gliding again.
They replaced a leaky valve under my sink and left the cabinet dry.
Our fridge door seals properly after a careful repair.
The electrician sorted out the flickering hall light on the first visit.
I appreciated how neatly they patched the wall by the coat closet.
My dishwasher runs like new after the service visit.
The repair crew did a beautiful job resetting a loose kitchen tile.
Someone from maintenance fixed the rattling vent and showed me what was wrong.
No more puddle under the washer, thanks to a very patient technician.
The bedroom shade goes up and down again and the installer was lovely.
Maintenance replaced the loose handle on the front door and checked it twice.
The tech had the right part for my oven and the fix has held up.
The slow drain in my tub is finally clear. Great work by the crew.
They repaired my closet track without damaging the paint around it.
Really impressed with the tech who fixed our running toilet.
The kitchen tap works again and the repair person even wiped down the counter.
`, `
I wish the office had given me even a rough day for the visit.
Getting a date out of the portal was the hard part.
I only found out someone was coming when I saw the truck outside.
Two follow-up emails before the visit went unanswered.
The work order stayed blank until the day they came.
Would have been nice to get a heads-up instead of a surprise knock.
I kept checking my email for a time window that never arrived.
Nobody told me the original appointment had moved.
A call about the schedule would have saved me an afternoon at home.
The ticket sat on “received” for days with no word from anyone.
A little notice would really help those of us who work nights.
We had to call just to learn the request hadn't been lost.
Keeping residents in the loop seems to be the part they miss.
I asked for a text before entry and didn't get one.
My roommate and I both spent time trying to get a status update.
If they'd kept the appointment time current in the app I'd have no complaints.
One complaint though. There's no easy way to tell when a repair is scheduled.
`);

scene(9, 15, ['-Maintenance updates'], '122233', `
My ticket disappeared from the open list. Does that mean it's done or did I lose my place?
Can someone please call about the replacement part? “On order” is all I've seen for two weeks.
They moved my appointment twice without telling me. I can't keep taking time off like this.
No acknowledgement after I reported a broken blind, so I put in a second request. Now I have two numbers to keep track of.
The office said to check the portal and the portal says to contact the office.
I have a dog and asked for notice before maintenance comes in. Still trying to get someone to confirm they saw that note.
`, `
Our work order for the balcony screen hasn't changed since I filed it.
I left a message last week asking when the kitchen light would be looked at.
There's a request in for a loose bedroom doorknob.
My roommate opened a ticket for the bathtub stopper four days ago.
I used the portal to report water under the fridge on Monday.
They said a part was needed for the microwave.
I'm waiting on an appointment for the draft around my window.
I sent pictures of the damaged cupboard hinge with my maintenance request.
I logged an issue with the laundry closet door and got a ticket number.
I reported a noisy exhaust fan to maintenance last week.
`, `
Still no date or even a message about next steps.
I've had to ask for an update twice already.
I'd like a time window so I can arrange to be home.
All I can see is the original submission date.
I get that things take time. An update would make a big difference.
The silence since then is frustrating.
No one can tell me whether a technician has been assigned.
My only reply so far is the automated receipt.
I've checked every morning and there's still no news.
`);

scene(8, 7, ['+Maintenance updates', '+Maintenance work'], '45455', `
They texted a two-hour window, showed up right in the middle of it and fixed the garbage disposal before lunch.
The part for our ice maker was delayed. I got an update each Friday until the crew installed it and now we have ice again.
Got a photo of the finished repair in my email. Nice to see the new trim before I even got home.
We put in a ticket for the loose toilet seat and had a call the same day. Everything was tightened up by the next morning.
Love that the tech called to check if I was on a work call. He came back an hour later and plugged the gap under the door.
`, `
Maintenance called ahead to set up a time that worked for us.
The office messaged me as soon as my repair was on the calendar.
I got the visit time in writing without having to ask.
We got a quick update from the crew before they headed over.
The repair team let me know exactly when to expect them.
`, `
They fixed the switch on the first try.
Our sink drains properly again.
The new weather stripping looks great.
They even tested the new latch with me before leaving.
My bathroom light is finally working.
The replacement shelf fits perfectly.
`);

scene(16, 15, ['+Maintenance work'], '455555', `
The maintenance guy took his shoes off before walking onto my new rug. Little things like that stick with me. The window closes properly now too.
I figured we'd need a new appliance. The tech cleaned out a tiny filter and showed me how to do it next time.
Our front door used to catch at the top. Maintenance adjusted the hinges and I can close it with one hand now.
The crew tracked down an annoying buzz to a loose vent cover. I would never have found it.
Maintenance actually brought a drop cloth for a ten-minute job. No drywall dust anywhere.
The tech fixed the lock and waited while I tried both keys. Small thing, very thoughtful.
We put a note on the counter asking about a loose drawer and they fixed that too.
`, `
Our bathroom tap stopped dripping after one visit.
The replacement blinds are straight and match the other rooms.
They got my oven heating evenly again.
Someone from maintenance repaired a cracked outlet plate in the hallway.
The new roller on our patio door works beautifully.
Maintenance sorted out the dishwasher leak right away.
My closet door stays on its track now.
The technician replaced a worn seal on our shower door.
They tightened the handrail by my apartment.
The crew took care of a window that was stuck open.
Our washing machine has stopped shaking its way across the floor.
They leveled the cabinet doors in the kitchen.
`, `
You can tell the crew takes pride in the work.
No mess left behind either.
The technician talked me through the fix in plain English.
I'm glad they checked their work before packing up.
It's been a few weeks and everything's still good.
Appreciate the care they took around my furniture.
I was especially happy with how kind they were to my dad.
It took less time than I expected.
The person who came by was very respectful of our space.
Really nice to have someone on site who knows these units.
I'd happily have that technician back.
Best maintenance team I've had in a rental.
They even swept the floor before they left.
`);

scene(4, 20, ['-Saturday hours'], '112223', `
Google said open until 4 on Saturday. At 11:15 the office was locked and the sign said appointments only. Wasted a bus ride.
We drove over on Saturday between apartment tours. Wish the map listing had said you need to book first.
I rearranged my shift for a Saturday visit. The door was locked at noon and nobody answered the number on it.
The Saturday hours on Google and the Saturday policy on the website are two different things. I learned the hard way.
Stood outside the leasing office for 15 minutes on Saturday morning. Apparently walk-ins aren't a thing on weekends.
I can only look at apartments on Saturdays. Please put “by appointment” where people will see it before they drive out.
We got to the leasing office at 2 on Saturday and couldn't get in. The online hours still had two hours left.
Saw the green Open label in Maps, paid for a ride and ended up reading a Saturday appointments-only notice through the glass.
Our daughter had one Saturday in town to look at places. We'd have booked a time if the listing mentioned it.
Why publish Saturday hours if you can't just walk in? A note by the hours would have saved us the trip.
`, `
We stopped in Saturday at about 10:30 after checking Google.
I came by to ask about a one-bedroom on Saturday afternoon.
My partner and I made the drive out on Saturday because Maps showed the office open.
I tried the leasing office a little before lunch on Saturday.
Saturday was the only opening in our schedule so we walked over.
The public listing showed Saturday office hours from 10 to 4.
I went to Juniper Row around 1 on Saturday to pick up leasing information.
`, `
The door was locked and the posted notice said to come back with an appointment.
No walk-ins that day. That really needs to be on the Google listing.
We couldn't get inside without a booking. A wasted trip.
The sign on the locked door was the first mention of needing a reservation.
It would help to say up front that the weekend hours are for appointments only.
Turns out you have to schedule ahead. Very frustrating to find out at the door.
There was a QR code for appointments outside a locked office.
I wish the listing had told me to book before heading out.
`);

scene(2, 3, ['=Saturday hours'], '3334', `
Does the Saturday appointment rule apply to residents dropping off paperwork too?
The website says Saturdays by appointment. Is there a cutoff for requesting a time?
I have a Saturday appointment next week. Where should I check in when I arrive?
Can I book a Saturday time online or do I need to call during the week?
Are all the Saturday appointments for tours or can I talk about my renewal then?
`);

scene(13, 18, ['-Leasing follow-up'], '122233', `
I was ready to apply and emailed to ask what documents they needed. I signed somewhere else before hearing back.
Got an automatic confirmation for my tour request but never an actual time. Two different things.
They said they'd send the floor plan that afternoon. It's been a week and I've checked my spam folder more times than I can count.
I keep getting the same email inviting me to apply. Wish someone would answer the question I sent about lease lengths.
I called three times about my application. Everyone promises a callback and that's where it ends.
After a week without an answer I gave up on trying to schedule a showing.
They forwarded my question to another person twice. I still don't know whether the unit I saw is available.
`, `
I emailed leasing about a two-bedroom for next month.
I requested a written breakdown of the move-in charges.
I left a voicemail with a question about my renewal.
I asked the leasing team for dimensions so I could check whether my bed would fit.
We filled out the contact form to ask about a shorter lease.
The office took my number when I called about an accessible apartment.
I sent a follow-up about an application I started online.
I asked for a copy of the proposed lease to read before signing.
I put in a request for a weekday tour through the site.
I contacted the office about changing our move-in date.
I wrote to ask how long they can hold an apartment.
I left a message about adding a roommate to the lease.
`, `
A week later I'm still waiting for a real answer.
Nobody got back to me before my deadline.
I had to go in person to get a response.
Three business days and no word from leasing.
The only response was a link to the main website.
Even a quick “we're checking” would have helped.
I'm on my second follow-up with no reply.
The person who called back didn't seem to know what I'd asked.
I eventually got an answer, but it took four calls.
The leasing office is hard to reach once you leave a message.
I can't make plans when nobody responds.
I ended up asking the same question all over again the next week.
Not getting a response has made the whole process harder.
`);

scene(6, 7, ['+Leasing follow-up'], '44555', `
I got the floor plan and the list of fees in my inbox before I made it back to my car.
The leasing agent called back in ten minutes and actually answered my question about the application.
I had to change the date of my visit. They moved it and sent the new confirmation while we were still on the phone.
The person on email remembered the size of apartment we wanted and sent the correct paperwork the first time.
I appreciated the quick answer about lease terms. No extra sales pitch.
`, `
I wrote to leasing about the application process.
We needed a fresh copy of our renewal paperwork.
I asked for the cost breakdown in writing.
I had several questions about the lease before signing.
`, `
They replied that afternoon with everything I needed.
The office followed up by phone and then sent a clear email.
One email was all it took to sort things out.
They even checked back the next day to see if I needed anything else.
I was surprised how quickly they got back to me.
`);

scene(11, 10, ['+Tours'], '44555', `
On the tour I asked if my couch would make it around the corner. The agent brought out a measuring tape. So helpful.
I liked being able to just stand in the living room for a minute and listen. Nobody rushed us to the next stop.
The person showing us around pointed out how the model differs from the available unit. That kind of honesty goes a long way.
I toured with my mom and they took the time to show her the shortest route from the lot to the apartment.
The agent turned the taps on so I could check the pressure myself. Great showing.
`, `
Our tour started right on time.
The leasing agent showed us two different layouts.
I booked a weekday showing on my lunch break.
I brought a long list of questions to the tour.
We went to see the one-bedroom with a courtyard view.
My partner joined the tour by video.
We got to see the actual apartment during our visit.
This was the third place we toured in one afternoon.
`, `
The agent was patient and easy to talk to.
It was nice to look around without feeling rushed.
I left with a much clearer picture of the space.
They pointed out details I'd missed in the online photos.
We had plenty of time to take measurements.
I appreciated the straight answers.
The whole visit felt relaxed, even when we asked to see the kitchen again.
Easily the most informative tour of the day.
The guide made sure we knew how the model compared to the other units.
`);

scene(4, 4, ['-Tours'], '223', `
My tour started half an hour late and I had to skip seeing the second layout to get back to work.
The tour lasted about six minutes. I didn't even get a chance to look in the closets.
They showed us a model that was quite different from the floor plan we asked to see.
Hard to tell how big the bedrooms are when the person doing the tour is already halfway down the hall.
We had a confirmed weekday appointment and had to wait while they tried to find someone to show us around.
I asked to see a ground-floor unit and only got a walk through the upstairs model.
I wish someone had warned me before the tour that the apartment I came to see wasn't available for viewing.
We were scheduled for a video tour and nobody joined the call.
`);

scene(11, 14, ['-Parking'], '122334', `
My parents got here after dark and couldn't make out which spaces were for visitors. I had to go out with a flashlight.
The parking rules on the handout and the signs by the entrance seem to say different things.
I've lived here a month and still can't tell friends where to park when they visit.
All the paint has worn off the visitor spots by our building. You can just about see a V on one.
The hardest part of working a late shift is finding a spot when I get home.
I don't mind walking. I mind circling the lot four times with a car full of groceries.
I spent most of my first evening here trying to work out which spaces needed a permit.
`, `
We had family over for dinner.
My sister drove in to see the new apartment.
A friend stopped by on a weekday evening.
We had guests visiting for the first time.
My dad came over to help assemble a desk.
Our babysitter arrived just after six.
I had a delivery driver ask where he could leave his van.
My roommate invited a few people over.
My brother came by with a load of boxes.
`, `
It took a long time to work out which spots were open to visitors.
I couldn't find a map of visitor parking anywhere.
Clearer parking signs would make visits a lot easier.
There wasn't a single obvious place for a guest to park.
I ended up walking around the lot looking for a visitor sign.
The guest parking instructions were hard to follow.
We could really use a parking diagram to send people before they drive over.
Visitor spaces are hard to spot from the main entrance.
I called the office to ask about parking and got two different answers.
The parking signs are barely readable at dusk.
`);

scene(6, 4, ['+Parking'], '4455', `
My assigned spot is near the entrance and I can get groceries inside in one trip.
The leasing agent drew a little map of the parking area for us. It lives on my fridge now.
I usually get home before five and have never had trouble finding a space near my building.
Happy to have parking on site after a few years of hunting for street spaces.
Someone walked us out and showed us where to leave the car. That took a lot of stress out of moving day.
I appreciate the wide spaces at the back of the lot. Much easier to get a car seat out.
The office explained visitor parking to my parents in person. They found the right spot straight away.
It's an easy walk from my parking space to the door, even carrying laundry.
I was worried about parking a larger car here and have had plenty of room so far.
We got the parking instructions with our keys and knew exactly where to go.
`);

scene(9, 10, ['+Amenities'], '44555', `
The package lockers mean I can pick up a delivery after my shift. I use them a lot more than I expected.
I can lock my bike inside instead of leaning it against the kitchen wall. That alone makes the apartment feel bigger.
There's enough room to stretch in the fitness room even with a couple other people working out.
The courtyard has become my reading spot. I take a book down most mornings.
The package pickup code worked first time. Much simpler than my last apartment.
`, `
I use the fitness room before work.
Having the bike storage downstairs is so convenient.
I picked up two deliveries from the lockers this week.
We often take coffee out to the courtyard.
I use the package lockers several times a month.
I spend a few evenings a week in the fitness room.
We really enjoy having a shared courtyard.
`, `
It's one of the reasons we renewed.
I didn't expect it to make such a difference to my routine.
Nice to have something on site that I actually use.
It was a pleasant surprise after our last place.
It's been my favorite part of living here so far.
Glad the place has it.
The photos on the website were pretty accurate too.
Much more useful than I thought when we moved in.
`);

scene(3, 3, ['-Amenities'], '233', `
The package locker touchscreen freezes halfway through entering the code.
I can never find an open space for my bike in the storage room after work.
One of the treadmills has been out of service every time I've gone to the fitness room this month.
The package pickup screen is hard to read when the afternoon sun hits it.
I like the idea of the courtyard but there isn't much shade where the seats are.
The fitness room is pretty cramped at the end of the workday.
`);

scene(8, 8, ['+Move-in'], '44555', `
My keys were labeled, the fridge was cold and the apartment was clean. Best moving day I've had.
The office had a checklist waiting for us so we could photograph the existing scuffs before bringing anything in.
We arrived with a truck full of boxes and were inside in ten minutes. Very smooth handoff.
I moved from out of town and everything was ready on the exact date they gave me.
`, `
The move-in checklist was easy to follow.
We picked up our keys just after lunch.
The office had our paperwork sorted before we arrived.
I moved in on my own with a rented van.
My roommate and I collected our keys separately.
Our move-in date was right in the middle of a hectic week.
`, `
I appreciated how organized the team was.
The apartment was spotless when I opened the door.
They showed me exactly where to record the condition of the apartment.
Everything went more smoothly than I expected.
The staff made sure we had all the instructions in writing.
We were unloading boxes within minutes.
It helped having a single person walk us through the process.
`);

scene(3, 3, ['-Move-in'], '223', `
They gave us a key that didn't fit our door. The movers had to wait while I went back to the office.
I had to wipe out every kitchen cabinet before I could unpack on day one.
The apartment wasn't ready at the agreed pickup time and I ended up paying an extra hour for the van.
Our move-in packet had the wrong unit number on two pages. It took a while to straighten out.
We spent our first evening cleaning paint splashes off the floor.
I wish I'd received the move-in checklist before arriving with a truck instead of at the end of the day.
`);

scene(11, 9, ['+Grounds'], '4555', `
Someone picks up fallen branches along the walkway before I take my morning walk. I really appreciate that.
The flower beds by our entrance are cared for even though they're out of sight of the office.
I see the grounds crew out early most mornings. The paths stay clear and the bins get emptied.
My mom noticed how tidy the entrances were before she even saw my apartment.
`, `
The paths around our building stay clean.
The grounds crew does a great job with the landscaping.
The courtyard looks well cared for every time I walk through.
Even the back entrance gets swept regularly.
The flower beds near the leasing office look lovely.
The little strip of garden along our building is kept up beautifully.
They keep the walkway to the parking lot clear.
I rarely see litter around the buildings.
`, `
It makes the walk home a little nicer.
Someone clearly pays attention to the details.
Friends have commented on it too.
It's one of the first things I noticed here.
The crew deserves some credit.
That has stayed consistent since the day I moved in.
I wish my previous place had taken the same care.
You can see the work that goes into it.
It's a small thing that I really value.
`);

scene(2, 2, ['-Grounds'], '233', `
The bins near the back path overflow by the end of the weekend.
There are loose pavers on the path between my building and the courtyard.
The branches by the side entrance hang low enough to brush my face now.
After rain there's a huge puddle right where the path meets the lot.
`);

scene(6, 6, ['-Noise'], '22334', `
I hear the upstairs neighbor's alarm every morning. It goes off before mine.
The hallway door slams shut hard enough to rattle the picture by my entry.
If you're sensitive to noise, listen from the bedroom during rush hour before you choose a unit.
We can hear entire phone calls through the wall between living rooms.
People talking in the courtyard sound like they're right in the room when I have the window open.
The trucks reversing outside my bedroom wake me up several times a week.
Our apartment faces the lot and the car horns carry right through the windows.
I work from home and have to mute myself when people walk by in the corridor.
The door to the stairwell bangs every time someone leaves our floor.
The sound from the TV next door comes through clearly after dark.
You can hear footsteps overhead all evening in our first-floor apartment.
I like the layout but the constant hallway echoes are hard to ignore.
`);

scene(5, 5, ['+Noise'], '44555', `
I work nights and can usually sleep all afternoon without earplugs here.
My unit faces the courtyard and gets surprisingly quiet after dinner.
I haven't had to use my white noise machine since I moved in.
I can teach online classes from my living room without picking up hallway noise.
The bedroom is tucked away from the street. Makes a huge difference in the morning.
I barely hear my neighbors even though we're on the same floor.
The top floor has been peaceful enough to record voiceovers at home.
I was worried about traffic when we toured, but the bedroom stays nice and quiet.
I can read on the couch without hearing the television next door. A big improvement for me.
Most evenings the only sound in our apartment is the cat chasing his toys.
`);

const publicNotes = {
  'Saturday hours': 'Please contact leasing to confirm an appointment before traveling on Saturday.',
  'Maintenance updates': 'Please send the ticket number privately to the office so the team can check its status.',
  'Maintenance work': 'We appreciate you recognizing the care our maintenance crew brings to the job.',
  'Leasing follow-up': 'Please send the date of your request to the leasing office privately so we can locate it.',
  Tours: 'We appreciate the feedback about your visit with the leasing team.',
  Parking: 'Please ask the office for directions to visitor parking before your next visit.',
  Amenities: 'Your feedback helps us understand how residents use the shared spaces.',
  'Move-in': 'We appreciate knowing how the handoff went on moving day.',
  Grounds: 'We appreciate you taking a moment to tell us about the grounds.',
  Noise: 'Please share the location and time of the noise privately with the office.',
};

function response(tags, n) {
  if (!tags.length) return '';
  const {topic, sentiment} = tags[0];
  if (sentiment === 'positive') {
    const thanks = [
      'Thank you for sharing this.', 'Glad to hear it!', 'Thanks for the kind words.',
      'We appreciate your note.', 'This made our day.',
    ];
    return thanks[n % thanks.length] + ' ' + ({
      'Maintenance updates': 'Glad the team kept you in the loop.',
      Parking: 'We’re happy parking has worked for you.',
      Noise: 'We’re glad your home has been quiet.',
      'Leasing follow-up': 'We’re pleased the office could help so quickly.',
    }[topic] || publicNotes[topic]);
  }
  const intro = [
    'Thank you for letting us know.', 'We appreciate the feedback.', 'Thanks for your note.',
    'Thank you for reaching out here.', 'We appreciate you sharing this.',
  ][n % 5];
  return intro + ' ' + publicNotes[topic];
}

// Fixed seed, UTC arithmetic and fresh objects make the demo reproducible offline.
export function makeSample() {
  let seed = 12062026;
  const draw = n => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(n * seed / 4294967296);
  };
  function shuffled(items) {
    const a = items.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = draw(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const periods = [[], []];
  for (const {oldCount, reviews, annotations, stars} of scenes) {
    shuffled(reviews).forEach((text, i) => {
      const tags = annotations.map(t => ({...t}));
      periods[Number(i >= oldCount)].push({text, tags, rating: Number(stars[draw(stars.length)])});
    });
  }
  ['54455325', '542423155'].forEach((stars, p) => {
    for (const digit of stars) periods[p].push({text:'', tags:[], rating:Number(digit)});
  });
  const rows = [];
  for (const [p, group] of periods.entries()) {
    const saturday = shuffled(Array.from({length:13}, (_, i) => 3 + i * 7));
    let visits = 0, placedBoundary = false;
    for (const item of shuffled(group)) {
      const {text, tags} = item;
      const sourceDraw = draw(100);
      const source = !text || sourceDraw < 54 ? 'Google' : sourceDraw < 75 ? 'Apartments.com'
        : sourceDraw < 89 ? 'Yelp' : 'Facebook';
      const rating = source === 'Facebook' ? null : item.rating;
      const topic = tags[0]?.topic;
      // Saturday narratives land on or just after a Saturday in their period.
      let day = draw(90);
      if (topic === 'Saturday hours') day = saturday[visits++ % 13] + p + draw(2);
      if (topic === 'Leasing follow-up' && /weekday/.test(text)) day = 5 + p + draw(11) * 7;
      if (!text && !placedBoundary) {
        day = p ? 89 : 0;
        placedBoundary = true;
      }
      const date = new Date(Date.UTC(2026, 5, 24 + 90 * p + day)).toISOString().slice(0,10);
      const odds = topic === 'Saturday hours' ? 18 : tags[0]?.sentiment === 'positive' ? 67 : 39;
      const reply = draw(100) < odds ? response(tags, draw(5)) : '';
      const id = String(rows.length + 1).padStart(3,'0');
      rows.push({text, source, date, rating, author:'Reviewer ' + id, reply,
        externalId:'juniper-sample-' + id, location:name, tags});
    }
  }
  rows.sort((a,b) => a.date < b.date ? 1 : a.date > b.date ? -1 : Number(!a.text) - Number(!b.text));
  return {name, profile, rows};
}
