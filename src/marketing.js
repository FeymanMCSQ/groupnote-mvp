// Only fixed marketing copy is interpolated. Never render card data or query values.
import {occasions,templates,defaultTemplate,miniature,escapeHtml as escape} from '../public/templates.js';
import {checkoutOrigin, newCardLimits, PLUS_PRICE} from './card-plans.js';
const teacherPath = '/teacher-thank-you-card';
const pages = {
 '/farewell-card': {
  occasion:'Farewell', title:'Free Online Group Farewell Cards | GroupNote',
  description:'Bring colleagues, classmates or committee members together to sign a free online farewell card. Share one link and collect messages without accounts.',
  heading:'A proper goodbye,', emphasis:'from all of you.',
  intro:'For the colleague moving on, the classmate heading overseas or the committee member passing the baton. Gather everyone’s good wishes in one free group farewell card.',
  note:'Thank you for the laughs, the advice and the tea breaks. You’ll be missed!',
  steps:['Make a leaving card','Choose a title and a look for the person starting their next chapter.', 'Gather the goodbyes','Pass the invitation link around your team, class or committee. Everyone signs without an account.', 'Send them off together','Close contributions when everyone has signed, then send the same card link to the recipient.'],
  faqs:[['Can colleagues sign from different places?','Yes. Share the invitation link with your team, including remote colleagues. Each person adds their own name and message without creating an account.'],['Can I keep collecting messages before the farewell?','Yes. Keep your private organiser link to close contributions when you’re ready. You can reopen them if someone missed out.'],['How do I give someone their farewell card?','Send the invitation link to the recipient when the card is ready. You can also use Save as PDF in your browser to keep or print a copy.']]
 },
 '/birthday-card': {
  occasion:'Birthday', title:'Free Online Group Birthday Cards | GroupNote',
  description:'Create a free online group birthday card for friends or family. Invite everyone to add birthday wishes with one shared link. No accounts needed.',
  heading:'All their favourite people.', emphasis:'One happy birthday.',
  intro:'Near or far, give friends and family a place to leave birthday wishes together. Start a free group birthday card, share the signing link and make their day a little brighter.',
  note:'Here’s to more adventures, more cake and another wonderful year together!',
  steps:['Start the celebration','Pick a birthday title and a look, then make it personal with your own opening note.', 'Invite their people','Send one invitation link to friends or family. They can leave birthday wishes without signing up.', 'Make their day','When the wishes are in, share the finished card with the birthday person or save it as a PDF.'],
  faqs:[['Can friends and family sign the same birthday card?','Yes. Anyone with the invitation link can add a message without an account, even if they’re in a different city or time zone.'],['Can I change the birthday message on the cover?','Yes. Before creating the card, you can edit the suggested title, recipient, opening note and theme in the existing creator.'],['Is the birthday card a surprise?','Only people with the card link can open it. Keep the invitation within your signing group until you’re ready to send it to the birthday person.']]
 },
 '/christmas-card': {
  occasion:'Christmas', title:'Free Online Group Christmas Cards | GroupNote',
  description:'Make a free online group Christmas card for your team, society or group. Collect festive messages through one signing link, with no contributor accounts.',
  heading:'A little festive cheer,', emphasis:'from everyone here.',
  intro:'Bring your workplace team, society or group together for a shared Christmas greeting. Collect festive wishes in one free card, whether everyone’s at the same table or celebrating miles apart.',
  note:'Wishing you a peaceful Christmas and a new year full of good things.',
  steps:['Set a festive tone','Start with Christmas selected, then personalise the cover and opening greeting for your group.', 'Bring the group together','Share the signing link with your team or society. Contributors add their festive wishes without accounts.', 'Share the good wishes','Close contributions when your group is finished and send the card link, or save a PDF to print.'],
  faqs:[['Can a whole team contribute to one Christmas card?','Share the same invitation link with your team. Guests can sign while contributions are open and the card has space.'],['Can I write my own holiday greeting?','Yes. The suggested Christmas title is editable. Choose your own wording, opening note and theme before creating the card.'],['Do contributors need to register?','No. They open the shared link, enter their name and message, and sign. There’s no account or subscription required.']]
 },
 '/thank-you-card': {
  occasion:'Thank you', title:'Free Online Group Thank You Cards | GroupNote',
  description:'Gather a group’s gratitude in a free online thank-you card. Invite teammates, friends or society members to sign one shared card without accounts.',
  heading:'So many reasons to say it.', emphasis:'One heartfelt thank you.',
  intro:'For the mentor who made time, the volunteer who showed up or the team that went the extra mile. Bring your group’s appreciation together in a floral or handwritten-inspired thank-you card.',
  note:'Thank you for all the little things you do. They make a bigger difference than you know.',
  steps:['Choose a thoughtful look','Pick a floral or handwritten-inspired design and personalise your thank-you message.', 'Gather the gratitude','Share one signing link with everyone who wants to say thanks. Contributors sign without accounts.', 'Deliver your appreciation','Send the finished card link, or save a PDF to print and give in person.'],
  faqs:[['Can our society thank a volunteer together?','Yes. Start one card and pass the invitation link to members. Each person can add a name and message without signing up.'],['Can I write my own thank-you title?','Yes. All suggested titles are editable. Changing designs keeps the title you have written yourself.'],['Can late contributors still sign?','Keep your private organiser link to reopen contributions if you have already closed the card.']]
 },
 [teacherPath]: {
  occasion:'Thank you', title:'Teacher Thank You Card From the Whole Class | GroupNote',
  description:'Organise an online teacher thank-you card from the class. Share one signing link with families and find message ideas for parents and children.',
  heading:'A teacher thank-you card', emphasis:'from the whole class.',
  intro:'Organising an end-of-term thank-you? Give every family one place to leave a note for the teacher, from a child’s favourite classroom memory to a parent’s thanks.',
  steps:[
   'Start one card for the class','Choose a design and add the teacher’s name and a greeting from your class. Keep the private organiser link for yourself.',
   'Send families the invite link','Use Copy invite link and post it in the parent chat or class email. Give families a date to sign by and suggest a short note each. They can sign without an account.',
   'Give the teacher the finished card','Close contributions using your organiser link. Then send the teacher the same invite link so they can read everyone’s notes, or save a PDF to print.'
  ],
  faqs:[
   ['What should I send to the parent group?', 'Try this: “We’re making a thank-you card for our teacher. If you’d like to join in, add a short note with your child by Thursday: [invite link]. A favourite memory is plenty.”'],
   ['Can siblings or a parent and child sign together?', 'Yes. A family can put both voices in one message and sign it together. Count messages when planning how much space the class needs.'],
   ['Who can see the messages before we give the card?', 'Anyone with the invitation link can read the card, so share it with the signing group and wait until it’s ready to send it to the teacher.']
  ]
 },
 '/diwali-card': {
  occasion:'Diwali', title:'Free Online Group Diwali Cards | GroupNote',
  description:'Create a free online group Diwali card with diya and rangoli-inspired designs. Collect festival wishes from your society, friends or team without accounts.',
  heading:'Light up the celebration,', emphasis:'together.',
  intro:'Bring your society, friends or workplace group together for Diwali. Choose a diya or rangoli-inspired design and collect everyone’s festival wishes in one shared card.',
  note:'May this festival bring light, happiness and wonderful moments with the people you love.',
  steps:['Choose your Diwali design','Start with warm diya lights or gold rangoli-inspired ornamentation, then add your own greeting.', 'Invite your group','Pass around the signing link so friends, society members or teammates can add wishes without accounts.', 'Share the celebration','Send your card link when everyone has contributed, or save a PDF keepsake.'],
  faqs:[['Can a university society create one shared Diwali greeting?','Yes. Invite society members using the same signing link. Everyone can contribute their own message without an account.'],['What decorations are available?','Festival of Lights features diyas. Golden Celebration uses rangoli-inspired ornamentation. Both designs allow your own wording.'],['Can we write greetings in different languages?','Yes. Titles and messages support Unicode text. The appearance of each script depends on the fonts available in the reader’s browser.']]
 },
 '/new-year-card': {
  occasion:'New Year', title:'Free Online Group New Year Cards | GroupNote',
  description:'Welcome a new year together with a free online group card. Choose midnight or golden fireworks, collect group wishes and share one card without accounts.',
  heading:'New beginnings.', emphasis:'All your people.',
  intro:'Celebrate the year ahead with friends, colleagues or your society. Choose midnight fireworks or a champagne-gold design, then collect the group’s hopes and good wishes in one free card.',
  note:'Here’s to new adventures, shared successes and plenty of good moments together.',
  steps:['Set the celebratory mood','Choose a midnight or gold design and make the cover greeting your own.', 'Collect everyone’s wishes','Share one invitation link with your group. People add messages without registering.', 'Welcome what comes next','Send the completed card link or save the group’s wishes as a printable PDF.'],
  faqs:[['Will these designs work next year too?','Yes. The artwork has no fixed year. You can put a year in your own title if you wish.'],['Can a remote team contribute?','Yes. Anyone with the signing link can add a message from their browser, without an account.'],['Can I choose a quieter design?','Yes. The three classic neutral looks remain available in the creator alongside the occasion designs.']]
 }
};

