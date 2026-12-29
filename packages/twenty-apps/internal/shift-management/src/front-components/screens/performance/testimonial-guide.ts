// Said to customers in English, so it stays as written in every language.
export const TESTIMONIAL_EXAMPLE_URL =
  'https://www.youtube.com/watch?v=QfOE0_6ZF84&t=4s';

export const TESTIMONIAL_STEPS: {
  title: string;
  details: string[];
  questions: string[];
}[] = [
  {
    title: 'Introduction',
    details: [
      'Name?',
      'Position of the brand?',
      'What’s the brand?',
      'App’s usage time',
    ],
    questions: [
      'What’s your name and your brand? What’s your job?',
      'Why you decided to go with BLOY?',
      'How easy was it to set up and integrate Bloy Loyalty with your Shopify store?',
    ],
  },
  {
    title: 'Share specific results and favorite features',
    details: [
      'e.g., “Repeat purchases increased by 30%”',
      'Highlight customer response or an unexpected benefit',
    ],
    questions: [
      'What specific results have you seen in your business since using BLOY?',
      'What’s your favorite feature, and how has it helped?',
      'How have your customers responded to the BLOY loyalty program created with Bloy?',
      'How do you feel about our support?',
    ],
  },
  {
    title: 'Closing recommendation',
    details: ['e.g., I highly recommend Bloy Loyalty to any Shopify merchant!'],
    questions: [
      'If you were to recommend Bloy Loyalty to another Shopify merchant, what would you say?',
    ],
  },
];

export const REVIEW_LINKS: { label: string; href: string }[] = [
  {
    label: 'Trustpilot BLOY',
    href: 'https://www.trustpilot.com/review/bloy.io',
  },
  {
    label: 'Trustpilot MIDA Apps',
    href: 'https://www.trustpilot.com/evaluate/mida-app.io',
  },
];
