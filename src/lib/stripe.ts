// Stripe Product & Price IDs (Live - Rabbito Social Corp.)
export const STRIPE_PRODUCTS = {
  free: {
    productId: "prod_Vl04FDU7ZRgCwE",
    priceId: "price_1UjU4SAXw9roIzOHH25lUho3",
    name: "Free",
    price: 0,
    features: [
      "Public booking page",
      "Limited meeting types",
      "Internal availability",
    ],
  },
  pro: {
    productId: "prod_Vl04Gmljq3iSfF",
    priceId: "price_1UjU4VAXw9roIzOHDI0Q2SBI",
    name: "Pro",
    price: 9.99,
    features: [
      "Unlimited meeting types",
      "Unlimited Google Calendar integrations",
      "Double-booking prevention",
      "Remove Powered by Rabbito branding",
    ],
  },
  team: {
    productId: "prod_Vl04RKAQlFvuU6",
    priceId: "price_1UjU4aAXw9roIzOHO9yflO52",
    name: "Team",
    price: 29.99,
    features: [
      "Everything in Pro",
      "Shared team calendar",
      "Round-robin scheduling",
      "Team availability view",
    ],
  },
} as const;