const marketingPaths = ['/', ...Object.keys(pages)];

const homeTitle = 'Free Online Group Greeting Cards | GroupNote';
const homeDescription = 'Make a free group greeting card online for birthdays, farewells and thank-yous. Share one link, collect messages without accounts, and save as PDF.';
const homeQuestions = plans => [
 ['How does an online group greeting card work?', 'Choose an occasion and design, add your greeting, then share the invitation link with your group. Guests use the same link to sign. When the messages are ready, send that card link to the recipient.'],
 planQuestion(plans),
 ['Can people sign remotely, and which occasions are supported?', 'Yes. Send the invitation link to people in different places or time zones. They can sign in their browser while contributions are open; nobody needs to join a call. Choose birthday, farewell, thank-you, Christmas, Diwali or New Year designs, or a classic look for another occasion.'],
 ['Can I finish collecting messages before sending the card?', 'Yes. Keep the private organiser link you receive when you create the card. Use it to close contributions before sharing the finished card with the recipient. You can reopen contributions if someone needs to sign later.'],
 ['Can I save or print the finished card?', 'Open the card and choose Save as PDF. Your browser opens its print dialog, where you can save a PDF or choose a printer. Check the print preview before saving, and enable background graphics if you want the design colours.'],
 ['Who can open the card and read its messages?', 'Anyone with the invitation link can read the card. They can add a message while contributions are open and there is space. There is no sign-in or password check. Share it only with the people you intend, and keep the separate organiser link private. Public search engines are instructed not to index individual cards.']
];

