// Website design checklist: shared by the Websites page (customer) and the owner page (David).
// Edit this list to add or change questions; both places update together.
// g = group heading, k = short key, q = question, t = check | radio | text, own = owner page only.
window.MT_CHECKLIST = [
  { g: 'Look and feel', k: 'Style', q: 'What style do you like?', t: 'check', o: ['Ultra modern', 'Modern 3D and glossy', 'Clean and simple (minimal)', 'Traditional / classic', 'Elegant / luxury', 'Rustic / natural', 'Bold and colorful', 'Playful / fun', 'Psychedelic', 'Retro / vintage', 'Industrial', 'Artsy / handmade', 'Professional / corporate', 'Not sure, show me ideas'] },
  { g: 'Look and feel', k: 'Background', q: 'Light or dark?', t: 'radio', o: ['Dark background', 'Light background', 'A mix of both', 'Not sure'] },
  { g: 'Look and feel', k: 'Motion', q: 'How much movement and animation?', t: 'radio', o: ['None, keep it still', 'A little (gentle fades and hovers)', 'Lots (animated, 3D, scrolling effects)'] },
  { g: 'Look and feel', k: 'Colors', q: 'Colors', t: 'radio', o: ['Use my brand colors', 'Pick colors for me', 'I have favorite colors (I will say in the notes)'] },
  { g: 'Look and feel', k: 'Logo', q: 'Logo', t: 'radio', o: ['Use my logo as it is', 'Refresh my logo', 'Make me a new logo', 'No logo needed'] },
  { g: 'Look and feel', k: 'Logo work', q: 'Logo work (your choice)', t: 'check', own: 1, o: ['Build a custom logo: start with 10 ideas to pick from'] },

  { g: 'Pages and buttons', k: 'Pages', q: 'Which pages should the menu have?', t: 'check', o: ['Home', 'About us / Who we are', 'Services', 'Portfolio / Our work', 'Photo gallery', 'Shop / Store', 'Pricing / Packages', 'Book online', 'Reviews', 'Team / Staff', 'Questions and answers (FAQ)', 'Blog / News', 'Events', 'Careers / Join our team', 'Contact', 'Request a quote', 'Customer login', 'Register / Sign up', 'Donate', 'Locations / Service area', 'Downloads / Resources'] },
  { g: 'Pages and buttons', k: 'Front page buttons', q: 'Which buttons on the front page?', t: 'check', o: ['Call', 'Text', 'Get a quote', 'Book / schedule', 'Shop now', 'Order online', 'Directions', 'Email us', 'See our work', 'Who we are', 'Contact us', 'Register / Sign up', 'Donate', 'Subscribe'] },
  { g: 'Pages and buttons', k: 'Top of the site', q: 'Top of the site (header)', t: 'check', o: ['Menu stays on screen when scrolling', 'Phone number at the top', 'Big logo', 'Search bar', 'Language switch', 'Cart icon'] },
  { g: 'Pages and buttons', k: 'Home page sections', q: 'What goes on the home page?', t: 'check', o: ['Big photo or video at the top', 'Short intro', 'Our services', 'Before and after photos', 'Featured work', 'Reviews', 'Awards, licenses and badges', 'Meet the team', 'Map / service area', 'Special offer', 'Email sign-up', 'Social media feed', 'Questions and answers', 'Call to action at the bottom'] },

  { g: 'Selling and booking', k: 'Selling online', q: 'Do you want to sell online?', t: 'check', o: ['No', 'Yes, a few products', 'Yes, a full store', 'Deposits or service payments', 'Gift cards', 'Subscriptions / memberships'] },
  { g: 'Selling and booking', k: 'Payments', q: 'How will customers pay?', t: 'check', o: ['Credit cards', 'Apple Pay / Google Pay', 'PayPal', 'Pay invoices online', 'Not needed'] },
  { g: 'Selling and booking', k: 'Booking', q: 'Booking', t: 'radio', o: ['Not needed', 'Simple request form', 'Real-time booking calendar', 'Classes or event sign-ups'] },
  { g: 'Selling and booking', k: 'Forms', q: 'Which forms?', t: 'check', o: ['Contact form', 'Quote request form', 'Job application', 'File upload (photos, documents)', 'Survey / feedback'] },
  { g: 'Selling and booking', k: 'Customer accounts', q: 'Customer accounts', t: 'radio', o: ['Not needed', 'Customer login (orders, bills, messages)', 'Members-only pages'] },

  { g: 'Content', k: 'Words', q: 'Words on the site', t: 'radio', o: ['I will write them', 'Write them for me', 'Copy them from my current site'] },
  { g: 'Content', k: 'Photos', q: 'Photos', t: 'check', o: ['I will send my own', 'Use high-quality stock photos', 'Designed images', 'I need a photographer'] },
  { g: 'Content', k: 'Video', q: 'Video', t: 'radio', o: ['No video', 'I have videos', 'I would like videos made'] },

  { g: 'Getting found', k: 'Social media', q: 'Link to which social media?', t: 'check', o: ['Facebook', 'Instagram', 'TikTok', 'YouTube', 'LinkedIn', 'X', 'Pinterest', 'Google Business Profile', 'Yelp', 'Nextdoor'] },
  { g: 'Getting found', k: 'Marketing', q: 'Help getting customers', t: 'check', o: ['Show up on Google (local search)', 'Set up my Google Business Profile', 'Email newsletter', 'Email list cleaning', 'Coupons / specials pop-up', 'Visitor stats', 'Ask customers for reviews'] },
  { g: 'Getting found', k: 'Extras', q: 'Extras', t: 'check', o: ['Help chat for customers', 'Spanish or Portuguese pages', 'Printable menu or price list'] },

  { g: 'Setup and timing', k: 'Domain and email', q: 'Web address and email', t: 'check', o: ['I have a web address (domain)', 'I need a web address', 'I need business email (you@yourbusiness.com)'] },
  { g: 'Setup and timing', k: 'After launch', q: 'After the site is live', t: 'radio', o: ['I will update it myself', 'Keep it updated for me (monthly plan)', 'Not sure yet'] },
  { g: 'Setup and timing', k: 'Budget', q: 'Budget', t: 'radio', o: ['Under $1,000', '$1,000 to $2,500', '$2,500 to $5,000', 'Over $5,000', 'Not sure'] },
  { g: 'Setup and timing', k: 'Sites you like', q: 'Websites you like (paste links)', t: 'text' },
  { g: 'Setup and timing', k: 'Competitors', q: 'Competitors\' websites (links)', t: 'text' },
  { g: 'Setup and timing', k: 'Avoid', q: 'Anything to avoid?', t: 'text' }
];
