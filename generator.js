/* Launchable demo generator — deterministic, no network, no AI API.
   Pure functions so Node tests can import the same code the page runs. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LaunchableGen = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TEMPLATES = {
    shop: {
      label: 'Shop / product',
      keywords: ['sell', 'shop', 'store', 'banana', 'shoe', 'shirt', 'merch', 'product', 'jewel', 'candle', 'toy', 'book'],
      noun: 'Studio',
      offer: 'One hero product. Zero shelf clutter.',
      items: [['The Original', 'The one everyone asks about.', '$19'], ['The Pair', 'Two, because one disappears.', '$34'], ['The Gift Box', 'Wrapped, carded, ready to hand over.', '$49']],
      cta: 'Order yours'
    },
    food: {
      label: 'Food / drink',
      keywords: ['food', 'restaurant', 'cafe', 'coffee', 'bakery', 'cake', 'burger', 'pizza', 'juice', 'snack', 'kitchen'],
      noun: 'Kitchen',
      offer: 'Made fresh. Sold out most days by design.',
      items: [['House Special', 'The dish the regulars order without looking.', '$12'], ['Morning Batch', 'Out of the oven, gone by noon.', '$8'], ['Family Tray', 'Feeds four. Arguments included free.', '$39']],
      cta: 'See today\u2019s menu'
    },
    service: {
      label: 'Local service',
      keywords: ['clean', 'repair', 'plumb', 'tutor', 'coach', 'salon', 'barber', 'photo', 'design', 'consult', 'fitness', 'dog'],
      noun: 'Works',
      offer: 'Booked in minutes. Done properly the first time.',
      items: [['Starter Visit', 'First session, full assessment included.', '$29'], ['Standard', 'The full job, start to finish.', '$79'], ['Monthly Plan', 'Priority slots, one flat rate.', '$149']],
      cta: 'Book a slot'
    },
    creator: {
      label: 'Creator / course',
      keywords: ['course', 'teach', 'video', 'channel', 'music', 'art', 'learn', 'class', 'newsletter', 'podcast'],
      noun: 'Club',
      offer: 'New lessons every week. No fluff, all reps.',
      items: [['Free Starter', 'Three lessons to prove it works.', '$0'], ['Full Course', 'Every lesson, every worksheet.', '$59'], ['Live Cohort', 'Small group, direct feedback.', '$199']],
      cta: 'Start learning'
    },
    software: {
      label: 'Software / app',
      keywords: ['app', 'software', 'tool', 'ai', 'agent', 'saas', 'platform', 'dashboard', 'automation', 'security'],
      noun: 'Labs',
      offer: 'The boring work, handled before your coffee cools.',
      items: [['Starter', 'For one person getting going.', '$0'], ['Pro', 'For teams that ship weekly.', '$12/mo'], ['Studio', 'Unlimited seats, priority support.', '$39/mo']],
      cta: 'Try it free'
    },
    general: {
      label: 'General business',
      keywords: [],
      noun: 'Co.',
      offer: 'A sharp idea, presented like it means it.',
      items: [['Starter', 'Everything you need to begin.', '$19'], ['Standard', 'The popular middle, for a reason.', '$49'], ['Premium', 'The whole thing, white-glove.', '$99']],
      cta: 'Get started'
    }
  };

  function titleCase(words) {
    return words.map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(' ');
  }

  function detectCategory(idea) {
    var text = ' ' + String(idea || '').toLowerCase() + ' ';
    var best = 'general', bestScore = 0;
    Object.keys(TEMPLATES).forEach(function (key) {
      var score = 0;
      TEMPLATES[key].keywords.forEach(function (kw) { if (text.indexOf(kw) !== -1) score++; });
      if (score > bestScore) { bestScore = score; best = key; }
    });
    return best;
  }

  function brandName(idea, category) {
    var stop = ['sell', 'the', 'a', 'an', 'to', 'for', 'world', 'my', 'i', 'want', 'make', 'build', 'online', 'business', 'idea'];
    var words = String(idea || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/)
      .filter(function (w) { return w && stop.indexOf(w) === -1; });
    var core = words.slice(0, 2);
    if (!core.length) core = ['bright', 'idea'];
    return titleCase(core) + ' ' + TEMPLATES[category].noun;
  }

  function generate(idea) {
    var clean = String(idea || '').trim() || 'sell bananas to the world';
    var category = detectCategory(clean);
    var t = TEMPLATES[category];
    var name = brandName(clean, category);
    return {
      idea: clean,
      category: category,
      categoryLabel: t.label,
      name: name,
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      headline: name + '. ' + t.offer,
      subhead: 'Built from one sentence: \u201C' + clean + '.\u201D Website, ads, posts, email and support \u2014 drafted by Vex, approved by you.',
      cta: t.cta,
      items: t.items.map(function (i) { return { title: i[0], blurb: i[1], price: i[2] }; }),
      faqs: [
        ['Is this a real business?', 'This is a Launchable demo preview generated locally in your browser. Nothing here is published or sold.'],
        ['Who runs the marketing?', 'Vex, the demo AI employee, drafts ads, social posts, email and support replies. You approve before anything would go out.'],
        ['What happens next?', 'Connect a domain and real accounts to go live. In this demo, every task is simulated on this page.']
      ]
    };
  }

  var TASK_KINDS = {
    ad: { label: 'Ad draft', channel: 'Ads' },
    social: { label: 'Social post', channel: 'Social' },
    email: { label: 'Email draft', channel: 'Email' },
    support: { label: 'Support reply', channel: 'Support' }
  };

  function taskOutput(kind, biz) {
    var name = biz.name, item = biz.items[0];
    switch (kind) {
      case 'ad': return 'AD \u2014 \u201C' + item.title + ' from ' + name + '. ' + item.blurb + ' ' + item.price + '. Tap to see it.\u201D Audience: nearby, interest-matched. Budget: demo $0 (not launched).';
      case 'social': return 'POST \u2014 Day one at ' + name + '. ' + biz.headline + ' ' + biz.cta + ' \u2014 link in bio. #buildinpublic (draft only, not posted)';
      case 'email': return 'EMAIL \u2014 Subject: ' + name + ' is open. Body: Thanks for joining early. First look: ' + item.title + ' at ' + item.price + '. Reply and a human reads it. (draft only, not sent)';
      case 'support': return 'SUPPORT \u2014 \u201CHi! Yes, ' + item.title + ' is available at ' + item.price + '. Want me to hold one for you?\u201D (draft only, not sent)';
      default: return 'Done.';
    }
  }

  function vexReply(message, biz) {
    var m = String(message || '').toLowerCase();
    if (/ad|advert|promot/.test(m)) return { text: 'On it. Drafting an ad for ' + biz.name + ' now \u2014 watch the board.', task: 'ad' };
    if (/post|social|instagram|tiktok|reel/.test(m)) return { text: 'Writing today\u2019s post for ' + biz.name + '. Draft lands on the board.', task: 'social' };
    if (/email|mail|newsletter/.test(m)) return { text: 'Drafting the launch email. Nothing sends without your approval.', task: 'email' };
    if (/support|customer|reply|question/.test(m)) return { text: 'Handling the inbox draft. You approve before any reply goes out.', task: 'support' };
    if (/price|pricing|cost/.test(m)) return { text: 'Current ladder: ' + biz.items.map(function (i) { return i.title + ' ' + i.price; }).join(', ') + '. Say the word and I re-draft the page.', task: null };
    if (/hello|hi|hey/.test(m)) return { text: 'Vex here. I run ads, social, email and support drafts for ' + biz.name + '. Try: \u201Cmake an ad\u201D.', task: null };
    return { text: 'Got it. In this demo I can draft an ad, a social post, an email, or a support reply \u2014 pick one and watch the board.', task: null };
  }

  return { TEMPLATES: TEMPLATES, TASK_KINDS: TASK_KINDS, detectCategory: detectCategory, brandName: brandName, generate: generate, taskOutput: taskOutput, vexReply: vexReply };
});