const writingQuestions = {
 Farewell: ['What can we write in a colleague’s leaving card?', 'Share a favourite moment, thank them for something specific and wish them well in their next chapter. For example, “Thank you for helping me find my feet on the team. I’ll miss our Monday coffee breaks. Good luck with the new role!”'],
 Birthday: ['What can we write in a group birthday card?', 'Mix a birthday wish with a shared memory or something you are looking forward to together. For example, “Happy birthday! Here’s to another year of weekend walks, questionable karaoke and celebrating the little wins with you.” Each person can add their own note.'],
 'Thank you': ['How can we make our thank-you messages more personal?', 'Name what the person did and the difference it made. For example, “Thank you for staying after every rehearsal to help us practise. Your patience gave us the confidence to get on stage.” Different memories from your group make the appreciation specific.'],
 Diwali: ['What can our group write in a Diwali card?', 'Add a greeting that suits your relationship with the recipient, alongside your own wishes for the celebration. For example, “Wishing you and your loved ones a joyful Diwali, with light, happiness and time together.” Group members can each choose their own wording.'],
 Christmas: ['What can a team write in a shared Christmas card?', 'Combine festive wishes with a genuine thank-you from the year. For example, “Merry Christmas, and thank you for bringing so much kindness to our team. Wishing you a restful break and happy moments with your favourite people.” Contributors can write their own individual greetings.'],
 'New Year': ['What can we write in a group New Year card?', 'Reflect on a moment you shared and something you hope the new year brings. For example, “Thank you for the adventures and encouragement this year. Here’s to new plans, more time together and celebrating whatever comes next.” You can put the year in your own title.']
};

