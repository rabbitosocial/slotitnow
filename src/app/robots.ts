import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/overview", "/calendar", "/events", "/availability", "/settings", "/billing"],
      },
    ],
    sitemap: "https://slotitnow.com/sitemap.xml",
  };
}
