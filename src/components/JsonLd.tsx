export function JsonLd() {
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "SlotIt",
    url: "https://slotitnow.com",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    description:
      "SlotIt shows when you're free right now. Share one link, start talking in minutes. Making it convenient to meet to and for everyone.",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
      description: "Free to start",
    },
    creator: {
      "@type": "Organization",
      name: "Rabbito Social",
      url: "https://rabbito.social",
    },
    aggregateRating: undefined, // Add once you have reviews
  };

  const orgData = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "SlotIt",
    url: "https://slotitnow.com",
    logo: "https://slotitnow.com/app-icon-gold-512.png",
    description:
      "Making it convenient to meet to and for everyone.",
    parentOrganization: {
      "@type": "Organization",
      name: "Rabbito Social",
      url: "https://rabbito.social",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(orgData) }}
      />
    </>
  );
}