function planQuestion(plans) {
 const free = plans ? ` New cards include up to ${plans.free} free messages.` : '';
 const plus = plans?.purchaseAvailable
  ? ` Organisers can unlock ${plans.plus} total messages for a one-time payment of A$${(plans.price.amount / 100).toFixed(2)}.` : '';
 return ['Is GroupNote free, and do people need accounts?',
  `You can create and sign a card without an account.${free}${plus} Sending the finished card link and saving a PDF are free.`];
}

function faq(heading, questions) {
 return `<section class="occasion-faq" aria-labelledby="faqHeading"><p class="kicker">A FEW LITTLE DETAILS</p><h2 id="faqHeading">${escape(heading)}</h2>${questions.map(([q,a])=>`<details><summary>${escape(q)}</summary><p>${escape(a)}</p></details>`).join('')}</section>`;
}

function structuredData(site, path, title, description) {
 const root=site+'/';
 const data={'@context':'https://schema.org','@graph':[
  {'@type':'WebSite','@id':root+'#website',url:root,name:'GroupNote'},
  {'@type':'WebApplication','@id':root+'#application',url:root,name:'GroupNote',
   description:homeDescription,applicationCategory:'LifestyleApplication',
   offers:{'@type':'Offer',price:0},isAccessibleForFree:true},
  {'@type':'WebPage','@id':site+path+'#webpage',url:site+path,name:title,description,
   isPartOf:{'@id':root+'#website'},about:{'@id':root+'#application'}}
 ]};
 // Escape script delimiters even if future configured/copy values contain HTML.
 return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g,'\\u003c')}</script>`;
}

function origin(value) {
 const url = new URL(value);
 if (!['https:','http:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw Error('Invalid public site origin');
 return url.origin;
}

function collectionPreview() {
 const collections=Object.entries(occasions).filter(([,entry])=>entry.slug);
 return `<section class="hero-collections" aria-labelledby="collectionsHeading"><p class="kicker">A LITTLE LOOK AT OUR CARDS</p><h2 id="collectionsHeading">Pick your occasion.</h2><div class="collection-grid">${collections.map(([occasion,entry])=>`<a class="collection-preview" href="/${entry.slug}">${miniature(defaultTemplate(occasion),{occasion})}<span class="collection-name">${escape(occasion)} <span aria-hidden="true">↗</span></span><span class="collection-caption">2 designs to make your own</span></a>`).join('')}</div></section>`;
}

function teacherDesigns() {
 const designs=templates.filter(template=>template.occasion==='Thank you');
 return `<section class="occasion-example" aria-label="Example teacher thank-you card designs">
 <p class="preview-label">THANK-YOU CARD DESIGNS</p><div class="teacher-designs">${designs.map(template=>`<figure>${miniature(template,{title:'Thank you, teacher!'})}<figcaption>${escape(template.name)}</figcaption></figure>`).join('')}</div>
 </section>`;
}

function teacherMessages() {
 return `<section class="home-example" aria-labelledby="teacherMessagesHeading">
 <h2 id="teacherMessagesHeading">What to write in a teacher thank-you card</h2>
 <p class="example-caption">Pick one moment and say why it mattered. A lesson, an encouraging word or a new skill gives the teacher something to remember. Children can say their note out loud and have an adult type it in their own words.</p>
 <div class="example-layout">
  <section class="message-bubble" aria-labelledby="parentMessagesHeading"><h3 id="parentMessagesHeading">From parents</h3>
   <p>“Thank you for giving our quiet reader time to finish a sentence in front of the class. Hearing ‘I read the whole page today’ on the way home was a big moment for us.”</p>
   <p>“Your seed-growing project turned our kitchen windowsill into a science bench. Thank you for making curiosity something our family gets to share.”</p>
  </section>
  <section class="message-bubble" aria-labelledby="childMessagesHeading"><h3 id="childMessagesHeading">From children</h3>
   <p>“I liked how you let us try our paper bridges again after they fell. Mine held seven blocks the second time!”</p>
   <p>“Thank you for helping me find someone to play with when I was new. Now I know who to look for at lunch.”</p>
  </section>
 </div>
 </section>`;
}

function landing(path, page, plans) {
 const teacher=path===teacherPath;
 const cta=`/?occasion=${encodeURIComponent(page.occasion)}#create`;
 const related=Object.entries(occasions).filter(([occasion,entry])=>entry.slug&&occasion!==page.occasion);
 return `<section id="homeView" class="home-view occasion-view" data-occasion="${page.occasion}">
 <div class="hero-shell"><div class="hero-copy"><p class="eyebrow">${teacher?'FOR PARENTS AND CLASS COORDINATORS':`A GROUPNOTE FOR ${page.occasion.toUpperCase()}`}</p><h1>${page.heading}<br/><em>${page.emphasis}</em></h1><p class="hero-subtitle">${page.intro}</p><div class="hero-actions"><a class="btn btn-coral" id="heroCreate" href="${cta}">Create free card <span aria-hidden="true">↗</span></a><button class="btn btn-text" id="seeSample">${teacher?'See designs':'See an example'} <span aria-hidden="true">→</span></button></div><div class="hero-benefits"><span>✓ Free to create</span><span>✓ No accounts needed</span><span>✓ One shared link</span></div>
 ${path==='/thank-you-card'?`<p class="example-occasions">Collecting messages from families? Make a <a href="${teacherPath}">teacher thank-you card from the class</a>.</p>`:''}</div>
 ${teacher?teacherDesigns():`<div class="occasion-example" aria-label="Example ${page.occasion.toLowerCase()} card"><p class="preview-label">A LITTLE INSPIRATION</p>${miniature(defaultTemplate(page.occasion),{occasion:page.occasion,className:'live-preview'})}<article class="message-bubble"><span aria-hidden="true">💛</span><p>${page.note}</p><small>An example message from your group</small></article></div>`}</div>
 <div class="steps" id="how"><p class="kicker">ONE CARD, EVERYONE’S WORDS</p><h2>${teacher?'How to organise a class thank-you card':'A little effort. <em>A lot of love.</em>'}</h2><div class="steps-grid">${[0,2,4].map((index,i)=>`<article><span class="step-icon icon-${['orange','mint','lavender'][i]}" aria-hidden="true">${['✎','↗','♡'][i]}</span><div class="step-number">0${i+1}</div><h3>${page.steps[index]}</h3><p>${page.steps[index+1]}</p></article>`).join('')}</div></div>
 ${teacher?teacherMessages():''}
 ${faq(teacher?'Questions from class organisers':`Your ${page.occasion.toLowerCase()} card questions`, [planQuestion(plans), ...page.faqs, ...(teacher?[]:[writingQuestions[page.occasion]])])}
 <div class="bottom-banner"><div><p class="kicker">BETTER SAID TOGETHER</p><h2>${teacher?'Ready to invite <em>the class?</em>':`Make their ${page.occasion.toLowerCase()} <em>one to remember.</em>`}</h2></div><a id="bottomCreate" class="btn btn-dark" href="${cta}">Create free card <span aria-hidden="true">↗</span></a></div>
 ${teacher?'':`<aside class="related-occasions"><p class="kicker">MORE MOMENTS TO SHARE</p><nav aria-label="Related occasions">${related.map(([occasion,entry])=>`<a href="/${entry.slug}">${escape(occasion)} cards</a>`).join('')}</nav></aside>`}
 </section>`;
}

