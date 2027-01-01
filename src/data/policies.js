export const POLICIES = {
  shipping: {
    id: 'shipping',
    eyebrow: 'POLICIES',
    title: 'Shipping Policy',
    intro:
      'Thank you for shopping with Elara by Pragati. Every piece is packed with care and dispatched from Hubli, Karnataka.',
    sections: [
      {
        heading: 'Order confirmation',
        points: [
          'Once you place your order, you will receive an order confirmation message from us.',
          'Orders placed before 11 PM are confirmed the same day.',
        ],
      },
      {
        heading: 'Dispatch',
        points: [
          'Your order is dispatched within 24–48 hours of confirmation.',
          'Once dispatched, your tracking link is shared with you on WhatsApp, along with your e-bill, so you can follow your parcel until it reaches you.',
        ],
      },
      {
        heading: 'Delivery time',
        points: [
          'Delivery takes 4–5 business days from dispatch, depending on your location.',
          'Business days are Monday to Saturday, excluding public holidays. Delivery timelines are estimates and may vary slightly due to courier delays, weather, or remote locations.',
        ],
      },
      {
        heading: 'Shipping charges',
        points: [
          'A flat shipping charge of INR 99 applies to all orders across India (PAN India).',
        ],
      },
      {
        heading: 'Payment & Cash on Delivery',
        points: [
          'We accept prepaid orders only — UPI and cards. This helps us confirm your order instantly and dispatch it without delay.',
          'Cash on Delivery (COD) is available only on pickup orders from Hubli, Karnataka. The exact pickup address is shared on WhatsApp after your order is placed.',
        ],
      },
      {
        heading: 'Address & delivery attempts',
        points: [
          'Please ensure your address, pin code, and phone number are correct at checkout. We are not responsible for delays or non-delivery due to an incorrect or incomplete address.',
          'If a parcel is returned to us because of an incorrect address or repeated failed delivery attempts, re-shipping charges will apply.',
        ],
      },
    ],
  },
  returns: {
    id: 'returns',
    eyebrow: 'POLICIES',
    title: 'Return & Refund Policy',
    intro:
      'We want you to love every piece you receive. Please read this policy carefully before placing your order.',
    sections: [
      {
        heading: 'No returns or exchanges for change of mind',
        points: [
          'We do not accept returns or exchanges if you simply change your mind, or for reasons of personal choice/preference (for example, you no longer like the design, size, or colour).',
        ],
      },
      {
        heading: 'Damaged or defective items',
        points: [
          'If your piece arrives damaged or defective, we will help you with an exchange or refund, provided the following conditions are met:',
          '1. You must send us a clear unboxing video of the parcel. The video must be uncut, unedited, and raw, starting from the sealed parcel and clearly showing the damage.',
          '2. The video should be narrated (please speak while recording and describe what you see).',
          '3. The unboxing video must be sent to us within 24–48 hours of delivery on WhatsApp.',
          'Claims without an uncut, unedited, narrated unboxing video, or sent after 48 hours of delivery, cannot be accepted.',
        ],
      },
      {
        heading: 'Exchange / refund process',
        points: [
          'Once we verify the damage from your unboxing video, we will process your exchange or refund.',
          'For refunds, shipping charges will be deducted, and the remaining amount will be refunded to your original payment method within 24–48 hours of approval. Please allow additional time for your bank/UPI provider to reflect the amount.',
          'For exchanges, the replacement piece will be dispatched after verification, subject to availability. If the same piece is unavailable, we will offer a refund as above.',
        ],
      },
      {
        heading: 'Conditions',
        points: [
          'The piece must be unused and returned in its original packaging, if we ask for it to be sent back.',
          'Minor colour variation due to lighting/screen differences is not considered a defect.',
        ],
      },
    ],
  },
  privacy: {
    id: 'privacy',
    eyebrow: 'POLICIES',
    title: 'Privacy Policy',
    intro:
      'At Elara by Pragati, your privacy matters to us. This policy explains what information we collect, why we collect it, and how we protect it.',
    sections: [
      {
        heading: 'Information we collect',
        points: [
          'When you place an order, we collect your name, phone number (including WhatsApp number), email address, and delivery address.',
          'Payment information is processed securely by our payment partners; we do not store your card, UPI PIN, or banking details.',
          'When you contact us on WhatsApp, Instagram, or email, we may keep a record of your messages to help resolve your queries.',
        ],
      },
      {
        heading: 'How we use your information',
        points: [
          'To confirm, pack, dispatch, and deliver your order.',
          'To send you order confirmation, tracking links, e-bills, and delivery updates.',
          'To respond to your questions, exchange/refund requests, and customer support needs.',
          'To improve our products and services. We may send you offers or updates only if you have agreed to receive them, and you can opt out at any time.',
        ],
      },
      {
        heading: 'Sharing your information',
        points: [
          'We share your name, address, and phone number only with our courier/delivery partners, solely to deliver your order.',
          'We do not sell, rent, or trade your personal information to anyone.',
        ],
      },
      {
        heading: 'Data security',
        points: [
          'We take reasonable steps to protect your information from unauthorised access. Payments are handled through secure, encrypted payment gateways.',
        ],
      },
      {
        heading: 'Cookies',
        points: [
          'Our website may use cookies to remember your preferences and understand how visitors use the site, so we can improve your shopping experience. You can disable cookies in your browser settings.',
        ],
      },
      {
        heading: 'Your rights',
        points: [
          'You may ask us to update or delete your personal information at any time by contacting us on WhatsApp or Instagram. We will respond within a reasonable time.',
        ],
      },
      {
        heading: 'Changes to this policy',
        points: [
          'We may update this Privacy Policy from time to time. The latest version will always be available on this page.',
        ],
      },
      {
        heading: 'Contact us',
        points: [
          'For any questions about these policies, reach us on WhatsApp or Instagram (@elarabypragati.in). We are happy to help.',
        ],
      },
    ],
  },
  contact: {
    id: 'contact',
    eyebrow: 'COMPANY',
    title: 'Contact Us',
    intro: 'elarabypragati.in · We are happy to help.',
    sections: [
      {
        heading: 'Customer Care',
        points: [
          'Have a question about bangle sizing, layering ideas, gifting, or an order? Write to hello@elarabypragati.in or message us on WhatsApp or Instagram (@elarabypragati.in).',
        ],
      },
      {
        heading: 'Studio Hours',
        points: [
          'Monday to Saturday, 10:30 AM – 6:30 PM IST. Closed on Sundays and national holidays.',
        ],
      },
      {
        heading: 'Gifting & Bulk Orders',
        points: [
          'Looking for bridesmaid favours or festive gift boxes? Mention the occasion and quantity in the form below and our team will prepare a curated quote.',
        ],
      },
    ],
  },
};

export const ALL_POLICY_LIST = [POLICIES.shipping, POLICIES.returns, POLICIES.privacy];