export async function marketing(request, env) {
 const url=new URL(request.url), path=url.pathname.replace(/\/$/,'')||'/';
 const marketingPage=marketingPaths.includes(path) && !['card','key','occasion','checkout'].some(key=>url.searchParams.has(key));
 const publicPage=marketingPage && (path!==teacherPath || !url.search);
 const site=origin(env.PUBLIC_SITE_ORIGIN || url.origin);
 // Enable only after attaching a future custom domain. Never redirect private links.
 if(marketingPage && env.MARKETING_REDIRECT_FROM && url.origin===origin(env.MARKETING_REDIRECT_FROM) && url.origin!==site){
  return Response.redirect(site+url.pathname+url.search,301);
 }
 if(url.pathname==='/sitemap.xml'){
  const xml=`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${marketingPaths.map(path=>`<url><loc>${escape(site+path)}</loc></url>`).join('')}</urlset>`;
  return new Response(request.method==='HEAD'?null:xml,{headers:{'content-type':'application/xml; charset=utf-8'}});
 }
 if(url.pathname==='/robots.txt'){
  // Allow crawling private URLs so search engines can see their noindex directive.
  return new Response(request.method==='HEAD'?null:`User-agent: *\nAllow: /\nSitemap: ${site}/sitemap.xml\n`,{headers:{'content-type':'text/plain; charset=utf-8'}});
 }
 const page=pages[path];
 const shell=path==='/'||path==='/index.html'||page;
 const assetUrl=new URL(shell?'/':url.pathname,url);
 // Fetch an unconditional shell, then supply our own response headers after rendering.
 const asset=await env.ASSETS.fetch(new Request(assetUrl));
 const headers=new Headers(asset.headers);
 headers.set('X-Robots-Tag','noindex, nofollow');
 if(!shell||!headers.get('content-type')?.includes('text/html'))return new Response(request.method==='HEAD'?null:asset.body,{status:asset.status,headers});
 let html=await asset.text();
 const limits=newCardLimits(env,url);
 const plans=limits?{...limits,price:PLUS_PRICE,purchaseAvailable:!!checkoutOrigin(env,url)}:null;
 if(plans){
  html=html.replace('</head>',`<meta name="groupnote-card-plans" content="${escape(JSON.stringify(plans))}"/></head>`);
 }
 if(page)html=html.replace(/<!-- home:start -->[\s\S]*?<!-- home:end -->/,()=>landing(path,page,plans));
 else {
  // Reuse the fixed sample, never a stored card or request-supplied content.
  const sample=html.match(/<!-- sample-content:start -->([\s\S]*?)<!-- sample-content:end -->/)?.[1] || '';
  html=html.replace('<!-- collection-preview -->',collectionPreview())
   .replace('<!-- finished-example -->',sample)
    .replace('<!-- home-faq -->',faq('A group card, without the guesswork.',homeQuestions(plans)));
 }
 const title=page?.title||homeTitle;
 const description=page?.description||homeDescription;
 html=html.replace(/<title>[\s\S]*?<\/title>/,`<title>${escape(title)}</title>`)
  .replace(/<meta name="description"[^>]*>/,`<meta name="description" content="${escape(description)}"/>`);
 if(publicPage && asset.status===200){
  headers.set('X-Robots-Tag','index, follow');
  html=html.replace('<meta name="robots" content="noindex, nofollow"/>',`<meta name="robots" content="index, follow"/>
<link rel="canonical" href="${escape(site+path)}"/>
<meta property="og:type" content="website"/><meta property="og:site_name" content="GroupNote"/>
<meta property="og:title" content="${escape(title)}"/><meta property="og:description" content="${escape(description)}"/><meta property="og:url" content="${escape(site+path)}"/>`);
  html=html.replace('</head>',structuredData(site,path,title,description)+'</head>');
 }
 // Verification token belongs to the operator. It is public and optional.
 // Retain verification for both properties during a domain move.
 const verificationTokens=[...new Set(String(env.GOOGLE_SITE_VERIFICATION || '').split(',').map(token=>token.trim()).filter(Boolean))];
 if(verificationTokens.length)html=html.replace('</head>',verificationTokens.map(token=>`<meta name="google-site-verification" content="${escape(token)}"/>`).join('')+'</head>');
 headers.set('content-type','text/html; charset=utf-8');
 if(!publicPage)headers.set('referrer-policy','no-referrer');
 headers.set('cache-control','no-store'); // Query-dependent indexing directives must never leak across requests.
 headers.delete('etag');headers.delete('content-length');headers.delete('content-encoding');
 return new Response(request.method==='HEAD'?null:html,{status:asset.status,headers});
}
